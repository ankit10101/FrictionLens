"""Pydantic v2 structured output schemas for all stages of the pipeline."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class UserPersona(BaseModel):
    """A realistic user persona with an explicit browsing objective."""

    id: str = Field(
        description="Unique snake_case identifier (alphanumeric and underscores only, e.g. 'busy_first_time_buyer')."
    )
    name: str = Field(description="Realistic name and brief archetype title.")
    segment_label: str = Field(description="Customer or visitor segment (e.g. 'First-time SMB Buyer').")
    demographics: str = Field(description="Brief background context (role, familiarity with domain, constraints).")
    tech_literacy: Literal["low", "medium", "high"] = Field(
        description="Technical comfort level affecting how the user navigates UI patterns."
    )
    device_context: Literal["desktop", "mobile"] = Field(
        description="Primary viewport/mindset context for this user."
    )
    objective: str = Field(
        description="Specific, actionable goal the persona will attempt to accomplish on the target site."
    )
    success_criteria: str = Field(
        description="Observable condition that proves the persona accomplished their objective."
    )
    potential_barriers: list[str] = Field(
        default_factory=list,
        description="Expected friction areas or questions this persona cares about.",
    )


class PersonaSuite(BaseModel):
    """Stage 1 structured output containing generated personas for the target site."""

    target_url: str = Field(description="Target website URL analyzed.")
    site_summary: str = Field(description="Brief summary of what the website offers and its primary user flows.")
    personas: list[UserPersona] = Field(
        min_length=1,
        description="Diverse set of generated user personas with distinct objectives.",
    )


PainSeverity = Literal["critical", "high", "medium", "low"]
PainCategory = Literal[
    "navigation",
    "copy",
    "trust",
    "form_ux",
    "performance",
    "accessibility",
    "pricing",
    "visual_hierarchy",
    "other",
]


class PainPoint(BaseModel):
    """A concrete UX issue, confusion point, or conversion blocker observed during browsing."""

    title: str = Field(description="Short descriptive title of the pain point.")
    severity: PainSeverity = Field(description="Impact severity on goal completion or conversion.")
    category: PainCategory = Field(description="Primary UX/product category for grouping.")
    page_url: str = Field(description="URL or route where the issue was encountered.")
    description: str = Field(description="Detailed explanation of what happened and why it caused friction.")
    evidence: str = Field(description="Concrete observation from the page (UI label, missing info, error state, etc.).")


class PersonaSessionResult(BaseModel):
    """Stage 2 structured output returned by each persona browser subagent."""

    persona_id: str = Field(description="ID of the persona that executed this browsing session.")
    goal_achieved: bool = Field(description="Whether the persona achieved its objective within step limits.")
    steps_taken: int = Field(ge=0, description="Approximate number of browser interactions/steps taken.")
    journey_summary: str = Field(description="Concise narrative of the path taken and final outcome.")
    pain_points: list[PainPoint] = Field(
        default_factory=list,
        description="Structured list of friction points and blockers encountered.",
    )
    positive_highlights: list[str] = Field(
        default_factory=list,
        description="Aspects of the experience that worked well for this persona.",
    )
    feedback_markdown_path: str = Field(
        description="Virtual path in the FilesystemBackend where detailed feedback was saved (e.g. '/feedback/<id>.md')."
    )


class ABTestSuggestion(BaseModel):
    """An actionable A/B test hypothesis derived from persona browsing findings."""

    test_id: str = Field(description="Short test identifier (e.g. 'AB-01').")
    title: str = Field(description="Clear experiment name.")
    target_flow_or_page: str = Field(description="Page URL or user flow where the test should run.")
    problem_statement: str = Field(description="Observed friction backed by persona evidence.")
    hypothesis: str = Field(description="If [change], then [expected user behavior], because [rationale].")
    control_variant: str = Field(description="Current baseline experience (Variant A).")
    treatment_variant: str = Field(description="Proposed change to test (Variant B).")
    primary_metric: str = Field(description="Primary success metric (e.g. 'Checkout initiation rate').")
    secondary_metrics: list[str] = Field(
        default_factory=list,
        description="Supporting and guardrail metrics (e.g. 'Bounce rate', 'Time to first click').",
    )
    impacted_persona_ids: list[str] = Field(
        default_factory=list,
        description="Persona IDs whose feedback supports this experiment.",
    )
    priority_score: int = Field(
        ge=1,
        le=10,
        description="Priority score from 1 (lowest) to 10 (highest impact/confidence/ease).",
    )


class ConsolidatedABReport(BaseModel):
    """Stage 3 structured output consolidating learnings and A/B test recommendations."""

    target_url: str = Field(description="Target website URL evaluated.")
    overall_ux_score: float = Field(
        ge=0.0,
        le=10.0,
        description="Overall UX & conversion readiness score from 0.0 to 10.0.",
    )
    executive_summary: str = Field(description="High-level synthesis of user journeys, blockers, and opportunities.")
    key_learnings: list[str] = Field(
        min_length=1,
        description="Cross-persona insights about usability, messaging, and conversion funnels.",
    )
    recurring_pain_points: list[PainPoint] = Field(
        default_factory=list,
        description="Top recurring or high-severity pain points across personas.",
    )
    persona_outcomes: list[PersonaSessionResult] = Field(
        default_factory=list,
        description="Summary of outcomes for each persona session.",
    )
    ab_test_suggestions: list[ABTestSuggestion] = Field(
        min_length=1,
        description="Prioritized A/B test experiments grounded in observed findings.",
    )
    report_markdown_path: str = Field(
        description="Virtual path in the FilesystemBackend where the consolidated report was written (e.g. '/reports/consolidated_ab_report.md')."
    )
