import type {
  BusinessRule,
  CobolHazard,
  FutureCapabilitySpec,
  GoRevision,
  RepairProposal,
  TestVectorSpec,
} from './types.ts';

export const SAMPLE_COBOL_FILENAME = 'LOANACC.cbl';
export const SAMPLE_COPYBOOK_FILENAME = 'LOANREC.cpy';
export const DEFAULT_COMPILER_FLAGS = '-std=ibm -ftruncate';

export const SAMPLE_COPYBOOK_SOURCE = `      * LOANREC.CPY — SYSLIB RECORD LAYOUT FOR LOAN ACCRUAL
       01  LOAN-INPUT-RECORD.
           05  LN-PRINCIPAL         PIC S9(9)V99 COMP-3.
           05  LN-ANNUAL-RATE       PIC 9V9(5)   COMP-3.
           05  LN-TERM-MONTHS       PIC 9(3)     COMP.
           05  LN-DAYS-LATE         PIC 9(3)     COMP.

       01  LOAN-OUTPUT-RECORD.
           05  LN-OUT-INTEREST      PIC S9(9)V99 COMP-3.
           05  LN-OUT-LATE-FEE      PIC S9(7)V99 COMP-3.
           05  LN-OUT-TOTAL-DUE     PIC S9(9)V99 COMP-3.
           05  LN-SIZE-ERROR-FLAG   PIC X(1)     VALUE 'N'.
           05  LN-TIER-CODE         PIC X(12).`;

export const SAMPLE_COBOL_SOURCE = `       IDENTIFICATION DIVISION.
       PROGRAM-ID. LOANACC.
      * IBM ENTERPRISE COBOL — COMMERCIAL LOAN ACCRUAL ENGINE
       ENVIRONMENT DIVISION.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01  WS-CONSTANTS.
           05  WS-MONTHS-PER-YR     PIC 9(2)       VALUE 12.
           05  WS-GRACE-DAYS        PIC 9(2)       VALUE 15.
           05  WS-STD-LATE-FEE      PIC 9(5)V99    VALUE 25.00.
           05  WS-HIGH-BAL-LIMIT    PIC 9(7)V99    VALUE 10000.00.
           05  WS-HIGH-BAL-SURCH    PIC 9(5)V99    VALUE 50.00.
           05  WS-MAX-TOTAL         PIC 9(9)V99    VALUE 999999999.99.
       01  WS-WORK-FIELDS.
           05  WS-RAW-INTEREST      PIC S9(11)V9(6) COMP-3.
           05  WS-INTERMEDIATE-DUE  PIC S9(11)V99   COMP-3.
       LINKAGE SECTION.
           COPY LOANREC.

       PROCEDURE DIVISION USING LOAN-INPUT-RECORD LOAN-OUTPUT-RECORD.
       0000-MAIN-CONTROL.
           MOVE 'N' TO LN-SIZE-ERROR-FLAG
           MOVE 0 TO LN-OUT-INTEREST LN-OUT-LATE-FEE LN-OUT-TOTAL-DUE
           MOVE 'STANDARD    ' TO LN-TIER-CODE

           IF LN-PRINCIPAL <= 0 OR LN-TERM-MONTHS = 0
               GOBACK
           END-IF

           PERFORM 1000-COMPUTE-INTEREST
           PERFORM 2000-COMPUTE-LATE-FEE
           PERFORM 3000-AGGREGATE-TOTAL
           GOBACK.

       1000-COMPUTE-INTEREST.
      *    IBM ROUNDED = HALF AWAY FROM ZERO ON 2-DECIMAL COMP-3
           COMPUTE LN-OUT-INTEREST ROUNDED =
               (LN-PRINCIPAL * LN-ANNUAL-RATE * LN-TERM-MONTHS)
               / WS-MONTHS-PER-YR
               ON SIZE ERROR
                   MOVE 'Y' TO LN-SIZE-ERROR-FLAG
                   MOVE 'OVERFLOW    ' TO LN-TIER-CODE
           END-COMPUTE.

       2000-COMPUTE-LATE-FEE.
           IF LN-DAYS-LATE > WS-GRACE-DAYS
               IF LN-PRINCIPAL >= WS-HIGH-BAL-LIMIT
                   MOVE WS-HIGH-BAL-SURCH TO LN-OUT-LATE-FEE
                   MOVE 'HIGH_BALANCE' TO LN-TIER-CODE
               ELSE
                   MOVE WS-STD-LATE-FEE TO LN-OUT-LATE-FEE
                   MOVE 'STANDARD    ' TO LN-TIER-CODE
               END-IF
           END-IF.

       3000-AGGREGATE-TOTAL.
           IF LN-SIZE-ERROR-FLAG = 'Y'
               EXIT PARAGRAPH
           END-IF
           COMPUTE LN-OUT-TOTAL-DUE =
               LN-PRINCIPAL + LN-OUT-INTEREST + LN-OUT-LATE-FEE
               ON SIZE ERROR
                   MOVE 'Y' TO LN-SIZE-ERROR-FLAG
                   MOVE 'OVERFLOW    ' TO LN-TIER-CODE
                   MOVE 0 TO LN-OUT-TOTAL-DUE
           END-COMPUTE.`;

