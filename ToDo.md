# ToDo & Roadmap

## Project: Evidence-Driven Neuro-Symbolic Code Modernisation & Verification Control Plane

### Phase 1: Workspace Bootstrap (Completed)
- [x] Clone/apply Antigravity workspace scaffolding from `VINYASGM/antigravity-setup`
- [x] Update workspace identifiers (`package.json`, `.antigravity/settings.json`, `.agents/settings.json`) to `code-modernisation`
- [x] Initialize project governance documents (`PRD.md`, `TRD.md`, `Architecture.md`, `ToDo.md`, `State.md`, `context.md`)
- [x] Verify lifecycle hook test suite (`npm test`: 52 / 52 passing)
- [x] Regenerate `.antigravity/graph.json` and `docs/architecture/` for this workspace
- [x] Initialize Git repository on `main` with baseline commit (`d0900fb`)

### Phase 2: Product, Discovery & Regulatory Alignment (Completed)
- [x] Capture 6 capability pillars, evaluation weights (`30/25/20/15/10`), 4 reality checks, and 5 foundational tenets
- [x] Capture 8 stakeholder segments, 6 named personas (Elena, Arthur, Priya, Dr. Marcus, Devon, Claire), and 8 end-to-end journeys (`J1`–`J8`)
- [x] Capture UX structure, 6 UI trust components, AI Discipline Matrix, and 14-domain capability map
- [x] Capture Semantic Constraints Matrix, Legal Oracle Channels, 5 Governed Data Classes, 4 Latency Tiers, 4 Fault-Tolerance rules, and 4 Scalability Stages
- [x] Capture 4 Security & IP Sovereignty commitments, 9-Framework 2026 Regulatory Matrix, WCAG 2.2 AA / Section 508 parity, and Concentric Strategic Convergence (`C -> B -> A + D`)
- [x] Record `ADR-0007` through `ADR-0011`
- [x] Confirm Stage 1 PoC tech stack & monorepo decisions with user (COBOL -> Go, Python 3.13 `uv` + SQLite WAL, `cobc -E` + `tree-sitter-cobol`, hardened `--network=none` Docker sandboxes, `cockroachdb/apd/v3` + `cobolrt`, `z3-solver` + offline `gosec`/`govulncheck`/`syft`/`trivy`, React Aria + Vite + CodeMirror 6 + `@xyflow/react`, RFC 8785 JCS + DSSE Ed25519 receipts)
- [x] Record chosen runtime & stack decision in `ADR-0012`
- [x] Pin concrete Stage 1 implementation details (Trixie/Go 1.27 Docker bases, `subprocess` driver, SQLite factory + `basedpyright`/`ruff`/`hypothesis`/`rfc8785`, prefetched `tree-sitter-language-pack` `cobol`, Go AST `unsafe`/float guard, React 19/Tailwind v4/Zustand v5/`@fontsource-variable`, deterministic `replay`/microdollar FinOps, CI matrix & drift gates) in `ADR-0013`

### Phase 3: Contract-First Design & Task Breakdown (Completed for Stage 1 Slice)
- [x] Switch to `feature/import-veriflow-workbench`, scaffold monorepo directories (`web/`, `server/`, `engine/`, `runtime/go/`, `corpus/`, `contracts/`), and define strict Stage 1 interface contracts (`SourceFrontend`, `TargetBackend`, `SandboxDriver`, `StateStore`, `contracts/openapi.json`, `contracts/verification-receipt.schema.json`, `contracts/pricing.json`)
- [ ] Formalize remaining Phase 4 container/CST/WCAG tasks into `prd.json` via `to-prd` on `feature/*`

### Phase 4: Concentric Stage 1 PoC (C -> B -> A + D, 1K–50K LOC, J1 & J3) — In Progress
- [x] Import VeriFlow/ColdBoot workbench frontend into `web/`, wire `/api/*` endpoints, and preserve imported Node backend in `server/`
- [x] Implement production UI loading states across all async workspace views (`HeaderBar`, `StageRail`, `UploadBuildGate`, `ModernizationWorkspace`, `VerificationDock`, `RepairPanel`, `VerificationReceipt`, `McpDrawer`), Neo-Brutalist `ShadowSkeleton` (11 variants, reduced-motion compliant), minimum visible running duration (`MIN_RUN_INDICATOR_MS = 650` ms via `runTiming.ts` / `useRunController.ts` / `workspaceActions.ts` + `AbortSignal` cancellation), and offline TSX Node test harness (`tsxLoader.ts`, `runTiming.test.ts`, `uiLoading.test.ts`)
- [x] Port Stage 1 `LOANACC` slice into `corpus/loanacc/`, zero-`unsafe`/zero-float `cobolrt` + AST guard into `runtime/go/`, and core backend services (Build-Parity Gate, Dual-Oracle Diamond, `z3-solver` SMT, `rfc8785` + Ed25519 signing/verify, MCP policy gate, SQLite WAL store, FastAPI/Typer) into `engine/`
- [ ] Complete **Layer C Core**: `tree-sitter-cobol` CST parser, `cobc -E` span map, Clean-Room Macro Quarantine, Workload Fitness Gate, stdio `mcp` SDK transport
- [ ] Complete **Layer B Core**: Hardened `--network=none` `gnucobol-oracle` / `go-sandbox` Docker containers, PII/PCI Masker, Variance Ledger, Dual-Sign SoD Gates
- [ ] Complete **Layer A + D PoC Slice**: `cockroachdb/apd/v3` offline cache, pre-merge `security-gate` (`gosec`/`govulncheck`/`syft`/`trivy`)
- [ ] Upgrade **WCAG 2.2 AA PoC UI**: Migrate to React Aria Components, CodeMirror 6, `@xyflow/react`, TanStack Table, self-hosted fonts, and Playwright + `@axe-core/playwright` gates

### Phase 5: Stage 2–3 Pilot & Mid-Market Expansion (100K–5M LOC, J2, J4–J8)
- [ ] Complete Web Control Plane (`<=100–200ms` nav, C4 Canvas `<=15` nodes/zoom + Coupling Meter, Faceted Hybrid Search, Legacy Drift Banner, Variance Drawer) + IDE Extensions (VS Code/IntelliJ) & Git PR Bot
- [ ] Complete both cartridges (`COBOL/Mainframe` + `Computational FORTRAN`) and zero-lock-in targets (`Java 17+/21` `BigDecimal`; `Go 1.22+` `shopspring/decimal`/`cockroachdb/apd` + `gonum`)
- [ ] Implement Strangler Coexistence Mode (CDC/VSAM anti-corruption adapters + Dual-Run Shadow Comparator) and 12–13+ mo SMF telemetry ingestion

### Phase 6: Stage 4 Tier-1 Enterprise & Full Regulatory Readiness (10M–100M+ LOC)
- [ ] Integrate enterprise legal oracle channels (customer LPAR, IBM ZD&T/zPDT, IBM Wazi), Sovereign/Air-Gapped self-hosted models, SSO/MFA + NHI governance, ALM/ReqIF/TDM/Mainframe connectors, and tenant-isolated Skills learning loop
- [ ] Deliver full 9-framework automated evidence exports (DORA Register of Information, EU AI Act inventory, FCA IBS/ITOL, SOX ITGC, PCI-DSS v4.0, FedRAMP 20x 46 KSIs + 3d Class C revalidation, RBI dual sign-off / CERT-In 180d, DO-178C non-DO-330 neural disclosure, ISO 42001/NIST AI RMF)
- [ ] Run CodeRabbit review & remediation pass (`coderabbit-remediate`) and refresh Graphify topology
