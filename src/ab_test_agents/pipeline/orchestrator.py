"""Pipeline orchestrator coordinating Stage 1 -> Stage 2 -> Stage 3."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from pydantic import BaseModel

from ..agents.persona_browser import (
    format_fallback_feedback_markdown,
    run_persona_browsing_session,
)
from ..agents.persona_generator import generate_personas
from ..agents.report_analyst import generate_consolidated_report
from ..core.config import Settings, create_azure_credential, create_foundry_chat_model
from ..core.models import ConsolidatedABReport, PersonaSessionResult, PersonaSuite, UserPersona
from ..core.permissions import create_run_backend, sanitize_persona_id
from ..integrations.playwright_mcp import open_azure_playwright_mcp


class PipelineRunResult(BaseModel):
    """Complete output artifacts and structured summaries for one pipeline run."""

    run_id: str
    run_dir: Path
    personas: PersonaSuite
    session_results: list[PersonaSessionResult]
    report: ConsolidatedABReport


def _default_run_id() -> str:
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"{ts}_{uuid4().hex[:6]}"


async def _run_single_persona_with_mcp(
    *,
    persona: UserPersona,
    target_url: str,
    settings: Settings,
    mcp_url: str,
    model,
    backend,
    semaphore: asyncio.Semaphore,
) -> PersonaSessionResult:
    """Acquire a concurrency slot, open an isolated Azure Playwright MCP session, and browse."""
    safe_id = sanitize_persona_id(persona.id)
    feedback_path = f"/feedback/{safe_id}.md"

    async def _execute_session() -> PersonaSessionResult:
        async with open_azure_playwright_mcp(
            mcp_url=mcp_url,
            access_token=settings.playwright_service_access_token,
            tool_timeout_seconds=settings.mcp_tool_timeout_seconds,
        ) as playwright_tools:
            return await run_persona_browsing_session(
                model=model,
                backend=backend,
                persona=persona,
                target_url=target_url,
                playwright_tools=playwright_tools,
                recursion_limit=settings.persona_recursion_limit,
            )

    async with semaphore:
        print(f"[Stage 2] Starting persona '{safe_id}' ({persona.name})...", flush=True)
        try:
            result = await asyncio.wait_for(
                _execute_session(),
                timeout=settings.persona_timeout_seconds,
            )
            print(
                f"[Stage 2] Finished persona '{safe_id}' (goal_achieved={result.goal_achieved}).",
                flush=True,
            )
            return result
        except Exception as exc:  # noqa: BLE001 - isolate individual persona failures/timeouts
            reason = (
                f"Timed out after {settings.persona_timeout_seconds:.0f}s"
                if isinstance(exc, TimeoutError)
                else str(exc)
            )
            print(f"[Stage 2] Persona '{safe_id}' ended early: {reason}", flush=True)
            failed_result = PersonaSessionResult(
                persona_id=safe_id,
                goal_achieved=False,
                steps_taken=0,
                journey_summary=f"Browsing session did not finish cleanly: {reason}",
                pain_points=[],
                positive_highlights=[],
                feedback_markdown_path=feedback_path,
            )
            if backend.read(feedback_path).error is not None:
                backend.write(
                    feedback_path,
                    format_fallback_feedback_markdown(persona, failed_result),
                )
            return failed_result


async def run_ab_test_pipeline(
    *,
    target_url: str,
    settings: Settings,
    num_personas: int | None = None,
    site_context: str | None = None,
    max_concurrency: int | None = None,
    prescan_landing_page: bool = True,
    run_id: str | None = None,
) -> PipelineRunResult:
    """Execute the full 3-stage multi-agent UX & A/B testing pipeline."""
    effective_run_id = run_id or _default_run_id()
    run_dir = (settings.runs_root / effective_run_id).resolve()
    backend = create_run_backend(run_dir)

    credential = create_azure_credential()
    model = create_foundry_chat_model(settings, credential=credential)
    mcp_url = settings.resolve_playwright_mcp_url()

    persona_count = num_personas or settings.default_num_personas
    concurrency = max_concurrency or settings.max_concurrency

    # Stage 1: Generate diverse user personas with objectives.
    print(f"[Stage 1] Generating {persona_count} personas for {target_url}...", flush=True)
    if prescan_landing_page:
        async with open_azure_playwright_mcp(
            mcp_url=mcp_url,
            access_token=settings.playwright_service_access_token,
            read_only_snapshot=True,
            tool_timeout_seconds=settings.mcp_tool_timeout_seconds,
        ) as prescan_tools:
            suite = await generate_personas(
                model=model,
                backend=backend,
                target_url=target_url,
                num_personas=persona_count,
                site_context=site_context,
                browser_tools=prescan_tools,
            )
    else:
        suite = await generate_personas(
            model=model,
            backend=backend,
            target_url=target_url,
            num_personas=persona_count,
            site_context=site_context,
        )
    print(
        f"[Stage 1] Generated {len(suite.personas)} personas: "
        + ", ".join(p.id for p in suite.personas),
        flush=True,
    )

    # Stage 2: Launch an isolated SubAgent + Azure Playwright Workspace MCP session per persona.
    semaphore = asyncio.Semaphore(concurrency)
    tasks = [
        _run_single_persona_with_mcp(
            persona=persona,
            target_url=target_url,
            settings=settings,
            mcp_url=mcp_url,
            model=model,
            backend=backend,
            semaphore=semaphore,
        )
        for persona in suite.personas
    ]
    session_results = await asyncio.gather(*tasks)

    # Stage 3: Consolidate all feedback markdown files and produce A/B test suggestions.
    print("[Stage 3] Analyzing feedback files and generating consolidated A/B report...", flush=True)
    report = await generate_consolidated_report(
        model=model,
        backend=backend,
        suite=suite,
        session_results=list(session_results),
    )
    print("[Stage 3] Consolidated report completed.", flush=True)

    return PipelineRunResult(
        run_id=effective_run_id,
        run_dir=run_dir,
        personas=suite,
        session_results=list(session_results),
        report=report,
    )