export const COBOL_HAZARDS: CobolHazard[] = [
  {
    id: 'H1',
    line: 15,
    endLine: 18,
    severity: 'high',
    category: 'COMP-3 Packed Decimal & SYSLIB Copybook',
    title: 'Packed decimal precision & external COPY LOANREC dependency',
    explanation:
      'PIC S9(9)V99 COMP-3 stores exact base-10 digits in binary-coded decimal. Translating to IEEE-754 float64 introduces binary drift; target Go must use scaled fixed-point integer arithmetic (cobolrt.Decimal).',
    relatedRuleIds: ['RULE-01', 'RULE-02'],
  },
  {
    id: 'H2',
    line: 36,
    endLine: 39,
    severity: 'high',
    category: 'IBM ROUNDED Semantic Mode',
    title: 'Half-away-from-zero rounding (IBM ROUNDED) vs banker rounding',
    explanation:
      'Enterprise COBOL COMPUTE ... ROUNDED rounds exact .005 midpoints away from zero (Half-Up). Default Go math/big or banker rounding (Half-Even) diverges by 0.01 whenever the preceding cent digit is even.',
    relatedRuleIds: ['RULE-03'],
  },
  {
    id: 'H3',
    line: 46,
    endLine: 53,
    severity: 'medium',
    category: 'Inclusive Threshold Comparison',
    title: 'Inclusive >= 10,000.00 high-balance late fee boundary',
    explanation:
      'Late fee escalation triggers strictly after 15 grace days (LN-DAYS-LATE > 15) and inclusively at LN-PRINCIPAL >= 10000.00. An off-by-one strict > operator misclassifies exact $10,000.00 accounts by $25.00.',
    relatedRuleIds: ['RULE-04'],
  },
  {
    id: 'H4',
    line: 60,
    endLine: 66,
    severity: 'high',
    category: 'ON SIZE ERROR Overflow Guard',
    title: 'Fixed-width PIC S9(9)V99 overflow saturation guard',
    explanation:
      'When total due exceeds 999,999,999.99 (11 digits total), COBOL triggers ON SIZE ERROR, sets LN-SIZE-ERROR-FLAG = "Y", tags tier OVERFLOW, and zeroes LN-OUT-TOTAL-DUE instead of wrapping.',
    relatedRuleIds: ['RULE-05'],
  },
];

