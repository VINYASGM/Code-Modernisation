package loanacc

import (
	"coldboot/cobolrt"
)

// Generated from LOANACC.cbl + LOANREC.cpy (rev v3 · verified parity)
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

// ComputeLoanAccrual executes the verified Go equivalent of LOANACC.cbl.
func ComputeLoanAccrual(in LoanInput) LoanOutput {
	out := LoanOutput{
		Interest:    cobolrt.Zero(),
		LateFee:     cobolrt.Zero(),
		TotalDue:    cobolrt.Zero(),
		TierApplied: "STANDARD",
	}
	if in.Principal.LessOrEqualZero() || in.TermMonths <= 0 {
		return out
	}

	// RULE-03: Interest accrual (1000-COMPUTE-INTEREST)
	months := cobolrt.FromInt(in.TermMonths)
	rawInterest := in.Principal.Mul(in.AnnualRate).Mul(months).DivInt(12)
	out.Interest = rawInterest.RoundHalfUp(2)
	if out.Interest.ExceedsMax9V2() {
		out.SizeError = true
		out.TierApplied = "OVERFLOW"
		out.Interest = cobolrt.Zero()
		return out
	}

	// RULE-04: Delinquency & tiered late fee (2000-COMPUTE-LATE-FEE)
	if in.DaysLate > 15 {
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
}
