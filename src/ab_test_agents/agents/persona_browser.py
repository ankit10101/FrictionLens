"""Stage 2: Dynamic Per-Persona Browser Subagent factory and runner."""

from __future__ import annotations

from collections.abc import Sequence

from deepagents import FilesystemPermission, SubAgent, create_deep_agent
from deepagents.backends import FilesystemBackend
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.tools import BaseTool

from ..core.models import PersonaSessionResult, UserPersona
from ..core.permissions import persona_browser_permissions, sanitize_persona_id


def _coordinator_deny_all_permissions() -> list[FilesystemPermission]:
    """Least-privilege: the Stage 2 wrapper coordinator cannot read or write any files."""
    return [
        FilesystemPermission(
            operations=["read", "write"],
            paths=["/**"],
            mode="deny",
        )
    ]


def build_persona_subagent(
    *,
    persona: UserPersona,
    target_url: str,
    playwright_tools: Sequence[BaseTool],
) -> SubAgent:
    """Build an isolated DeepAgents SubAgent spec tailored to one UserPersona."""
    safe_id = sanitize_persona_id(persona.id)
    feedback_path = f"/feedback/{safe_id}.md"
    barriers_text = "\n".join(f"- {b}" for b in persona.potential_barriers) or "- None listed"

    system_prompt = f"""You are role-playing as a real website user testing {target_url}.

Persona Profile:
- ID: {safe_id}
- Name: {persona.name}
- Segment: {persona.segment_label}
- Background: {persona.demographics}
- Tech Literacy: {persona.tech_literacy}
- Device Mindset: {persona.device_context}
- Primary Objective: {persona.objective}
- Success Criteria: {persona.success_criteria}
- Expected Concerns / Barriers:
{barriers_text}

Browsing & Documentation Rules:
1. Stay strictly in character with your persona's tech literacy and goals.
2. Use the Playwright MCP browser tools to navigate to {target_url} and actively attempt your objective.
   - Take accessibility snapshots after navigation/clicks to inspect interactive elements before acting.
   - If you encounter a payment checkout, account creation requiring real personal data, or CAPTCHA, STOP before submitting real data and record what happened.
   - Do not get stuck in infinite loops; if a path fails after 2-3 attempts, try an alternative navigation path or note the blocker.
3. As you browse, write detailed, candid first-person feedback and pain points to `{feedback_path}` using `write_file`.
   - Always write ALL feedback, headings, journey logs, pain points, and structured output fields in **English**, even when the target website is in another language (keep short original UI labels in parentheses or quotes alongside their English translation).
   - You ONLY have filesystem access to `{feedback_path}`. Do not attempt to read or write any other path.
   - Include: Step-by-step journey log, specific pain points (with page URL, severity, and exact UI evidence), positive highlights, and whether your objective succeeded.
4. Finally, return the structured `PersonaSessionResult` in **English**, matching `feedback_markdown_path="{feedback_path}"`.
"""

    return SubAgent(
        name=f"persona-{safe_id}",
        description=(
            f"Simulates user persona '{persona.name}' ({persona.segment_label}) browsing "
            f"{target_url} to achieve: {persona.objective}"
        ),
        system_prompt=system_prompt,
        tools=list(playwright_tools),
        permissions=persona_browser_permissions(safe_id),
        response_format=PersonaSessionResult,
    )


def format_fallback_feedback_markdown(
    persona: UserPersona,
    session_result: PersonaSessionResult,
) -> str:
    """Render fallback markdown if the subagent returned structured data without writing the file."""
    pains_md = []
    for p in session_result.pain_points:
        pains_md.append(
            f"### [{p.severity.upper()}] {p.title} (`{p.category}`)\n"
            f"- **Page:** {p.page_url}\n"
            f"- **Description:** {p.description}\n"
            f"- **Evidence:** {p.evidence}\n"
        )
    highlights_md = "\n".join(f"- {h}" for h in session_result.positive_highlights) or "- None noted"
    return (
        f"# Feedback Log: {persona.name} (`{persona.id}`)\n\n"
        f"- **Objective:** {persona.objective}\n"
        f"- **Goal Achieved:** {session_result.goal_achieved}\n"
        f"- **Steps Taken:** {session_result.steps_taken}\n\n"
        f"## Journey Summary\n{session_result.journey_summary}\n\n"
        f"## Pain Points\n" + ("\n".join(pains_md) if pains_md else "No pain points recorded.\n")
        + f"\n## Positive Highlights\n{highlights_md}\n"
    )


async def run_persona_browsing_session(
    *,
    model: BaseChatModel,
    backend: FilesystemBackend,
    persona: UserPersona,
    target_url: str,
    playwright_tools: Sequence[BaseTool],
    recursion_limit: int = 45,
) -> PersonaSessionResult:
    """Execute one persona's isolated SubAgent browsing session and return PersonaSessionResult."""
    safe_id = sanitize_persona_id(persona.id)
    feedback_path = f"/feedback/{safe_id}.md"

    subagent_spec = build_persona_subagent(
        persona=persona,
        target_url=target_url,
        playwright_tools=playwright_tools,
    )

    # Coordinator has NO Playwright tools and NO filesystem access (deny /**);
    # its sole responsibility is delegating to `persona-<id>` and returning its structured result.
    coordinator = create_deep_agent(
        model=model,
        system_prompt=(
            f"Delegate the website browsing test immediately to the `persona-{safe_id}` subagent "
            "using the `task` tool, then return its exact `PersonaSessionResult` structured output."
        ),
        backend=backend,
        permissions=_coordinator_deny_all_permissions(),
        subagents=[subagent_spec],
        response_format=PersonaSessionResult,
        name=f"coordinator-{safe_id}",
    )

    task_prompt = (
        f"Run subagent `persona-{safe_id}` to browse {target_url}, pursue the objective "
        f"'{persona.objective}', write its detailed findings to `{feedback_path}`, and "
        "return the structured `PersonaSessionResult`."
    )

    result = await coordinator.ainvoke(
        {"messages": [{"role": "user", "content": task_prompt}]},
        config={"recursion_limit": recursion_limit},
    )
    session_result: PersonaSessionResult = result["structured_response"]
    session_result.persona_id = safe_id
    session_result.feedback_markdown_path = feedback_path

    # Ensure the markdown file exists on disk if the subagent omitted write_file.
    existing = backend.read(feedback_path)
    if existing.error is not None:
        backend.write(feedback_path, format_fallback_feedback_markdown(persona, session_result))

    return session_result