export const BUSINESS_RULES: BusinessRule[] = [
  {
    id: 'RULE-01',
    title: 'Record Schema & Zero/Non-Positive Short-Circuit',
    plainLanguage:
      'Initialize outputs to zero with STANDARD tier. If principal is zero/negative or term months is zero, return immediately without interest or fees.',
    formula: 'LN-PRINCIPAL <= 0 OR LN-TERM-MONTHS = 0 => total = 0.00, tier = STANDARD',
    cobolLineRange: [21, 28],
    goLineRange: [15, 24],
    extractionConfidence: 'Source-grounded (exact AST)',
    hazardIds: ['H1'],
  },
  {
    id: 'RULE-02',
    title: 'Fixed-Point COMP-3 Decimal Scaling',
    plainLanguage:
      'Represent monetary balances with exact 2-decimal fixed-point precision and annual rates with 5-decimal precision via cobolrt.',
    formula: 'PIC S9(9)V99 COMP-3 -> cobolrt.Decimal(scale=2)',
    cobolLineRange: [15, 18],
    goLineRange: [8, 14],
    extractionConfidence: 'Source-grounded (COPY LOANREC)',
    hazardIds: ['H1'],
  },
  {
    id: 'RULE-03',
    title: 'Simple Interest Accrual with IBM ROUNDED (Half-Up)',
    plainLanguage:
      'Calculate accrued interest as (Principal × AnnualRate × TermMonths) / 12 and round to cents using half-away-from-zero semantics.',
    formula: 'interest = ROUND_HALF_UP((P * r * m) / 12, 2)',
    cobolLineRange: [35, 43],
    goLineRange: [26, 36],
    extractionConfidence: 'Source-grounded (1000-COMPUTE-INTEREST)',
    hazardIds: ['H2'],
  },
  {
    id: 'RULE-04',
    title: 'Delinquency Grace Period & Balance-Tiered Late Fee',
    plainLanguage:
      'Apply no fee through 15 days late. Past 15 days, charge $50.00 (HIGH_BALANCE) if principal >= $10,000.00, else $25.00 (STANDARD).',
    formula: 'daysLate > 15 ? (principal >= 10000.00 ? 50.00 : 25.00) : 0.00',
    cobolLineRange: [45, 54],
    goLineRange: [38, 49],
    extractionConfidence: 'Source-grounded (2000-COMPUTE-LATE-FEE)',
    hazardIds: ['H3'],
  },
  {
    id: 'RULE-05',
    title: 'Total Aggregation & PIC S9(9)V99 Size-Error Guard',
    plainLanguage:
      'Sum principal, interest, and late fee. If the result exceeds 999,999,999.99, set sizeError = true, tier = OVERFLOW, and zero totalDue.',
    formula: 'total = P + interest + lateFee; if total > 999999999.99 => SIZE ERROR',
    cobolLineRange: [56, 66],
    goLineRange: [51, 63],
    extractionConfidence: 'Source-grounded (3000-AGGREGATE-TOTAL)',
    hazardIds: ['H4'],
  },
];

