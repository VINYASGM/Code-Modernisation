# ADR-0012: Stage 1 PoC Tech Stack, Offline Sandbox Toolchain & Monorepo Topology

- **Status**: Accepted
- **Date**: 2026-12-03
- **Authors**: User & Antigravity Agent
- **Tags**: #architecture #tech-stack #cobol #go #python #react #wcag #z3 #dsse #docker

---

## Context & Problem Statement
Following product discovery, security/regulatory alignment, and concentric strategy (`ADR-0007` through `ADR-0011`), the project required concrete Stage 1 PoC technology selections across nine interdependent branches: vertical slice, control-plane runtime, deterministic parsing/layout, ephemeral sandboxing, target Go arithmetic/codecs, formal verification & supply-chain security, LLM routing & MCP, WCAG 2.2 AA frontend, and cryptographic receipt format & monorepo topology.

Local environment inspection confirmed `node` v22.20.0, `python` 3.13.7, `uv`, `npm`, `go`, `docker` (Docker Desktop), and `wsl` on Windows 11, with `java`, `cobc`, and `gfortran` absent natively (requiring containerized legacy/security toolchains).

---

## Decision Outcome
Adopt the following cohesive Stage 1 tech stack and monorepo layout, preserving pluggable interfaces for Stage 2+ expansion (`FORTRAN`, `Java 17/21`, `runsc`/gVisor, enterprise LPAR/Wazi oracles):

### 1. Stage 1 PoC Vertical Slice & Surface
- **Primary Slice**: `COBOL -> Go 1.22+` (with Dockerized `GnuCOBOL 3.2` oracle + containerized `Go 1.22+` target runtime).
- **Surfaces**: Offline-first Web Control Plane + Python CLI receipt runner (`verify-receipt` + run orchestration).

### 2. Control Plane Runtime, Persistence & Contract Sync
- **Core Engine (`engine/`)**: **Python 3.13** managed with **`uv`** (`FastAPI` API/SSE server, `Typer`/`Rich` in-process CLI, native `z3-solver`, Docker container orchestrator, official Python `mcp` SDK). Running the CLI in-process avoids FastAPI/IPC overhead for headless verification.
- **Persistence**: **SQLite in WAL mode** for local IR/call-graph storage, resumable pipeline state transitions, FinOps spend logs, failure fingerprints, and chained receipt anchors.
- **Type Contract Sync (`contracts/`)**: FastAPI exports `openapi.json` from Pydantic v2 models; `openapi-typescript` + `openapi-fetch` generate strict TypeScript client types with zero duplicated schema definitions.

### 3. Deterministic COBOL Parsing & Data Layout (Layer C + Cartridge D)
- **Single-Source Preprocessing**: Dockerized `cobc -E -I <SYSLIB>` is the authoritative `COPY`/`REPLACING` and fixed/free-format preprocessor; Python parses `cobc -E` line directives into a bidirectional span map back to original `.cbl`/`.cpy` coordinates.
- **AST & Deterministic Layout Engine**: Parse expanded source with `tree-sitter-cobol`, then execute a deterministic Python Data Division layout calculator (`PIC`, `USAGE DISPLAY/COMP/COMP-3/COMP-5`, `SIGN SEPARATE`, `OCCURS`, `REDEFINES` offsets, `66/88` levels) cross-checked against `cobc` (`FUNCTION LENGTH` probes).
- **Fail-Closed Build-Parity Blocker**: Every unit requires `cobc -fsyntax-only` zero errors AND zero `ERROR`/`MISSING` CST nodes in `tree-sitter-cobol` plus matching byte-layout lengths.

