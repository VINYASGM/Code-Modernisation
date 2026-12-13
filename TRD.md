# Technical Requirements Document (TRD)

## Project: Evidence-Driven Neuro-Symbolic Code Modernisation & Verification Control Plane

### 1. Workspace Technical Baseline
Bootstrapped from `VINYASGM/antigravity-setup`:
* **Lifecycle Guardrails**: Node.js zero-dependency hook handlers in [`.antigravity/scripts/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/scripts/) wired via [`.antigravity/hooks.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/hooks.json) and [`.agents/hooks.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.agents/hooks.json).
* **Memory Substrate**:
  * AST Dependency Graph: [`.antigravity/graph.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/graph.json) generated via [`scripts/graphify-cli.js`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/scripts/graphify-cli.js).
  * Obsidian ADR Vault: [`docs/adr/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/) (`ADR-0001` through `ADR-0013`).
  * Obsidian Architecture Vault: [`docs/architecture/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/architecture/).
* **Review Gates**: [`.coderabbit.yaml`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.coderabbit.yaml) and [`.github/workflows/coderabbit.yml`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.github/workflows/coderabbit.yml).

---

### 2. Concentric Sequencing & Neuro-Symbolic AI Discipline Matrix
The platform builds concentrically: **Direction C** (Deterministic Grounding + MCP) -> **Direction B** (Independent Verification Diamond & Shadow Coexistence) -> **Direction A** (End-to-End Automated Pipeline) + **Direction D** (Vertical COBOL & FORTRAN Cartridges).

Four coupled technology categories govern implementation:
1. **Deterministic Program Analysis**: Multi-dialect ASTs, CFG, DFG/PDG, CPG, and build-flag resolution (`100%`-recall structural truth).
2. **Tiered & Domain-Specialized Language Models**: Frontier general models for multi-file refactoring/synthesis; domain-fine-tuned or self-hosted air-gapped models for legacy compilation efficiency & sovereignty.
3. **Dynamic Tool-Grounded Agent Loops (MCP Pattern)**: Iterative graph queries replacing expensive long-context estate dumps (`+50%–100%` token surcharges).
4. **Dynamic Execution Oracles + Selective Symbolic SMT Solvers (`Z3`)**: Honoring **SyLares's caveat** (SMT proves extracted formal model equivalence, not source-extraction fidelity).

| Task Class | Primary Paradigm | Secondary Supporting Paradigm | Hard Engineering Rule |
| :--- | :--- | :--- | :--- |
| **Parsing, AST/CFG/DFG, Copybook/SYSLIB Resolution, `REDEFINES` Offsets** | Pure Deterministic Engineering | None (`Zero LLM`) | 100% deterministic recall; never delegate call/copybook/offset resolution to LLMs |
| **Dependency Graphs, Blast-Radius, Telemetry Overlay** | Pure Deterministic Engineering | LLM narrates verified deterministic query outputs | All graph metrics and blast-radius counts originate strictly from deterministic queries |
| **Business Rule Narration, Dynamic Glossary, Comment Synthesis** | Generative AI Grounded in Deterministic IR | Multi-model ambiguity cross-check + SME sign-off | Every rule card must carry exact AST/PDG line citations and staleness/conflict flags |
| **Idiomatic Java/Go Code Gen & Structural Refactoring** | Hybrid Neuro-Symbolic | Deterministic AST/CPG filter + SAST/SCA | Spec-driven codecs guard `COMP-3`/EBCDIC/`COMMON` fidelity; `agents.md` constrains style |
| **Equivalence Verification & Bug Detection** | Deterministic Legacy Oracles + Formal SMT (`Z3`) | LLM proposes adversarial edge-case inputs (never final judge) | Structural elimination of circular self-testing; oracle assertions are immutable |
| **Variance Approval, Architecture Boundaries, Production Cutover** | Sovereign Human Judgment | AI drafts options, impact summaries, compliance packs | Enforced via RBAC + SoD + NHI least privilege; neural tools never receive DO-330 qualification credit |

---

### 3. Source-to-Target Semantic Constraints (`COBOL` & `FORTRAN` -> `Java` & `Go`)

