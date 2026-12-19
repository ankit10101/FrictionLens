"""External integrations such as Azure Playwright Workspaces MCP."""

from .playwright_mcp import (
    filter_browser_tools,
    open_azure_playwright_mcp,
    wrap_resilient_mcp_tool,
)

__all__ = [
    "filter_browser_tools",
    "open_azure_playwright_mcp",
    "wrap_resilient_mcp_tool",
]