export const GENERATED_GO_REVISIONS: Record<GoRevision, string> = {
  v1: `package loanacc

import (
	"coldboot/cobolrt"
)

// Generated from LOANACC.cbl + LOANREC.cpy (rev v1)
type LoanInput struct {
	Principal  cobolrt.Decimal // PIC S9(9)V99 COMP-3
	AnnualRate cobolrt.Decimal // PIC 9V9(5) COMP-3
	TermMonths int
	DaysLate   int
}

type LoanOutput struct {
	Interest    cobolrt.Decimal
	LateFee     cobolrt.Decimal
	TotalDue    cobolrt.Decimal
	SizeError   bool
	TierApplied string
}

func ComputeLoanAccrual(in LoanInput) LoanOutput {
	out := LoanOutput{TierApplied: "STANDARD"}
	if in.Principal.LessOrEqualZero() || in.TermMonths <= 0 {
		return out
	}

	// RULE-03: Interest accrual (1000-COMPUTE-INTEREST)
	months := cobolrt.FromInt(in.TermMonths)
	rawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)
	// BUG (rev v1): RoundHalfEven diverges from IBM ROUNDED on even .005 midpoints
	out.Interest = rawInterest.RoundHalfEven(2)
	if out.Interest.ExceedsMax9V2() {
		out.SizeError = true
		out.TierApplied = "OVERFLOW"
		out.Interest = cobolrt.Zero()
		return out
	}

	// RULE-04: Delinquency & tiered late fee (2000-COMPUTE-LATE-FEE)
	if in.DaysLate > 15 {
		// BUG (rev v1): strict Gt misses exact 10000.00 boundary
		if in.Principal.Gt(cobolrt.MustParse("10000.00")) {
			out.LateFee = cobolrt.MustParse("50.00")
			out.TierApplied = "HIGH_BALANCE"
		} else {
			out.LateFee = cobolrt.MustParse("25.00")
			out.TierApplied = "STANDARD"
		}
	}

	// RULE-05: Aggregation & ON SIZE ERROR guard (3000-AGGREGATE-TOTAL)
	total := in.Principal.Add(out.Interest).Add(out.LateFee)
	if total.ExceedsMax9V2() {
		out.SizeError = true
		out.TierApplied = "OVERFLOW"
		out.TotalDue = cobolrt.Zero()
		return out
	}
	out.TotalDue = total
	return out
}`,
  v2: `package loanacc

import (
	"coldboot/cobolrt"
)

// Generated from LOANACC.cbl + LOANREC.cpy (rev v2 · Repair Attempt 1 applied)
type LoanInput struct {
	Principal  cobolrt.Decimal // PIC S9(9)V99 COMP-3
	AnnualRate cobolrt.Decimal // PIC 9V9(5) COMP-3
	TermMonths int
	DaysLate   int
}

type LoanOutput struct {
	Interest    cobolrt.Decimal
	LateFee     cobolrt.Decimal
	TotalDue    cobolrt.Decimal
	SizeError   bool
	TierApplied string
}

func ComputeLoanAccrual(in LoanInput) LoanOutput {
	out := LoanOutput{TierApplied: "STANDARD"}
	if in.Principal.LessOrEqualZero() || in.TermMonths <= 0 {
		return out
	}

	// RULE-03: Interest accrual (1000-COMPUTE-INTEREST)
	months := cobolrt.FromInt(in.TermMonths)
	rawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)
	// REPAIRED (Attempt 1): IBM COBOL ROUNDED uses half-away-from-zero
	out.Interest = rawInterest.RoundHalfUp(2)
	if out.Interest.ExceedsMax9V2() {
		out.SizeError = true
		out.TierApplied = "OVERFLOW"
		out.Interest = cobolrt.Zero()
		return out
	}

	// RULE-04: Delinquency & tiered late fee (2000-COMPUTE-LATE-FEE)
	if in.DaysLate > 15 {
		// BUG (rev v2): strict Gt misses exact 10000.00 boundary
		if in.Principal.Gt(cobolrt.MustParse("10000.00")) {
			out.LateFee = cobolrt.MustParse("50.00")
			out.TierApplied = "HIGH_BALANCE"
		} else {
			out.LateFee = cobolrt.MustParse("25.00")
			out.TierApplied = "STANDARD"
		}
	}

	// RULE-05: Aggregation & ON SIZE ERROR guard (3000-AGGREGATE-TOTAL)
	total := in.Principal.Add(out.Interest).Add(out.LateFee)
	if total.ExceedsMax9V2() {
		out.SizeError = true
		out.TierApplied = "OVERFLOW"
		out.TotalDue = cobolrt.Zero()
		return out
	}
	out.TotalDue = total
	return out
}`,
  v3: `package loanacc

import (
	"coldboot/cobolrt"
)

// Generated from LOANACC.cbl + LOANREC.cpy (rev v3 · Repair Attempts 1 & 2 verified)
type LoanInput struct {
	Principal  cobolrt.Decimal // PIC S9(9)V99 COMP-3
	AnnualRate cobolrt.Decimal // PIC 9V9(5) COMP-3
	TermMonths int
	DaysLate   int
}

type LoanOutput struct {
	Interest    cobolrt.Decimal
	LateFee     cobolrt.Decimal
	TotalDue    cobolrt.Decimal
	SizeError   bool
	TierApplied string
}

func ComputeLoanAccrual(in LoanInput) LoanOutput {
	out := LoanOutput{TierApplied: "STANDARD"}
	if in.Principal.LessOrEqualZero() || in.TermMonths <= 0 {
		return out
	}

	// RULE-03: Interest accrual (1000-COMPUTE-INTEREST)
	months := cobolrt.FromInt(in.TermMonths)
	rawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)
	// REPAIRED (Attempt 1): IBM COBOL ROUNDED uses half-away-from-zero
	out.Interest = rawInterest.RoundHalfUp(2)
	if out.Interest.ExceedsMax9V2() {
		out.SizeError = true
		out.TierApplied = "OVERFLOW"
		out.Interest = cobolrt.Zero()
		return out
	}

	// RULE-04: Delinquency & tiered late fee (2000-COMPUTE-LATE-FEE)
	if in.DaysLate > 15 {
		// REPAIRED (Attempt 2): inclusive >= matches COBOL LN-PRINCIPAL >= WS-HIGH-BAL-LIMIT
		if in.Principal.Gte(cobolrt.MustParse("10000.00")) {
			out.LateFee = cobolrt.MustParse("50.00")
			out.TierApplied = "HIGH_BALANCE"
		} else {
			out.LateFee = cobolrt.MustParse("25.00")
			out.TierApplied = "STANDARD"
		}
	}

	// RULE-05: Aggregation & ON SIZE ERROR guard (3000-AGGREGATE-TOTAL)
	total := in.Principal.Add(out.Interest).Add(out.LateFee)
	if total.ExceedsMax9V2() {
		out.SizeError = true
		out.TierApplied = "OVERFLOW"
		out.TotalDue = cobolrt.Zero()
		return out
	}
	out.TotalDue = total
	return out
}`,
};

