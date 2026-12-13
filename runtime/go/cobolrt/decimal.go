// Package cobolrt provides deterministic, zero-unsafe, zero-float fixed-point
// decimal arithmetic matching IBM Enterprise COBOL COMP-3 and ROUNDED semantics.
package cobolrt

import (
	"math/big"
	"strings"
)

// Decimal stores fixed-point base-10 integers scaled by 10^-scale.
type Decimal struct {
	unscaled *big.Int
	scale    int
}

// Zero returns 0.00 at scale 2.
func Zero() Decimal {
	return Decimal{unscaled: big.NewInt(0), scale: 2}
}

// FromInt constructs an exact integer Decimal at scale 0.
func FromInt(v int) Decimal {
	return Decimal{unscaled: big.NewInt(int64(v)), scale: 0}
}

// MustParse parses a decimal literal string into an exact Decimal without floats.
func MustParse(s string) Decimal {
	s = strings.TrimSpace(s)
	neg := false
	if strings.HasPrefix(s, "-") {
		neg = true
		s = s[1:]
	} else if strings.HasPrefix(s, "+") {
		s = s[1:]
	}
	parts := strings.SplitN(s, ".", 2)
	intPart := parts[0]
	fracPart := ""
	if len(parts) == 2 {
		fracPart = parts[1]
	}
	combined := intPart + fracPart
	if combined == "" {
		combined = "0"
	}
	val, ok := new(big.Int).SetString(combined, 10)
	if !ok {
		panic("invalid decimal: " + s)
	}
	if neg {
		val.Neg(val)
	}
	return Decimal{unscaled: val, scale: len(fracPart)}
}

func pow10(n int) *big.Int {
	if n <= 0 {
		return big.NewInt(1)
	}
	return new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(n)), nil)
}

func align(a, b Decimal) (*big.Int, *big.Int, int) {
	au := a.unscaled
	if au == nil {
		au = big.NewInt(0)
	}
	bu := b.unscaled
	if bu == nil {
		bu = big.NewInt(0)
	}
	if a.scale == b.scale {
		return new(big.Int).Set(au), new(big.Int).Set(bu), a.scale
	}
	if a.scale < b.scale {
		factor := pow10(b.scale - a.scale)
		return new(big.Int).Mul(au, factor), new(big.Int).Set(bu), b.scale
	}
	factor := pow10(a.scale - b.scale)
	return new(big.Int).Set(au), new(big.Int).Mul(bu, factor), a.scale
}

// Add returns the exact sum d + other.
func (d Decimal) Add(other Decimal) Decimal {
	a, b, scale := align(d, other)
	return Decimal{unscaled: new(big.Int).Add(a, b), scale: scale}
}

// Mul returns the exact product d * other.
func (d Decimal) Mul(other Decimal) Decimal {
	du := d.unscaled
	if du == nil {
		du = big.NewInt(0)
	}
	ou := other.unscaled
	if ou == nil {
		ou = big.NewInt(0)
	}
	return Decimal{
		unscaled: new(big.Int).Mul(du, ou),
		scale:    d.scale + other.scale,
	}
}

// DivInt divides by an integer while preserving 7 extra fractional digits before rounding.
func (d Decimal) DivInt(divisor int64) Decimal {
	if divisor == 0 {
		panic("cobolrt: division by zero")
	}
	du := d.unscaled
	if du == nil {
		du = big.NewInt(0)
	}
	const extra = 7
	scaledNum := new(big.Int).Mul(du, pow10(extra))
	q := new(big.Int).Quo(scaledNum, big.NewInt(divisor))
	return Decimal{unscaled: q, scale: d.scale + extra}
}

func (d Decimal) roundTo(targetScale int, halfUp bool) Decimal {
	du := d.unscaled
	if du == nil {
		du = big.NewInt(0)
	}
	if d.scale <= targetScale {
		factor := pow10(targetScale - d.scale)
		return Decimal{unscaled: new(big.Int).Mul(du, factor), scale: targetScale}
	}
	diff := d.scale - targetScale
	denom := pow10(diff)
	neg := du.Sign() < 0
	absNum := new(big.Int).Abs(du)
	q, r := new(big.Int).QuoRem(absNum, denom, new(big.Int))
	twiceR := new(big.Int).Mul(r, big.NewInt(2))
	cmp := twiceR.Cmp(denom)
	if cmp > 0 {
		q.Add(q, big.NewInt(1))
	} else if cmp == 0 {
		if halfUp {
			q.Add(q, big.NewInt(1))
		} else if new(big.Int).Mod(q, big.NewInt(2)).Sign() != 0 {
			q.Add(q, big.NewInt(1))
		}
	}
	if neg {
		q.Neg(q)
	}
	return Decimal{unscaled: q, scale: targetScale}
}

// RoundHalfUp rounds away from zero (IBM COBOL ROUNDED semantics).
func (d Decimal) RoundHalfUp(scale int) Decimal {
	return d.roundTo(scale, true)
}

// RoundHalfEven rounds half-to-even (banker's rounding).
func (d Decimal) RoundHalfEven(scale int) Decimal {
	return d.roundTo(scale, false)
}

// LessOrEqualZero reports whether d <= 0.
func (d Decimal) LessOrEqualZero() bool {
	if d.unscaled == nil {
		return true
	}
	return d.unscaled.Sign() <= 0
}

// Gt reports whether d > other.
func (d Decimal) Gt(other Decimal) bool {
	a, b, _ := align(d, other)
	return a.Cmp(b) > 0
}

// Gte reports whether d >= other.
func (d Decimal) Gte(other Decimal) bool {
	a, b, _ := align(d, other)
	return a.Cmp(b) >= 0
}

// ExceedsMax9V2 reports whether d > 999999999.99 (PIC S9(9)V99 overflow).
func (d Decimal) ExceedsMax9V2() bool {
	return d.Gt(MustParse("999999999.99"))
}

// String formats the decimal rounded half-up to 2 decimal places without floats.
func (d Decimal) String() string {
	r := d.roundTo(2, true)
	neg := r.unscaled.Sign() < 0
	absVal := new(big.Int).Abs(r.unscaled)
	hundred := big.NewInt(100)
	whole, cents := new(big.Int).QuoRem(absVal, hundred, new(big.Int))
	centsStr := cents.String()
	if len(centsStr) == 1 {
		centsStr = "0" + centsStr
	}
	prefix := ""
	if neg && (whole.Sign() > 0 || cents.Sign() > 0) {
		prefix = "-"
	}
	return prefix + whole.String() + "." + centsStr
}