| Semantic Dimension | Legacy Source Reality | Java Target Constraints | Go Target Constraints |
| :--- | :--- | :--- | :--- |
| **Exact Financial Arithmetic (COBOL)** | `COMP-3`, zoned `DISPLAY` overpunch (`1234E`/`1234N`), implied `V`, `TRUNC`/`ARITH`/`NUMPROC`, default `DOWN` vs `ROUNDED`, `ON SIZE ERROR` | `BigDecimal` (immutable GC cost in loops; requires explicit scale & `RoundingMode` everywhere) | Audited decimal package (`shopspring/decimal`, `cockroachdb/apd`, or 64/128-bit fixed-point) + truncation/overflow wrappers |
| **Encoding & Collation (COBOL)** | EBCDIC (`CODEPAGE(1140)`): lowercase < uppercase < digits (`IF`, 88-`THRU`, `SORT`, `SEARCH ALL`) | Explicit EBCDIC collation comparators + spec-driven byte codecs | UTF-8 slices + explicit EBCDIC collation helpers & fixed-width space-padded encoders |
| **Shared Storage Overlays** | `REDEFINES`, `OCCURS DEPENDING ON`; `COMMON`, `EQUIVALENCE` | Sealed/discriminated domain classes (separable) or shared byte-buffer record views | Clean typed structs (separable) or explicit binary-buffer codecs without `unsafe` |
| **Numerical FP & Linear Algebra (FORTRAN)** | `COMPLEX`, column-major 1-based arrays, arbitrary lower bounds, no-alias SIMD, BLAS/LAPACK, FMA | Java 17+ strict IEEE-754 (JEP 306), `Math` vs `StrictMath` <=1 ULP delta, JNI BLAS/LAPACK | Native `complex64`/`complex128`, flat 1D stride math, `gonum` + CGO OpenBLAS/MKL |
| **Control Flow & Persistence** | `PERFORM THRU`, `GO TO DEPENDING ON`, `ALTER`; 3-way `IF`, `ASSIGN`/`GOTO`, `ENTRY`, implicit `SAVE` | No `goto`; deterministic CFG restructuring + explicit instance/static fields | Labeled `goto` fallback only; idiomatic requires CFG restructuring + struct state |
| **Runtime & Throughput** | z/OS 50M-record batch I/O; HPC MPI/OpenMP | JVM JIT high sustained throughput; higher RAM/startup | Fast startup, tiny container, goroutines; loop vectorization trails Fortran/C++ |

---

### 4. Security, Privacy, Supply-Chain Integrity & Regulatory Controls

#### TR-SEC: Four Mandatory Security & IP Commitments
1. **Sovereign & Air-Gapped Execution**: Private-VPC or air-gapped on-prem deployment (no outbound public traffic); contractual zero-data-retention and zero-training terms whenever cloud LLM APIs are enabled.
2. **Least-Privilege Ephemeral Agent Sandboxing**: Network-isolated compile/test execution sandboxes with short-lived scoped tokens and Non-Human Identity (NHI) governance—zero standing write privileges to production repos, DBs, or secrets.
3. **Automated Generated-Code & Supply-Chain Security**: Mandatory pre-merge deterministic SAST, SCA, SBOM generation, and container vulnerability scanning gates.
4. **Clean-Room IP Hygiene & Proprietary Macro Quarantine**: Strictly ingest customer-owned code; quarantine proprietary vendor macros/binaries cleanly behind typed stubs; log substantial human creative review/editing to reinforce output ownership (*IBM v. LzLabs* 2025 & "AS IS" model warranty realism).

