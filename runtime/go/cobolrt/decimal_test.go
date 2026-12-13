package cobolrt

import (
	"go/ast"
	"go/parser"
	"go/token"
	"path/filepath"
	"testing"
)

func TestRoundingModesAndFormatting(t *testing.T) {
	// 100.20 * 0.025 * 12 / 12 = 2.505 -> HalfUp = 2.51, HalfEven = 2.50
	p := MustParse("100.20")
	r := MustParse("0.02500")
	raw := p.Mul(r).Mul(FromInt(12)).DivInt(12)

	if got := raw.RoundHalfUp(2).String(); got != "2.51" {
		t.Fatalf("RoundHalfUp(2) = %s, want 2.51", got)
	}
	if got := raw.RoundHalfEven(2).String(); got != "2.50" {
		t.Fatalf("RoundHalfEven(2) = %s, want 2.50", got)
	}
	if !MustParse("10000.00").Gte(MustParse("10000.00")) {
		t.Fatalf("expected 10000.00 >= 10000.00")
	}
	if !MustParse("1000000000.00").ExceedsMax9V2() {
		t.Fatalf("expected 1000000000.00 to exceed PIC S9(9)V99")
	}
	if MustParse("999999999.99").ExceedsMax9V2() {
		t.Fatalf("expected 999999999.99 not to exceed PIC S9(9)V99")
	}
}

// TestNoUnsafeOrFloatsAST enforces ADR-0013 Invariant #3 statically across cobolrt.
func TestNoUnsafeOrFloatsAST(t *testing.T) {
	matches, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	fset := token.NewFileSet()
	for _, file := range matches {
		f, err := parser.ParseFile(fset, file, nil, parser.ImportsOnly|parser.ParseComments)
		if err != nil {
			t.Fatalf("parse %s: %v", file, err)
		}
		for _, imp := range f.Imports {
			if imp.Path.Value == `"unsafe"` {
				t.Fatalf("forbidden unsafe import in %s", file)
			}
		}
		full, err := parser.ParseFile(fset, file, nil, 0)
		if err != nil {
			t.Fatalf("full parse %s: %v", file, err)
		}
		ast.Inspect(full, func(n ast.Node) bool {
			if ident, ok := n.(*ast.Ident); ok {
				if ident.Name == "float32" || ident.Name == "float64" {
					t.Fatalf("forbidden float type %s in %s", ident.Name, file)
				}
			}
			return true
		})
	}
}
