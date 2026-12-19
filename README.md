# FrictionLens

**AI Multi-Agent UX Auditing & A/B Experimentation Studio**

> **Demo Video:** [Watch the 4-Minute Solution Demo](https://youtu.be/YOUR_DEMO_VIDEO_ID) *(replace with your hosted demo video URL)*

---

## Problem Statement

Traditional web analytics show **where** visitors drop off—funnel exits, bounce rates, and abandoned flows—but rarely explain **why** real customers get confused or blocked. Meanwhile, recruiting diverse human testers and running manual usability studies takes weeks, delaying product iteration and forcing teams to prioritize A/B test roadmaps on intuition rather than observed user evidence.

**FrictionLens** automates qualitative UX discovery from end to end. Given any live website URL, it creates realistic customer profiles, dispatches each virtual visitor into an isolated cloud browser session, logs step-by-step friction in plain English (even for non-English websites), and synthesizes prioritized, falsifiable A/B experiment specs.

---

## Solution Overview & Workflow

1. **Share Your Site** — Enter a target URL, select customer profile count (`2–8`) and parallel testing speed (`1–4` concurrent sessions), and optionally add conversion/business context.
2. **Stage 1 · Build Visitor Profiles (`persona-generator`)** — Optionally inspects a read-only snapshot of the live landing page and designs diverse customer personas with distinct goals, technical comfort levels, device contexts, and potential barriers (`/personas/personas.{json,md}`).
3. **Stage 2 · Test Real Journeys (`persona-*` SubAgents)** — Launches isolated **Azure Playwright Workspaces** browser sessions bounded by `asyncio.Semaphore` concurrency. Each persona browses the live site in character and records wins, blockers, and evidence in `/feedback/<persona_id>.md`.
4. **Stage 3 · Synthesize Insights & A/B Experiments (`ab-report-analyst`)** — Consolidates all persona logs into an overall UX score, cross-persona key learnings, severity-ranked pain points, and prioritized A/B hypotheses (**Control Variant A vs. Treatment Variant B**, primary & guardrail metrics) in `/reports/consolidated_ab_report.{json,md}`.

---

## Technology Stack

- **Multi-Agent Orchestration:** [LangChain DeepAgents](https://github.com/langchain-ai/deepagents) (`create_deep_agent`, `SubAgent`, `FilesystemBackend`, `FilesystemPermission`)
- **LLM Hosting & Auth:** Azure AI Foundry (`langchain-azure-ai`, Microsoft Entra ID via `DefaultAzureCredential` / `az login`)
- **Cloud Browser Automation:** Azure Playwright Workspaces Remote MCP (`langchain[mcp]` `MCPAdapter`, authenticated via `x-api-key`)
- **Structured Contracts:** Pydantic v2 (`response_format`)
- **Interactive Dashboard:** Next.js App Router, React 19, TypeScript, Tailwind CSS v4 (`web/`) with real-time Server-Sent Events (SSE) progress streaming

---

## Repository Structure

```text
.
├── .github/workflows/ci.yml                # GitHub Actions CI (pytest, tsc, eslint, next build)
├── .env.example                            # Required Azure AI Foundry & Playwright MCP variables
├── pyproject.toml                          # Python package metadata & pytest config
├── uv.lock                                 # Locked Python dependencies
├── src/ab_test_agents/
│   ├── cli.py                              # CLI entrypoint (`ab-test-agents`)
│   ├── core/
│   │   ├── config.py                       # Environment settings & Azure AI Foundry chat model factory
│   │   ├── models.py                       # Pydantic v2 domain schemas (PersonaSuite, PainPoint, ConsolidatedABReport)
│   │   └── permissions.py                  # Virtual FilesystemBackend & least-privilege agent permission rules
│   ├── integrations/
│   │   └── playwright_mcp.py               # Azure Playwright Workspaces MCP client, tool filtering & retries
│   ├── agents/
│   │   ├── persona_generator.py            # Stage 1: Customer profile generator agent
│   │   ├── persona_browser.py              # Stage 2: Per-persona cloud browser subagent builder & runner
│   │   └── report_analyst.py               # Stage 3: Consolidated UX & A/B test strategist agent
│   └── pipeline/
│       └── orchestrator.py                 # End-to-end 3-stage async pipeline coordinator
├── tests/unit/
│   ├── test_models.py                      # Schema serialization round-trip tests
│   ├── test_permissions.py                 # Virtual filesystem isolation & least-privilege rule tests
│   └── test_config_and_mcp.py              # Settings resolution, MCP filtering & retry handling tests
└── web/                                    # Next.js 16 interactive UX audit studio
    ├── package.json
    └── src/
        ├── app/                            # App Router pages & REST/SSE API routes (`/api/runs`)
        ├── components/
        │   ├── audit/                      # `DashboardShell`, `NewAuditDialog`
        │   ├── results/                    # `AbTestTableAndModal`, `PersonaExplorer`, `PainPointsExplorer`, `RawArtifactsView`
        │   └── ui/                         # `ThemeToggle`
        └── lib/                            # Pipeline process runner, artifact loader & shared TypeScript types
```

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
        Orch["Pipeline Orchestrator (pipeline/orchestrator.py)"]
        Foundry["Azure AI Foundry (core/config.py · Entra ID)"]
        PWMCP["Azure Playwright Workspaces MCP (integrations/playwright_mcp.py)"]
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
    participant Orch as Pipeline Orchestrator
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

1. **Python 3.11–3.13** managed via [`uv`](https://docs.astral.sh/uv/)
2. **Node.js (v20+)** and **`pnpm`** for the Next.js dashboard (`web/`)
3. **Azure CLI** signed in (`az login`) with `Azure AI User` / `Foundry User` access on your Azure AI Foundry project
4. **Azure Playwright Workspaces** endpoint URL (or region + workspace ID) and `PLAYWRIGHT_SERVICE_ACCESS_TOKEN`

---

## Setup & Configuration

```bash
# 1. Install Python dependencies
uv sync

# 2. Configure environment variables
cp .env.example .env
# Edit .env with your AZURE_AI_PROJECT_ENDPOINT, AZURE_AI_MODEL_DEPLOYMENT_NAME,
# AZURE_PLAYWRIGHT_WORKSPACE_MCP_URL, and PLAYWRIGHT_SERVICE_ACCESS_TOKEN

# 3. Authenticate with Azure Entra ID
az login

# 4. Install frontend dependencies
pnpm --dir web install
```

---

## Usage

### Interactive Dashboard (`web/`)
```bash
pnpm --dir web dev
```
Open `http://localhost:3000` to launch audits, monitor live persona generation and cloud browsing progress, inspect editorial persona profiles and English journey logs, filter pain points, and review Control (A) vs. Treatment (B) experiment specs.

### CLI
```bash
uv run ab-test-agents --url https://example.com --personas 4 --concurrency 2
```

Optional flags:
- `--context "..."` — Add product or conversion focus areas (e.g., onboarding, pricing, checkout)
- `--no-prescan` — Skip the Stage 1 landing page snapshot before generating personas
- `--run-id <id>` — Custom output folder name under `AB_RUNS_ROOT` (`./runs` by default)

---

## Testing & Verification

```bash
# Python unit tests
uv run pytest -v

# Frontend TypeScript check, ESLint & production build
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
pnpm --dir web build
```
