"""Azure Playwright Workspaces remote MCP client authenticated via Service Access Token."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastmcp.client import Client
from fastmcp.client.transports import StreamableHttpTransport
from langchain.mcp import MCPAdapter
from langchain_core.tools import BaseTool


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


@asynccontextmanager
async def open_azure_playwright_mcp(
    mcp_url: str,
    access_token: str,
    *,
    read_only_snapshot: bool = False,
    tool_timeout_seconds: float = 60.0,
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
        tools = filter_browser_tools(await adapter.list_tools())
        if read_only_snapshot:
            read_only_names = ("navigate", "snapshot", "screenshot", "wait", "console", "network")
            tools = [
                t for t in tools if any(allowed in t.name.lower() for allowed in read_only_names)
            ]
        yield tools