export const REPAIR_PROPOSALS: Record<'v1' | 'v2', RepairProposal> = {
  v1: {
    id: 'REP-01',
    attemptIndex: 1,
    targetRevision: 'v1',
    nextRevision: 'v2',
    ruleId: 'RULE-03',
    title: 'Switch Go rounding mode from RoundHalfEven to IBM RoundHalfUp',
    affectedVectorIds: ['TV-07', 'TV-14', 'TV-22'],
    mismatchExplanation:
      'Three rounding-midpoint vectors (TV-07, TV-14, TV-22) under-report interest and totalDue by -$0.01. Generated Go invokes cobolrt.RoundHalfEven(2) (banker rounding), which rounds exact .xx5 midpoints down when the hundredths digit is even, whereas IBM COBOL COMPUTE ... ROUNDED (LOANACC.cbl L37) always rounds .xx5 away from zero.',
    rationale:
      'Replace rawInterest.RoundHalfEven(2) with rawInterest.RoundHalfUp(2) on loanacc.go line 33 while keeping LOANACC.cbl completely untouched.',
    cobolLine: 37,
    goLine: 33,
    diff: [
      { type: 'context', lineNumber: 31, text: '	rawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)' },
      { type: 'remove', lineNumber: 33, text: '	out.Interest = rawInterest.RoundHalfEven(2)' },
      { type: 'add', lineNumber: 33, text: '	out.Interest = rawInterest.RoundHalfUp(2)' },
      { type: 'context', lineNumber: 34, text: '	if out.Interest.ExceedsMax9V2() {' },
    ],
  },
  v2: {
    id: 'REP-02',
    attemptIndex: 2,
    targetRevision: 'v2',
    nextRevision: 'v3',
    ruleId: 'RULE-04',
    title: 'Align high-balance late fee threshold from strict > to inclusive >=',
    affectedVectorIds: ['TV-19', 'TV-26'],
    mismatchExplanation:
      'Two exact-threshold vectors (TV-19, TV-26) with principal = $10,000.00 and daysLate > 15 diverge by -$25.00 on lateFee and totalDue. LOANACC.cbl line 47 specifies inclusive LN-PRINCIPAL >= WS-HIGH-BAL-LIMIT ($50.00 surcharge), whereas loanacc.go line 44 generated strict Gt().',
    rationale:
      'Change in.Principal.Gt(cobolrt.MustParse("10000.00")) to in.Principal.Gte(cobolrt.MustParse("10000.00")) on loanacc.go line 44.',
    cobolLine: 47,
    goLine: 44,
    diff: [
      { type: 'context', lineNumber: 42, text: '	if in.DaysLate > 15 {' },
      { type: 'remove', lineNumber: 44, text: '		if in.Principal.Gt(cobolrt.MustParse("10000.00")) {' },
      { type: 'add', lineNumber: 44, text: '		if in.Principal.Gte(cobolrt.MustParse("10000.00")) {' },
      { type: 'context', lineNumber: 45, text: '			out.LateFee = cobolrt.MustParse("50.00")' },
    ],
  },
};

