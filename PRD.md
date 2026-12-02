# Product Requirements Document (PRD)

## Project: Code Modernisation

### 1. Overview & Objective
This workspace houses the **Code Modernisation** project, bootstrapped with the Antigravity Workspace Foundation (`VINYASGM/antigravity-setup`) for automated lifecycle guardrails, persistent memory substrate, behavioral skills, and CodeRabbit PR review gates.

Project-specific product requirements for Code Modernisation will be captured here before implementation begins.

---

### 2. User Personas & Problem Statement
* **Developer / Workspace Owner**: *TBD — define target codebase, modernisation goals, and constraints.*
* **Agent / Pair Programmer**: Operates within Antigravity safety guardrails (`.antigravity/hooks.json`), anti-hallucination graph planning (`.antigravity/graph.json`), and ADR invariants (`docs/adr/`).

---

### 3. Functional Requirements
* **FR-1 (Workspace Baseline)**: Maintain automated lifecycle guardrails (`branch-guard`, `shell-sandbox`, `lint-enforcer`, `knowledge-injector`, `open-pr-on-goal`), behavioural skills (`.agents/skills/`), and persistent AST/ADR memory substrate.
* **FR-2+ (Project Scope)**: *Pending definition — add Code Modernisation functional requirements here using `/to-prd` or `think-first` before coding.*

---

### 4. Non-Functional Requirements
* All changes flow through ephemeral feature branches with Conventional Commits (`git-guardrails`).
* All new code follows contract-first interfaces (`design-an-interface`) and Red-Green-Refactor (`tdd`).
* Changes undergo CodeRabbit review (`.coderabbit.yaml`) with cyclomatic complexity <= 10.
