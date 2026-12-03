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

### Phase 3: Contract-First Design & Task Breakdown (In Progress — Current Step)
- [ ] Switch to `feature/stage1-cobol-go-slice`, scaffold monorepo directories, and define strict Stage 1 interface contracts (`design-an-interface`: `SourceFrontend`, `TargetBackend`, `SandboxDriver`, `StateStore`, `contracts/` schemas) following Concentric Sequencing (`C -> B -> A + D`):
  - **Layer C (Grounding & MCP)**: 5 Governed Information Classes, Isolated Parse Quarantine, Deterministic Knowledge Model (`AST`, `CFG`, `DFG`/`PDG`, `CPG`, compiler flags, SMF telemetry), MCP Query Tools, `WorkloadFitnessVerdict`
  - **Layer B (Verification & Governance)**: Legal Oracle & Golden Capture Adapter, PII/PCI Masker, `VerificationReceipt`, `ClusteredEquivalenceDiff` (hex/ULP), Z3 SMT proof artifact, `VarianceLedger`, `SoDGateLedger`, 9-Framework Compliance Pack schema
  - **Layer A + D (Automation & Cartridges)**: Ephemeral Sandbox Runner (NHI scoped), `FinOpsBudget`, SAST/SCA/SBOM Gate, Dual Cartridge Interface (`cartridges/cobol`, `cartridges/fortran`), Canonical Web/IDE Sync API
- [ ] Formalize Phase 4 vertical-slice tasks into `prd.json` via `to-prd` on a `feature/*` branch

### Phase 4: Concentric Stage 1 PoC (C -> B -> A + D, 1K–50K LOC, J1 & J3)
- [ ] Build **Layer C Core**: Deterministic Knowledge Store, Build-Parity Blocker + Isolated Parse Quarantine, Clean-Room Macro Quarantine, Workload Fitness Gate, MCP Query Server
- [ ] Build **Layer B Core**: Legal Oracle (`GFortran` / `GnuCOBOL 3.2` + offline golden replay), PII/PCI Masker, Diamond Verifier (oracle diff + CPG filter + Z3 SMT on arithmetic kernel + clustered hex/ULP diff), Variance Ledger, Dual-Sign SoD Gates, Clause-to-OCI-Hash Provenance
- [ ] Build **Layer A + D PoC Slice**: Primary Cartridge + Wave-Scoped Parity Synthesis in Ephemeral Sandbox -> Futile-Cycle-Protected Repair -> Idiomatic Refactoring under Test Lock -> Pre-Merge SAST/SCA/SBOM + OCI build
- [ ] Build **WCAG 2.2 AA PoC UI & J1 Sandbox**: Non-dismissible Verification Receipt, Tri-Pane Viewer, Semantic Hazard Badges (icon+shape+text), Keyboard-Accessible Dependency Structure Table + ARIA live regions

### Phase 5: Stage 2–3 Pilot & Mid-Market Expansion (100K–5M LOC, J2, J4–J8)
- [ ] Complete Web Control Plane (`<=100–200ms` nav, C4 Canvas `<=15` nodes/zoom + Coupling Meter, Faceted Hybrid Search, Legacy Drift Banner, Variance Drawer) + IDE Extensions (VS Code/IntelliJ) & Git PR Bot
- [ ] Complete both cartridges (`COBOL/Mainframe` + `Computational FORTRAN`) and zero-lock-in targets (`Java 17+/21` `BigDecimal`; `Go 1.22+` `shopspring/decimal`/`cockroachdb/apd` + `gonum`)
- [ ] Implement Strangler Coexistence Mode (CDC/VSAM anti-corruption adapters + Dual-Run Shadow Comparator) and 12–13+ mo SMF telemetry ingestion

### Phase 6: Stage 4 Tier-1 Enterprise & Full Regulatory Readiness (10M–100M+ LOC)
- [ ] Integrate enterprise legal oracle channels (customer LPAR, IBM ZD&T/zPDT, IBM Wazi), Sovereign/Air-Gapped self-hosted models, SSO/MFA + NHI governance, ALM/ReqIF/TDM/Mainframe connectors, and tenant-isolated Skills learning loop
- [ ] Deliver full 9-framework automated evidence exports (DORA Register of Information, EU AI Act inventory, FCA IBS/ITOL, SOX ITGC, PCI-DSS v4.0, FedRAMP 20x 46 KSIs + 3d Class C revalidation, RBI dual sign-off / CERT-In 180d, DO-178C non-DO-330 neural disclosure, ISO 42001/NIST AI RMF)
- [ ] Run CodeRabbit review & remediation pass (`coderabbit-remediate`) and refresh Graphify topology