// 30 Deterministic Boundary Test Vectors designed specifically for LOANACC.cbl
// Carefully verified math:
// TV-07: 100.20 * 0.025 * 12 / 12 = 2.505 -> COBOL HalfUp = 2.51, Go v1 HalfEven = 2.50 (FAIL in v1, PASS in v2/v3)
// TV-14: 240.00 * 0.045 * 3 / 12 = 2.70 -> wait let's choose exact even .xx5 midpoints:
//   200.20 * 0.025 * 12 / 12 = 5.005 -> HalfUp = 5.01, HalfEven = 5.00 (FAIL in v1)
// TV-22: 500.50 * 0.024 * 6 / 12 = 6.006 -> instead use:
//   1200.00 * 0.03005 * 12 / 12 = 36.06 -> instead:
//   400.40 * 0.025 * 12 / 12 = 10.01 -> no, 400.40 * 0.025 = 10.010!
//   Let's check exact arithmetic:
//   TV-07: P = 100.20, r = 0.02500, m = 12 => P*r = 2.505 (even hundredth 0, midpoint 5 -> HalfUp 2.51, HalfEven 2.50)
//   TV-14: P = 300.20, r = 0.02500, m = 12 => P*r = 7.505 (even hundredth 0, midpoint 5 -> HalfUp 7.51, HalfEven 7.50)
//   TV-22: P = 1000.20, r = 0.02500, m = 12 => P*r = 25.005 (even hundredth 0, midpoint 5 -> HalfUp 25.01, HalfEven 25.00)
//   TV-19: P = 10000.00, r = 0.05000, m = 12, daysLate = 16 => exact 10000.00 boundary (COBOL 50.00, Go v1/v2 25.00 -> FAIL in v1 & v2, PASS in v3)
//   TV-26: P = 10000.00, r = 0.03250, m = 6, daysLate = 45 => exact 10000.00 boundary + multi-month (FAIL in v1 & v2, PASS in v3)
export const BOUNDARY_TEST_VECTORS: TestVectorSpec[] = [
  { id: 'TV-01', name: 'Zero principal guard', category: 'Zero / Floor', purpose: 'Verify zero principal triggers immediate short-circuit with zero outputs', input: { principal: 0.0, annualRate: 0.05, termMonths: 12, daysLate: 0 } },
  { id: 'TV-02', name: 'Zero term short-circuit', category: 'Zero / Floor', purpose: 'Verify zero term months returns zero interest and no late fee', input: { principal: 5000.0, annualRate: 0.06, termMonths: 0, daysLate: 20 } },
  { id: 'TV-03', name: 'Minimum 1-cent principal', category: 'Zero / Floor', purpose: 'Verify smallest positive COMP-3 balance rounds cleanly to 0.00 interest', input: { principal: 0.01, annualRate: 0.05, termMonths: 1, daysLate: 0 } },
  { id: 'TV-04', name: 'Zero annual interest rate', category: 'Zero / Floor', purpose: 'Verify 0% promotional loan produces zero interest while retaining principal', input: { principal: 2500.0, annualRate: 0.0, termMonths: 12, daysLate: 0 } },
  { id: 'TV-05', name: 'Standard 12-month commercial note', category: 'Nominal', purpose: 'Baseline exact annual accrual with no delinquency', input: { principal: 4000.0, annualRate: 0.05, termMonths: 12, daysLate: 0 } },
  { id: 'TV-06', name: 'Quarterly 3-month accrual', category: 'Nominal', purpose: 'Verify 3/12 fractional term division without floating drift', input: { principal: 8000.0, annualRate: 0.06, termMonths: 3, daysLate: 0 } },
  { id: 'TV-07', name: 'Even-cent midpoint (.505) rounding', category: 'Rounding Midpoint', purpose: 'Test IBM ROUNDED half-up on 2.505 where hundredths digit is even (0)', input: { principal: 100.2, annualRate: 0.025, termMonths: 12, daysLate: 0 } },
  { id: 'TV-08', name: 'Odd-cent midpoint (.515) rounding', category: 'Rounding Midpoint', purpose: 'Verify odd-hundredth midpoint rounds up under both HalfUp and HalfEven', input: { principal: 100.6, annualRate: 0.025, termMonths: 12, daysLate: 0 } },
  { id: 'TV-09', name: 'Sub-midpoint (.0049) truncation', category: 'Rounding Midpoint', purpose: 'Verify values strictly below .005 round down consistently', input: { principal: 100.0, annualRate: 0.0148, termMonths: 1, daysLate: 0 } },
  { id: 'TV-10', name: 'Grace period day 14 (no fee)', category: 'Late Fee', purpose: 'Confirm no late fee is assessed prior to day 15', input: { principal: 3500.0, annualRate: 0.045, termMonths: 6, daysLate: 14 } },
  { id: 'TV-11', name: 'Exact grace ceiling day 15 (no fee)', category: 'Late Fee', purpose: 'Test strict > 15 days grace boundary — day 15 must remain $0.00 fee', input: { principal: 3500.0, annualRate: 0.045, termMonths: 6, daysLate: 15 } },
  { id: 'TV-12', name: 'First delinquent day 16 (standard tier)', category: 'Late Fee', purpose: 'Verify day 16 triggers $25.00 standard late fee below $10,000', input: { principal: 3500.0, annualRate: 0.045, termMonths: 6, daysLate: 16 } },
  { id: 'TV-13', name: 'Just below high-balance ($9,999.99)', category: 'Tier Boundary', purpose: 'Confirm $9,999.99 stays on STANDARD $25.00 late fee tier', input: { principal: 9999.99, annualRate: 0.04, termMonths: 12, daysLate: 20 } },
  { id: 'TV-14', name: 'Midpoint accrual ($7.505) on 300.20', category: 'Rounding Midpoint', purpose: 'Test IBM ROUNDED half-up on 7.505 even-hundredth midpoint', input: { principal: 300.2, annualRate: 0.025, termMonths: 12, daysLate: 5 } },
  { id: 'TV-15', name: 'Just above high-balance ($10,000.01)', category: 'Tier Boundary', purpose: 'Verify $10,000.01 triggers HIGH_BALANCE $50.00 surcharge when delinquent', input: { principal: 10000.01, annualRate: 0.04, termMonths: 12, daysLate: 20 } },
  { id: 'TV-16', name: 'High-balance current account (0 days late)', category: 'Tier Boundary', purpose: 'Confirm balances >= $10,000 incur $0 fee when not delinquent', input: { principal: 25000.0, annualRate: 0.055, termMonths: 12, daysLate: 0 } },
  { id: 'TV-17', name: 'High-balance at grace day 15', category: 'Late Fee', purpose: 'Confirm $50,000 balance at exact day 15 pays zero late fee', input: { principal: 50000.0, annualRate: 0.0525, termMonths: 6, daysLate: 15 } },
  { id: 'TV-18', name: 'High-balance delinquent day 30', category: 'Late Fee', purpose: 'Confirm $50,000 balance at day 30 receives HIGH_BALANCE $50.00 surcharge', input: { principal: 50000.0, annualRate: 0.0525, termMonths: 6, daysLate: 30 } },
  { id: 'TV-19', name: 'Exact $10,000.00 tier boundary (day 16)', category: 'Tier Boundary', purpose: 'Test inclusive >= 10000.00 predicate for HIGH_BALANCE $50.00 late fee', input: { principal: 10000.0, annualRate: 0.05, termMonths: 12, daysLate: 16 } },
  { id: 'TV-20', name: 'Single-month repeating decimal (/12)', category: 'Nominal', purpose: 'Verify exact integer division scaling on 1/12 repeating rate fraction', input: { principal: 1000.0, annualRate: 0.07, termMonths: 1, daysLate: 0 } },
  { id: 'TV-21', name: 'Long-term 60-month commercial loan', category: 'Nominal', purpose: 'Validate multi-year 60-month accrual without intermediate truncation', input: { principal: 75000.0, annualRate: 0.0625, termMonths: 60, daysLate: 0 } },
  { id: 'TV-22', name: 'Large even-cent midpoint (25.005)', category: 'Rounding Midpoint', purpose: 'Test IBM ROUNDED half-up on 25.005 midpoint with delinquent standard fee', input: { principal: 1000.2, annualRate: 0.025, termMonths: 12, daysLate: 18 } },
  { id: 'TV-23', name: 'Five-decimal rate precision (0.04375)', category: 'Nominal', purpose: 'Verify full PIC 9V9(5) 5-decimal rate precision preservation', input: { principal: 16000.0, annualRate: 0.04375, termMonths: 12, daysLate: 0 } },
  { id: 'TV-24', name: 'Severe delinquency 180 days late', category: 'Late Fee', purpose: 'Confirm flat fee tiering does not compound with days late', input: { principal: 8400.0, annualRate: 0.08, termMonths: 9, daysLate: 180 } },
  { id: 'TV-25', name: 'Negative principal defensive guard', category: 'Zero / Floor', purpose: 'Verify negative signed COMP-3 principal short-circuits cleanly to zero', input: { principal: -500.0, annualRate: 0.05, termMonths: 12, daysLate: 30 } },
  { id: 'TV-26', name: 'Exact $10,000.00 tier boundary (6mo / day 45)', category: 'Tier Boundary', purpose: 'Second exact >= 10000.00 threshold check with 6-month half-year term', input: { principal: 10000.0, annualRate: 0.0325, termMonths: 6, daysLate: 45 } },
  { id: 'TV-27', name: 'Near-limit non-overflow balance', category: 'Size Overflow', purpose: 'Verify $900,000,000 principal + interest stays under PIC S9(9)V99 ceiling', input: { principal: 900000000.0, annualRate: 0.05, termMonths: 12, daysLate: 0 } },
  { id: 'TV-28', name: 'Exact ceiling boundary ($999,999,999.99)', category: 'Size Overflow', purpose: 'Confirm exact max PIC S9(9)V99 total due does not spuriously overflow', input: { principal: 999999999.99, annualRate: 0.0, termMonths: 12, daysLate: 0 } },
  { id: 'TV-29', name: 'One-cent overflow above ceiling', category: 'Size Overflow', purpose: 'Verify $999,999,999.99 + $50.00 fee triggers ON SIZE ERROR and zeroes total', input: { principal: 999999999.99, annualRate: 0.0, termMonths: 12, daysLate: 20 } },
  { id: 'TV-30', name: 'Interest-driven ON SIZE ERROR overflow', category: 'Size Overflow', purpose: 'Verify large principal + high rate exceeds 11-digit COMP-3 capacity cleanly', input: { principal: 950000000.0, annualRate: 0.08, termMonths: 12, daysLate: 25 } },
];

