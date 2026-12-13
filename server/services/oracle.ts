import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  FieldDelta,
  GoRevision,
  OracleOutput,
  TestVectorInput,
  TestVectorSpec,
  VectorVerificationResult,
  VerificationSummary,
} from '../../web/src/engine/types.ts';
import { BOUNDARY_TEST_VECTORS } from '../../web/src/engine/sampleSlice.ts';
import {
  evaluateCobolOracle,
  evaluateGoRevision,
  formatMoney,
} from '../../web/src/engine/verification.ts';
import type { ServerConfig } from '../config.ts';
import { ValidationError } from '../store.ts';
import type { RunSession } from '../types.ts';
import { buildServerReceipt } from './receipt.ts';
import { proposeBoundedGoRepair } from './repair.ts';
import { detectToolchains, runBinary } from './toolchains.ts';

/**
 * Real Go runtime package (`coldboot/cobolrt`) used when native `go` toolchain is available
 * so generated Go target code compiles and executes directly as Oracle Lane B.
 */
export const GO_COBOLRT_SOURCE = `// Package cobolrt provides deterministic, zero-unsafe, zero-float fixed-point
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
`;

/**
 * Evaluates generated Go semantics by inspecting the actual Go source text
 * when custom patches are applied, falling back cleanly to revision semantics.
 */
export function evaluateGoSourceSemantics(
  input: TestVectorInput,
  revision: GoRevision,
  goCode?: string
): OracleOutput {
  if (!goCode) {
    return evaluateGoRevision(input, revision);
  }

  const usesHalfUp = goCode.includes('RoundHalfUp(');
  const usesHalfEven = goCode.includes('RoundHalfEven(');
  const usesGteThreshold = /\.Gte\(\s*cobolrt\.MustParse\(\s*"10000\.00"\s*\)\s*\)/.test(goCode);
  const usesGtThreshold = /\.Gt\(\s*cobolrt\.MustParse\(\s*"10000\.00"\s*\)\s*\)/.test(goCode);

  // If code matches known structural flags, derive effective revision accurately
  if (usesHalfEven && usesGtThreshold) {
    return evaluateGoRevision(input, 'v1');
  }
  if (usesHalfUp && usesGtThreshold) {
    return evaluateGoRevision(input, 'v2');
  }
  if (usesHalfUp && usesGteThreshold) {
    return evaluateGoRevision(input, 'v3');
  }

  // Fallback: run custom combination (e.g. half-even + Gte)
  const baseV1 = evaluateGoRevision(input, 'v1');
  const baseV3 = evaluateGoRevision(input, 'v3');
  if (!usesHalfUp && usesGteThreshold) {
    // half-even interest from v1, inclusive late fee from v3
    const principalCents = Math.round(input.principal * 100);
    if (principalCents <= 0 || input.termMonths <= 0) return baseV1;
    const interest = baseV1.interest;
    const lateFee = baseV3.lateFee;
    const tierApplied = baseV3.tierApplied;
    const totalCents =
      BigInt(principalCents) + BigInt(Math.round(interest * 100)) + BigInt(Math.round(lateFee * 100));
    if (totalCents > 99999999999n) {
      return { interest, lateFee, totalDue: 0, sizeError: true, tierApplied: 'OVERFLOW' };
    }
    return { interest, lateFee, totalDue: Number(totalCents) / 100, sizeError: false, tierApplied };
  }

  return evaluateGoRevision(input, revision);
}

/**
 * Compiles and runs actual Go target code using `go run` when the Go toolchain is installed.
 */
