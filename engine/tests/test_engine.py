"""End-to-end tests for the Python ColdBoot control plane engine."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient
from typer.testing import CliRunner

from coldboot.api import create_app
from coldboot.cli import app as cli_app
from coldboot.config import EngineConfig
from coldboot.loanacc_slice import (
    SAMPLE_COBOL_FILENAME,
    SAMPLE_COPYBOOK_FILENAME,
    load_sample_cobol_source,
    load_sample_copybook_source,
)
from coldboot.models import VerificationReceiptData
from coldboot.store import SqliteStateStore


def _make_client(tmp_path: Path) -> tuple[TestClient, EngineConfig]:
    cfg = EngineConfig(data_dir=tmp_path)
    app = create_app(cfg)
    return TestClient(app), cfg


def test_full_python_engine_workflow_and_receipt_signing(tmp_path: Path) -> None:
    client, cfg = _make_client(tmp_path)

    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    demo = client.get("/api/demo-slice")
    assert demo.status_code == 200
    assert len(demo.json()["boundaryTestVectors"]) == 30

    # 1. Create run & stage COBOL only -> build-check must block
    created = client.post("/api/runs", json={"projectName": "PyTest LOANACC"})
    assert created.status_code == 201
    run_id = created.json()["run"]["runId"]
    assert created.json()["run"]["runStatus"] == "IDLE"

    cbl_src = load_sample_cobol_source()
    cpy_src = load_sample_copybook_source()
    client.post(
        f"/api/runs/{run_id}/files",
        json={
            "name": SAMPLE_COBOL_FILENAME,
            "kind": "cbl",
            "content": cbl_src,
            "sourceOrigin": "prepared-demo",
        },
    )
    blocked = client.post(f"/api/runs/{run_id}/build-check", json={})
    assert blocked.status_code == 200
    assert blocked.json()["buildCheck"]["passed"] is False
    assert (
        blocked.json()["buildCheck"]["blockers"][0]["code"] == "MISSING_SYSLIB_COPYBOOK"
    )
    assert client.post(f"/api/runs/{run_id}/analyze").status_code == 409

    # 2. Stage copybook -> build-check passes -> analyze -> generate v1
    client.post(
        f"/api/runs/{run_id}/files",
        json={
            "name": SAMPLE_COPYBOOK_FILENAME,
            "kind": "cpy",
            "content": cpy_src,
            "sourceOrigin": "prepared-demo",
        },
    )
    assert client.post(f"/api/runs/{run_id}/build-check", json={}).json()["buildCheck"][
        "passed"
    ]
    analyzed = client.post(f"/api/runs/{run_id}/analyze").json()
    assert len(analyzed["analysis"]["rules"]) == 5
    assert analyzed["c4Graph"]["programId"] == "LOANACC"

    gen = client.post(f"/api/runs/{run_id}/generate", json={}).json()
    assert gen["generation"]["revision"] == "v1"

    # 3. Verify v1 -> 25/30 pass, Z3 SAT counterexample, REP-01 proposed
    v1 = client.post(f"/api/runs/{run_id}/verify", json={}).json()
    assert v1["verification"]["passed"] == 25
    assert v1["verification"]["failed"] == 5
    assert v1["activeProposal"]["id"] == "REP-01"

    smt_v1 = client.post(f"/api/runs/{run_id}/smt-check").json()
    assert smt_v1["status"] == "SAT_COUNTEREXAMPLE"

    # 4. Apply REP-01 -> v2 -> verify -> 28/30 -> apply REP-02 -> v3 -> verify -> 30/30
    assert (
        client.post(f"/api/runs/{run_id}/repair/apply", json={}).json()["nextRevision"]
        == "v2"
    )
    v2 = client.post(f"/api/runs/{run_id}/verify", json={}).json()
    assert v2["verification"]["passed"] == 28
    assert v2["activeProposal"]["id"] == "REP-02"

    assert (
        client.post(f"/api/runs/{run_id}/repair/apply", json={}).json()["nextRevision"]
        == "v3"
    )
    v3 = client.post(f"/api/runs/{run_id}/verify", json={}).json()
    assert v3["verification"]["passed"] == 30
    assert v3["verification"]["failed"] == 0
    assert v3["run"]["runStatus"] == "VERIFIED_SCOPED"

    # Z3 SMT must prove UNSAT equivalence on v3
    smt_v3 = client.post(f"/api/runs/{run_id}/smt-check").json()
    assert smt_v3["status"] == "UNSAT_EQUIVALENT"

    # 5. Approve & Ed25519 sign + tamper detection
    approved = client.post(f"/api/runs/{run_id}/approve")
    assert approved.status_code == 200
    assert approved.json()["run"]["approved"] is True

    signed = client.post(
        f"/api/runs/{run_id}/receipt/sign",
        json={"signerIdentity": "ci-verifier@coldboot"},
    ).json()["signedReceipt"]
    assert signed["ed25519"]["signatureStatus"] == "SIGNED"

    ok = client.post("/api/receipts/verify", json={"signedReceipt": signed}).json()
    assert ok["valid"] is True

    tampered = dict(signed)
    tampered["verification"] = {**signed["verification"], "matches": 999}
    bad = client.post("/api/receipts/verify", json={"signedReceipt": tampered}).json()
    assert bad["valid"] is False
    assert bad["payloadSha256Matches"] is False

    # 6. Verify SQLite WAL persistence across reload
    reloaded = SqliteStateStore(cfg.data_dir / "coldboot.sqlite3").get_run(run_id)
    assert reloaded.approved is True
    assert reloaded.verification is not None
    assert reloaded.verification.passed == 30


def test_mcp_policy_gate_and_validation_guards(tmp_path: Path) -> None:
    client, _ = _make_client(tmp_path)
    created = client.post("/api/runs", json={"seedDemo": "full"})
    run_id = created.json()["run"]["runId"]

    assert (
        client.post(
            f"/api/runs/{run_id}/build-check",
            json={"compilerFlags": "-std=ibm; rm -rf /"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/runs/{run_id}/files",
            json={
                "name": "../../etc/passwd.cbl",
                "kind": "cbl",
                "content": "IDENTIFICATION DIVISION.",
            },
        ).status_code
        == 400
    )

    client.post(f"/api/runs/{run_id}/analyze")
    client.post(f"/api/runs/{run_id}/generate", json={})
    client.post(f"/api/runs/{run_id}/verify", json={})

    rpc_list = client.post(
        "/api/mcp/rpc",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
    ).json()
    assert len(rpc_list["result"]["tools"]) == 4

    blocked = client.post(
        "/api/mcp/invoke",
        json={
            "toolName": "apply_bounded_go_patch",
            "args": {"runId": run_id, "humanApproved": False},
        },
    ).json()
    assert blocked["record"]["status"] == "blocked"

    applied = client.post(
        "/api/mcp/invoke",
        json={
            "toolName": "apply_bounded_go_patch",
            "args": {"runId": run_id, "humanApproved": True},
        },
    ).json()
    assert applied["record"]["status"] == "success"
    assert applied["output"]["nextRevision"] == "v2"

    # Receipt schema export sanity check
    schema = VerificationReceiptData.model_json_schema()
    assert "artefacts" in schema["properties"]


def test_standalone_cobol_without_copybook_and_cli_verify_receipt(
    tmp_path: Path,
) -> None:
    client, _ = _make_client(tmp_path)
    created = client.post("/api/runs", json={"projectName": "Standalone COBOL"})
    run_id = created.json()["run"]["runId"]

    standalone_cbl = (
        "       IDENTIFICATION DIVISION.\n"
        "       PROGRAM-ID. SIMPLE.\n"
        "       PROCEDURE DIVISION.\n"
        "       1000-MAIN.\n"
        "           GOBACK.\n"
    )
    staged = client.post(
        f"/api/runs/{run_id}/files",
        json={"name": "SIMPLE.cbl", "kind": "cbl", "content": standalone_cbl},
    )
    assert staged.status_code == 200
    assert (
        client.post(f"/api/runs/{run_id}/build-check", json={}).json()["buildCheck"][
            "passed"
        ]
        is True
    )
    assert client.post(f"/api/runs/{run_id}/analyze").status_code == 200
    assert client.post(f"/api/runs/{run_id}/generate", json={}).status_code == 200
    verified = client.post(f"/api/runs/{run_id}/verify", json={})
    assert verified.status_code == 200
    assert verified.json()["run"]["receipt"]["artefacts"]["copybookFile"] == "NONE"

    signed = client.post(
        f"/api/runs/{run_id}/receipt/sign",
        json={"signerIdentity": "cli-test@coldboot"},
    ).json()["signedReceipt"]

    receipt_file = tmp_path / "receipt.json"
    receipt_file.write_text(json.dumps(signed), encoding="utf-8")

    runner = CliRunner()
    ok_res = runner.invoke(cli_app, ["verify-receipt", str(receipt_file)])
    assert ok_res.exit_code == 0
    assert '"valid": true' in ok_res.stdout

    signed["verification"]["matches"] = 999
    receipt_file.write_text(json.dumps(signed), encoding="utf-8")
    bad_res = runner.invoke(cli_app, ["verify-receipt", str(receipt_file)])
    assert bad_res.exit_code == 1
    assert '"valid": false' in bad_res.stdout


def test_mcp_rerun_gate_and_invalid_json_guards(tmp_path: Path) -> None:
    client, _ = _make_client(tmp_path)

    # Malformed or non-object JSON payloads must return 400 rather than 500
    assert (
        client.post(
            "/api/runs",
            content="{bad-json",
            headers={"content-type": "application/json"},
        ).status_code
        == 400
    )
    assert client.post("/api/runs", json=["not-an-object"]).status_code == 400

    created = client.post("/api/runs", json={"seedDemo": "full"}).json()
    run_id = created["run"]["runId"]
    client.post(f"/api/runs/{run_id}/analyze")
    client.post(f"/api/runs/{run_id}/generate", json={})
    client.post(f"/api/runs/{run_id}/verify", json={})

    # Apply REP-01 via MCP -> pending rerun
    p1 = client.post(
        "/api/mcp/invoke",
        json={
            "toolName": "apply_bounded_go_patch",
            "args": {"runId": run_id, "humanApproved": True},
        },
    ).json()
    assert p1["record"]["status"] == "success"
    assert p1["output"]["nextRevision"] == "v2"

    # Stacking a second patch before independent rerun must be blocked (both via MCP and REST)
    p2_blocked = client.post(
        "/api/mcp/invoke",
        json={
            "toolName": "apply_bounded_go_patch",
            "args": {"runId": run_id, "humanApproved": True},
        },
    ).json()
    assert p2_blocked["record"]["status"] == "blocked"
    assert client.post(f"/api/runs/{run_id}/repair/apply", json={}).status_code == 409

    # Running oracle_run_go_vectors via MCP must finalize repairHistory, activeProposal, and receipt
    rerun = client.post(
        "/api/mcp/invoke",
        json={"toolName": "oracle_run_go_vectors", "args": {"runId": run_id}},
    ).json()
    assert rerun["record"]["status"] == "success"

    run_after = client.get(f"/api/runs/{run_id}").json()["run"]
    assert run_after["pendingAppliedRevision"] is False
    assert run_after["repairHistory"][0]["state"] == "verified-rerun"
    assert run_after["repairHistory"][0]["afterPassCount"] == 28
    assert run_after["repairHistory"][0]["remainingMismatches"] == 2
    assert run_after["activeProposal"]["id"] == "REP-02"
    assert run_after["receipt"]["artefacts"]["targetRevision"] == "v2"

    # Failing cobc_preprocess_gate via MCP must report blocked and set runStatus=BLOCKED
    client.delete(f"/api/runs/{run_id}/files/cpy-loanrec.cpy")
    gate_fail = client.post(
        "/api/mcp/invoke",
        json={"toolName": "cobc_preprocess_gate", "args": {"runId": run_id}},
    ).json()
    assert gate_fail["record"]["status"] == "blocked"
    run_blocked = client.get(f"/api/runs/{run_id}").json()["run"]
    assert run_blocked["runStatus"] == "BLOCKED"
    assert run_blocked["verification"] is None
    assert run_blocked["receipt"] is None


def test_diagnostic_parity_and_build_gate_edge_cases(tmp_path: Path) -> None:
    client, cfg = _make_client(tmp_path)

    # 1. Fixed-format COBOL sequence numbers, col-7 comments, nested COPY, and multi-copybook staging
    run_id = client.post(
        "/api/runs", json={"projectName": "Fixed Format & Multi Copybook"}
    ).json()["run"]["runId"]
    fixed_cbl = (
        "000100 IDENTIFICATION DIVISION.\n"
        "000200 PROGRAM-ID. FIXEDTEST.\n"
        "000300 DATA DIVISION.\n"
        "000400 WORKING-STORAGE SECTION.\n"
        "000500*    COPY IGNOREDBYCOMMENT.\n"
        "000600     COPY LOANREC.\n"
        "000700     COPY 'AUDITREC'.\n"
        "000800 PROCEDURE DIVISION.\n"
        "000900     GOBACK.\n"
    )
    loanrec_with_nested = (
        "       01  LOAN-INPUT-RECORD.\n"
        "           05  LN-PRINCIPAL PIC S9(9)V99 COMP-3.\n"
        "           COPY SUBREC.\n"
    )
    auditrec = "       01  AUDIT-REC PIC X(10).\n"
    subrec = "       05  SUB-FIELD PIC X(4).\n"

    # Stage LOANREC (with nested SUBREC) + AUDITREC -> SUBREC still missing!
    staged = client.post(
        f"/api/runs/{run_id}/files",
        json={
            "files": [
                {"name": "FIXEDTEST.cbl", "kind": "cbl", "content": fixed_cbl},
                {"name": "LOANREC.cpy", "kind": "cpy", "content": loanrec_with_nested},
                {"name": "AUDITREC.cpy", "kind": "cpy", "content": auditrec},
            ]
        },
    )
    assert staged.status_code == 200
    assert len(staged.json()["run"]["stagedFiles"]) == 3

    blocked = client.post(f"/api/runs/{run_id}/build-check", json={}).json()[
        "buildCheck"
    ]
    assert blocked["passed"] is False
    assert [b["missingCopybook"] for b in blocked["blockers"]] == ["SUBREC.cpy"]
    assert "IGNOREDBYCOMMENT" not in blocked["referencedCopybooks"]

    # Stage SUBREC -> all 3 copybooks remain staged and build-check passes
    client.post(
        f"/api/runs/{run_id}/files",
        json={"name": "SUBREC.cpy", "kind": "cpy", "content": subrec},
    )
    passed_check = client.post(f"/api/runs/{run_id}/build-check", json={}).json()[
        "buildCheck"
    ]
    assert passed_check["passed"] is True
    assert set(passed_check["resolvedCopybooks"]) == {"LOANREC", "AUDITREC", "SUBREC"}

    # 2. Negative termMonths parity on LOANACC v3 (native Go vs COBOL oracle)
    loan_run_id = client.post("/api/runs", json={"seedDemo": "full"}).json()["run"][
        "runId"
    ]
    client.post(f"/api/runs/{loan_run_id}/analyze")
    client.post(f"/api/runs/{loan_run_id}/generate", json={"revision": "v3"})
    neg_verify = client.post(
        f"/api/runs/{loan_run_id}/verify",
        json={
            "vectors": [
                {
                    "id": "TV-NEG-TERM",
                    "name": "Negative term months",
                    "category": "Zero / Floor",
                    "purpose": "Negative term months must short-circuit identically to 0.00",
                    "input": {
                        "principal": 100.0,
                        "annualRate": 0.1,
                        "termMonths": -5,
                        "daysLate": 20,
                    },
                }
            ]
        },
    )
    assert neg_verify.status_code == 200
    assert neg_verify.json()["verification"]["passed"] == 1
    assert neg_verify.json()["verification"]["failed"] == 0

    # 3. ON SIZE ERROR mismatch must be attributed to RULE-05 (not RULE-04)
    from coldboot.loanacc_slice import GENERATED_GO_REVISIONS
    from coldboot.oracle import execute_verification_diamond

    broken_overflow_go = GENERATED_GO_REVISIONS["v3"].replace(
        "if total.ExceedsMax9V2() {", "if false && total.ExceedsMax9V2() {"
    )
    overflow_summary, _, _ = execute_verification_diamond(
        "v3", cfg, go_code=broken_overflow_go
    )
    tv29 = next(r for r in overflow_summary.results if r.vector.id == "TV-29")
    assert tv29.passed is False
    assert tv29.mismatchCauseRuleId == "RULE-05"

    # 4. Uncompilable Go code with ComputeLoanAccrual must fail loudly instead of silently passing
    uncompilable_go = GENERATED_GO_REVISIONS["v3"].replace(
        "return out", "return undefinedVar"
    )
    try:
        execute_verification_diamond("v3", cfg, go_code=uncompilable_go)
        raised = False
    except Exception:
        raised = True
    assert raised is True


def test_diagnostic_api_validation_repair_and_receipt_guards(tmp_path: Path) -> None:
    client, _ = _make_client(tmp_path)

    # Non-string fields and malformed MCP RPC params must return 400 (never 500)
    assert client.post("/api/runs", json={"projectName": 123}).status_code == 400
    assert client.post("/api/runs", json={"compilerFlags": ["bad"]}).status_code == 400
    assert client.get("/api/does-not-exist").status_code == 404
    assert (
        client.get("/api/does-not-exist")
        .headers["content-type"]
        .startswith("application/json")
    )

    run_id = client.post("/api/runs", json={"seedDemo": "full"}).json()["run"]["runId"]
    assert (
        client.post(
            "/api/mcp/rpc",
            json={"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": "bad"},
        ).status_code
        == 400
    )

    client.post(f"/api/runs/{run_id}/analyze")
    client.post(f"/api/runs/{run_id}/generate", json={"revision": "v1"})
    client.post(f"/api/runs/{run_id}/verify", json={})

    # No-op patch whose remove text does not match Go code must be rejected (400/409)
    noop_proposal = {
        "id": "REP-99",
        "attemptIndex": 1,
        "targetRevision": "v1",
        "nextRevision": "v2",
        "ruleId": "RULE-03",
        "title": "No-op patch",
        "affectedVectorIds": ["TV-07"],
        "mismatchExplanation": "Test",
        "rationale": "Test",
        "cobolLine": 37,
        "goLine": 33,
        "diff": [
            {"type": "remove", "lineNumber": 1, "text": "DOES_NOT_EXIST_IN_GO"},
            {"type": "add", "lineNumber": 1, "text": "STILL_NOOP"},
        ],
    }
    assert client.post(
        f"/api/runs/{run_id}/repair/apply", json={"proposal": noop_proposal}
    ).status_code in (400, 409)

    # Non-string signerIdentity must return 400, not 500
    assert (
        client.post(
            f"/api/runs/{run_id}/receipt/sign", json={"signerIdentity": 123}
        ).status_code
        == 400
    )

    # Tampered publicKeyFingerprint on signed receipt must fail verification
    signed = client.post(
        f"/api/runs/{run_id}/receipt/sign", json={"signerIdentity": "audit@coldboot"}
    ).json()["signedReceipt"]
    tampered_fp = json.loads(json.dumps(signed))
    tampered_fp["ed25519"]["publicKeyFingerprint"] = "sha256:0000000000000000"
    res = client.post(
        "/api/receipts/verify", json={"signedReceipt": tampered_fp}
    ).json()
    assert res["valid"] is False

    # Applying repair when verification already has 0 failures must be rejected (409)
    client.post(f"/api/runs/{run_id}/generate", json={"revision": "v3"})
    client.post(f"/api/runs/{run_id}/verify", json={})
    assert (
        client.post(
            f"/api/runs/{run_id}/repair/apply", json={"proposal": noop_proposal}
        ).status_code
        == 409
    )
