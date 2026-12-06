"""Unit tests for Pydantic schemas, FilesystemBackend, MCP tool filtering, and least-privilege permissions."""

from __future__ import annotations

from pathlib import Path

import pytest
from deepagents.middleware.filesystem import _check_fs_permission
from langchain_core.tools import StructuredTool, ToolException, tool

from ab_test_agents.agents.persona_browser import build_persona_subagent
from ab_test_agents.config import Settings
from ab_test_agents.mcp_playwright import filter_browser_tools, wrap_resilient_mcp_tool
from ab_test_agents.models import (
    ABTestSuggestion,
    ConsolidatedABReport,
    PainPoint,
    PersonaSessionResult,
    PersonaSuite,
    UserPersona,
)
from ab_test_agents.permissions import (
    create_run_backend,
    persona_browser_permissions,
    persona_generator_permissions,
    report_analyst_permissions,
    sanitize_persona_id,
)


def test_pydantic_models_round_trip() -> None:
    persona = UserPersona(
        id="first_time_buyer",
        name="Maya (First-time Buyer)",
        segment_label="New Visitor",
        demographics="Marketing manager evaluating SaaS tools",
        tech_literacy="medium",
        device_context="desktop",
        objective="Find pricing and start a free trial",
        success_criteria="Reaches trial signup form with clear pricing context",
        potential_barriers=["Hidden pricing", "Unclear trial terms"],
    )
    suite = PersonaSuite(
        target_url="https://example.com",
        site_summary="B2B SaaS analytics platform",
        personas=[persona],
    )
    pain = PainPoint(
        title="No pricing link in header",
        severity="high",
        category="navigation",
        page_url="https://example.com",
        description="Pricing link is buried in the footer.",
        evidence="Top nav only shows Product, Docs, Blog.",
    )
    session = PersonaSessionResult(
        persona_id="first_time_buyer",
        goal_achieved=False,
        steps_taken=6,
        journey_summary="Searched header and product page without locating pricing.",
        pain_points=[pain],
        positive_highlights=["Fast page load"],
        feedback_markdown_path="/feedback/first_time_buyer.md",
    )
    ab_test = ABTestSuggestion(
        test_id="AB-01",
        title="Add Pricing Link to Primary Navbar",
        target_flow_or_page="Global Header",
        problem_statement="First-time visitors cannot locate pricing from the main nav.",
        hypothesis="If we add a Pricing link to the header, then trial starts will increase because buyers validate cost earlier.",
        control_variant="Header without Pricing link",
        treatment_variant="Header with explicit Pricing link",
        primary_metric="Trial signup rate",
        secondary_metrics=["Time to pricing page", "Bounce rate"],
        impacted_persona_ids=["first_time_buyer"],
        priority_score=9,
    )
    report = ConsolidatedABReport(
        target_url="https://example.com",
        overall_ux_score=6.5,
        executive_summary="Good value prop, high friction around pricing discoverability.",
        key_learnings=["Pricing transparency blocks early buyer evaluation."],
        recurring_pain_points=[pain],
        persona_outcomes=[session],
        ab_test_suggestions=[ab_test],
        report_markdown_path="/reports/consolidated_ab_report.md",
    )

    assert ConsolidatedABReport.model_validate_json(report.model_dump_json()) == report
    assert PersonaSuite.model_validate_json(suite.model_dump_json()) == suite


def test_sanitize_persona_id_blocks_traversal() -> None:
    assert sanitize_persona_id("../etc/passwd") == "___etc_passwd"
    assert sanitize_persona_id("busy_buyer-01") == "busy_buyer-01"
    with pytest.raises(ValueError):
        sanitize_persona_id("   ")


def test_single_filesystem_backend_virtual_mode(tmp_path: Path) -> None:
    backend = create_run_backend(tmp_path)
    assert (tmp_path / "personas").is_dir()
    assert (tmp_path / "feedback").is_dir()
    assert (tmp_path / "reports").is_dir()

    write_res = backend.write("/feedback/test_user.md", "# Notes\nClear CTA")
    assert write_res.error is None
    read_res = backend.read("/feedback/test_user.md")
    assert read_res.error is None
    assert "Clear CTA" in read_res.file_data["content"]

    with pytest.raises(ValueError, match="Path traversal not allowed"):
        backend.read("/../../secret.txt")