export const FUTURE_CAPABILITIES: FutureCapabilitySpec[] = [
  {
    id: 'z3',
    name: 'Z3 SMT Proofs',
    oneLinePurpose:
      'Formal mathematical equivalence checking over symbolic fixed-point constraints, complementing finite vector execution.',
    locationLabel: 'R4 · Verification Dock',
    targetRegionId: 'region-r4-verification',
    status: 'Planned',
    dependency: 'Z3 solver service + COBOL/Go symbolic IR translator',
    honestScope:
      'Not executed in this prototype. Current build verifies 30 deterministic boundary vectors only.',
  },
  {
    id: 'mcp',
    name: 'MCP Server',
    oneLinePurpose:
      'Permission-gated Model Context Protocol tool surface for cobc, go build, and isolated oracle runners without unrestricted shell access.',
    locationLabel: 'Execution Plane · Toolbar',
    targetRegionId: 'region-r1-header',
    status: 'Planned',
    dependency: 'Sandboxed MCP runtime + human-in-the-loop approval policy',
    honestScope:
      'Displays planned tool registry schema and permission boundaries only; no live MCP socket connected.',
  },
  {
    id: 'fortran',
    name: 'FORTRAN Cartridge',
    oneLinePurpose:
      'Extends the front-end ingestion and rule extraction cartridge beyond COBOL to legacy Fortran 77/90 scientific and actuarial workloads.',
    locationLabel: 'R1 · Language Pair Selector',
    targetRegionId: 'region-r1-header',
    status: 'Planned',
    dependency: 'gfortran front-end parser + Fortran array/precision oracle harness',
    honestScope:
      'Selectable as a preview roadmap option in R1; execution remains scoped strictly to COBOL -> Go.',
  },
  {
    id: 'c4',
    name: 'C4 Dependency Graph',
    oneLinePurpose:
      'Interactive System, Container, and Component topology map revealing copybook fan-in and modernization blast radius.',
    locationLabel: 'R3 · Modernization Workspace',
    targetRegionId: 'region-r3-workspace',
    status: 'In Progress',
    dependency: 'Multi-program CALL/COPY graph indexer across repository slices',
    honestScope:
      'Static single-program preview (LOANACC -> LOANREC -> cobolrt -> loanacc.go) is inspectable; multi-repo graph traversal is in progress.',
  },
  {
    id: 'ed25519',
    name: 'Ed25519 Signing',
    oneLinePurpose:
      'Cryptographic Ed25519 signature and public-key verification over Verification Receipts for tamper-evident audit trails.',
    locationLabel: 'R6 · Verification Receipt',
    targetRegionId: 'region-r6-receipt',
    status: 'Planned',
    dependency: 'Hardware-backed / KMS Ed25519 signing key + verifier CLI',
    honestScope:
      'Receipts are honestly marked UNSIGNED; no simulated or fabricated cryptographic signature is displayed.',
  },
];

export const PROJECT_EVOLUTION_STAGES = [
  {
    id: 'ideation',
    label: 'Ideation',
    status: 'Completed' as const,
    summary: 'Defined the Verification Diamond principle: AI assists translation, independent oracles verify behavior.',
  },
  {
    id: 'architecture',
    label: 'Architecture',
    status: 'Completed' as const,
    summary: 'Specified unified R1–R7 workspace, build-parity gate, traceability links, and bounded 3-attempt repair policy.',
  },
  {
    id: 'core',
    label: 'Core Implementation',
    status: 'Current Milestone' as const,
    summary: 'Interactive COBOL -> Go LOANACC workflow, copybook blocker, synchronized 3-pane traceability, 30-vector dual oracle, bounded repair, and unsigned receipt.',
  },
  {
    id: 'full',
    label: 'Full Prototype (25-Day Target)',
    status: 'In Progress' as const,
    summary: 'Live container GnuCOBOL/Go execution, Z3 SMT proofs, MCP server, FORTRAN cartridge, full C4 graph, and Ed25519 signing.',
  },
];
