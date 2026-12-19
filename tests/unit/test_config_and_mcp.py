"""Unit tests for configuration loading, Playwright MCP tool filtering/retries, and SubAgent specs."""

from __future__ import annotations

import pytest
from deepagents.middleware.filesystem import _check_fs_permission
from langchain_core.tools import StructuredTool, ToolException, tool

from ab_test_agents.agents.persona_browser import build_persona_subagent
from ab_test_agents.core.config import Settings
from ab_test_agents.core.models import PersonaSessionResult, UserPersona
from ab_test_agents.integrations.playwright_mcp import (
    filter_browser_tools,
    wrap_resilient_mcp_tool,
)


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

    nav_tool = StructuredTool.from_function(
        coroutine=flaky_navigate,
        name="browser_navigate",
        description="Navigate to a URL",
        response_format="content_and_artifact",
    )
    wrapped_nav = wrap_resilient_mcp_tool(nav_tool)
    assert wrapped_nav.handle_tool_error is True
    content = await wrapped_nav.ainvoke({"url": "https://example.com"})
    assert attempts == 2
    assert content == "Loaded https://example.com"

    async def always_hangs(ref: str) -> tuple[str, None]:
        raise TimeoutError("Request 'tools/call' timed out")

    click_tool = StructuredTool.from_function(
        coroutine=always_hangs,
        name="browser_click",
        description="Click element",
        response_format="content_and_artifact",
    )
    wrapped_click = wrap_resilient_mcp_tool(click_tool)
    recovery_msg = await wrapped_click.ainvoke({"ref": "e1"})
    assert "timed out or failed" in recovery_msg
    with pytest.raises(ToolException, match="timed out or failed"):
        await wrapped_click.coroutine(ref="e1")
