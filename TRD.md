# Technical Requirements Document (TRD)

## Project: Code Modernisation

### 1. Workspace Technical Baseline
Bootstrapped from `VINYASGM/antigravity-setup`:
* **Lifecycle Guardrails**: Node.js zero-dependency hook handlers in [`.antigravity/scripts/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/scripts/) wired via [`.antigravity/hooks.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/hooks.json) and [`.agents/hooks.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.agents/hooks.json).
* **Memory Substrate**:
  * AST Dependency Graph: [`.antigravity/graph.json`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.antigravity/graph.json) generated via [`scripts/graphify-cli.js`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/scripts/graphify-cli.js).
  * Obsidian ADR Vault: [`docs/adr/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/) (ADR-0001 through ADR-0006).
  * Obsidian Architecture Vault: [`docs/architecture/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/architecture/).
* **Review Gates**: [`.coderabbit.yaml`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.coderabbit.yaml) and [`.github/workflows/coderabbit.yml`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/.github/workflows/coderabbit.yml).

---

### 2. Target Stack & Technical Requirements
* *TBD — specify language/runtime targets, legacy source systems, target architecture constraints, migration tooling, and test harnesses once Code Modernisation scope is defined.*

---

### 3. Verification & Quality Gates
* Workspace hook suite: `npm test` (`node ./tests/test-hooks.js`).
* Graph topology refresh after code changes: `npm run graphify -- --output .antigravity/graph.json --obsidian docs/architecture`.
