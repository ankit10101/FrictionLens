# AB Test Multi-Agent

Multi-agent UX testing and A/B test recommendation system built with:
- **LangChain DeepAgents** (`create_deep_agent`, `SubAgent`, `FilesystemBackend`, `FilesystemPermission`)
- **Azure AI Foundry** (`langchain-azure-ai` authenticated via Entra ID / `az login`)
- **Azure Playwright Workspaces MCP** (`langchain[mcp]` `MCPAdapter` authenticated via Playwright Service Access Token)
- **Pydantic v2** structured outputs (`response_format`)

## Prerequisites
1. Python 3.11–3.13 managed via `uv`
2. Azure CLI signed in (`az login`) with least-privilege RBAC:
   - `Azure AI User` / `Foundry User` on the Azure AI Foundry resource
   - Workspace access on the Azure Playwright Workspace resource
3. Copy `.env.example` to `.env` and fill in your Azure AI Foundry and Azure Playwright Workspaces values.

## Setup
```bash
uv sync
```

## Usage
```bash
uv run ab-test-agents --url https://example.com --personas 4
```
