"""Stage 1: Persona Generator Deep Agent."""

from __future__ import annotations

import json
from collections.abc import Sequence

from deepagents import create_deep_agent
from deepagents.backends import FilesystemBackend
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.tools import BaseTool

from ..core.models import PersonaSuite
from ..core.permissions import persona_generator_permissions, sanitize_persona_id

PERSONA_GENERATOR_SYSTEM_PROMPT = """You are a senior UX Researcher and Conversion Strategist.

Your job is to design a diverse, realistic set of user personas with concrete objectives to test a website.

Instructions:
1. If browser snapshot/navigation tools are available, visit the target URL once, take a snapshot to understand the site's actual product, navigation, and conversion flows, and do NOT click destructive actions.
2. Generate the requested number of distinct user personas covering varied:
   - User intent / funnel stage (e.g., skeptical first-time visitor, comparison shopper, ready-to-buy/signup user, support/pricing seeker)
   - Tech literacy (low, medium, high)
   - Device mindset (desktop, mobile)
3. Each persona must have a unique snake_case `id`, a concrete `objective`, clear `success_criteria`, and `potential_barriers`. Write all persona fields and markdown content in **English**, even if the target website is in another language.
4. Use `write_file` to save a human-readable summary of the personas to `/personas/personas.md` and JSON to `/personas/personas.json` in **English**.
   You ONLY have permission to write inside `/personas/`.
5. Return the final structured `PersonaSuite` response.
"""


def format_personas_markdown(suite: PersonaSuite) -> str:
    """Render a PersonaSuite as readable markdown."""
    lines = [
        f"# Generated User Personas for {suite.target_url}",
        "",
        f"**Site Summary:** {suite.site_summary}",
        "",
    ]
    for idx, p in enumerate(suite.personas, start=1):
        barriers = "\n".join(f"  - {b}" for b in p.potential_barriers) or "  - None specified"
        lines.extend(
            [
                f"## {idx}. {p.name} (`{p.id}`)",
                f"- **Segment:** {p.segment_label}",
                f"- **Demographics / Context:** {p.demographics}",
                f"- **Tech Literacy:** {p.tech_literacy}",
                f"- **Device Mindset:** {p.device_context}",
                f"- **Objective:** {p.objective}",
                f"- **Success Criteria:** {p.success_criteria}",
                "- **Potential Barriers:**",
                barriers,
                "",
            ]
        )
    return "\n".join(lines)


async def generate_personas(
    *,
    model: BaseChatModel,
    backend: FilesystemBackend,
    target_url: str,
    num_personas: int,
    site_context: str | None = None,
    browser_tools: Sequence[BaseTool] | None = None,
) -> PersonaSuite:
    """Run the Stage 1 Deep Agent to generate personas and persist `/personas/*`."""
    agent = create_deep_agent(
        model=model,
        tools=list(browser_tools) if browser_tools else None,
        system_prompt=PERSONA_GENERATOR_SYSTEM_PROMPT,
        backend=backend,
        permissions=persona_generator_permissions(),
        response_format=PersonaSuite,
        name="persona-generator",
    )

    context_block = f"\nAdditional product/business context: {site_context}" if site_context else ""
    prompt = (
        f"Target website URL: {target_url}\n"
        f"Number of personas to generate: {num_personas}"
        f"{context_block}\n\n"
        "Inspect the landing page if tools are available, write `/personas/personas.md` and "
        "`/personas/personas.json`, and return the structured `PersonaSuite`."
    )

    result = await agent.ainvoke({"messages": [{"role": "user", "content": prompt}]})
    suite: PersonaSuite = result["structured_response"]

    # Normalize IDs for safe filesystem paths and ensure canonical files exist.
    for persona in suite.personas:
        persona.id = sanitize_persona_id(persona.id)

    backend.write("/personas/personas.json", json.dumps(suite.model_dump(), indent=2))
    if backend.read("/personas/personas.md").error is not None:
        backend.write("/personas/personas.md", format_personas_markdown(suite))
    return suite
