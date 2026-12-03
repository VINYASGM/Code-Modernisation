# ADR-0008: Neuro-Symbolic Control Plane, Workload Fitness Gate, Dual Cartridges & Diamond Verification

- **Status**: Accepted
- **Date**: 2026-12-03
- **Authors**: User & Antigravity Agent
- **Tags**: #architecture #neuro-symbolic #verification #smt #cpg #cartridges #provenance

---

## Context & Problem Statement
Pure LLM syntax translation is rapidly commoditizing and fails enterprise modernization bars due to dependency hallucinations, circular AI-generated self-testing, misfit target routing (e.g., forcing HPC FORTRAN or ultra-stable mainframe cores into suboptimal pure Java/Go rewrites), and lack of regulator-ready provenance.

To achieve durable product differentiation and meet enterprise risk/audit mandates, the system must operate as an **Evidence-Driven, Neuro-Symbolic Modernization and Verification Control Plane**.

---

## Decision Outcome
Adopt the following five foundational architectural tenets extending [`ADR-0007`](file:///c:/Users/Vinyas%20G%20M/OneDrive/Desktop/Code%20Modernisation/docs/adr/0007-domain-specialized-staged-modernization.md):

1. **Deterministic Grounding Before Generative Action**:
   - Construct a queryable deterministic knowledge model from compiler-aware parsing (AST, CFG, DFG/PDG, CPG), build metadata (compiler options, copybook/module search paths), and runtime telemetry (SMF, batch scheduler, profiler traces).
   - Restrict probabilistic LLMs to narrating verified facts, synthesizing adversarial edge-case inputs, proposing idiomatic refactorings, and bounded surgical repair—never inventing dependencies or guessing data contracts.
2. **Verification-First "Diamond" Execution**:
   - Measure equivalence continuously via: (a) observed/sandboxed legacy execution oracles and golden-master I/O captures, (b) spec-driven binary/EBCDIC/packed-decimal/IEEE-754 codecs, (c) structural CPG filters, and (d) tractable SMT formal equivalence proofs—eliminating circular self-testing.
3. **Two-Phase Separation of Parity from Evolution**:
   - Strictly separate behavioral equivalence (exact legacy compliance including documented Hyrum's Law quirks), idiomatic refactoring (zero-lock-in Java/Go under continuous test lock), and intentional business-logic evolution (formally approved in the Variance Ledger).
4. **Dual-Domain Specialization Under a Shared Assurance Core**:
   - Pair the shared verification/traceability/governance/CI-CD Control Plane with specialized Language & Runtime Cartridges (**COBOL/Mainframe Cartridge** and **Computational FORTRAN Cartridge**), front-ended by an upfront **Workload Fitness Gate** that routes HPC or ultra-stable mainframe workloads toward hybrid wrapping or alternate targets when Java/Go is suboptimal.
5. **Human-Verification Leverage & Regulator-Ready Lineage**:
   - Maintain immutable bidirectional provenance linking every fine-grained legacy clause (e.g., a `COMP-3` rounding rule) to modern symbols, Diamond test evidence, SoD approvals, and containerized OCI deployment hashes.

---

## Invariants & Compliance Rules
1. Every generative agent step must cite deterministic AST/PDG/metadata nodes; ungrounded dependency assertions are invalid.
2. Circular verification (LLM assertions tested solely against LLM-generated code) is prohibited; equivalence must pass through the Diamond verification layers.
3. Every migration unit must pass the Workload Fitness Gate before code synthesis begins.
4. Provenance chains must connect legacy source clauses end-to-end to the resulting build/container digest.