### 4. Ephemeral Hardened Sandboxes & Legacy Oracle (`docker/`)
- **Hardened `--network=none` Containers**: Both `gnucobol-oracle` (`GnuCOBOL 3.2`) and `go-sandbox` (`Go 1.22+`) run as ephemeral containers with `--network=none`, `--read-only`, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, non-root `--user`, bounded `tmpfs` (`/tmp`, `GOCACHE`), strict CPU/memory/PID limits, and Python wall-clock timeouts.
- **Offline Go Build & Determinism**: Pre-bake `cockroachdb/apd/v3` into the `go-sandbox` `GOMODCACHE` and enforce `GOPROXY=off`, `GOSUMDB=off`, `CGO_ENABLED=0`. Inject identical `TZ=UTC`, `LC_ALL=C`, and pinned `COB_CURRENT_DATE` across oracle and target containers.
- **Batched Execution & Pluggable Runtime**: Execute all golden-master and fuzzed inputs for a unit in one batched harness invocation per ephemeral container, then destroy immediately. Keep OCI runtime configurable (`runc` default in Stage 1; `runsc`/gVisor later without caller changes).

### 5. Target Go Runtime & Precision Semantics (`runtime/go/`)
- **Decimal Arithmetic**: `cockroachdb/apd/v3` + internal zero-`unsafe` `cobolrt` package. Run intermediate arithmetic in high-precision `apd.Context` (34+ digits, trapping `DivisionByZero`), `Quantize` to receiver scale using `RoundDown` (default truncation) or `RoundHalfUp` (`ROUNDED`), and enforce receiver integer-digit bounds explicitly (preserving target + returning size-error flag under `ON SIZE ERROR`, or applying COBOL high-order modulo truncation otherwise).
- **Dialect-Configurable Encoding & Shared Storage**: Support native ASCII/GnuCOBOL 3.2 collation/overpunch (Stage 1 oracle default) and EBCDIC `CP1140`/`CP037` codecs/collation tables. Back 01-level records using `REDEFINES`, group moves, or fixed-width I/O with a single `[]byte` slice and zero-`unsafe` offset/length views.

### 6. Verification Diamond, PII Masking & Offline Supply-Chain Gates (Layer B & A)
- **Bounded Deterministic Z3**: Native Python `z3-solver` with pinned seeds and strict per-query timeouts, recording `PROVED`, `COUNTEREXAMPLE`, or `UNKNOWN`. `COUNTEREXAMPLE` inputs auto-feed the GnuCOBOL vs. Go differential runner; `UNKNOWN` fails closed / escalates.
- **Schema-Aware Format-Preserving PII Masker**: Deterministic Python masker (keyed HMAC/FPE pseudonymization + regex/Luhn/checksum detectors + Layer C `PIC`/copybook metadata) preserving exact byte widths, numeric formats, and cross-record referential integrity (with `presidio` strictly optional).
- **Air-Gapped Security Gate Container (`security-gate`)**: Single pinned `--network=none` Docker image bundling `go vet`, `gosec`, `govulncheck` (pre-baked local `-db file://...`), `syft` (CycloneDX SBOM), and `trivy` (`--offline-scan --skip-db-update` with pre-baked `trivy-db`), emitting SARIF/JSON findings + SBOM digests into the receipt and enforcing severity thresholds.

### 7. Sovereign LLM Routing, FinOps Circuit Breakers & MCP
- **Provider-Agnostic Adapter & Egress Guard**: Thin adapter supporting `google-genai`/Vertex AI, OpenAI-compatible local vLLM/Ollama (`httpx`), `offline_null`, and deterministic `record/replay` cassettes (`corpus/`). Enforce `AIRGAPPED_ONLY` / `LOCAL_ONLY` / `HYBRID_CLOUD` egress policy (failing closed on non-loopback/non-allowlisted hosts), assert PII masking pre-egress, and require `temperature=0` + Pydantic JSON-schema structured outputs.
- **Resumable State Machine & Hard FinOps Limits**: Explicit states (`PARSE -> SLICE -> TRANSLATE -> BUILD -> PARITY/Z3 -> SECURITY_GATE -> PASS/ESCALATE`) persisted in SQLite WAL with prompt/response SHA-256 hashes and failure fingerprints. Calculate spend from a local versioned pricing table (`contracts/`) with hard token/spend/retry limits and stuck-loop escalation on repeated identical failure fingerprints.
- **Guarded MCP Server**: Official Python `mcp` SDK (`stdio` + optional localhost Streamable HTTP) with strict Pydantic schemas enforcing Build-Parity Blocker, sandbox caps, and FinOps budgets.

