# Architecture Overview

## Project: Evidence-Driven Neuro-Symbolic Code Modernisation & Verification Control Plane

### 1. Workspace Governance & Agentic Infrastructure
This workspace is governed by the Antigravity multi-layer setup defined in [`docs/adr/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/README.md):

1. **Lifecycle Hooks Layer** ([`.antigravity/hooks.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/hooks.json), [`.agents/hooks.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.agents/hooks.json))
2. **Knowledge & Memory Substrate** ([`.antigravity/graph.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/graph.json), [`docs/adr/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/), [`docs/architecture/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/architecture/))
3. **Behavioral Skills Layer** ([`.agents/skills/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.agents/skills/))
4. **CodeRabbit Review & Remediation Loop** ([`.coderabbit.yaml`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.coderabbit.yaml), [`.github/workflows/coderabbit.yml`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.github/workflows/coderabbit.yml))

---

### 2. Target System Architecture: Concentric C -> B -> A + D Control Plane

> [!NOTE]
> Stage 1 implementation is active on branch `feature/import-veriflow-workbench` with [`web/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/), [`server/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/server/) (imported Node prototype backend), [`engine/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/engine/), [`runtime/go/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/runtime/go/), [`corpus/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/corpus/), and [`contracts/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/contracts/). This architecture reflects [`ADR-0007`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/0007-domain-specialized-staged-modernization.md) through [`ADR-0013`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/0013-stage1-implementation-pins-and-ci-matrix.md), built concentrically from **Deterministic Grounding + MCP (C)** and **Behavior-First Verification Diamond (B)** outward to **End-to-End Automation (A)** and **Dual Vertical Cartridges (D)**.

```mermaid
flowchart TB
    subgraph Surfaces["Dual-Surface Experience Layer (WCAG 2.2 AA / Section 508 + Canonical Sync)"]
        Web["Zero-Install Web Control Plane: C4 Canvas + ARIA Tree/Table, Tri-Pane, SME Micro-Queue, Audit Portal"]
        IDE["IDE Extensions (VS Code, IntelliJ) & Headless CLI / Git PR Bot (Verification Receipt + Badges)"]
    end

    subgraph SecurityPlane["Sovereign / Air-Gap Boundary + Ephemeral Sandboxing"]
        direction TB
        subgraph Inputs["5 Governed Information Classes & Clean-Room Hygiene"]
            Code["1. Customer Static Code + Compiler Flags (Proprietary Macro Quarantine)"]
            ParityGate["Build-Parity Blocker + Isolated Parse Quarantine + Drift Scanner"]
            Telem["2. Dynamic Telemetry (12-13+ mo SMF 4/5/14/30/72/110, Control-M)"]
            DomainMeta["3. Domain Metadata (Glossary, agents.md, Staleness Flags)"]
            Fixtures["4. Equivalence Data -> PII/PCI Masking & Synthetic Generator"]
        end

        subgraph Cartridges["Direction D: Dual Language & Runtime Cartridges (Zero LLM)"]
            CBL["COBOL/Mainframe Cartridge (PIC/COMP-3/Overpunch, EBCDIC CP1140, REDEFINES, CICS/VSAM/DB2/JCL)"]
            FTN["Computational FORTRAN Cartridge (COMMON/EQUIVALENCE, Column-Major, FMA/Complex, BLAS/LAPACK)"]
        end

        subgraph LayerC["Direction C: Deterministic Grounding & MCP Core"]
            DGraph["Deterministic Knowledge Model (AST/CFG/DFG/PDG/CPG + MCP Query Tools)"]
            Fitness{{"Workload Fitness Gate & Blast-Radius Coupling Meter"}}
        end

        subgraph LayerB["Direction B: Verification-First Diamond & Coexistence Plane"]
            Oracle["Legal Oracle Channels (GFortran / GnuCOBOL / LPAR / ZD&T / Wazi / Capture-Replay)"]
            Diamond["Diamond Verifier: Oracle Diff + Spec Codecs + CPG + Z3 SMT (SyLares-Aware) + Clustered Hex/ULP Inspector"]
            Governance["5. Canonical Provenance (5-7+ yr) + Variance Ledger + Dual-Sign SoD + 9-Framework Compliance Packs"]
        end

        subgraph LayerA["Direction A: FinOps-Governed Synthesis, Sandboxed Build & Ship"]
            Agents["Ephemeral NHI Agents (Tiered/Cached or Air-Gapped): Parity Synth -> Futile-Cycle Repair -> Idiomatic Refactor"]
            Ship["Network-Isolated Sandbox Build: Zero-Lock-In Java/Go + SAST/SCA/SBOM/Container Scan -> OCI Digest"]
        end
    end

    Web <-->|Pre-Indexed Sync| LayerC
    Web <-->|Audit & Variance Sync| LayerB
    IDE <-->|Receipt & PR Sync| LayerB

    Code --> ParityGate
    ParityGate -->|Clean-Room Units| CBL
    ParityGate -->|Clean-Room Units| FTN
    CBL --> DGraph
    FTN --> DGraph
    Telem --> DGraph
    DomainMeta --> DGraph
    DGraph --> Fitness
    Fixtures --> Oracle
    CBL --> Oracle
    FTN --> Oracle

    Fitness --> Agents
    DGraph -->|MCP Iterative Lookup| Agents
    Agents --> Diamond
    Oracle --> Diamond
    DGraph --> Diamond
    Diamond -->|Clustered Break| Agents
    Diamond -.->|Divergence| Governance
    Diamond -->|Parity + SMF SLA Locked| Agents
    Agents -->|Idiomatic Wave PR| Governance
    Governance -->|Dual SoD Approved| Ship
```

#### Security, Accessibility & Compliance Architecture Pillars
1. **Sovereign / Air-Gapped Deployment & Zero-Retention Policy**: Runs fully offline in air-gapped/GovCloud/private-VPC environments; cloud LLM usage strictly enforces contractual zero-data-retention and zero-training terms.
2. **Ephemeral Least-Privilege Agent Sandboxes**: Compilation and verification run in network-isolated sandboxes with short-lived NHI tokens; agents have zero standing write access to prod repos, DBs, or secrets.
3. **Pre-Merge Supply-Chain & Clean-Room IP Gates**: Deterministic SAST, SCA, SBOM, and container scanning block unverified code; proprietary vendor macros are quarantined cleanly; substantial human creative review is logged for IP ownership.
4. **9-Framework Regulatory Evidence Engine**: Generates automated compliance artifacts for EU DORA, EU AI Act, UK FCA/PRA (IBS/ITOL), SOX ITGC, PCI-DSS v4.0, FedRAMP 20x (46 KSIs + 3-day Class C revalidation), India RBI/IRDAI/DPDP/CERT-In, NASA-STD-7009/DO-178C (with candid non-DO-330 neural disclaimer), and ISO/IEC 42001/NIST AI RMF.
5. **WCAG 2.2 AA & Section 508 Parity**: Synchronized keyboard-navigable Dependency Structure Tree/Table, non-color-only shapes/icons+labels, and non-disruptive ARIA live regions.

---

### 3. Locked Stage 1 Tech Stack & Monorepo Topology (`ADR-0012`)

| Layer / Directory | Chosen Stack | Key Invariants |
| :--- | :--- | :--- |
| **`engine/`** (Python 3.13 + `uv`) | `FastAPI` (API + SSE), `Typer`/`Rich` (in-process CLI), `SQLite` (WAL), `tree-sitter-cobol`, `z3-solver`, `cryptography`, official `mcp` SDK | Single-source `cobc -E` preprocessing + span map; fail-closed Build-Parity Blocker; seeded bounded Z3 (`PROVED`/`COUNTEREXAMPLE`/`UNKNOWN`); format-preserving PII masker; thin sovereign LLM adapter + local FinOps circuit breakers |
| **`runtime/go/`** (Go 1.22+) | `cockroachdb/apd/v3` + zero-`unsafe` `cobolrt` | 34+ digit intermediate `apd.Context`; `RoundDown` / `RoundHalfUp`; explicit receiver `PIC` bounds (`ON SIZE ERROR` vs modulo truncation); ASCII & EBCDIC `CP1140`/`CP037`; `[]byte`-backed `REDEFINES` views |
| **`docker/`** (3 Offline Images) | `gnucobol-oracle` (`GnuCOBOL 3.2`), `go-sandbox` (`Go 1.22+` + pinned `GOMODCACHE`), `security-gate` (`go vet`, `gosec`, `govulncheck`, `syft`, `trivy`) | `--network=none`, `--read-only`, `--cap-drop=ALL`, `no-new-privileges`, `GOPROXY=off`, `GOSUMDB=off`, `CGO_ENABLED=0`, batched runs, pinned `TZ=UTC`/`LC_ALL=C`/`COB_CURRENT_DATE`, pluggable OCI runtime (`runc` -> `runsc`) |
| **`web/`** (Node 22 + `npm`) | React 19 + TypeScript + Vite SPA (served statically by FastAPI), Tailwind CSS v4, `lucide-react`, `ShadowSkeleton` (11 Neo-Brutalist reduced-motion loading variants), `runTiming.ts` + `useRunController.ts` + `workspaceActions.ts` (`MIN_RUN_INDICATOR_MS = 650` ms + `AbortSignal` cancellation); target upgrade: `React Aria Components`, `TanStack Table`, `@xyflow/react` + `elkjs`, `CodeMirror 6` | Offline CSP + zero-external-dep TSX Node test harness (`tsxLoader.ts`, `verification.test.ts`, `runTiming.test.ts`, `uiLoading.test.ts`); single `useSyncExternalStore` run coordinator prevents split-brain state mutations; WCAG 2.2 AA `role="status"` / `aria-live="polite"` / `aria-busy="true"` semantics across all async views |
| **`contracts/` & `corpus/`** | Pydantic v2 -> `openapi.json` -> `openapi-typescript` + `openapi-fetch`; RFC 8785 JCS + DSSE Ed25519 `in-toto` receipts; local FinOps pricing JSON | Zero duplicated TS/Python schemas; `prev_receipt_sha256` chain; private keys outside git; standalone `verify-receipt` CLI |
