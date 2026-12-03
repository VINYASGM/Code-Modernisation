# Context & Workspace Environment

## Project Mission & Domain
- **Project**: Evidence-Driven Neuro-Symbolic Code Modernisation & Verification Control Plane
- **Strategic Convergence**: Concentric **C -> B -> A + D** (Deterministic Grounding + MCP -> Behavior-First Verification Diamond -> End-to-End Automation + Vertical COBOL & FORTRAN Cartridges).
- **Objective**: Transform legacy **COBOL** and **FORTRAN** codebases into modern, cloud-native, zero-lock-in **Java** or **Go** implementations while strictly preserving functionality, business logic, and system behavior—governed by sovereign/air-gapped security, ephemeral NHI sandboxing, pre-merge SAST/SCA/SBOM gates, clean-room IP hygiene, WCAG 2.2 AA / Section 508 accessibility, and 9-framework regulator-ready lineage (`COMP-3` clause -> OCI container hash).
- **Stakeholders, Personas & Journeys**: `8` stakeholder segments; `6` named personas (**Elena**, **Arthur**, **Priya**, **Dr. Marcus**, **Devon**, **Claire**); `8` journeys (`J1`–`J8`).
- **Evaluation Center of Gravity**: Functional equivalence (`30%`), Innovation & AI automation (`25%`), Technical soundness (`20%`), Scalability & reusability (`15%`), Traceability (`10%`).
- **Current Stage**: Phase 3 — Tech stack and Stage 1 implementation pins locked in [`ADR-0012`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/0012-stage1-tech-stack-and-monorepo-topology.md) & [`ADR-0013`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/0013-stage1-implementation-pins-and-ci-matrix.md) (`COBOL -> Go 1.27`, Python 3.13/`uv` engine + SQLite WAL + `basedpyright`/`rfc8785`, hardened `--network=none` Trixie Docker sandboxes, `React 19 + Tailwind v4 + React Aria + Zustand v5 + CodeMirror 6`, `replay` + microdollar FinOps, CI matrix); ready for `feature/*` branch, `design-an-interface` contracts, and monorepo scaffolding.

## Environment Specifications
- **Operating System**: Windows 11 (AMD64)
- **Shell**: PowerShell / cmd.exe
- **Project Root**: `c:\Users\Vinyas G M\OneDrive\Desktop\Code Modernisation`
- **Template Source**: `VINYASGM/antigravity-setup`
- **Antigravity Customization Root**: `.antigravity/` and `.agents/`
- **Node.js / npm**: v22.20.0 (`npm` available)
- **Python / uv**: 3.13.7 (`uv` available; `graphify` CLI module available)
- **Go / Docker / WSL**: `go` native available; `docker` (Docker Desktop) & `wsl` available (`cobc`, `gfortran`, `java` run in pinned Docker images)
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
- **Hook Handlers**: `branch-guard.js`, `shell-sandbox.js`, `lint-enforcer.js`, `knowledge-injector.js`, `open-pr-on-goal.js`.