#### TR-REG: Live 2026 Regulatory & Assurance Capabilities
* **EU DORA**: ICT risk-register export, third-party/subcontractor Register of Information (logging all AI/tool vendors), resilience-testing remediation trails, 4h/72h/1m incident reporting fields.
* **EU AI Act**: Full AI asset inventory (models, prompts, pipelines, connectors), risk classification, human-oversight checkpoints, non-repudiable technical docs.
* **UK FCA / PRA**: Component-to-IBS & Impact Tolerance (ITOL) mapping, phased cutover, rollback proof, full-volume test evidence.
* **SOX ITGC & India RBI / IRDAI / DPDP**: Enforced Segregation of Duties (SoD), dual signed approvals (Business Owner + Application Owner), MFA, least-privilege RBAC, data-residency, PII masking, CERT-In 6h / >=180d log retention.
* **PCI-DSS v4.0**: Cardholder PII masking/tokenization in equivalence harnesses, customized-approach risk docs, continuous logging + SAST/DAST.
* **FedRAMP 20x & ITAR / DoD**: Air-gapped / GovCloud sovereignty; automated evidence aligned to **46 Key Security Indicators (KSIs)** including continuous 3-day technical revalidation for Class C.
* **NASA-STD-7009 / RTCA DO-178C (DO-330) / ASME V&V & ISO/IEC 42001 / NIST AI RMF**: Separate Code Verification (oracle/ULP), Solution Verification (discretization/roundoff), and Validation against observations; pinned version receipts; explicit non-DO-330-qualified disclosure for neural generators (verification credit exclusively from independent deterministic checks).

#### TR-A11Y: Accessibility Compliance (`WCAG 2.2 AA` & `Section 508`)
* Synchronized, keyboard-navigable **Dependency Structure Tree/Table** with ARIA descriptions mirroring every C4 visual graph.
* Non-color-dependent state indicators (every hazard badge, provenance tier, and pass/fail status pairs distinct shape/icon + explicit text label).
* Non-disruptive **ARIA live regions** (`role="status"`, `aria-live="polite"`, `aria-busy="true"`) for asynchronous operations, loading states, `ShadowSkeleton` views (11 variants, reduced-motion compliant), FinOps alerts, and escalations, with minimum visible duration (`MIN_RUN_INDICATOR_MS = 650` ms) enforced on real test and code runs.

---

### 5. Legacy Oracles, Five Governed Data Classes & Operational Resilience
* **Legal Legacy Execution Channels**: `GFortran` (NIST F77 compliant), `GnuCOBOL 3.2` (for ANSI/subset demos; documenting IBM Enterprise COBOL divergence), legal customer test LPARs, IBM ZD&T/zPDT, IBM Wazi as a Service, or production capture-replay feeds (**never Hercules + licensed z/OS**).
* **Five Governed Information Classes**: (1) Static Code & Build Corpus (crypto-hashed), (2) Dynamic Telemetry (12–13+ mo SMF Types 4/5/14/30/72/110, Control-M, checkpoints), (3) Institutional Metadata (staleness flags), (4) Masked Equivalence Data (zero raw PII to external LLMs), (5) Canonical Audit Provenance (5–7+ yr retention).
* **Latency Tiers & Fault Tolerance**: `<=100–200ms` direct nav; `<=1–2s` grounded search; `3–10s` streamed synthesis; durable async queue (minutes–24h). Empirical target-setting from measured SMF/CICS baselines. Isolated Parse Quarantine, Checkpointed Resumability, Graceful Offline Degradation (deterministic tools & existing oracles work during LLM outages), Futile-Cycle Termination.

---

