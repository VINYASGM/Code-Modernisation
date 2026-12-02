# Architecture Overview

## Project: Code Modernisation

### 1. Workspace Governance & Agentic Infrastructure
This workspace is structured around the Antigravity multi-layer architecture defined in [`docs/adr/`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/README.md):

1. **Lifecycle Hooks Layer** (`.antigravity/hooks.json`, `.agents/hooks.json`):
   * `PreToolUse`: `branch-guard.js`, `shell-sandbox.js`, `lint-enforcer.js pre-tool`
   * `PostToolUse`: `lint-enforcer.js post-tool`
   * `PreInvocation`: `knowledge-injector.js`
   * `Stop`: `lint-enforcer.js stop`, `open-pr-on-goal.js`
2. **Knowledge & Memory Substrate** (`.antigravity/settings.json`, `.agents/settings.json`):
   * Priority 1: `.antigravity/graph.json` (AST topology)
   * Priority 2: `docs/adr/` (Architecture Decision Records)
   * Priority 3: `docs/architecture/` (Obsidian notes & `graph.canvas`)
3. **Behavioral Skills Layer** (`.agents/skills/` & `.agents/skills.json`):
   * Workflow: `to-prd`, `design-an-interface`, `tdd`, `git-guardrails`
   * Cognitive Discipline: `think-first`, `simplify`, `surgical-edits`, `goal-driven-dev`
   * Review Remediation: `coderabbit-remediate`
4. **CodeRabbit Review & Remediation Loop** (`.coderabbit.yaml`, `.github/workflows/coderabbit.yml`, `parse-coderabbit-review.js`).

---

### 2. Application Architecture (Code Modernisation)
* *TBD — document target system components, boundaries, data flows, and modernisation layers here once defined.*