def test_least_privilege_permissions_stage1_stage2_stage3() -> None:
    gen_rules = persona_generator_permissions()
    assert _check_fs_permission(gen_rules, "write", "/personas/personas.md") == "allow"
    assert _check_fs_permission(gen_rules, "read", "/personas/personas.json") == "allow"
    assert _check_fs_permission(gen_rules, "write", "/feedback/a.md") == "deny"
    assert _check_fs_permission(gen_rules, "read", "/reports/consolidated_ab_report.md") == "deny"
    assert _check_fs_permission(gen_rules, "read", "/.env") == "deny"

    p1_rules = persona_browser_permissions("persona_one")
    assert _check_fs_permission(p1_rules, "write", "/feedback/persona_one.md") == "allow"
    assert _check_fs_permission(p1_rules, "read", "/feedback/persona_one.md") == "allow"
    assert _check_fs_permission(p1_rules, "read", "/feedback/persona_two.md") == "deny"
    assert _check_fs_permission(p1_rules, "write", "/feedback/persona_two.md") == "deny"
    assert _check_fs_permission(p1_rules, "read", "/personas/personas.json") == "deny"
    assert _check_fs_permission(p1_rules, "write", "/reports/consolidated_ab_report.md") == "deny"

    analyst_rules = report_analyst_permissions()
    assert _check_fs_permission(analyst_rules, "read", "/personas/personas.md") == "allow"
    assert _check_fs_permission(analyst_rules, "read", "/feedback/persona_one.md") == "allow"
    assert _check_fs_permission(analyst_rules, "write", "/feedback/persona_one.md") == "deny"
    assert _check_fs_permission(analyst_rules, "write", "/personas/personas.md") == "deny"
    assert _check_fs_permission(analyst_rules, "write", "/reports/consolidated_ab_report.md") == "allow"
    assert _check_fs_permission(analyst_rules, "read", "/.env") == "deny"


def test_settings_resolve_playwright_mcp_url() -> None:
    s_full = Settings(
        azure_ai_project_endpoint="https://example.services.ai.azure.com/api/projects/p1",
        azure_ai_model_deployment_name="gpt-4o",
        azure_playwright_workspace_mcp_url="https://eastus.mcp.playwright.microsoft.com/playwrightworkspaces/ws-123/mcp",
        playwright_service_access_token="test-token",
    )
    assert s_full.resolve_playwright_mcp_url().endswith("/playwrightworkspaces/ws-123/mcp")

    s_parts = Settings(
        azure_ai_project_endpoint="https://example.services.ai.azure.com/api/projects/p1",
        azure_ai_model_deployment_name="gpt-4o",
        azure_playwright_region="westus2",
        azure_playwright_workspace_id="ws-999",
        playwright_service_access_token="test-token",
    )
    assert (
        s_parts.resolve_playwright_mcp_url()
        == "https://westus2.mcp.playwright.microsoft.com/playwrightworkspaces/ws-999/mcp"
    )

    s_missing = Settings(
        azure_ai_project_endpoint="https://example.services.ai.azure.com/api/projects/p1",
        azure_ai_model_deployment_name="gpt-4o",
        playwright_service_access_token="test-token",
    )
    with pytest.raises(ValueError):
        s_missing.resolve_playwright_mcp_url()


def test_filter_browser_tools_and_subagent_spec() -> None:
    @tool
    def browser_navigate(url: str) -> str:
        """Navigate browser to url."""
        return url

    @tool
    def filesystem_read(path: str) -> str:
        """Should be filtered out."""
        return path

    filtered = filter_browser_tools([browser_navigate, filesystem_read])
    assert [t.name for t in filtered] == ["browser_navigate"]

    persona = UserPersona(
        id="dev_eval",
        name="Dev Evaluator",
        segment_label="Developer",
        demographics="Senior engineer",
        tech_literacy="high",
        device_context="desktop",
        objective="Find API quickstart",
        success_criteria="Opens quickstart docs",
    )
    spec = build_persona_subagent(
        persona=persona,
        target_url="https://example.com",
        playwright_tools=filtered,
    )
    assert spec["name"] == "persona-dev_eval"
    assert spec["response_format"] is PersonaSessionResult
    assert len(spec["tools"]) == 1
    assert _check_fs_permission(spec["permissions"], "write", "/feedback/dev_eval.md") == "allow"
    assert _check_fs_permission(spec["permissions"], "read", "/personas/personas.json") == "deny"


async def test_wrap_resilient_mcp_tool_retries_and_converts_timeout() -> None:
    attempts = 0

    async def flaky_navigate(url: str) -> tuple[str, None]:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise TimeoutError("transient timeout")
        return (f"Loaded {url}", None)

    nav_tool = StructuredTool(
        name="browser_navigate",
        description="Navigate to a URL",
        args_schema=flaky_navigate,
        coroutine=flaky_navigate,
        response_format="content_and_artifact",
    )
    wrapped_nav = wrap_resilient_mcp_tool(nav_tool)
    assert wrapped_nav.handle_tool_error is True
    content = await wrapped_nav.ainvoke({"url": "https://example.com"})
    assert attempts == 2
    assert content == "Loaded https://example.com"

    async def always_hangs(ref: str) -> tuple[str, None]:
        raise TimeoutError("Request 'tools/call' timed out")

    click_tool = StructuredTool(
        name="browser_click",
        description="Click element",
        args_schema=always_hangs,
        coroutine=always_hangs,
        response_format="content_and_artifact",
    )
    wrapped_click = wrap_resilient_mcp_tool(click_tool)
    with pytest.raises(ToolException, match="timed out or failed"):
        await wrapped_click.ainvoke({"ref": "e1"})