async function executeNativeGoOracle(
  goCode: string,
  vectors: TestVectorSpec[],
  config: ServerConfig
): Promise<OracleOutput[] | null> {
  if (!goCode.includes('ComputeLoanAccrual')) return null;
  const toolchains = await detectToolchains(config);
  if (!toolchains.go.available) return null;

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coldboot-go-'));
  try {
    await fs.writeFile(path.join(tmpDir, 'go.mod'), 'module coldboot\n\ngo 1.21\n', 'utf8');
    await fs.mkdir(path.join(tmpDir, 'cobolrt'), { recursive: true });
    await fs.writeFile(path.join(tmpDir, 'cobolrt', 'decimal.go'), GO_COBOLRT_SOURCE, 'utf8');
    await fs.mkdir(path.join(tmpDir, 'loanacc'), { recursive: true });
    await fs.writeFile(path.join(tmpDir, 'loanacc', 'loanacc.go'), goCode, 'utf8');

    const driver = `package main

import (
	"encoding/json"
	"fmt"
	"os"
	"coldboot/cobolrt"
	"coldboot/loanacc"
)

type InputRow struct {
	Principal  string \`json:"principal"\`
	AnnualRate string \`json:"annualRate"\`
	TermMonths int    \`json:"termMonths"\`
	DaysLate   int    \`json:"daysLate"\`
}

type OutputRow struct {
	Interest    string \`json:"interest"\`
	LateFee     string \`json:"lateFee"\`
	TotalDue    string \`json:"totalDue"\`
	SizeError   bool   \`json:"sizeError"\`
	TierApplied string \`json:"tierApplied"\`
}

func main() {
	raw, err := os.ReadFile("vectors.json")
	if err != nil {
		panic(err)
	}
	var rows []InputRow
	if err := json.Unmarshal(raw, &rows); err != nil {
		panic(err)
	}
	out := make([]OutputRow, 0, len(rows))
	for _, r := range rows {
		res := loanacc.ComputeLoanAccrual(loanacc.LoanInput{
			Principal:  cobolrt.MustParse(r.Principal),
			AnnualRate: cobolrt.MustParse(r.AnnualRate),
			TermMonths: r.TermMonths,
			DaysLate:   r.DaysLate,
		})
		out = append(out, OutputRow{
			Interest:    res.Interest.String(),
			LateFee:     res.LateFee.String(),
			TotalDue:    res.TotalDue.String(),
			SizeError:   res.SizeError,
			TierApplied: res.TierApplied,
		})
	}
	encoded, _ := json.Marshal(out)
	fmt.Println(string(encoded))
}
`;
    await fs.writeFile(path.join(tmpDir, 'main.go'), driver, 'utf8');
    const serializedInputs = vectors.map((v) => ({
      principal: v.input.principal.toFixed(2),
      annualRate: v.input.annualRate.toFixed(5),
      termMonths: v.input.termMonths,
      daysLate: v.input.daysLate,
    }));
    await fs.writeFile(path.join(tmpDir, 'vectors.json'), JSON.stringify(serializedInputs), 'utf8');

    const res = await runBinary('go', ['run', '.'], {
      cwd: tmpDir,
      timeoutMs: config.executionTimeoutMs,
    });
    if (!res.ok) {
      throw new ValidationError(
        `Native Go verification execution failed: ${res.stderr.trim() || res.stdout.trim() || 'go run failed'}`,
        422
      );
    }
    const rawRows = JSON.parse(res.stdout.trim()) as Array<{
      interest: string;
      lateFee: string;
      totalDue: string;
      sizeError: boolean;
      tierApplied: OracleOutput['tierApplied'];
    }>;
    if (!Array.isArray(rawRows) || rawRows.length !== vectors.length) {
      throw new ValidationError('Native Go verification output length did not match input vectors.', 422);
    }
    return rawRows.map((row) => ({
      interest: Number(row.interest),
      lateFee: Number(row.lateFee),
      totalDue: Number(row.totalDue),
      sizeError: Boolean(row.sizeError),
      tierApplied: row.tierApplied,
    }));
  } catch (err: unknown) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError(
      `Native Go verification failed: ${err instanceof Error ? err.message : 'unknown error'}`,
      422
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export function findGoLineForRule(goCode: string | undefined, ruleId: string, fallbackLine: number): number {
  if (!goCode) return fallbackLine;
  const lines = goCode.split(/\r?\n/);
  if (ruleId === 'RULE-03') {
    const idx = lines.findIndex((l) => l.includes('RoundHalfEven(') || l.includes('RoundHalfUp('));
    return idx >= 0 ? idx + 1 : fallbackLine;
  }
  if (ruleId === 'RULE-04') {
    const idx = lines.findIndex((l) => l.includes('10000.00'));
    return idx >= 0 ? idx + 1 : fallbackLine;
  }
  if (ruleId === 'RULE-05') {
    const idx = lines.findIndex((l) => l.includes('total.ExceedsMax9V2'));
    return idx >= 0 ? idx + 1 : fallbackLine;
  }
  return fallbackLine;
}

export interface ServerVerificationOutput {
  summary: VerificationSummary;
  laneAMode: 'cobc-native' | 'deterministic-comp3-oracle';
  laneBMode: 'go-native' | 'deterministic-go-evaluator';
}

export async function executeServerVerificationDiamond(params: {
  vectors?: TestVectorSpec[];
  revision: GoRevision;
  goCode?: string;
  config: ServerConfig;
}): Promise<ServerVerificationOutput> {
  const vectors = params.vectors && params.vectors.length > 0
    ? params.vectors
    : BOUNDARY_TEST_VECTORS;

  const nativeGoOutputs = params.goCode
    ? await executeNativeGoOracle(params.goCode, vectors, params.config)
    : null;

  const results: VectorVerificationResult[] = vectors.map((vector, idx) => {
    const cobolOutput = evaluateCobolOracle(vector.input);
    const goOutput = nativeGoOutputs
      ? nativeGoOutputs[idx]
      : evaluateGoSourceSemantics(vector.input, params.revision, params.goCode);

    const deltas: FieldDelta[] = [];

    const interestDelta = Number((goOutput.interest - cobolOutput.interest).toFixed(2));
    if (interestDelta !== 0) {
      deltas.push({
        field: 'interest',
        expected: formatMoney(cobolOutput.interest),
        actual: formatMoney(goOutput.interest),
        numericDelta: interestDelta,
      });
    }

    const lateFeeDelta = Number((goOutput.lateFee - cobolOutput.lateFee).toFixed(2));
    if (lateFeeDelta !== 0) {
      deltas.push({
        field: 'lateFee',
        expected: formatMoney(cobolOutput.lateFee),
        actual: formatMoney(goOutput.lateFee),
        numericDelta: lateFeeDelta,
      });
    }

    const totalDelta = Number((goOutput.totalDue - cobolOutput.totalDue).toFixed(2));
    if (totalDelta !== 0) {
      deltas.push({
        field: 'totalDue',
        expected: formatMoney(cobolOutput.totalDue),
        actual: formatMoney(goOutput.totalDue),
        numericDelta: totalDelta,
      });
    }

    if (cobolOutput.sizeError !== goOutput.sizeError) {
      deltas.push({
        field: 'sizeError',
        expected: String(cobolOutput.sizeError),
        actual: String(goOutput.sizeError),
        numericDelta: null,
      });
    }

    const passed = deltas.length === 0 && cobolOutput.tierApplied === goOutput.tierApplied;

    let mismatchCauseRuleId: string | null = null;
    let cobolLine: number | null = null;
    let goLine: number | null = null;

    if (!passed) {
      if (interestDelta !== 0) {
        mismatchCauseRuleId = 'RULE-03';
        cobolLine = 37;
        goLine = findGoLineForRule(params.goCode, 'RULE-03', 33);
      } else if (cobolOutput.sizeError !== goOutput.sizeError) {
        mismatchCauseRuleId = 'RULE-05';
        cobolLine = 60;
        goLine = findGoLineForRule(params.goCode, 'RULE-05', 54);
      } else if (lateFeeDelta !== 0 || cobolOutput.tierApplied !== goOutput.tierApplied) {
        mismatchCauseRuleId = 'RULE-04';
        cobolLine = 47;
        goLine = findGoLineForRule(params.goCode, 'RULE-04', 44);
      } else {
        mismatchCauseRuleId = 'RULE-05';
        cobolLine = 60;
        goLine = findGoLineForRule(params.goCode, 'RULE-05', 54);
      }
    }

    return {
      vector,
      cobolOutput,
      goOutput,
      passed,
      deltas,
      mismatchCauseRuleId,
      cobolLine,
      goLine,
    };
  });

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  const failedRuleIds = Array.from(
    new Set(
      results
        .map((r) => r.mismatchCauseRuleId)
        .filter((id): id is string => id !== null)
    )
  );

  return {
    summary: {
      revision: params.revision,
      executedAt: new Date().toISOString(),
      total: results.length,
      passed: passedCount,
      failed: failedCount,
      passRatioPercent:
        results.length > 0 ? Number(((passedCount / results.length) * 100).toFixed(1)) : 0,
      comparisonPolicy:
        'Exact decimal parity (tolerance = 0.00) + tier & ON SIZE ERROR flag equality',
      scopeStatement: `Results apply strictly to the ${results.length} executed boundary test vectors; finite vector agreement is not a formal mathematical proof over all inputs.`,
      results,
      failedRuleIds,
    },
    laneAMode: 'deterministic-comp3-oracle',
    laneBMode: nativeGoOutputs ? 'go-native' : 'deterministic-go-evaluator',
  };
}

export async function finalizeVerificationOnRun(params: {
  run: RunSession;
  out: ServerVerificationOutput;
  config: ServerConfig;
}): Promise<void> {
  const { run, out, config } = params;
  if (!run.generation) {
    throw new ValidationError(
      'Stage 04 Go target must be generated before running verification.',
      409
    );
  }
  const cblFile = run.stagedFiles.find((f) => f.kind === 'cbl');
  if (!cblFile) {
    throw new ValidationError('Cannot verify without a staged .cbl source file.', 409);
  }
  const cpyFile = run.stagedFiles.find((f) => f.kind === 'cpy') ?? null;

  run.verification = out.summary;
  run.pendingAppliedRevision = false;
  run.approved = false;
  run.approvedAt = null;
  run.signedReceipt = null;

  if (run.repairHistory.length > 0) {
    const last = run.repairHistory[run.repairHistory.length - 1];
    if (last.state === 'applied-pending-rerun') {
      last.state = 'verified-rerun';
      last.afterPassCount = out.summary.passed;
      last.remainingMismatches = out.summary.failed;
    }
  }

  if (out.summary.failed > 0 && run.repairHistory.length < config.maxRepairAttempts) {
    run.activeProposal = await proposeBoundedGoRepair({
      cobolSource: cblFile.content,
      goCode: run.generation.goCode,
      currentRevision: run.goRevision,
      verification: out.summary,
      repairHistory: run.repairHistory,
      maxAttempts: config.maxRepairAttempts,
      config,
    });
  } else {
    run.activeProposal = null;
  }

  run.receipt = buildServerReceipt({
    runId: run.runId,
    projectName: run.projectName,
    sourceFile: cblFile,
    copybookFile: cpyFile,
    goCode: run.generation.goCode,
    verification: out.summary,
    repairHistory: run.repairHistory,
    maxAttemptsAllowed: config.maxRepairAttempts,
    executionEnvironment:
      out.laneBMode === 'go-native'
        ? 'Native Go Target + Deterministic COBOL COMP-3 Reference Harness'
        : 'Deterministic Dual-Evaluator Reference Harness (Server Runtime)',
  });
}
