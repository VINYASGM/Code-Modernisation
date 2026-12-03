# ADR-0009: Dual-Surface UX Architecture & AI Discipline Allocation

- **Status**: Accepted
- **Date**: 2026-12-03
- **Authors**: User & Antigravity Agent
- **Tags**: #ux #dual-surface #ai-discipline #tri-pane #sme #audit

---

## Context & Problem Statement
Stakeholder analysis reveals that retiring mainframe/FORTRAN SMEs, business owners, and compliance auditors will not adopt IDEs or CLIs, while Day-2 Java/Go engineers reject browser-only editors disconnected from Git PRs and local debuggers. Furthermore, unstructured node-link graphs collapse past ~50 nodes, line-by-line text diffs fail under structural refactoring, flat failure logs hide systemic precision errors, and forcing LLMs into deterministic parsing or self-judging equivalence destroys trust and recall.

---

## Decision Outcome
1. **Dual-Surface Model with Synchronized Canonical State**:
   - Pair a collaborative **Web Control Plane** (Hybrid Object-Centric + Wave Navigation, Hierarchical C4 Clustered Canvas `<=15` nodes/zoom + synchronized Dependency Table, Tri-Pane Provenance Viewer with `SME View`/`Engineer View` presets, Zero-Jargon SME Micro-Validation Queue, Clustered Equivalence Diff & Byte/ULP Inspector, Faceted Hybrid Search, Audit Portal) with **IDE Extensions** (VS Code, IntelliJ) and a **Headless CLI / Git PR Bot**, backed by a single canonical state store so web rule sign-offs and IDE code commits never drift.
2. **Six Mandatory Trust & Governance UI Controls**:
   - Semantic Hazard & Provenance Badges; non-dismissible Verification Receipt Header Card; Interactive Blast-Radius & Slice-Boundary Selector (live Coupling Friction Meter); Live Agent Activity Timeline & FinOps Governor Bar; Variance Classification Drawer (dual-role signatures); and Legacy Drift Banner & Delta Diff Overlay.
3. **Strict AI Discipline Allocation**:
   - **Zero LLM** for parsing, AST/CFG/DFG, copybook/SYSLIB resolution, `REDEFINES` offsets, and deterministic blast-radius dependency queries.
   - **Grounded Generative AI** only for business-rule narration, Dynamic Glossary naming, idiomatic refactoring (constrained by deterministic AST/CPG filters & spec codecs), and adversarial input proposals.
   - **Deterministic Oracles + Z3 SMT** for equivalence verdicts; **Sovereign Human Judgment** for variance approval, slice boundaries, and cutover.

---

## Invariants & Compliance Rules
1. Web rule approvals and IDE/Git PR states must remain synchronized through the canonical control-plane state store.
2. Hybrid Search results must explicitly distinguish deterministic 100%-recall graph answers from ranked semantic similarity matches.
3. Every PR and slice gate must surface the non-dismissible Verification Receipt Header Card rather than a binary pass/fail badge.
4. No LLM may serve as the final judge of behavioral equivalence or perform ungrounded dependency/offset resolution.
