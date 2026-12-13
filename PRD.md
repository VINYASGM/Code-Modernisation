# Product Requirements Document (PRD)

## Project: Evidence-Driven Neuro-Symbolic Code Modernisation & Verification Control Plane

### 1. Core Product Opportunity & Concentric Strategic Positioning
Code syntax translation alone is rapidly commoditizing across frontier models and hyperscaler tiers. The durable, differentiated product is an **Evidence-Driven, Neuro-Symbolic Modernization and Verification Control Plane** that transforms legacy **COBOL** and **FORTRAN** codebases into modern, cloud-native **Java** or **Go** implementations while strictly preserving functionality, business logic, and system behavior.

#### Concentric Strategic Convergence (`C -> B -> A + D`)
Five distinct strategic product directions span the solution space:
* **Direction A — Autonomous Modernization Factory**: End-to-end deterministic analysis -> agentic conversion -> equivalence -> container deploy.
* **Direction B — Behavior-First Verification & Coexistence Control Plane**: Proves observed behavior and operates strangler bridges before cutover.
* **Direction C — Deterministic Grounding & AI-Operability Layer (MCP Core)**: Multi-dialect AST/CFG/DFG + build-flag + telemetry graph exposed via MCP + verification gates for coding agents and CI/CD.
* **Direction D — Verticalized Dual-Track Specialist**: Domain-specialized `Financial COBOL` and `Computational FORTRAN` tracks atop one assurance core.
* **Direction E — Tech-Enabled "Verified Outcome" Partner**: Forward-deployed services squads delivering fixed-price tranches (mutually exclusive with a pure GSI wholesale licensing channel).

**Chosen Product Strategy**: Build concentrically foundation-first on **Deterministic Grounding + MCP (Direction C)** and the **Independent Verification Diamond (Direction B)**—creating the high-trust bedrock from which the **End-to-End Automated Pipeline (Direction A)** operates reliably for bounded workloads and PoC demonstrations, with **Vertical Cartridges (Direction D)** layered incrementally.

---

