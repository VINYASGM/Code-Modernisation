# ADR-0013: Stage 1 Implementation Pins, Offline Asset Caching & CI Matrix

- **Status**: Accepted
- **Date**: 2026-12-03
- **Authors**: User & Antigravity Agent
- **Tags**: #architecture #tech-stack #docker #python #go #react #wcag #finops #ci

---

## Context & Problem Statement
[`ADR-0012`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/0012-stage1-tech-stack-and-monorepo-topology.md) locked the high-level Stage 1 PoC stack (`COBOL -> Go`) and monorepo layout. Before writing application code, concrete implementation pins were required across six remaining engineering branches: container base images and host invocation, Python engine internals and JCS constraints, COBOL CST grammar packaging and Go parity guards, frontend Tailwind/state/font pins, LLM replay/egress and integer FinOps arithmetic, and cross-platform CI verification.

Speculative Stage 2–4 tech choices (`FORTRAN`, `Java 17/21`, IDE extensions, enterprise DB/auth/queues) are intentionally deferred until the Stage 1 `COBOL -> Go` vertical slice passes end-to-end verification, preserved behind clean Python `Protocol` boundaries (`SourceFrontend`, `TargetBackend`, `SandboxDriver`, `StateStore`).

---

## Decision Outcome

### 1. Stage 1 Scope & Protocol Boundaries
- Focus exclusively on pinning and shipping the Stage 1 `COBOL -> Go` vertical slice; defer Stage 2–4 stack commitments until Stage 1 parity and receipts are verified end-to-end.
- Isolate subsystem boundaries behind Python `Protocol` interfaces (`SourceFrontend`, `TargetBackend`, `SandboxDriver`, `StateStore`) so future backends/frontends plug in without rewriting the core pipeline.

### 2. Hardened Docker Bases, Offline Asset Baking & Subprocess Driver (`docker/`)
All three container images are digest-pinned (`@sha256:`) in Dockerfiles/manifests and recorded in every `VerificationReceipt`:
- **`gnucobol-oracle`**: `debian:trixie-slim` installing `gnucobol3` (`3.2-3`) directly via `apt` + minimal `gcc`/runtime libs required by `cobc`, running as a dedicated non-root UID/GID.
- **`go-sandbox`**: `golang:1.27-trixie` with pre-baked `GOMODCACHE` (pinned `cockroachdb/apd/v3` + internal `cobolrt`), `GOPROXY=off`, `GOSUMDB=off`, `GOTOOLCHAIN=local`, and `CGO_ENABLED=0`.
- **`security-gate`**: Multi-stage `debian:trixie-slim` image (builder stage on `golang:1.27-trixie`) bundling `go vet`, `gosec`, `govulncheck` + pre-baked local Go vulnerability database snapshot, `syft`, and `trivy` + pre-baked offline `trivy-db`.
- **Host Invocation (`SandboxDriver`)**: Use `subprocess.run(..., shell=False)` invoking the `docker` CLI directly (avoiding `docker-py` Windows named-pipe fragility). Enforce `--network=none`, `--read-only`, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, non-root `--user`, bounded `tmpfs`, CPU/memory/PID limits, and a unique `--name` with guaranteed `docker rm -f <name>` cleanup in a `finally` block.
- **Reproducible Build & Smoke Scripts**: Provide `docker/build-images.ps1` and `docker/build-images.sh` to build all 3 images, write resolved digests to a local manifest consumed by `engine/`, and run `--network=none` smoke tests.