### 8. WCAG 2.2 AA Web Control Plane (`web/`)
- **Core Stack**: React + TypeScript + Vite SPA (`npm`) built into static assets served by FastAPI (offline CSP, zero external CDNs, self-hosted fonts), standardized on **React Aria Components + Tailwind CSS** (single headless accessibility layer) + **TanStack Table**.
- **Tri-Pane & C4 Canvas**: **CodeMirror 6** (custom COBOL/Go highlighting, read-only `Tab`-passthrough, synced line decorations) + **`@xyflow/react` + bundled `elkjs`** synced via a single selection store to the WAI-ARIA Tree, TanStack Table, and Verification Receipt, announcing updates via `aria-live="polite"`.
- **Verification & Live Streaming**: Enforce WCAG 2.5.7 (keyboard/single-pointer alternatives for C4 pan/zoom and splitter resizing), 2.5.8 (`24x24px` targets), and 2.4.11 (non-obscured focus rings), verified via Vitest + Playwright keyboard-traversal tests + `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`). Stream pipeline progress via FastAPI SSE (`EventSource`).

### 9. Cryptographic Receipt Format & Monorepo Topology
- **DSSE-Wrapped `in-toto` Statement v1 / SLSA Receipt**: Canonicalized via **RFC 8785 JCS** (no raw floats—integer minor units or decimal strings), hash-chained via `prev_receipt_sha256`, and signed offline with **Ed25519** (`cryptography`) in a standard DSSE envelope recording source/copybook, Go output, CycloneDX SBOM, SARIF, Z3/parity log, and pinned Docker image digests.
- **Offline Key Hygiene & Standalone Verification**: Private keys remain strictly outside git (path/env var, with gitignored local dev fallback tagged `"key_tier": "local-dev"` and keyed by public-key SHA-256 `keyid`). Ship `verify-receipt <receipt.dsse.json> --pubkey <key.pub>` to verify DSSE Ed25519 signatures, chain continuity, and on-disk digests independently of SQLite.
- **Monorepo Directories**:
  - `engine/` — Python 3.13 (`uv`): parsers/layout, Z3, PII masker, state machine, LLM adapter, MCP server, FastAPI, Typer CLI
  - `runtime/go/` — zero-`unsafe` `cobolrt` + pinned `cockroachdb/apd/v3`
  - `web/` — `npm` React + TS + Vite WCAG 2.2 AA SPA
  - `docker/` — 3 digest-pinned offline images (`gnucobol-oracle`, `go-sandbox`, `security-gate`)
  - `contracts/` — exported FastAPI `openapi.json`, receipt JSON Schema, local FinOps pricing JSON
  - `corpus/` — Stage 1 COBOL benchmarks, copybooks, masked golden fixtures, LLM `record/replay` cassettes

---

## Invariants & Compliance Rules
1. Never duplicate `COPY`/`REPLACING` expansion in Python; `cobc -E` is the single preprocessing source of truth, and the Build-Parity Blocker fails closed on any syntax, CST, or layout-length mismatch.
2. Never run `gnucobol-oracle`, `go-sandbox`, or `security-gate` with network access (`--network=none` mandatory) or writable rootfs.
3. Never emit raw floats in canonical JCS receipt payloads or store private signing keys inside git.
4. Never introduce a second headless UI primitive library alongside React Aria Components, external CDNs, or focus traps inside CodeMirror 6.
5. Never allow MCP callers or LLM retries to bypass the Build-Parity Blocker, egress policy (`AIRGAPPED_ONLY`/`LOCAL_ONLY`/`HYBRID_CLOUD`), PII masker assertion, or offline FinOps circuit breakers.
