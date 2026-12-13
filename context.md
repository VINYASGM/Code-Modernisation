# Context & Workspace Environment

## Project Mission & Domain
- **Project**: Evidence-Driven Neuro-Symbolic Code Modernisation & Verification Control Plane
- **Strategic Convergence**: Concentric **C -> B -> A + D** (Deterministic Grounding + MCP -> Behavior-First Verification Diamond -> End-to-End Automation + Vertical COBOL & FORTRAN Cartridges).
- **Objective**: Transform legacy **COBOL** and **FORTRAN** codebases into modern, cloud-native, zero-lock-in **Java** or **Go** implementations while strictly preserving functionality, business logic, and system behavior—governed by sovereign/air-gapped security, ephemeral NHI sandboxing, pre-merge SAST/SCA/SBOM gates, clean-room IP hygiene, WCAG 2.2 AA / Section 508 accessibility, and 9-framework regulator-ready lineage (`COMP-3` clause -> OCI container hash).
- **Stakeholders, Personas & Journeys**: `8` stakeholder segments; `6` named personas (**Elena**, **Arthur**, **Priya**, **Dr. Marcus**, **Devon**, **Claire**); `8` journeys (`J1`–`J8`).
- **Evaluation Center of Gravity**: Functional equivalence (`30%`), Innovation & AI automation (`25%`), Technical soundness (`20%`), Scalability & reusability (`15%`), Traceability (`10%`).
- **Current Stage**: Phase 4 (Active on `feature/import-veriflow-workbench`) — Imported the ColdBoot/VeriFlow frontend into [`web/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/), wired `/api/*` via [`apiClient.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/apiClient.ts), imported the Node backend into [`server/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/server/), and ported Stage 1 core services (Build-Parity Gate, Dual-Oracle Diamond, `z3-solver` SMT, `rfc8785` + Ed25519 receipts, MCP policy gate, SQLite WAL store, Go `cobolrt`, and `LOANACC` corpus) into [`engine/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/engine/), [`runtime/go/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/runtime/go/), [`corpus/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/corpus/), and [`contracts/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/contracts/).

## Environment Specifications
- **Operating System**: Windows 11 (AMD64)
- **Shell**: PowerShell / cmd.exe
- **Project Root**: `c:\Users\Vinyas G M\OneDrive\Desktop\Code Modernisation`
- **Template Source**: `VINYASGM/antigravity-setup`
- **Antigravity Customization Root**: `.antigravity/` and `.agents/`
- **Node.js / npm**: v22.20.0 (`npm` available)
- **Python / uv**: 3.13.7 (`uv` available; `graphify` CLI module available)
- **Go / Docker / WSL**: `go` 1.25.5 native available; `docker` (Docker Desktop) & `wsl` available (`cobc`, `gfortran`, `java` target containers)
- **Git**: 2.52.0.windows.1

## Key Components & Subsystems

### 1. Project Governance Documents (Always Maintained)
- [`PRD.md`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/PRD.md) — Concentric C->B->A+D positioning, 5 tenets, 8 stakeholder segments, 6 personas, J1–J8, UX & WCAG 2.2 AA, 4 security commitments, 9-framework compliance matrix, 5 data classes, latency/fault-tolerance/scalability specs
- [`TRD.md`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/TRD.md) — AI Discipline Matrix, Semantic Constraints Matrix, Security/Regulatory/Accessibility specs, legal oracle channels, open stack decisions
- [`Architecture.md`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/Architecture.md) — Workspace guardrails + Concentric C->B->A+D Control Plane diagram & security/compliance/accessibility pillars
- [`ToDo.md`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/ToDo.md) — Concentric Stage 1–4 phased roadmap
- [`State.md`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/State.md) — Current execution phase and status
- [`context.md`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/context.md) — Active mission, environment, and subsystem index

### 2. Behavioral Skills Suite (9 Skills: 8 Core + 1 Remediation)
Located in [`.agents/skills/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.agents/skills/) and registered in [`.agents/skills.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.agents/skills.json):
- **Delivery Workflow Tier**: `to-prd`, `design-an-interface`, `tdd`, `git-guardrails`
- **Cognitive Discipline Tier**: `think-first`, `simplify`, `surgical-edits`, `goal-driven-dev`
- **Review Gate & Remediation Tier**: `coderabbit-remediate`

### 3. Antigravity Project Settings & Knowledge Mounting
- **Settings Files**: [`.antigravity/settings.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/settings.json) & [`.agents/settings.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.agents/settings.json) (`name: "code-modernisation"`).
- **PreInvocation Hook**: [`.antigravity/scripts/knowledge-injector.js`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/scripts/knowledge-injector.js).
- **Always-on Rules**: [`.agents/rules/knowledge-substrate.md`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.agents/rules/knowledge-substrate.md) and [`GEMINI.md`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/GEMINI.md).

### 4. CodeRabbit Integration & Review Gates
- [`.coderabbit.yaml`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.coderabbit.yaml), [`.github/workflows/coderabbit.yml`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.github/workflows/coderabbit.yml), [`.antigravity/scripts/open-pr-on-goal.js`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/scripts/open-pr-on-goal.js), [`.antigravity/scripts/parse-coderabbit-review.js`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/scripts/parse-coderabbit-review.js).

### 5. Memory Substrate & Lifecycle Safety Guardrails
- **Obsidian ADR Vault**: [`docs/adr/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/) (`ADR-0001` through `ADR-0013`).
- **Codebase Graph Topology**: [`.antigravity/graph.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/graph.json) & [`docs/architecture/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/architecture/).
- **CLI Bridge**: [`scripts/graphify-cli.js`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/scripts/graphify-cli.js) and [`package.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/package.json).
### 6. Stage 1 Implementation Modules (`feature/import-veriflow-workbench`)
- **Frontend SPA (`web/`)**: React 19 + Vite + Tailwind v4 workbench wired to `/api/*` via [`web/src/engine/apiClient.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/apiClient.ts) (with `AbortSignal` support), coordinated async loading & `MIN_RUN_INDICATOR_MS = 650` ms run indicator timing ([`runTiming.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/runTiming.ts), [`useRunController.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/useRunController.ts), [`workspaceActions.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/workspaceActions.ts)), [`ShadowSkeleton.tsx`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/components/ShadowSkeleton.tsx), and offline TSX Node test harness (`web/src/test/tsxLoader.ts`, `runTiming.test.ts`, `uiLoading.test.ts`).
- **Imported Node Backend (`server/`)**: Express TypeScript API & deterministic/native services in [`server/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/server/).
- **Python Control Plane (`engine/`)**: FastAPI, SQLite WAL `StateStore`, `Protocol` boundaries, `z3-solver` SMT, `rfc8785` + Ed25519 signing/verify, MCP policy gate, Typer CLI.
- **Go Fixed-Point Runtime (`runtime/go/`)**: Zero-`unsafe`/zero-float `cobolrt` + AST guard + `loanacc` reference slice.
- **Contracts & Corpus (`contracts/`, `corpus/`)**: Exported `openapi.json`, `verification-receipt.schema.json`, `pricing.json`, and `LOANACC.cbl`/`LOANREC.cpy`/`vectors.json`.
