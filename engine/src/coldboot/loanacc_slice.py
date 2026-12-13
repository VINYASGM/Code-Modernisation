"""Stage 1 LOANACC benchmark fixtures, exact integer COMP-3 oracle, and repair specs."""

from __future__ import annotations

import json
from decimal import Decimal, ROUND_HALF_EVEN, ROUND_HALF_UP
from pathlib import Path

from .models import (
    BusinessRule,
    CobolHazard,
    GoRevision,
    OracleOutput,
    RepairDiffLine,
    RepairProposal,
    TestVectorInput,
    TestVectorSpec,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
CORPUS_DIR = REPO_ROOT / "corpus" / "loanacc"

SAMPLE_COBOL_FILENAME = "LOANACC.cbl"
SAMPLE_COPYBOOK_FILENAME = "LOANREC.cpy"
DEFAULT_COMPILER_FLAGS = "-std=ibm -ftruncate"

MAX_PIC_9V2_CENTS = 99_999_999_999
HIGH_BALANCE_LIMIT_CENTS = 1_000_000
STANDARD_LATE_FEE_CENTS = 2500
HIGH_BALANCE_LATE_FEE_CENTS = 5000


def load_sample_cobol_source() -> str:
    return (CORPUS_DIR / SAMPLE_COBOL_FILENAME).read_text(encoding="utf-8").rstrip("\n")


def load_sample_copybook_source() -> str:
    return (
        (CORPUS_DIR / SAMPLE_COPYBOOK_FILENAME).read_text(encoding="utf-8").rstrip("\n")
    )


def load_boundary_vectors() -> list[TestVectorSpec]:
    raw = json.loads((CORPUS_DIR / "vectors.json").read_text(encoding="utf-8"))
    return [TestVectorSpec.model_validate(item) for item in raw]


COBOL_HAZARDS: list[CobolHazard] = [
    CobolHazard(
        id="H1",
        line=15,
        endLine=18,
        severity="high",
        category="COMP-3 Packed Decimal & SYSLIB Copybook",
        title="Packed decimal precision & external COPY LOANREC dependency",
        explanation=(
            "PIC S9(9)V99 COMP-3 stores exact base-10 digits in binary-coded decimal. "
            "Translating to IEEE-754 float64 introduces binary drift; target Go must use "
            "scaled fixed-point integer arithmetic (cobolrt.Decimal)."
        ),
        relatedRuleIds=["RULE-01", "RULE-02"],
    ),
    CobolHazard(
        id="H2",
        line=36,
        endLine=39,
        severity="high",
        category="IBM ROUNDED Semantic Mode",
        title="Half-away-from-zero rounding (IBM ROUNDED) vs banker rounding",
        explanation=(
            "Enterprise COBOL COMPUTE ... ROUNDED rounds exact .005 midpoints away from zero "
            "(Half-Up). Default Go banker rounding (Half-Even) diverges by 0.01 whenever the "
            "preceding cent digit is even."
        ),
        relatedRuleIds=["RULE-03"],
    ),
    CobolHazard(
        id="H3",
        line=46,
        endLine=53,
        severity="medium",
        category="Inclusive Threshold Comparison",
        title="Inclusive >= 10,000.00 high-balance late fee boundary",
        explanation=(
            "Late fee escalation triggers strictly after 15 grace days (LN-DAYS-LATE > 15) "
            "and inclusively at LN-PRINCIPAL >= 10000.00. A strict > operator misclassifies "
            "exact $10,000.00 accounts by $25.00."
        ),
        relatedRuleIds=["RULE-04"],
    ),
    CobolHazard(
        id="H4",
        line=60,
        endLine=66,
        severity="high",
        category="ON SIZE ERROR Overflow Guard",
        title="Fixed-width PIC S9(9)V99 overflow saturation guard",
        explanation=(
            "When total due exceeds 999,999,999.99, COBOL triggers ON SIZE ERROR, sets "
            'LN-SIZE-ERROR-FLAG = "Y", tags tier OVERFLOW, and zeroes LN-OUT-TOTAL-DUE.'
        ),
        relatedRuleIds=["RULE-05"],
    ),
]

BUSINESS_RULES: list[BusinessRule] = [
    BusinessRule(
        id="RULE-01",
        title="Record Schema & Zero/Non-Positive Short-Circuit",
        plainLanguage=(
            "Initialize outputs to zero with STANDARD tier. If principal is zero/negative "
            "or term months is zero, return immediately without interest or fees."
        ),
        formula="LN-PRINCIPAL <= 0 OR LN-TERM-MONTHS = 0 => total = 0.00, tier = STANDARD",
        cobolLineRange=(21, 28),
        goLineRange=(15, 24),
        extractionConfidence="Source-grounded (exact AST)",
        hazardIds=["H1"],
    ),
    BusinessRule(
        id="RULE-02",
        title="Fixed-Point COMP-3 Decimal Scaling",
        plainLanguage=(
            "Represent monetary balances with exact 2-decimal fixed-point precision and "
            "annual rates with 5-decimal precision via cobolrt."
        ),
        formula="PIC S9(9)V99 COMP-3 -> cobolrt.Decimal(scale=2)",
        cobolLineRange=(15, 18),
        goLineRange=(8, 14),
        extractionConfidence="Source-grounded (COPY LOANREC)",
        hazardIds=["H1"],
    ),
    BusinessRule(
        id="RULE-03",
        title="Simple Interest Accrual with IBM ROUNDED (Half-Up)",
        plainLanguage=(
            "Calculate accrued interest as (Principal × AnnualRate × TermMonths) / 12 "
            "and round to cents using half-away-from-zero semantics."
        ),
        formula="interest = ROUND_HALF_UP((P * r * m) / 12, 2)",
        cobolLineRange=(35, 43),
        goLineRange=(26, 36),
        extractionConfidence="Source-grounded (1000-COMPUTE-INTEREST)",
        hazardIds=["H2"],
    ),
    BusinessRule(
        id="RULE-04",
        title="Delinquency Grace Period & Balance-Tiered Late Fee",
        plainLanguage=(
            "Apply no fee through 15 days late. Past 15 days, charge $50.00 (HIGH_BALANCE) "
            "if principal >= $10,000.00, else $25.00 (STANDARD)."
        ),
        formula="daysLate > 15 ? (principal >= 10000.00 ? 50.00 : 25.00) : 0.00",
        cobolLineRange=(45, 54),
        goLineRange=(38, 49),
        extractionConfidence="Source-grounded (2000-COMPUTE-LATE-FEE)",
        hazardIds=["H3"],
    ),
    BusinessRule(
        id="RULE-05",
        title="Total Aggregation & PIC S9(9)V99 Size-Error Guard",
        plainLanguage=(
            "Sum principal, interest, and late fee. If the result exceeds 999,999,999.99, "
            "set sizeError = true, tier = OVERFLOW, and zero totalDue."
        ),
        formula="total = P + interest + lateFee; if total > 999999999.99 => SIZE ERROR",
        cobolLineRange=(56, 66),
        goLineRange=(51, 63),
        extractionConfidence="Source-grounded (3000-AGGREGATE-TOTAL)",
        hazardIds=["H4"],
    ),
]

GENERATED_GO_REVISIONS: dict[GoRevision, str] = {
    "v1": """package loanacc

import (
\t"coldboot/cobolrt"
)

// Generated from LOANACC.cbl + LOANREC.cpy (rev v1)
type LoanInput struct {
\tPrincipal  cobolrt.Decimal // PIC S9(9)V99 COMP-3
\tAnnualRate cobolrt.Decimal // PIC 9V9(5) COMP-3
\tTermMonths int
\tDaysLate   int
}

type LoanOutput struct {
\tInterest    cobolrt.Decimal
\tLateFee     cobolrt.Decimal
\tTotalDue    cobolrt.Decimal
\tSizeError   bool
\tTierApplied string
}

func ComputeLoanAccrual(in LoanInput) LoanOutput {
\tout := LoanOutput{TierApplied: "STANDARD"}
\tif in.Principal.LessOrEqualZero() || in.TermMonths <= 0 {
\t\treturn out
\t}

\t// RULE-03: Interest accrual (1000-COMPUTE-INTEREST)
\tmonths := cobolrt.FromInt(in.TermMonths)
\trawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)
\t// BUG (rev v1): RoundHalfEven diverges from IBM ROUNDED on even .005 midpoints
\tout.Interest = rawInterest.RoundHalfEven(2)
\tif out.Interest.ExceedsMax9V2() {
\t\tout.SizeError = true
\t\tout.TierApplied = "OVERFLOW"
\t\tout.Interest = cobolrt.Zero()
\t\treturn out
\t}

\t// RULE-04: Delinquency & tiered late fee (2000-COMPUTE-LATE-FEE)
\tif in.DaysLate > 15 {
\t\t// BUG (rev v1): strict Gt misses exact 10000.00 boundary
\t\tif in.Principal.Gt(cobolrt.MustParse("10000.00")) {
\t\t\tout.LateFee = cobolrt.MustParse("50.00")
\t\t\tout.TierApplied = "HIGH_BALANCE"
\t\t} else {
\t\t\tout.LateFee = cobolrt.MustParse("25.00")
\t\t\tout.TierApplied = "STANDARD"
\t\t}
\t}

\t// RULE-05: Aggregation & ON SIZE ERROR guard (3000-AGGREGATE-TOTAL)
\ttotal := in.Principal.Add(out.Interest).Add(out.LateFee)
\tif total.ExceedsMax9V2() {
\t\tout.SizeError = true
\t\tout.TierApplied = "OVERFLOW"
\t\tout.TotalDue = cobolrt.Zero()
\t\treturn out
\t}
\tout.TotalDue = total
\treturn out
}""",
    "v2": """package loanacc

import (
\t"coldboot/cobolrt"
)

// Generated from LOANACC.cbl + LOANREC.cpy (rev v2 · Repair Attempt 1 applied)
type LoanInput struct {
\tPrincipal  cobolrt.Decimal // PIC S9(9)V99 COMP-3
\tAnnualRate cobolrt.Decimal // PIC 9V9(5) COMP-3
\tTermMonths int
\tDaysLate   int
}

type LoanOutput struct {
\tInterest    cobolrt.Decimal
\tLateFee     cobolrt.Decimal
\tTotalDue    cobolrt.Decimal
\tSizeError   bool
\tTierApplied string
}

func ComputeLoanAccrual(in LoanInput) LoanOutput {
\tout := LoanOutput{TierApplied: "STANDARD"}
\tif in.Principal.LessOrEqualZero() || in.TermMonths <= 0 {
\t\treturn out
\t}

\t// RULE-03: Interest accrual (1000-COMPUTE-INTEREST)
\tmonths := cobolrt.FromInt(in.TermMonths)
\trawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)
\t// REPAIRED (Attempt 1): IBM COBOL ROUNDED uses half-away-from-zero
\tout.Interest = rawInterest.RoundHalfUp(2)
\tif out.Interest.ExceedsMax9V2() {
\t\tout.SizeError = true
\t\tout.TierApplied = "OVERFLOW"
\t\tout.Interest = cobolrt.Zero()
\t\treturn out
\t}

\t// RULE-04: Delinquency & tiered late fee (2000-COMPUTE-LATE-FEE)
\tif in.DaysLate > 15 {
\t\t// BUG (rev v2): strict Gt misses exact 10000.00 boundary
\t\tif in.Principal.Gt(cobolrt.MustParse("10000.00")) {
\t\t\tout.LateFee = cobolrt.MustParse("50.00")
\t\t\tout.TierApplied = "HIGH_BALANCE"
\t\t} else {
\t\t\tout.LateFee = cobolrt.MustParse("25.00")
\t\t\tout.TierApplied = "STANDARD"
\t\t}
\t}

\t// RULE-05: Aggregation & ON SIZE ERROR guard (3000-AGGREGATE-TOTAL)
\ttotal := in.Principal.Add(out.Interest).Add(out.LateFee)
\tif total.ExceedsMax9V2() {
\t\tout.SizeError = true
\t\tout.TierApplied = "OVERFLOW"
\t\tout.TotalDue = cobolrt.Zero()
\t\treturn out
\t}
\tout.TotalDue = total
\treturn out
}""",
    "v3": """package loanacc

import (
\t"coldboot/cobolrt"
)

// Generated from LOANACC.cbl + LOANREC.cpy (rev v3 · Repair Attempts 1 & 2 verified)
type LoanInput struct {
\tPrincipal  cobolrt.Decimal // PIC S9(9)V99 COMP-3
\tAnnualRate cobolrt.Decimal // PIC 9V9(5) COMP-3
\tTermMonths int
\tDaysLate   int
}

type LoanOutput struct {
\tInterest    cobolrt.Decimal
\tLateFee     cobolrt.Decimal
\tTotalDue    cobolrt.Decimal
\tSizeError   bool
\tTierApplied string
}

func ComputeLoanAccrual(in LoanInput) LoanOutput {
\tout := LoanOutput{TierApplied: "STANDARD"}
\tif in.Principal.LessOrEqualZero() || in.TermMonths <= 0 {
\t\treturn out
\t}

\t// RULE-03: Interest accrual (1000-COMPUTE-INTEREST)
\tmonths := cobolrt.FromInt(in.TermMonths)
\trawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)
\t// REPAIRED (Attempt 1): IBM COBOL ROUNDED uses half-away-from-zero
\tout.Interest = rawInterest.RoundHalfUp(2)
\tif out.Interest.ExceedsMax9V2() {
\t\tout.SizeError = true
\t\tout.TierApplied = "OVERFLOW"
\t\tout.Interest = cobolrt.Zero()
\t\treturn out
\t}

\t// RULE-04: Delinquency & tiered late fee (2000-COMPUTE-LATE-FEE)
\tif in.DaysLate > 15 {
\t\t// REPAIRED (Attempt 2): inclusive >= matches COBOL LN-PRINCIPAL >= WS-HIGH-BAL-LIMIT
\t\tif in.Principal.Gte(cobolrt.MustParse("10000.00")) {
\t\t\tout.LateFee = cobolrt.MustParse("50.00")
\t\t\tout.TierApplied = "HIGH_BALANCE"
\t\t} else {
\t\t\tout.LateFee = cobolrt.MustParse("25.00")
\t\t\tout.TierApplied = "STANDARD"
\t\t}
\t}

\t// RULE-05: Aggregation & ON SIZE ERROR guard (3000-AGGREGATE-TOTAL)
\ttotal := in.Principal.Add(out.Interest).Add(out.LateFee)
\tif total.ExceedsMax9V2() {
\t\tout.SizeError = true
\t\tout.TierApplied = "OVERFLOW"
\t\tout.TotalDue = cobolrt.Zero()
\t\treturn out
\t}
\tout.TotalDue = total
\treturn out
}""",
}

REPAIR_PROPOSALS: dict[str, RepairProposal] = {
    "v1": RepairProposal(
        id="REP-01",
        attemptIndex=1,
        targetRevision="v1",
        nextRevision="v2",
        ruleId="RULE-03",
        title="Switch Go rounding mode from RoundHalfEven to IBM RoundHalfUp",
        affectedVectorIds=["TV-07", "TV-14", "TV-22"],
        mismatchExplanation=(
            "Three rounding-midpoint vectors (TV-07, TV-14, TV-22) under-report interest and "
            "totalDue by -$0.01. Generated Go invokes cobolrt.RoundHalfEven(2), whereas IBM COBOL "
            "COMPUTE ... ROUNDED (LOANACC.cbl L37) always rounds .xx5 away from zero."
        ),
        rationale=(
            "Replace rawInterest.RoundHalfEven(2) with rawInterest.RoundHalfUp(2) on loanacc.go "
            "line 33 while keeping LOANACC.cbl completely untouched."
        ),
        cobolLine=37,
        goLine=33,
        diff=[
            RepairDiffLine(
                type="context",
                lineNumber=31,
                text="\trawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)",
            ),
            RepairDiffLine(
                type="remove",
                lineNumber=33,
                text="\tout.Interest = rawInterest.RoundHalfEven(2)",
            ),
            RepairDiffLine(
                type="add",
                lineNumber=33,
                text="\tout.Interest = rawInterest.RoundHalfUp(2)",
            ),
            RepairDiffLine(
                type="context",
                lineNumber=34,
                text="\tif out.Interest.ExceedsMax9V2() {",
            ),
        ],
    ),
    "v2": RepairProposal(
        id="REP-02",
        attemptIndex=2,
        targetRevision="v2",
        nextRevision="v3",
        ruleId="RULE-04",
        title="Align high-balance late fee threshold from strict > to inclusive >=",
        affectedVectorIds=["TV-19", "TV-26"],
        mismatchExplanation=(
            "Two exact-threshold vectors (TV-19, TV-26) with principal = $10,000.00 and "
            "daysLate > 15 diverge by -$25.00 on lateFee and totalDue. LOANACC.cbl line 47 "
            "specifies inclusive LN-PRINCIPAL >= WS-HIGH-BAL-LIMIT ($50.00 surcharge)."
        ),
        rationale=(
            'Change in.Principal.Gt(cobolrt.MustParse("10000.00")) to '
            'in.Principal.Gte(cobolrt.MustParse("10000.00")) on loanacc.go line 44.'
        ),
        cobolLine=47,
        goLine=44,
        diff=[
            RepairDiffLine(
                type="context", lineNumber=42, text="\tif in.DaysLate > 15 {"
            ),
            RepairDiffLine(
                type="remove",
                lineNumber=44,
                text='\t\tif in.Principal.Gt(cobolrt.MustParse("10000.00")) {',
            ),
            RepairDiffLine(
                type="add",
                lineNumber=44,
                text='\t\tif in.Principal.Gte(cobolrt.MustParse("10000.00")) {',
            ),
            RepairDiffLine(
                type="context",
                lineNumber=45,
                text='\t\t\tout.LateFee = cobolrt.MustParse("50.00")',
            ),
        ],
    ),
}


def _to_cents(amount: float) -> int:
    return int(
        (Decimal(str(amount)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    )


def _to_rate_scaled5(rate: float) -> int:
    return int(
        (Decimal(str(rate)) * 100_000).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    )


def _divide_rounded_cents(numerator: int, denominator: int, mode: str) -> int:
    val = Decimal(numerator) / Decimal(denominator)
    rounding = ROUND_HALF_UP if mode == "half-up" else ROUND_HALF_EVEN
    return int(val.quantize(Decimal("1"), rounding=rounding))


def evaluate_cobol_oracle(inp: TestVectorInput) -> OracleOutput:
    """Immutable IBM COBOL reference semantics for LOANACC.cbl."""
    principal_cents = _to_cents(inp.principal)
    if principal_cents <= 0 or inp.termMonths <= 0:
        return OracleOutput(
            interest=0.0,
            lateFee=0.0,
            totalDue=0.0,
            sizeError=False,
            tierApplied="STANDARD",
        )

    rate_scaled = _to_rate_scaled5(inp.annualRate)
    numerator = principal_cents * rate_scaled * inp.termMonths
    interest_cents = _divide_rounded_cents(numerator, 1_200_000, "half-up")
    if interest_cents > MAX_PIC_9V2_CENTS:
        return OracleOutput(
            interest=0.0,
            lateFee=0.0,
            totalDue=0.0,
            sizeError=True,
            tierApplied="OVERFLOW",
        )

    late_fee_cents = 0
    tier: str = "STANDARD"
    if inp.daysLate > 15:
        if principal_cents >= HIGH_BALANCE_LIMIT_CENTS:
            late_fee_cents = HIGH_BALANCE_LATE_FEE_CENTS
            tier = "HIGH_BALANCE"
        else:
            late_fee_cents = STANDARD_LATE_FEE_CENTS
            tier = "STANDARD"

    total_cents = principal_cents + interest_cents + late_fee_cents
    if total_cents > MAX_PIC_9V2_CENTS:
        return OracleOutput(
            interest=interest_cents / 100.0,
            lateFee=late_fee_cents / 100.0,
            totalDue=0.0,
            sizeError=True,
            tierApplied="OVERFLOW",
        )

    return OracleOutput(
        interest=interest_cents / 100.0,
        lateFee=late_fee_cents / 100.0,
        totalDue=total_cents / 100.0,
        sizeError=False,
        tierApplied=tier,  # type: ignore[arg-type]
    )


def evaluate_go_revision(inp: TestVectorInput, revision: GoRevision) -> OracleOutput:
    """Deterministic evaluator for Go target revisions v1, v2, and v3."""
    principal_cents = _to_cents(inp.principal)
    if principal_cents <= 0 or inp.termMonths <= 0:
        return OracleOutput(
            interest=0.0,
            lateFee=0.0,
            totalDue=0.0,
            sizeError=False,
            tierApplied="STANDARD",
        )

    rate_scaled = _to_rate_scaled5(inp.annualRate)
    numerator = principal_cents * rate_scaled * inp.termMonths
    mode = "half-even" if revision == "v1" else "half-up"
    interest_cents = _divide_rounded_cents(numerator, 1_200_000, mode)
    if interest_cents > MAX_PIC_9V2_CENTS:
        return OracleOutput(
            interest=0.0,
            lateFee=0.0,
            totalDue=0.0,
            sizeError=True,
            tierApplied="OVERFLOW",
        )

    late_fee_cents = 0
    tier: str = "STANDARD"
    if inp.daysLate > 15:
        is_high = (
            principal_cents >= HIGH_BALANCE_LIMIT_CENTS
            if revision == "v3"
            else principal_cents > HIGH_BALANCE_LIMIT_CENTS
        )
        if is_high:
            late_fee_cents = HIGH_BALANCE_LATE_FEE_CENTS
            tier = "HIGH_BALANCE"
        else:
            late_fee_cents = STANDARD_LATE_FEE_CENTS
            tier = "STANDARD"

    total_cents = principal_cents + interest_cents + late_fee_cents
    if total_cents > MAX_PIC_9V2_CENTS:
        return OracleOutput(
            interest=interest_cents / 100.0,
            lateFee=late_fee_cents / 100.0,
            totalDue=0.0,
            sizeError=True,
            tierApplied="OVERFLOW",
        )

    return OracleOutput(
        interest=interest_cents / 100.0,
        lateFee=late_fee_cents / 100.0,
        totalDue=total_cents / 100.0,
        sizeError=False,
        tierApplied=tier,  # type: ignore[arg-type]
    )