### 6. Locked Stage 1 Tech Stack & Toolchain Specification (`ADR-0012`)
1. **Stage 1 PoC Vertical Slice**: `COBOL -> Go 1.22+` (Dockerized `GnuCOBOL 3.2` oracle + containerized `Go 1.22+` target) across Web Control Plane + Python CLI (`verify-receipt`).
2. **Control Plane & Persistence (`engine/`)**: **Python 3.13** (`uv`), **FastAPI** (API + SSE `EventSource`), **Typer/Rich** in-process CLI, **SQLite (WAL mode)**, official Python **`mcp`** SDK, and **Pydantic v2 -> OpenAPI -> `openapi-typescript` / `openapi-fetch`** (`contracts/`).
3. **Deterministic COBOL Parsing & Layout**: Single-source `cobc -E -I <SYSLIB>` preprocessing with bidirectional span map, `tree-sitter-cobol` CST/spans, deterministic Python Data Division layout calculator (`REDEFINES`, `COMP-3`, `SIGN SEPARATE`, `OCCURS`, `66/88`) cross-checked via `cobc` `FUNCTION LENGTH`, and fail-closed Build-Parity Blocker.
4. **Hardened Ephemeral Sandboxes (`docker/`)**: Three digest-pinned `--network=none` `--read-only` `--cap-drop=ALL` images (`gnucobol-oracle`, `go-sandbox`, `security-gate`), `GOPROXY=off`/`GOSUMDB=off`/`CGO_ENABLED=0`, batched execution per unit, identical `TZ=UTC`/`LC_ALL=C`/`COB_CURRENT_DATE`, pluggable OCI runtime (`runc` -> `runsc`).
5. **Target Go Precision Runtime (`runtime/go/`)**: `cockroachdb/apd/v3` (34+ digit context, `RoundDown`/`RoundHalfUp`, receiver integer-digit bounds & `ON SIZE ERROR` / high-order modulo truncation) + zero-`unsafe` `cobolrt` (dialect-configurable ASCII + EBCDIC `CP1140`/`CP037`, `[]byte`-backed `REDEFINES` slice views).
6. **Verification Diamond & Offline Security Gates**: Native `z3-solver` (pinned seeds, strict timeouts, `PROVED`/`COUNTEREXAMPLE`/`UNKNOWN`), format-preserving `PIC`-aware PII masker, and offline `security-gate` (`go vet`, `gosec`, `govulncheck` local DB, `syft` CycloneDX, `trivy --offline-scan`).
7. **Sovereign LLM Routing & FinOps**: Thin adapter (`google-genai`/Vertex AI, OpenAI-compat vLLM/Ollama `httpx`, `offline_null`, `record/replay`) with `AIRGAPPED_ONLY`/`LOCAL_ONLY`/`HYBRID_CLOUD` egress guard, `temperature=0` + Pydantic structured outputs, SQLite WAL state machine (`PARSE -> SLICE -> TRANSLATE -> BUILD -> PARITY/Z3 -> SECURITY_GATE -> PASS/ESCALATE`), and local-pricing FinOps + identical-fingerprint loop breakers.
8. **WCAG 2.2 AA Web Control Plane (`web/`)**: React + TypeScript + Vite SPA (`npm`, served statically by FastAPI, offline CSP, self-hosted fonts), **React Aria Components + Tailwind CSS**, **TanStack Table**, **`@xyflow/react` + `elkjs`**, **CodeMirror 6** (`Tab`-passthrough), verified by Vitest + Playwright keyboard traversal + `@axe-core/playwright`.
9. **Cryptographic Receipts & Monorepo Layout**: RFC 8785 JCS + `prev_receipt_sha256` chain + offline Ed25519 DSSE-wrapped `in-toto` Statement v1 (`cryptography`) + standalone `verify-receipt`; directories: `engine/`, `runtime/go/`, `web/`, `docker/`, `contracts/`, `corpus/`.

