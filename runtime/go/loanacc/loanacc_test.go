package loanacc

import (
	"testing"

	"coldboot/cobolrt"
)

func TestComputeLoanAccrualParityCases(t *testing.T) {
	// TV-07: even-cent midpoint 2.505 -> 2.51
	tv07 := ComputeLoanAccrual(LoanInput{
		Principal:  cobolrt.MustParse("100.20"),
		AnnualRate: cobolrt.MustParse("0.02500"),
		TermMonths: 12,
		DaysLate:   0,
	})
	if tv07.Interest.String() != "2.51" || tv07.TotalDue.String() != "102.71" {
		t.Fatalf("TV-07 mismatch: %+v", tv07)
	}

	// TV-19: exact 10000.00 threshold -> HIGH_BALANCE 50.00
	tv19 := ComputeLoanAccrual(LoanInput{
		Principal:  cobolrt.MustParse("10000.00"),
		AnnualRate: cobolrt.MustParse("0.05000"),
		TermMonths: 12,
		DaysLate:   16,
	})
	if tv19.LateFee.String() != "50.00" || tv19.TierApplied != "HIGH_BALANCE" {
		t.Fatalf("TV-19 mismatch: %+v", tv19)
	}

	// TV-29: one-cent overflow -> SizeError=true, OVERFLOW, TotalDue=0.00
	tv29 := ComputeLoanAccrual(LoanInput{
		Principal:  cobolrt.MustParse("999999999.99"),
		AnnualRate: cobolrt.MustParse("0.00000"),
		TermMonths: 12,
		DaysLate:   20,
	})
	if !tv29.SizeError || tv29.TierApplied != "OVERFLOW" || tv29.TotalDue.String() != "0.00" {
		t.Fatalf("TV-29 mismatch: %+v", tv29)
	}
}

func TestNegativeTermMonthsShortCircuits(t *testing.T) {
	neg := ComputeLoanAccrual(LoanInput{
		Principal:  cobolrt.MustParse("100.00"),
		AnnualRate: cobolrt.MustParse("0.10000"),
		TermMonths: -5,
		DaysLate:   20,
	})
	if neg.Interest.String() != "0.00" || neg.LateFee.String() != "0.00" || neg.TotalDue.String() != "0.00" || neg.SizeError || neg.TierApplied != "STANDARD" {
		t.Fatalf("expected negative TermMonths to short-circuit cleanly, got %+v", neg)
	}
}
