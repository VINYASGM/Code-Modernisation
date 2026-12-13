"""Dual-oracle Verification Diamond executing native Go against runtime/go/cobolrt."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import tempfile
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

from .config import EngineConfig
from .loanacc_slice import (
    REPO_ROOT,
    evaluate_cobol_oracle,
    evaluate_go_revision,
    load_boundary_vectors,
)
from .models import (
    FieldDelta,
    GoRevision,
    OracleOutput,
    RunSession,
    TestVectorInput,
    TestVectorSpec,
    VectorVerificationResult,
    VerificationSummary,
)
from .receipt import build_receipt
from .repair import propose_bounded_go_repair
from .store import ValidationError, utc_now_iso

COBOLRT_DECIMAL_PATH = REPO_ROOT / "runtime" / "go" / "cobolrt" / "decimal.go"

GO_DRIVER_SOURCE = """package main

import (
\t"encoding/json"
\t"fmt"
\t"os"
\t"coldboot/cobolrt"
\t"coldboot/loanacc"
)

type InputRow struct {
\tPrincipal  string `json:"principal"`
\tAnnualRate string `json:"annualRate"`
\tTermMonths int    `json:"termMonths"`
\tDaysLate   int    `json:"daysLate"`
}

type OutputRow struct {
\tInterest    string `json:"interest"`
\tLateFee     string `json:"lateFee"`
\tTotalDue    string `json:"totalDue"`
\tSizeError   bool   `json:"sizeError"`
\tTierApplied string `json:"tierApplied"`
}

