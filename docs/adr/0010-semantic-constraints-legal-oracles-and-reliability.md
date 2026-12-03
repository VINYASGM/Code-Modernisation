# ADR-0010: Semantic Fidelity Constraints, Legal Oracle Channels, Governed Data Classes & Non-Destructive Reliability

- **Status**: Accepted
- **Date**: 2026-12-03
- **Authors**: User & Antigravity Agent
- **Tags**: #semantics #cobol #fortran #java #go #oracles #security #reliability #data-governance

---

## Context & Problem Statement
Translating COBOL and FORTRAN to Java or Go involves deep semantic divergences (`COMP-3`/signed overpunch/`ARITH` flags, EBCDIC collation, `REDEFINES`/`COMMON`/`EQUIVALENCE` overlays, column-major arrays, `StrictMath` vs `Math` 1-ULP variance, `goto`/implicit `SAVE`) alongside strict legal, privacy, latency, and fault-tolerance constraints. Furthermore, SyLares's SMT caveat shows that symbolic proofs verify only the extracted formal model, not guaranteed extraction fidelity, and running licensed z/OS on Hercules violates IBM licensing.

---

## Decision Outcome
Codify the following binding technical and operational constraints:

1. **Tiered, Tool-Grounded Neuro-Symbolic Execution**:
   - Use MCP iterative graph queries over pre-built AST/CFG/DFG/PDG/CPG stores rather than dumping estates into long-context windows.
   - Route tasks across tiered models (frontier models for complex multi-file refactoring; domain-specialized or self-hosted air-gapped models for legacy compilation efficiency with tighter deterministic decomposition).
   - Pair selective Z3 SMT proofs with mandatory execution oracles and spec-driven codecs (honoring SyLares's caveat).
2. **Source-to-Target Semantic Fidelity Contracts**:
   - Java COBOL decimals use `BigDecimal` with explicit scale & `RoundingMode` at every operation; Go COBOL decimals use audited fixed-point decimal packages (`shopspring/decimal`, `cockroachdb/apd`, or 64/128-bit fixed-point) with explicit truncation/overflow wrappers.
   - EBCDIC collation comparators and byte codecs protect `IF`, 88-level `THRU`, `SORT`, and coexistence files; byte-aliased `REDEFINES`/`EQUIVALENCE` use shared byte-buffer record views rather than unsafe casts.
   - FORTRAN Java targets account for JEP 306 strict IEEE-754 and `Math` vs `StrictMath` ULP bounds plus JNI BLAS/LAPACK wrappers when needed; Go targets use `complex64`/`complex128`, explicit 1D stride math, and `gonum`/CGO bindings where appropriate.
3. **Legal Legacy Oracle Channels & Air-Gap / NHI Security**:
   - Permit containerized `GFortran` and `GnuCOBOL 3.2` (with documented IBM Enterprise COBOL divergence boundaries), and connect enterprise estates legally to customer test LPARs, IBM ZD&T/zPDT, IBM Wazi as a Service, or capture-replay feeds—strictly forbidding Hercules + licensed z/OS.
   - Enforce enterprise SSO/MFA, Non-Human Identity (NHI) least-privilege for autonomous agents, and strict no-raw-PII barrier to external LLM endpoints across all **5 Governed Information Classes**.
4. **Non-Destructive Reliability & Empirical Performance**:
   - Enforce Isolated Parse Quarantine, Checkpointed Resumability, Graceful Offline Degradation (deterministic discovery/C4/SME review/audit/oracles work during LLM outages), and Futile-Cycle Termination.
   - Partition UX into 4 Nielsen latency tiers (`<=200ms`, `<=1–2s`, `3–10s` streamed, async factory queue) and derive runtime acceptance SLAs from measured SMF batch-window and CICS latency baselines.

---

## Invariants & Compliance Rules
1. Never use Hercules + licensed z/OS as an oracle backend.
2. Never send unmasked PII/PCI/PHI/taxpayer records to external LLM endpoints.
3. Never abort portfolio ingestion on a single corrupt legacy file; quarantine with exact diagnostics and continue.
4. Keep deterministic discovery, C4 graph inspection, SME rule validation, audit export, and existing oracle execution operational during external LLM outages.
