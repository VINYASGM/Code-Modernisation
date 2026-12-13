import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { GoRevision } from '../../web/src/engine/types.ts';
import type { ServerConfig } from '../config.ts';
import type { SmtCheckResult } from '../types.ts';
import { detectToolchains, runBinary } from './toolchains.ts';

export function buildLoanAccSmtLib2(revision: GoRevision): string {
  const goUsesHalfUp = revision !== 'v1';
  const goUsesGte = revision === 'v3';

  return `; ColdBoot Z3 SMT-LIB2 Fixed-Point Equivalence Query (Revision ${revision})
(set-logic QF_NIA)

(declare-const principal Int) ; scaled x100 (PIC S9(9)V99 COMP-3)
(declare-const rate Int)      ; scaled x100000 (PIC 9V9(5) COMP-3)
(declare-const term Int)      ; months [0..999]
(declare-const days_late Int) ; days past due [0..999]

(assert (and (>= principal 1) (<= principal 99999999999)))
(assert (and (>= rate 0) (<= rate 99999)))
(assert (and (>= term 1) (<= term 999)))
(assert (and (>= days_late 0) (<= days_late 999)))

(define-fun denom () Int 1200000)
(define-fun num () Int (* principal (* rate term)))
(define-fun q () Int (div num denom))
(define-fun r () Int (mod num denom))

; COBOL IBM ROUNDED (half-up)
(define-fun cobol_interest () Int
  (ite (>= (* 2 r) denom) (+ q 1) q))

; Go Target Rounding (${goUsesHalfUp ? 'RoundHalfUp' : 'RoundHalfEven'})
(define-fun go_interest () Int
  ${
    goUsesHalfUp
      ? '(ite (>= (* 2 r) denom) (+ q 1) q)'
      : '(ite (> (* 2 r) denom) (+ q 1) (ite (and (= (* 2 r) denom) (not (= (mod q 2) 0))) (+ q 1) q))'
  })

; COBOL Late Fee (inclusive >= 10000.00 = 1000000 cents)
(define-fun cobol_late_fee () Int
  (ite (> days_late 15) (ite (>= principal 1000000) 5000 2500) 0))

; Go Late Fee (${goUsesGte ? 'Gte 10000.00' : 'Gt 10000.00'})
(define-fun go_late_fee () Int
  (ite (> days_late 15) (ite (${goUsesGte ? '>=' : '>'} principal 1000000) 5000 2500) 0))

; Negation of behavioral equivalence (UNSAT => formally equivalent across entire domain)
(assert (or (not (= cobol_interest go_interest))
            (not (= cobol_late_fee go_late_fee))))

(check-sat)
(get-model)
`;
}

export async function runZ3EquivalenceCheck(params: {
  revision: GoRevision;
  config: ServerConfig;
}): Promise<SmtCheckResult> {
  const checkedAt = new Date().toISOString();
  const property =
    '∀ P ∈ [0.01, 999999999.99], r ∈ [0, 0.99999], m ∈ [1, 999], d ∈ [0, 999]: COBOL_Output(P,r,m,d) = Go_Output(P,r,m,d)';
  const smtLib2 = buildLoanAccSmtLib2(params.revision);
  const toolchains = await detectToolchains(params.config);

  if (!toolchains.z3.available) {
    return {
      status: 'UNRUN',
      solverAvailable: false,
      solverVersion: null,
      property,
      smtLib2,
      rawOutput: null,
      checkedAt,
    };
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coldboot-z3-'));
  try {
    const queryPath = path.join(tmpDir, 'equivalence.smt2');
    await fs.writeFile(queryPath, smtLib2, 'utf8');
    const execRes = await runBinary('z3', ['-smt2', queryPath], {
      cwd: tmpDir,
      timeoutMs: params.config.executionTimeoutMs,
    });

    const out = execRes.stdout.trim();
    if (out.startsWith('unsat')) {
      return {
        status: 'UNSAT_EQUIVALENT',
        solverAvailable: true,
        solverVersion: toolchains.z3.version,
        property,
        smtLib2,
        rawOutput: out,
        checkedAt,
      };
    }
    if (out.startsWith('sat')) {
      return {
        status: 'SAT_COUNTEREXAMPLE',
        solverAvailable: true,
        solverVersion: toolchains.z3.version,
        property,
        smtLib2,
        rawOutput: out,
        checkedAt,
      };
    }

    return {
      status: 'ERROR',
      solverAvailable: true,
      solverVersion: toolchains.z3.version,
      property,
      smtLib2,
      rawOutput: execRes.stderr || out,
      checkedAt,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
