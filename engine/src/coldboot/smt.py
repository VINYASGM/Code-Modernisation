"""Bounded deterministic Z3 SMT equivalence verifier for LOANACC."""

from __future__ import annotations

import z3  # type: ignore[import-untyped]

from .models import GoRevision, SmtCheckResult
from .store import utc_now_iso

PROPERTY_SPEC = (
    "∀ P ∈ [0.01, 999999999.99], r ∈ [0, 0.99999], m ∈ [1, 999], d ∈ [0, 999]: "
    "COBOL_Output(P,r,m,d) = Go_Output(P,r,m,d)"
)


def build_loanacc_smtlib2(revision: GoRevision) -> str:
    go_half_up = revision != "v1"
    go_gte = revision == "v3"
    go_interest_expr = (
        "(ite (>= (* 2 r) denom) (+ q 1) q)"
        if go_half_up
        else "(ite (> (* 2 r) denom) (+ q 1) (ite (and (= (* 2 r) denom) (not (= (mod q 2) 0))) (+ q 1) q))"
    )
    go_op = ">=" if go_gte else ">"
    return f"""; ColdBoot Z3 SMT-LIB2 Fixed-Point Equivalence Query (Revision {revision})
(set-logic QF_NIA)

(declare-const principal Int) ; scaled x100 (PIC S9(9)V99 COMP-3)
(declare-const rate Int)      ; scaled x100000 (PIC 9V9(5) COMP-3)
(declare-const term Int)      ; months [1..999]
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

; Go Target Rounding ({"RoundHalfUp" if go_half_up else "RoundHalfEven"})
(define-fun go_interest () Int
  {go_interest_expr})

; COBOL Late Fee (inclusive >= 10000.00 = 1000000 cents)
(define-fun cobol_late_fee () Int
  (ite (> days_late 15) (ite (>= principal 1000000) 5000 2500) 0))

; Go Late Fee ({"Gte 10000.00" if go_gte else "Gt 10000.00"})
(define-fun go_late_fee () Int
  (ite (> days_late 15) (ite ({go_op} principal 1000000) 5000 2500) 0))

; Negation of behavioral equivalence (UNSAT => formally equivalent across entire domain)
(assert (or (not (= cobol_interest go_interest))
            (not (= cobol_late_fee go_late_fee))))

(check-sat)
(get-model)
"""


def run_z3_equivalence_check(
    revision: GoRevision, timeout_ms: int = 5000
) -> SmtCheckResult:
    """Execute Z3 in-process with pinned seed and strict timeout."""
    checked_at = utc_now_iso()
    smt_lib2 = build_loanacc_smtlib2(revision)
    solver = z3.Solver()
    solver.set(timeout=timeout_ms, random_seed=42)

    principal = z3.Int("principal")
    rate = z3.Int("rate")
    term = z3.Int("term")
    days_late = z3.Int("days_late")

    solver.add(principal >= 1, principal <= 99_999_999_999)
    solver.add(rate >= 0, rate <= 99_999)
    solver.add(term >= 1, term <= 999)
    solver.add(days_late >= 0, days_late <= 999)

    denom = 1_200_000
    num = principal * rate * term
    q = num / denom
    r = num % denom

    cobol_interest = z3.If(2 * r >= denom, q + 1, q)
    if revision != "v1":
        go_interest = z3.If(2 * r >= denom, q + 1, q)
    else:
        go_interest = z3.If(
            2 * r > denom,
            q + 1,
            z3.If(z3.And(2 * r == denom, q % 2 != 0), q + 1, q),
        )

    cobol_late_fee = z3.If(days_late > 15, z3.If(principal >= 1_000_000, 5000, 2500), 0)
    if revision == "v3":
        go_late_fee = z3.If(
            days_late > 15, z3.If(principal >= 1_000_000, 5000, 2500), 0
        )
    else:
        go_late_fee = z3.If(days_late > 15, z3.If(principal > 1_000_000, 5000, 2500), 0)

    solver.add(z3.Or(cobol_interest != go_interest, cobol_late_fee != go_late_fee))
    outcome = solver.check()
    version = z3.get_version_string()

    if outcome == z3.unsat:
        return SmtCheckResult(
            status="UNSAT_EQUIVALENT",
            solverAvailable=True,
            solverVersion=f"z3-solver {version}",
            property=PROPERTY_SPEC,
            smtLib2=smt_lib2,
            rawOutput="unsat",
            checkedAt=checked_at,
        )
    if outcome == z3.sat:
        model_str = str(solver.model())
        return SmtCheckResult(
            status="SAT_COUNTEREXAMPLE",
            solverAvailable=True,
            solverVersion=f"z3-solver {version}",
            property=PROPERTY_SPEC,
            smtLib2=smt_lib2,
            rawOutput=f"sat\n{model_str}",
            checkedAt=checked_at,
        )
    return SmtCheckResult(
        status="ERROR",
        solverAvailable=True,
        solverVersion=f"z3-solver {version}",
        property=PROPERTY_SPEC,
        smtLib2=smt_lib2,
        rawOutput=f"unknown: {solver.reason_unknown()}",
        checkedAt=checked_at,
    )
