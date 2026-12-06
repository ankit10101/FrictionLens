# FrictionLens (AB Test Multi-Agent)

Multi-agent UX testing and A/B test recommendation system built with:
- **LangChain DeepAgents** (`create_deep_agent`, `SubAgent`, `FilesystemBackend`, `FilesystemPermission`)
- **Azure AI Foundry** (`langchain-azure-ai` authenticated via Entra ID / `az login`)
- **Azure Playwright Workspaces MCP** (`langchain[mcp]` `MCPAdapter` authenticated via Playwright Service Access Token)
- **Pydantic v2** structured outputs (`response_format`)
- **Next.js App Router Dashboard** (`web/`) for launching audits, streaming live progress, exploring persona cards, and inspecting A/B hypotheses

---

## Architecture Diagram

```mermaid
flowchart TD
    User["User / Product Team"]

    subgraph Interfaces["Client Interfaces"]
        CLI["CLI (ab_test_agents.cli)"]
        WebUI["Next.js Dashboard (web/src/components)"]
        WebAPI["Next.js API & SSE Routes (web/src/app/api/runs)"]
    end

    subgraph Core["Orchestration & Cloud Integrations"]
        Orch["Pipeline Orchestrator (orchestrator.py)"]
        Foundry["Azure AI Foundry (Entra ID / DefaultAzureCredential)"]
        PWMCP["Azure Playwright Workspaces MCP (x-api-key Token)"]
    end

    subgraph Agents["LangChain DeepAgents (Least-Privilege Permissions)"]
        S1["Stage 1: persona-generator (Read-Only Browser + /personas/**)"]
        S2C["Stage 2: coordinator-* (Deny /**, delegates via task tool)"]
        S2A["Stage 2: SubAgent persona-* (Browser Tools + /feedback/id.md)"]
        S3["Stage 3: ab-report-analyst (No Browser, Read Inputs + /reports/**)"]
    end

    subgraph Storage["Single FilesystemBackend (runs/run_id, virtual_mode=True)"]
        PersonasFS["/personas/personas.json & personas.md"]
        FeedbackFS["/feedback/persona_id.md"]
        ReportsFS["/reports/consolidated_ab_report.md & .json"]
    end

    User --> CLI
    User --> WebUI
    WebUI --> WebAPI
    CLI --> Orch
    WebAPI -->|"spawns uv run ab-test-agents & streams SSE"| Orch
    WebAPI -->|"reads run artifacts"| Storage

    Orch --> S1
    Orch -->|"asyncio.Semaphore bounded"| S2C
    S2C -->|"task tool"| S2A
    Orch --> S3

    S1 --> Foundry
    S2C --> Foundry
    S2A --> Foundry
    S3 --> Foundry

    S1 -.->|"optional read-only snapshot"| PWMCP
    S2A -->|"isolated browser session per persona"| PWMCP

    S1 -->|"allow read/write /personas/**"| PersonasFS
    S2A -->|"allow read/write /feedback/id.md"| FeedbackFS
    S3 -->|"allow read /personas/** & /feedback/**"| PersonasFS
    S3 -->|"allow read /personas/** & /feedback/**"| FeedbackFS
    S3 -->|"allow read/write /reports/**"| ReportsFS
```

---

## Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Browser
    participant UI as Next.js UI & API
    participant Orch as Orchestrator
    participant FS as FilesystemBackend
    participant PW as Azure Playwright MCP
    participant S1 as Stage 1 Persona Generator
    participant S2 as Stage 2 Persona Subagent
    participant S3 as Stage 3 Report Analyst
    participant AI as Azure AI Foundry

    User->>UI: Submit target URL, persona count, concurrency
    UI->>Orch: Spawn pipeline & open SSE stream
    Orch->>FS: Initialize runs/run_id (virtual_mode=True)

    Note over Orch,S1: Stage 1 - Persona Generation
    opt Pre-scan landing page enabled
        Orch->>PW: Open read-only MCPAdapter session
    end
    Orch->>S1: Invoke create_deep_agent (PersonaSuite)
    S1->>PW: Navigate & take homepage snapshot
    S1->>AI: Generate diverse personas with objectives
    S1->>FS: write_file /personas/personas.md & personas.json
    S1-->>Orch: Return validated PersonaSuite (Pydantic)
    Orch-->>UI: Stream Stage 1 progress

    Note over Orch,S2: Stage 2 - Dynamic Per-Persona Browsing (Bounded Concurrency)
    loop For each persona in PersonaSuite
        Orch->>PW: Open isolated MCPAdapter session (x-api-key)
        Orch->>S2: Delegate via coordinator to SubAgent persona-id
        loop Browse until objective achieved or step limit
            S2->>PW: browser_navigate / snapshot / click / type
            PW-->>S2: Accessibility snapshot & page state
            S2->>AI: Reason in character & identify friction
        end
        S2->>FS: write_file /feedback/persona_id.md (English)
        S2-->>Orch: Return PersonaSessionResult (Pydantic)
        Orch->>PW: Close isolated browser session
        Orch-->>UI: Stream persona completion status
    end

    Note over Orch,S3: Stage 3 - Synthesis & A/B Recommendations
    Orch->>S3: Invoke ab-report-analyst (no browser tools)
    S3->>FS: ls & read_file /personas/* and /feedback/*.md
    S3->>AI: Synthesize learnings & prioritized A/B tests
    S3->>FS: write_file /reports/consolidated_ab_report.md & .json
    S3-->>Orch: Return ConsolidatedABReport (Pydantic)
    Orch-->>UI: Stream completion & exit code 0
    UI-->>User: Render UX score, persona cards, pain points & A/B table
```

---

## Prerequisites
1. Python 3.11–3.13 managed via `uv`
2. Node.js (v20+) and `pnpm` for the Next.js dashboard (`web/`)
3. Azure CLI signed in (`az login`) with least-privilege RBAC:
   - `Azure AI User` / `Foundry User` on the Azure AI Foundry resource
4. Copy `.env.example` to `.env` and fill in your Azure AI Foundry and Azure Playwright Workspaces values (`PLAYWRIGHT_SERVICE_ACCESS_TOKEN`).

## Setup
```bash
uv sync
```

## Usage

### CLI
```bash
uv run ab-test-agents --url https://example.com --personas 4 --concurrency 2
```

### Interactive Next.js Dashboard (`web/`)
```bash
pnpm --dir web install
pnpm --dir web dev
```
Then open `http://localhost:3000` to launch audits, stream live agent progress, inspect English per-persona cards and feedback logs, filter pain points, and compare Control (A) vs. Treatment (B) experiment specs.