### 3. Python Engine Internals, Quality Tooling & JCS Constraints (`engine/`)
- **Persistence (`StateStore`)**: Stdlib `sqlite3` behind a `StateStore` `Protocol`, using a single connection factory enforcing `PRAGMA journal_mode=WAL`, `PRAGMA synchronous=NORMAL`, `PRAGMA foreign_keys=ON`, and `PRAGMA busy_timeout=5000`, with transactional numbered `.sql` migrations tracked via `PRAGMA user_version`. Run DB operations via `asyncio.to_thread` inside FastAPI routes so SSE streaming stays non-blocking.
- **Quality, Typing & Fuzzing**: Pin `ruff` (lint + format), `basedpyright` (bundled runtime via `uv`, avoiding Node downloads in offline CI), `pytest`, and `hypothesis` (with deterministic CI seeds/profiles).
- **JCS Canonicalization (`rfc8785`)**: Use Trail of Bits' pure-Python `rfc8785` package and enforce at the Pydantic receipt layer that all numeric values stay within I-JSON safe integers (`±(2^53 - 1)`), serializing large IDs, hashes, and FinOps decimal/microdollar strings safely where needed.
- **Offline Packaging Extras (`engine/pyproject.toml`)**: Keep core `uv sync` 100% air-gap safe (`fastapi`, `uvicorn`, `typer`, `rich`, `pydantic>=2`, `pydantic-settings`, `httpx`, `z3-solver`, `tree-sitter`, `tree-sitter-language-pack`, `mcp`, `cryptography`, `rfc8785`). Isolate `google-genai` under `[cloud]` and optional Presidio NLP masking under `[pii-nlp]`.

### 4. COBOL CST Grammar Packaging & Go Parity Guards
- **In-Process COBOL CST (`tree-sitter-language-pack`)**: Pin `tree-sitter` and `tree-sitter-language-pack` (pre-compiled ABI-14 `cobol` binaries for Windows and Linux). Run an explicit setup/CI prefetch step (`prefetch(["cobol"])` / `ts-pack download cobol` into a configurable local cache directory) so air-gapped execution never touches the network and fails closed if the cached grammar is missing, keeping a pinned-commit C grammar build only as a documented fallback. Validate `cobc -E` formatting compatibility against CST spans.
- **Go Quality & AST Guard (`runtime/go/`)**: Target Go 1.27 (`go.mod` pinned to `cockroachdb/apd/v3` only; no `golangci-lint` in Stage 1). Enforce `gofmt -l`, `go vet ./...`, `go test -count=1 ./...` under `CGO_ENABLED=0` and `GOPROXY=off`, plus `gosec` and offline `govulncheck`. Add a lightweight Go AST analyzer/test in `runtime/go/` (and `security-gate`) that statically rejects any `unsafe` imports or `float32`/`float64` usage in `cobolrt` and generated COBOL-to-Go modules.

### 5. WCAG 2.2 AA Frontend Pins (`web/`)
- **Core UI & Styling**: React 19 + strict TypeScript + Vite + Tailwind CSS v4 (`@tailwindcss/vite`) + `tailwindcss-react-aria-components` (`@plugin "tailwindcss-react-aria-components";`), using `outline-hidden` + visible focus rings (never `outline-none`) to preserve Windows High Contrast / `forced-colors`.
- **State Sync & Icons**: Zustand v5 single selection/sync store with atomic selectors synchronizing `C4 Canvas <-> ARIA Tree <-> TanStack Table <-> CodeMirror 6 Tri-Pane`. Use `lucide-react` with `aria-hidden="true"` on decorative icons and explicit labels on icon-only controls.
- **Self-Hosted Offline Fonts**: Pin `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono` (variable WOFF2 assets bundled by Vite and served statically by FastAPI with zero external network calls, with `tabular-nums` on byte offsets, column rulers, and receipt digests).
- **Quality & A11y Gates**: Pin `tsc --noEmit`, ESLint (`eslint-plugin-jsx-a11y` + React hooks), Vitest + `@testing-library/react`, and Playwright + `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa` + keyboard-only traversal tests) locked in `web/package-lock.json`.

