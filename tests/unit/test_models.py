"""Unit tests for Pydantic v2 structured output schemas."""

from __future__ import annotations

from ab_test_agents.core.models import (
    ABTestSuggestion,
    ConsolidatedABReport,
    PainPoint,
    PersonaSessionResult,
    PersonaSuite,
    UserPersona,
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
