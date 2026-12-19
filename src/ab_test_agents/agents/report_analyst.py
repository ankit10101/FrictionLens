"""Stage 3: Consolidated Analyst & A/B Test Strategist Deep Agent."""

from __future__ import annotations

import json

from deepagents import create_deep_agent
from deepagents.backends import FilesystemBackend
from langchain_core.language_models.chat_models import BaseChatModel

from ..core.models import ConsolidatedABReport, PersonaSessionResult, PersonaSuite
from ..core.permissions import report_analyst_permissions

REPORT_ANALYST_SYSTEM_PROMPT = """You are a Principal Product Analyst and Experimentation (A/B Testing) Lead.

Your job is to analyze all persona definitions and user-browsing feedback markdown files, extract high-signal UX learnings, and design rigorous, prioritized A/B test experiments.

Instructions:
1. Use `ls` / `glob` and `read_file` to inspect `/personas/` and every markdown file inside `/feedback/`.
   - You have READ-ONLY access to `/personas/**` and `/feedback/**`.
   - You have WRITE access ONLY to `/reports/**`.
2. Synthesize cross-persona patterns:
   - Where did multiple personas struggle or abandon their goal?
   - Which segments succeeded vs. failed, and why?
   - What copy, navigation, trust, pricing, or form friction points hurt conversion?
3. Design concrete, testable A/B test suggestions (`AB-01`, `AB-02`, ...), each with:
   - Grounded problem statement citing specific persona evidence
   - Falsifiable hypothesis ("If..., then..., because...")
   - Control (A) vs. Treatment (B) descriptions
   - Primary metric + secondary/guardrail metrics
   - Impacted persona IDs and priority score (1-10)
4. Write a comprehensive, well-structured markdown report in **English** to `/reports/consolidated_ab_report.md` using `write_file` (quote short non-English UI labels alongside English translations when needed).
5. Return the final structured `ConsolidatedABReport` in **English** matching `report_markdown_path="/reports/consolidated_ab_report.md"`.
"""


def format_report_markdown(report: ConsolidatedABReport) -> str:
    """Render fallback markdown if the analyst omitted writing the markdown file."""
    learnings = "\n".join(f"- {item}" for item in report.key_learnings)
    ab_sections = []
    for t in report.ab_test_suggestions:
        secondary = ", ".join(t.secondary_metrics) or "None"
        personas = ", ".join(t.impacted_persona_ids) or "All"
        ab_sections.append(
            f"### {t.test_id}: {t.title} (Priority: {t.priority_score}/10)\n"
            f"- **Target Page/Flow:** {t.target_flow_or_page}\n"
            f"- **Problem:** {t.problem_statement}\n"
            f"- **Hypothesis:** {t.hypothesis}\n"
            f"- **Control (A):** {t.control_variant}\n"
            f"- **Treatment (B):** {t.treatment_variant}\n"
            f"- **Primary Metric:** {t.primary_metric}\n"
            f"- **Secondary Metrics:** {secondary}\n"
            f"- **Impacted Personas:** {personas}\n"
        )
    return (
        f"# Consolidated UX & A/B Testing Report — {report.target_url}\n\n"
        f"**Overall UX & Conversion Readiness Score:** {report.overall_ux_score:.1f} / 10.0\n\n"
        f"## Executive Summary\n{report.executive_summary}\n\n"
        f"## Key Learnings\n{learnings}\n\n"
        f"## Prioritized A/B Test Suggestions\n\n" + "\n".join(ab_sections)
    )


async def generate_consolidated_report(
    *,
    model: BaseChatModel,
    backend: FilesystemBackend,
    suite: PersonaSuite,
    session_results: list[PersonaSessionResult],
) -> ConsolidatedABReport:
    """Run the Stage 3 Deep Agent to synthesize feedback and write `/reports/*`."""
    agent = create_deep_agent(
        model=model,
        system_prompt=REPORT_ANALYST_SYSTEM_PROMPT,
        backend=backend,
        permissions=report_analyst_permissions(),
        response_format=ConsolidatedABReport,
        name="ab-report-analyst",
    )

    session_summary_json = json.dumps([r.model_dump() for r in session_results], indent=2)
    prompt = (
        f"Target URL: {suite.target_url}\n"
        f"Personas count: {len(suite.personas)}\n\n"
        "Read `/personas/personas.md` and all `/feedback/*.md` files from the filesystem, "
        "combine them with the session summaries below, write the consolidated markdown report to "
        "`/reports/consolidated_ab_report.md`, and return the structured `ConsolidatedABReport`.\n\n"
        f"Session Summaries:\n```json\n{session_summary_json}\n```"
    )

    result = await agent.ainvoke({"messages": [{"role": "user", "content": prompt}]})
    report: ConsolidatedABReport = result["structured_response"]
    report.report_markdown_path = "/reports/consolidated_ab_report.md"

    existing = backend.read("/reports/consolidated_ab_report.md")
    if existing.error is not None:
        backend.write("/reports/consolidated_ab_report.md", format_report_markdown(report))

    backend.write("/reports/consolidated_ab_report.json", json.dumps(report.model_dump(), indent=2))
    return report