func main() {
\traw, err := os.ReadFile("vectors.json")
\tif err != nil {
\t\tpanic(err)
\t}
\tvar rows []InputRow
\tif err := json.Unmarshal(raw, &rows); err != nil {
\t\tpanic(err)
\t}
\tout := make([]OutputRow, 0, len(rows))
\tfor _, r := range rows {
\t\tres := loanacc.ComputeLoanAccrual(loanacc.LoanInput{
\t\t\tPrincipal:  cobolrt.MustParse(r.Principal),
\t\t\tAnnualRate: cobolrt.MustParse(r.AnnualRate),
\t\t\tTermMonths: r.TermMonths,
\t\t\tDaysLate:   r.DaysLate,
\t\t})
\t\tout = append(out, OutputRow{
\t\t\tInterest:    res.Interest.String(),
\t\t\tLateFee:     res.LateFee.String(),
\t\t\tTotalDue:    res.TotalDue.String(),
\t\t\tSizeError:   res.SizeError,
\t\t\tTierApplied: res.TierApplied,
\t\t})
\t}
\tencoded, _ := json.Marshal(out)
\tfmt.Println(string(encoded))
}
"""


def _format_money(val: float) -> str:
    return f"{val:,.2f}"


def _execute_native_go_oracle(
    go_code: str,
    vectors: list[TestVectorSpec],
    config: EngineConfig,
) -> list[OracleOutput] | None:
    if shutil.which("go") is None or not COBOLRT_DECIMAL_PATH.exists():
        return None
    if "ComputeLoanAccrual" not in go_code:
        return None

    with tempfile.TemporaryDirectory(prefix="coldboot-go-") as tmp_str:
        tmp_dir = Path(tmp_str)
        (tmp_dir / "go.mod").write_text(
            "module coldboot\n\ngo 1.25\n", encoding="utf-8"
        )
        (tmp_dir / "cobolrt").mkdir()
        (tmp_dir / "cobolrt" / "decimal.go").write_text(
            COBOLRT_DECIMAL_PATH.read_text(encoding="utf-8"), encoding="utf-8"
        )
        (tmp_dir / "loanacc").mkdir()
        (tmp_dir / "loanacc" / "loanacc.go").write_text(go_code, encoding="utf-8")
        (tmp_dir / "main.go").write_text(GO_DRIVER_SOURCE, encoding="utf-8")

        serialized = [
            {
                "principal": str(
                    Decimal(str(v.input.principal)).quantize(
                        Decimal("0.01"), rounding=ROUND_HALF_UP
                    )
                ),
                "annualRate": str(
                    Decimal(str(v.input.annualRate)).quantize(
                        Decimal("0.00001"), rounding=ROUND_HALF_UP
                    )
                ),
                "termMonths": v.input.termMonths,
                "daysLate": v.input.daysLate,
            }
            for v in vectors
        ]
        (tmp_dir / "vectors.json").write_text(json.dumps(serialized), encoding="utf-8")

        proc = subprocess.run(
            ["go", "run", "."],
            cwd=tmp_dir,
            capture_output=True,
            text=True,
            timeout=config.execution_timeout_sec,
            shell=False,
            check=False,
        )
        if proc.returncode != 0:
            detail = proc.stderr.strip() or proc.stdout.strip() or "go run failed"
            raise ValidationError(
                f"Native Go verification execution failed: {detail}", 422
            )

        try:
            rows = json.loads(proc.stdout.strip())
        except json.JSONDecodeError as exc:
            raise ValidationError(
                "Native Go verification produced malformed JSON output.", 422
            ) from exc

        if not isinstance(rows, list) or len(rows) != len(vectors):
            raise ValidationError(
                "Native Go verification output length did not match input vectors.", 422
            )

        return [
            OracleOutput(
                interest=float(row["interest"]),
                lateFee=float(row["lateFee"]),
                totalDue=float(row["totalDue"]),
                sizeError=bool(row["sizeError"]),
                tierApplied=row["tierApplied"],
            )
            for row in rows
        ]


def _evaluate_go_source_semantics(
    inp: TestVectorInput,
    revision: GoRevision,
    go_code: str | None,
) -> OracleOutput:
    if not go_code:
        return evaluate_go_revision(inp, revision)
    uses_half_up = "RoundHalfUp(" in go_code
    uses_half_even = "RoundHalfEven(" in go_code
    uses_gte = bool(
        re.search(r'\.Gte\(\s*cobolrt\.MustParse\(\s*"10000\.00"\s*\)\s*\)', go_code)
    )
    uses_gt = bool(
        re.search(r'\.Gt\(\s*cobolrt\.MustParse\(\s*"10000\.00"\s*\)\s*\)', go_code)
    )
    if uses_half_even and uses_gt:
        return evaluate_go_revision(inp, "v1")
    if uses_half_up and uses_gt:
        return evaluate_go_revision(inp, "v2")
    if uses_half_up and uses_gte:
        return evaluate_go_revision(inp, "v3")
    if uses_half_even and uses_gte:
        v1 = evaluate_go_revision(inp, "v1")
        v3 = evaluate_go_revision(inp, "v3")
        if v1.sizeError:
            return v1
        total = round(inp.principal + v1.interest + v3.lateFee, 2)
        if total > 999_999_999.99:
            return OracleOutput(
                interest=v1.interest,
                lateFee=v3.lateFee,
                totalDue=0.0,
                sizeError=True,
                tierApplied="OVERFLOW",
            )
        return OracleOutput(
            interest=v1.interest,
            lateFee=v3.lateFee,
            totalDue=total,
            sizeError=False,
            tierApplied=v3.tierApplied,
        )
    return evaluate_go_revision(inp, revision)


def _find_go_line_for_rule(go_code: str | None, rule_id: str, fallback: int) -> int:
    if not go_code:
        return fallback
    lines = go_code.splitlines()
    if rule_id == "RULE-03":
        for i, line in enumerate(lines, start=1):
            if "RoundHalfEven(" in line or "RoundHalfUp(" in line:
                return i
    elif rule_id == "RULE-04":
        for i, line in enumerate(lines, start=1):
            if "10000.00" in line:
                return i
    elif rule_id == "RULE-05":
        for i, line in enumerate(lines, start=1):
            if "total.ExceedsMax9V2" in line:
                return i
    return fallback


def execute_verification_diamond(
    revision: GoRevision,
    config: EngineConfig,
    vectors: list[TestVectorSpec] | None = None,
    go_code: str | None = None,
) -> tuple[VerificationSummary, str, str]:
    active_vectors = vectors if vectors else load_boundary_vectors()
    native_go = (
        _execute_native_go_oracle(go_code, active_vectors, config) if go_code else None
    )

    results: list[VectorVerificationResult] = []
    for idx, vec in enumerate(active_vectors):
        cobol_out = evaluate_cobol_oracle(vec.input)
        go_out = (
            native_go[idx]
            if native_go is not None
            else _evaluate_go_source_semantics(vec.input, revision, go_code)
        )

        deltas: list[FieldDelta] = []
        interest_delta = round(go_out.interest - cobol_out.interest, 2)
        if interest_delta != 0:
            deltas.append(
                FieldDelta(
                    field="interest",
                    expected=_format_money(cobol_out.interest),
                    actual=_format_money(go_out.interest),
                    numericDelta=interest_delta,
                )
            )
        late_fee_delta = round(go_out.lateFee - cobol_out.lateFee, 2)
        if late_fee_delta != 0:
            deltas.append(
                FieldDelta(
                    field="lateFee",
                    expected=_format_money(cobol_out.lateFee),
                    actual=_format_money(go_out.lateFee),
                    numericDelta=late_fee_delta,
                )
            )
        total_delta = round(go_out.totalDue - cobol_out.totalDue, 2)
        if total_delta != 0:
            deltas.append(
                FieldDelta(
                    field="totalDue",
                    expected=_format_money(cobol_out.totalDue),
                    actual=_format_money(go_out.totalDue),
                    numericDelta=total_delta,
                )
            )
        if cobol_out.sizeError != go_out.sizeError:
            deltas.append(
                FieldDelta(
                    field="sizeError",
                    expected=str(cobol_out.sizeError).lower(),
                    actual=str(go_out.sizeError).lower(),
                    numericDelta=None,
                )
            )

        passed = len(deltas) == 0 and cobol_out.tierApplied == go_out.tierApplied
        cause_rule: str | None = None
        cobol_line: int | None = None
        go_line: int | None = None
        if not passed:
            if interest_delta != 0:
                cause_rule = "RULE-03"
                cobol_line = 37
                go_line = _find_go_line_for_rule(go_code, "RULE-03", 33)
            elif cobol_out.sizeError != go_out.sizeError:
                cause_rule = "RULE-05"
                cobol_line = 60
                go_line = _find_go_line_for_rule(go_code, "RULE-05", 54)
            elif late_fee_delta != 0 or cobol_out.tierApplied != go_out.tierApplied:
                cause_rule = "RULE-04"
                cobol_line = 47
                go_line = _find_go_line_for_rule(go_code, "RULE-04", 44)
            else:
                cause_rule = "RULE-05"
                cobol_line = 60
                go_line = _find_go_line_for_rule(go_code, "RULE-05", 54)

        results.append(
            VectorVerificationResult(
                vector=vec,
                cobolOutput=cobol_out,
                goOutput=go_out,
                passed=passed,
                deltas=deltas,
                mismatchCauseRuleId=cause_rule,
                cobolLine=cobol_line,
                goLine=go_line,
            )
        )

    passed_count = sum(1 for r in results if r.passed)
    failed_count = len(results) - passed_count
    failed_rules = list(
        dict.fromkeys(r.mismatchCauseRuleId for r in results if r.mismatchCauseRuleId)
    )
    ratio = round((passed_count / len(results)) * 100, 1) if results else 0.0

    summary = VerificationSummary(
        revision=revision,
        executedAt=utc_now_iso(),
        total=len(results),
        passed=passed_count,
        failed=failed_count,
        passRatioPercent=ratio,
        comparisonPolicy="Exact decimal parity (tolerance = 0.00) + tier & ON SIZE ERROR flag equality",
        scopeStatement=(
            f"Results apply strictly to the {len(results)} executed boundary test vectors; "
            "finite vector agreement is not a formal mathematical proof over all inputs."
        ),
        results=results,
        failedRuleIds=failed_rules,
    )
    lane_b_mode = "go-native" if native_go is not None else "deterministic-go-evaluator"
    return summary, "deterministic-comp3-oracle", lane_b_mode


def apply_verification_result_to_run(
    run: RunSession,
    summary: VerificationSummary,
    lane_b_mode: str,
    max_attempts: int = 3,
) -> None:
    """Persist verification summary, close pending repair reruns, and rebuild receipt."""
    if not run.generation:
        raise ValidationError(
            "Stage 04 Go target must be generated before running verification.", 409
        )
    cbl_file = next((f for f in run.stagedFiles if f.kind == "cbl"), None)
    if cbl_file is None:
        raise ValidationError("Cannot verify without a staged .cbl source file.", 409)
    cpy_file = next((f for f in run.stagedFiles if f.kind == "cpy"), None)

    run.verification = summary
    run.pendingAppliedRevision = False
    run.approved = False
    run.approvedAt = None
    run.signedReceipt = None

    if run.repairHistory and run.repairHistory[-1].state == "applied-pending-rerun":
        last = run.repairHistory[-1]
        last.state = "verified-rerun"
        last.afterPassCount = summary.passed
        last.remainingMismatches = summary.failed

    run.activeProposal = propose_bounded_go_repair(
        go_code=run.generation.goCode,
        current_revision=run.goRevision,
        verification=summary,
        repair_history=run.repairHistory,
        max_attempts=max_attempts,
    )
    run.receipt = build_receipt(
        run_id=run.runId,
        project_name=run.projectName,
        source_file=cbl_file,
        copybook_file=cpy_file,
        go_code=run.generation.goCode,
        verification=summary,
        repair_history=run.repairHistory,
        max_attempts_allowed=max_attempts,
        execution_environment=(
            "Native Go Target + Deterministic COBOL COMP-3 Reference Harness"
            if lane_b_mode == "go-native"
            else "Python Control Plane · Dual-Oracle Reference Harness"
        ),
    )