### 6. LLM Routing Modes, Replay Cassettes & Integer FinOps (`engine/`, `contracts/`, `corpus/`)
- **Egress & Mode Defaults**:
  - Default CI/demo mode: `replay` (`corpus/cassettes/`) + `offline_null`; cassette misses in `replay` mode fail closed with zero fallback to live providers.
  - `LOCAL_ONLY`: OpenAI-compatible `httpx` client defaulting to Ollama (`http://127.0.0.1:11434/v1`, configurable model e.g. `qwen2.5-coder`), rejecting non-loopback hosts and setting `follow_redirects=False`.
  - `AIRGAPPED_ONLY`: Same `httpx` client restricted strictly to an explicit configured allowlist with `follow_redirects=False`.
  - `HYBRID_CLOUD`: `google-genai` Gemini from the `[cloud]` extra, gated on explicit opt-in configuration and Layer B PII-masked payload attestation pre-egress.
- **Deterministic Cassette Keying**: Key cassettes by RFC 8785 JCS SHA-256 of `(cassette_schema_version, provider_family, model_id, prompt_template_version, masked_messages, response_json_schema, temperature, seed)` — excluding timestamps, headers, and request IDs — and permit recording strictly *after* Layer B PII masking.
- **Exact Integer FinOps (`contracts/pricing.json`)**: Store versioned model rates strictly as non-negative integer microdollars per 1M tokens (`input_microusd_per_1m`, `output_microusd_per_1m`, `cached_input_microusd_per_1m`). Compute `cost_microusd` via integer ceiling division (`(tokens * rate + 999_999) // 1_000_000`), record `pricing_version` + `pricing_sha256` in every `VerificationReceipt`, and enforce token caps and retry caps independently of USD spend caps so `$0` local runs remain bounded.

### 7. Cross-Platform Runner, Contract Drift Gate, CI Matrix & MCP-Safe Logging
- **Unified Entrypoints & Line Endings**: Wire cross-platform verification commands through root `package.json` npm scripts invoking `uv run`, `go`, `npm --prefix web`, and Docker build/smoke scripts (no GNU Make). Enforce LF line endings for `contracts/`, `corpus/`, and `docker/` via `.gitattributes`.
- **Offline Contract Drift Gate**: Provide an in-process Python export script emitting canonical sorted-key JSON for both `contracts/openapi.json` and `contracts/verification-receipt.schema.json`, regenerating `web/` TypeScript types via `openapi-typescript`, and failing CI on any `git diff --exit-code` drift.
- **GitHub Actions CI Matrix (`.github/workflows/ci.yml`)**:
  - Parallel fast jobs: `hooks`, `engine` (`ruff`, `basedpyright`, `pytest`/Hypothesis with cached COBOL grammar), `runtime-go` (`gofmt -l`, `go vet`, `go test -count=1`, Go AST `unsafe`/float guard), `contracts-drift`, and `web` (`tsc --noEmit`, ESLint/`jsx-a11y`, Vitest, Playwright + `@axe-core/playwright`).
  - Docker & E2E job: Build the 3 pinned images (GHA cached), run `--network=none` smoke tests, and execute a full offline `replay` vertical slice (`cobc` oracle -> Go target -> parity/Z3 -> `security-gate` -> standalone `verify-receipt`).
- **Stdlib Structured JSON Logging**: Emit single-line JSON logs with `contextvars` correlation (`run_id`, `unit_id`, `state`, `duration_ms`) strictly to `stderr` (never `stdout`, keeping MCP `stdio` and CLI JSON receipts uncorrupted), with optional JSONL file output and built-in redaction of secrets and unmasked source snippets.

---

## Invariants & Compliance Rules
1. Never mutate `ADR-0012`; treat `ADR-0013` as the authoritative Stage 1 implementation-pin addendum.
2. Never ship `google-genai` or `presidio` inside core `uv sync`; keep air-gapped installs self-contained via optional extras (`[cloud]`, `[pii-nlp]`) and prefetched `tree-sitter-language-pack` COBOL grammar caches.
3. Never allow `unsafe`, `float32`, or `float64` in `cobolrt` or generated COBOL-to-Go code, and never allow floats in FinOps pricing or JCS receipt payloads.
4. Never emit logs to `stdout` in `engine/` (preserve MCP `stdio` transport and CLI receipt output purity).
5. Never fall back from `replay` mode to live LLM providers on cassette miss; always fail closed.