### 7. Stage 1 Implementation Pins, Offline Caching & CI Matrix (`ADR-0013`)
1. **Scope & Protocol Boundaries**: Lock Stage 1 `COBOL -> Go` implementation pins only; defer speculative Stage 2–4 stacks behind Python `Protocol` boundaries (`SourceFrontend`, `TargetBackend`, `SandboxDriver`, `StateStore`).
2. **Docker Bases & Subprocess Driver (`docker/`)**: Digest-pinned (`@sha256:`) images — `gnucobol-oracle` (`debian:trixie-slim` + `gnucobol3` `3.2-3` via `apt`), `go-sandbox` (`golang:1.27-trixie` + baked `GOMODCACHE` + `GOTOOLCHAIN=local`), `security-gate` (`debian:trixie-slim` + `golang:1.27-trixie` builder with `go vet`, `gosec`, `govulncheck` local DB, `syft`, `trivy` offline DB). Invoked via `subprocess.run(..., shell=False)` `docker` CLI with explicit `--name` and guaranteed `docker rm -f` cleanup, built/verified via `docker/build-images.ps1` / `.sh`.
3. **Python Engine Internals (`engine/`)**: Stdlib `sqlite3` behind `StateStore` (`WAL`, `NORMAL`, `foreign_keys=ON`, `busy_timeout=5000`, `user_version` `.sql` migrations, `asyncio.to_thread` in FastAPI); `ruff` + `basedpyright` + `pytest` + seeded `hypothesis`; Trail of Bits `rfc8785` enforcing I-JSON safe integers (`±(2^53 - 1)`); air-gapped core `uv sync` with `google-genai` under `[cloud]` and `presidio` under `[pii-nlp]`.
4. **COBOL CST & Go Parity Guards**: `tree-sitter` + `tree-sitter-language-pack` with explicit offline `cobol` grammar prefetching (fail closed if missing); `runtime/go/` on Go 1.27 (`gofmt -l`, `go vet`, `go test -count=1`, `gosec`, offline `govulncheck`, no `golangci-lint`) plus static Go AST check rejecting `unsafe` and `float32`/`float64` in `cobolrt` and generated Go code.
5. **Frontend Pins (`web/`)**: React 19 + strict TS + Vite + Tailwind CSS v4 (`@tailwindcss/vite` + `@plugin "tailwindcss-react-aria-components";`, `outline-hidden` for `forced-colors`), Zustand v5 atomic selection store, `lucide-react` (`aria-hidden="true"`), `@fontsource-variable/inter` + `@fontsource-variable/jetbrains-mono` (`tabular-nums`), verified via `tsc --noEmit`, ESLint (`eslint-plugin-jsx-a11y`), Vitest + Testing Library, Playwright + `@axe-core/playwright`.
6. **LLM Modes, Cassettes & Integer FinOps**: Default CI/demo = `replay` (`corpus/cassettes/`, fail-closed on miss) + `offline_null`; `LOCAL_ONLY` = Ollama `http://127.0.0.1:11434/v1` (`follow_redirects=False`); `AIRGAPPED_ONLY` = explicit allowlist; `HYBRID_CLOUD` = `[cloud]` Gemini post-PII masking. Cassettes keyed by RFC 8785 JCS SHA-256 of `(cassette_schema_version, provider_family, model_id, prompt_template_version, masked_messages, response_json_schema, temperature, seed)`. `contracts/pricing.json` uses integer microdollars/1M tokens with integer ceiling division (`(tokens * rate + 999_999) // 1_000_000`) and independent token/retry caps.
7. **Runner, Contract Drift & Logging**: Cross-platform root `package.json` scripts (no Make) + `.gitattributes` LF enforcement for `contracts/`, `corpus/`, `docker/`; offline canonical JSON export + `openapi-typescript` drift gate (`git diff --exit-code`); `.github/workflows/ci.yml` (`hooks`, `engine`, `runtime-go`, `contracts-drift`, `web`, and `docker-e2e` replay vertical slice); stdlib structured JSON logging with `contextvars` strictly to `stderr` + secret/source redaction.

---

### 8. Current Stage 1 Implementation Inventory (`feature/import-veriflow-workbench`)
- **Frontend (`web/`)**: React 19 + TypeScript + Vite SPA wired to `/api/*` via [`web/src/engine/apiClient.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/apiClient.ts) (with `AbortSignal` support and offline deterministic browser fallback). Includes production loading coordination ([`runTiming.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/runTiming.ts), [`useRunController.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/useRunController.ts), [`workspaceActions.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/workspaceActions.ts)), [`ShadowSkeleton.tsx`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/components/ShadowSkeleton.tsx) (11 Neo-Brutalist variants with reduced-motion shimmer), `MIN_RUN_INDICATOR_MS = 650` ms minimum running indicator enforcement, and an offline TSX Node test harness ([`tsxLoader.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/test/tsxLoader.ts), [`runTiming.test.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/engine/runTiming.test.ts), [`uiLoading.test.ts`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/web/src/components/uiLoading.test.ts)).
- **Imported Node Prototype Backend (`server/`)**: Express + TypeScript backend preserved in [`server/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/server/).
- **Python Control Plane (`engine/`)**: FastAPI `/api/*`, SQLite WAL `SqliteStateStore`, `Protocol` interfaces, `z3-solver` SMT equivalence, `rfc8785` JCS + Ed25519 receipts, MCP tool surface, and Typer CLI.
- **Go Fixed-Point Runtime (`runtime/go/`)**: Zero-`unsafe`, zero-float `cobolrt.Decimal` (`math/big` baseline pending offline `cockroachdb/apd/v3` cache) with Go AST safety guard.
- **Contracts & Corpus (`contracts/`, `corpus/`)**: `contracts/openapi.json`, `contracts/verification-receipt.schema.json`, `contracts/pricing.json`, and `corpus/loanacc/` (`LOANACC.cbl`, `LOANREC.cpy`, `vectors.json`).

