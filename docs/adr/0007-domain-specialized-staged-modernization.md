# ADR-0007: Domain-Specialized Semantic Cores, Staged Parity-Then-Refactor & Human-Gated Modernization

- **Status**: Accepted
- **Date**: 2026-12-03
- **Authors**: User & Antigravity Agent
- **Tags**: #architecture #cobol #fortran #java #go #equivalence #governance

---

## Context & Problem Statement
The project brief defines an end-to-end AI/agentic code modernization pipeline transforming legacy **COBOL** and **FORTRAN** codebases into modern **Java** or **Go** implementations while strictly preserving functionality (30% evaluation weight), alongside automation (25%), technical soundness (20%), scalability (15%), and traceability (10%).

Four embedded assumptions in naive modernization designs fail under scrutiny:
1. Treating COBOL and FORTRAN as candidates for a single uniform translation core, despite nearly disjoint runtime semantics (I/O-bound base-10 decimal / EBCDIC / JCL-CICS-IMS-VSAM-DB2 vs compute-bound base-2 IEEE-754 / column-major arrays / `COMMON`-`EQUIVALENCE` / BLAS-LAPACK-MPI-OpenMP).
2. Treating Java and Go as interchangeable targets across all workloads without accounting for native `BigDecimal` (Java), missing native decimals in Go (requiring audited packages like `shopspring/decimal` or `cockroachdb/apd`), and HPC FORTRAN constraints.
3. Attempting single-pass translation that simultaneously preserves Hyrum's Law quirks/truncation and produces idiomatic cloud-native OO/Go code—which yields either unmaintainable "JOBOL"/"Fortran-in-Go" or silent behavioral drift.
4. Equating automation with zero-human autonomous cutover, which conflicts with EU DORA, EU AI Act, SOX ITGC, Indian RBI, and aerospace assurance mandates.

---

## Decision Outcome
Adopt a **Layered, Staged, Human-Gated Architecture**:

1. **Shared Meta-Layers, Strictly Domain-Specialized Cores**:
   - Share orchestration, canonical traceability, Variance Ledger, equivalence governance, review UX, and CI/CD packaging.
   - Strictly isolate parsers, semantic analyzers, binary/EBCDIC/array codecs, and equivalence oracles into separate `COBOL` and `FORTRAN` domain cores.
2. **Explicit Target Positioning**:
   - `COBOL -> Java`: Primary core-enterprise refactoring (`BigDecimal`, JVM enterprise/batch).
   - `COBOL -> Go`: Elastic cloud-native microservice slice extraction (audited `shopspring/decimal` or `cockroachdb/apd`).
   - `FORTRAN -> Java / Go`: Enterprise-embedded computational engines, with transparent architectural advisories recommending hybrid wrapping or C++/Kokkos when heavy HPC kernels (SIMD, GPU offload, non-GC latency, strided arrays) are detected.
3. **Decoupled Multi-Stage Pipeline with Variance Ledger**:
   - Stage A: Lock an **executable legacy behavioral oracle** first.
   - Stage B: Synthesize parity baseline and verify **semantic parity** via the domain-specialized oracle.
   - Stage C: Record any intentional behavioral changes (Hyrum's Law departures, defect fixes) in an explicit **Variance Ledger**.
   - Stage D: Perform **idiomatic refactoring** into clean Java or Go under continuous test lock.
4. **High-Leverage Human Approval Gates**:
   - Eliminate mechanical toil via AI/automation while enforcing explicit human sign-off gates for wave/dependency mapping, Variance Ledger entries, and equivalence/cutover approval.

---

## Invariants & Compliance Rules
1. No shared COBOL/FORTRAN parser, numeric codec, or equivalence comparator—each legacy domain must own its semantic core and oracle.
2. Go targets handling COBOL base-10 decimals must never use `float64`; they must use an audited fixed-point decimal package (`shopspring/decimal` or `cockroachdb/apd`).
3. Intentional departures from legacy behavior must be logged in the Variance Ledger and approved rather than silently altered during translation.
4. Production cutover and dependency boundary mappings require explicit human gate approval.
