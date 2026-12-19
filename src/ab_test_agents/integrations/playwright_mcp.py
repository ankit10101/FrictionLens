"""Azure Playwright Workspaces remote MCP client authenticated via Service Access Token."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastmcp.client import Client
from fastmcp.client.transports import StreamableHttpTransport
from langchain.mcp import MCPAdapter
from langchain_core.tools import BaseTool, StructuredTool, ToolException

_RETRYABLE_TOOL_KEYWORDS = ("navigate", "snapshot", "screenshot", "wait", "console", "network")


def filter_browser_tools(tools: list[BaseTool]) -> list[BaseTool]:
    """Keep only browser interaction tools from the MCP server (least privilege)."""
    blocked_keywords = ("filesystem", "write_file", "read_file", "execute", "shell")
    safe_tools: list[BaseTool] = []
    for tool in tools:
        name_lower = tool.name.lower()
        if any(keyword in name_lower for keyword in blocked_keywords):
            continue
        safe_tools.append(tool)
    return safe_tools


def wrap_resilient_mcp_tool(tool: BaseTool) -> BaseTool:
    """Wrap an MCP StructuredTool so timeouts/transport errors return ToolException cleanly.

    Idempotent navigation/read actions retry once after a short backoff before failing over
    to a structured ToolException message so the persona agent can log UX latency/blockers
    instead of crashing the entire subagent session.
    """
    if not isinstance(tool, StructuredTool) or tool.coroutine is None:
        return tool

    orig_coro = tool.coroutine
    can_retry = any(kw in tool.name.lower() for kw in _RETRYABLE_TOOL_KEYWORDS)
    max_attempts = 2 if can_retry else 1

    async def resilient_coro(**kwargs: Any) -> Any:
        last_exc: Exception | None = None
        for attempt in range(1, max_attempts + 1):
            try:
                return await orig_coro(**kwargs)
            except ToolException:
                raise
            except Exception as exc:  # noqa: BLE001 - convert transport/timeout errors for agent recovery
                last_exc = exc
                if attempt < max_attempts:
                    await asyncio.sleep(1.5)
                    continue
                raise ToolException(
                    f"Browser action '{tool.name}' timed out or failed ({exc}). "
                    "If the page or button is slow or unresponsive, record this as a UX/performance "
                    "pain point, run browser_snapshot to inspect the current state, try an alternative "
                    "path, or write your feedback markdown and conclude."
                ) from exc
        raise ToolException(f"Browser action '{tool.name}' failed: {last_exc}")

    return tool.model_copy(
        update={
            "coroutine": resilient_coro,
            "handle_tool_error": True,
        }
    )


@asynccontextmanager
async def open_azure_playwright_mcp(
    mcp_url: str,
    access_token: str,
    *,
    read_only_snapshot: bool = False,
    tool_timeout_seconds: float = 90.0,
) -> AsyncIterator[list[BaseTool]]:
    """Open an isolated Azure Playwright Workspaces MCP session and yield LangChain tools.

    Authenticates using the Playwright Service Access Token (`x-api-key` header).
    Keeping the MCPAdapter context open across the agent run ensures browser tabs,
    navigation state, and cookies persist across sequential tool calls while staying
    isolated per persona session.
    """
    token = access_token.strip()
    if not token:
        raise ValueError("Playwright Service Access Token must not be empty.")

    transport = StreamableHttpTransport(
        url=mcp_url,
        headers={"x-api-key": token},
    )
    client = Client(transport, timeout=tool_timeout_seconds)
    async with MCPAdapter(client) as adapter:
        tools = [wrap_resilient_mcp_tool(t) for t in filter_browser_tools(await adapter.list_tools())]
        if read_only_snapshot:
            tools = [
                t for t in tools if any(allowed in t.name.lower() for allowed in _RETRYABLE_TOOL_KEYWORDS)
            ]
        yield tools