### 2. Five Foundational Product Tenets
1. **Deterministic Grounding Before Generative Action**: Every AI workflow operates atop a deterministic, queryable knowledge model built from compiler-aware parsing (**AST, CFG, DFG / Program Dependence Graph [PDG]**), **build metadata** (compiler flags, copybook/module search paths, SYSLIB/Makefiles), and **runtime telemetry** (SMF / scheduler / profiler traces).
2. **Verification-First "Diamond" Execution**: Equivalence is measured continuously against observed legacy behavior via legal execution oracles, golden-master I/O captures, spec-driven binary/EBCDIC/packed-decimal/IEEE-754 codecs, structural **Code Property Graph (CPG)** filters, and—where tractable—**SMT formal equivalence proofs (Z3)** (honoring SyLares's caveat that SMT proves extracted-model equivalence, not extraction fidelity).
3. **Two-Phase Separation of Parity from Evolution**: Strict separation between **Behavioral Equivalence** (exact legacy compliance including documented Hyrum's Law quirks), **Idiomatic Refactoring** (zero-lock-in Java or Go under continuous test lock), and **Intentional Business-Logic Evolution** (approved inside an auditable **Variance Ledger**).
4. **Dual-Domain Specialization Under a Shared Assurance Core**: Shared verification, traceability, governance, and CI/CD **Assurance Control Plane** paired with **COBOL/Mainframe** and **Computational FORTRAN** cartridges behind an upfront **Workload Fitness Gate**.
5. **Human-Verification Leverage and Regulator-Ready Lineage**: Every artifact—from a single `COMP-3` rounding clause to a containerized deployment hash—carries immutable bidirectional provenance engineered to compress retiring SME minutes, prevent developer review fatigue, and emit audit-ready evidence packages.

---

### 3. Stakeholder Ecosystem & Core User Personas

#### 3.1 Stakeholder Segment Matrix (8 Segments)
| Stakeholder Segment | Primary Role & Mandate | Core Motivations & Jobs-to-be-Done | Key Fears, Anxieties & Friction | Product Design Imperative |
| :--- | :--- | :--- | :--- | :--- |
| **Enterprise & Modernization Architects** | Technical champion; defines strangler boundaries, waves, and blueprints | Map hidden dependencies; decompose monoliths safely; quantify risk & TCO | Irreversible boundary mistakes; hidden coupling; vendor/runtime lock-in | **Workload Fitness Gate**, C4 blast-radius selector, coupling friction meter, zero runtime lock-in |
| **Retiring COBOL / FORTRAN SMEs & Mainframe Ops** | Critical domain oracle & intermittent reviewer | Pass institutional knowledge safely without reading Java/Go; protect 24/7 ops | Role obsolescence; 2 AM rewrite blame; correcting hallucinated AI docs | **Zero-Jargon Micro-Validation Queue** & **SME View** backed by AST citations |
| **Modern Java / Go Platform Engineers** | Primary Day-2 owner | Inherit idiomatic, modular, SAST-clean Java/Go with zero runtime tax | "JOBOL" / "Fortran-in-Go"; giant AI PR fatigue; silent decimal/EBCDIC/FP bugs | IDE Extensions + Git PR Bot, small wave-scoped PRs, Verification Receipt first |
| **Scientific / Quantitative Domain Leads (FORTRAN)** | Domain validator in actuarial, energy, defense, finance, engineering | Prove ULP/error-ceiling equivalence; preserve certifications | Silent numerical drift; career risk; throughput regression | ULP/error-ceiling oracle contracts, DO-330 candid disclosure, C++/Kokkos routing when HPC-bound |
| **QA, Test Data & Verification Engineers** | Owns equivalence proof, masked data, regression, batch-window SLAs | Build repeatable differential harnesses on masked data; field-level reconciliation | Circular AI unit tests; scarce LPAR/MIPS windows; PII exposure; batch SLA misses | **Diamond non-circular verification**, **PII masking**, clustered hex/ULP diff inspector, offline replay |
| **Compliance, Risk, Legal & Internal Auditors** | Veto gatekeeper; enforces DORA, EU AI Act, SOX ITGC, PCI-DSS v4.0, FedRAMP 20x, RBI, DO-178C | Non-repudiable lineage; Segregation of Duties; IP clean-room hygiene | Unexplainable AI code; personal manager fines (DORA); third-party IP liability | Bidirectional lineage (`COMP-3` -> OCI hash), **SoD** gates, clean-room IP quarantine, 9-framework evidence packs |
| **CIO / CTO / CFO & Business Line Owners** | Economic buyer & executive sponsor | Reduce MIPS/O&M drag; unlock agility; predictable budgets | Stalled multi-year rewrites (74%); cloud cost overruns (1.5x); outages | Incremental strangler waves, Workload Fitness Gate, TCO & AI FinOps governor |
| **Global System Integrators (GSIs)** | Channel partner and co-delivery competitor | Win bids; protect margins; bound fixed-bid estimation risk | T&M erosion; uncapped liability on opaque estates | Upfront complexity & unknown-risk bounds; non-competing software-first licensing |

#### 3.2 Core User Personas
* **Elena** (Enterprise Modernization Architect) · **Arthur** (Principal COBOL/Mainframe SME) · **Priya** (Staff Cloud-Native Java/Go Engineer) · **Dr. Marcus** (Lead Quantitative/FORTRAN Engineer) · **Devon** (QA & Release Verification Lead) · **Claire** (IT Risk, Compliance & Audit Director).

---

### 4. Eight End-to-End User Journeys (J1–J8)
* **J1 (Onboarding & Proof of Trust)**: Representative COBOL + FORTRAN sandbox, C4 map, `-2.5` midpoint rounding failure demo caught by legacy oracle then passing 100%, private VPC 50K-LOC pilot.
* **J2 (Returning Portfolio Control)**: Pre-indexed `<1s` Wave Control Plane across 14 concurrent slices, shadow dual-run, SME queue, and Legacy Drift Alerts.
* **J3 (Primary End-to-End Migration)**: Ingestion Green Light -> 28 pinned rules & 14 glossary terms -> Golden Master Oracle -> Parity + Refactor under test lock -> Evidence-first PR (`1,420/1,420`, SAST clean) -> OCI build, SBOM, staging smoke/perf, Traceability Dossier.
* **J4 (Shared-Data Strangler Coexistence)**: 6-program slice inside 45-program CICS/JCL/VSAM/DB2 chain with EBCDIC/`COMP-3` codecs, CDC/VSAM adapter, and 90-day Dual-Run Shadow Comparator.
* **J5 (Clustered Equivalence Break & Bounded Escalation)**: `312` divergent rows cluster to `line 842 ARITH(COMPAT)`; bounded fixer resolves `310`, halts cleanly at 5-attempt cap on `2` `ON SIZE ERROR`/`REDEFINES` rows with hex bytes -> Arthur confirms -> Priya fixes 6 lines -> 100% pass.
* **J6 (Archive Collision, Missing Source & Hyrum's Law Quirk)**: Build-Parity Blocker on `DEV.SRC` vs `PROD.ARCHIVE`; typed stub for binary subroutine; 1989 leap-year bug routed to Variance Ledger with Business Owner sign-off.
* **J7 (Multi-User Async Collaboration)**: Retiring SME micro-validation in Web Queue -> re-grounding & boundary tests -> Engineer IDE merge -> Auditor SOX ITGC SoD proof.
* **J8 (Abandonment & Re-Engagement)**: 5-month freeze -> durable Knowledge Graph, Rule Catalog, Glossary, Golden Master Suite -> Resumption Drift Scan pinpoints 4.2% changed files -> Wave 2 resumes in days.

---

### 5. UX Structure, Navigation & Accessibility (`WCAG 2.2 AA` / `Section 508`)
* **Dual-Surface Model**: Zero-install **Web Control Plane** + **IDE Extensions** (VS Code, IntelliJ) & **Headless CLI / Git PR Bot** with synchronized canonical state.
* **Navigation & Core Views**: Hybrid Object-Centric + Wave-Pipeline IA (+ collapsible First Slice Guide); Hierarchical C4 Clustered Canvas (`<=15` nodes/zoom) + synchronized Dependency Structure Table; Tri-Pane Provenance Viewer (`SME View` / `Engineer View`); Clustered Equivalence Diff & Byte/ULP Inspector; Zero-Jargon SME Micro-Validation Queue; Faceted Hybrid Search (`DETERMINISTIC` vs `SEMANTIC`).
* **Six Mandatory UI Trust Controls**: Semantic Hazard & Provenance Badges; Non-dismissible Verification Receipt Header Card; Interactive Blast-Radius Coupling Friction Meter; Live Agent Activity Timeline & FinOps Governor Bar; Variance Classification Drawer; Legacy Drift Banner & Delta Diff Overlay.
* **Accessibility Requirements (WCAG 2.2 AA & Section 508)**:
  * Every C4 dependency graph synchronizes with a full keyboard-navigable **Dependency Structure Tree/Table** with ARIA descriptions.
  * Provenance tiers, hazard badges, and pass/fail states **never rely on color alone** (always pairing distinct shapes/icons + explicit text labels).
  * Asynchronous agent progress, loading transitions, and escalations announce via **ARIA live regions** (`role="status"`, `aria-live="polite"`, `aria-busy="true"`), pair with a Neo-Brutalist `ShadowSkeleton` placeholder view (`@media (prefers-reduced-motion: reduce)` compliant), and enforce a minimum visible duration (`MIN_RUN_INDICATOR_MS = 650` ms) on real test and code runs so running indicators never flash away invisibly.

---

### 6. Security, Privacy, IP Sovereignty & Regulatory Compliance (`FR-6`)

#### Four Mandatory Security & IP Commitments
1. **Sovereign & Air-Gapped Execution**: Private-VPC or fully air-gapped on-prem deployment (source/data never traverse public networks); contractual zero-data-retention and zero-training terms whenever cloud inference is permitted.
2. **Least-Privilege Ephemeral Agent Sandboxing**: Network-isolated compile/test sandboxes using short-lived scoped tokens and Non-Human Identity (NHI) governance—no standing write access to production repos, DBs, or secrets.
3. **Automated Generated-Code & Supply-Chain Security**: Mandatory pre-merge deterministic SAST, SCA, SBOM generation, and container scanning gates.
4. **Clean-Room IP Hygiene & Warranty Realism**: Strictly ingest customer-owned code, cleanly quarantine proprietary vendor macros, and log substantial human creative review/editing to reinforce output ownership ("AS IS" model warranty realism and *IBM v. LzLabs* 2025 lessons).

#### Live 2026 Regulatory & Assurance Alignment Matrix
* **EU DORA (Reg. 2022/2554)**: ICT risk-register integration, Register of Information logging all AI/tool vendors, resilience-testing remediation trails, 4h/72h/1m incident reporting alignment.
* **EU AI Act (Reg. 2024/1689)**: Full AI asset inventory (models, prompts, pipelines, connectors), risk classification, demonstrable human-oversight checkpoints, non-repudiable technical docs.
* **UK FCA / PRA Operational Resilience**: Component-to-Important Business Services (IBS) & Impact Tolerances (ITOL) mapping, phased cutover, rollback proof, full-volume test evidence.
* **SOX ITGC**: Enforced Segregation of Duties, MFA, least-privilege RBAC, continuous change-tracking audit trail.
* **PCI-DSS v4.0**: Strict cardholder data masking/tokenization in equivalence harnesses, customized-approach risk docs, continuous logging & SAST/DAST evidence.
* **FedRAMP 20x & ITAR / DoD**: Air-gapped / GovCloud sovereignty; automated evidence feeds aligned to FedRAMP 20x's **46 Key Security Indicators (KSIs)** including continuous 3-day technical revalidation for Class C.
* **India RBI / IRDAI & DPDP Act**: Dual signed stage-gate approvals (Business Owner + Application Owner), preserved audit trails, data-residency, PII masking, CERT-In 6h reporting / >=180d operational logs.
* **NASA-STD-7009 / RTCA DO-178C (DO-330) / ASME V&V**: Explicit separation of Code Verification (oracle/ULP), Solution Verification (discretization/roundoff), and Validation against observations; pinned version receipts; **candid disclosure that neural generators are not DO-330 qualified tools** (verification credit comes exclusively from independent deterministic checks).
* **ISO/IEC 42001 & NIST AI RMF**: Structured AI risk management, accuracy/drift monitoring, independent verification separating generator from certifier.

---

### 7. Five Governed Data Classes, Performance Tiers & Reliability
* **Five Governed Information Classes**: (1) Static Code & Build-Context Corpus (crypto-hashed), (2) Dynamic Runtime Telemetry (12–13+ mo SMF Types 4/5/14/30/72/110, Control-M, checkpoints), (3) Institutional Domain & Policy Metadata (with staleness flags), (4) Equivalence & Masked Test Data (zero raw PII to external LLMs), (5) Canonical Traceability & Audit Provenance (5–7+ yr retention; >=180d CERT-In logs).
* **Interaction Latency Tiers**: `<=100–200ms` direct manipulation; `<=1–2s` grounded inspection/search; `3–10s` first token for focused AI synthesis; durable async queue (minutes–24h) for heavy factory & batch verification. Empirical runtime targets derive from measured SMF batch-window and CICS latency baselines.
* **Non-Destructive Reliability**: Isolated Parse Quarantine, Checkpointed Resumability, Graceful Offline Degradation (deterministic tools & existing oracles remain live during LLM outages), Futile-Cycle Termination.
* **Growth Stages**: Stage 1 PoC (`1K–50K LOC`), Stage 2 Pilot (`100K–500K LOC`), Stage 3 Mid-Market (`1M–5M LOC`), Stage 4 Tier-1 Enterprise (`10M–100M+ LOC`).

---

### 8. Strategic Success Criteria & Open Product / Market Decisions
* **Success Weights**: Functional Equivalence (`30%`), Innovation & AI Automation (`25%`), Technical Soundness (`20%`), Scalability & Reusability (`15%`), Traceability (`10%`).
* **Open Decisions & Market Validation Questions**:
  1. Primary PoC vertical slice (`COBOL -> Java`, `COBOL -> Go`, `FORTRAN -> Go`, or `FORTRAN -> Java`)?
  2. Initial PoC surface scope (CLI + Web Control Plane MVP vs CLI + interactive dossier first)?
  3. Legacy execution baseline (`cobc` / `gfortran` local/Docker vs capture-replay)?
  4. Market validation assumptions to test: standalone software WTP alongside free AWS Transform; paying TAM for `FORTRAN -> Java/Go` vs `C++/Kokkos`; buyer preference between self-serve tooling and outcome-backed co-delivery.

---

### 11. Stage 1 Workbench Implementation Status (`feature/import-veriflow-workbench`)
- **J1 & J3 Vertical Slice Active**: The `LOANACC.cbl` / `LOANREC.cpy` -> Go modernization workbench UI (`web/`), `/api/*` control plane (`engine/` Python FastAPI + imported `server/` Express reference), `runtime/go/` zero-float `cobolrt`, Z3 SMT equivalence verifier, Ed25519 signed receipts, and MCP policy-gated tool surface are implemented and wired end-to-end.
