"""Controlled MCP tool registry and policy-enforced invocation engine."""

from __future__ import annotations

import secrets
import time
from typing import Any

from .build_parity import execute_build_parity_check
from .config import EngineConfig, get_logger, log_event
from .loanacc_slice import evaluate_cobol_oracle, load_boundary_vectors
from .models import McpInvocationRecord, McpToolDefinition
from .oracle import apply_verification_result_to_run, execute_verification_diamond
from .repair import apply_patch_to_run, propose_bounded_go_repair
from .store import (
    SqliteStateStore,
    ValidationError,
    clear_downstream_from_build,
    utc_now_iso,
)

LOGGER = get_logger("coldboot.mcp")

MCP_TOOL_REGISTRY: list[McpToolDefinition] = [
    McpToolDefinition(
        name="cobc_preprocess_gate",
        description="Validates staged COBOL source and SYSLIB copybook resolution via cobc -E parity gate.",
        scope="Read-only SYSLIB resolution & syntax check",
        approvalPolicy="Deterministic · Auto-allowed in sandbox",
        requiresHumanApproval=False,
        inputSchema={
            "type": "object",
            "required": ["runId"],
            "properties": {
                "runId": {"type": "string"},
                "compilerFlags": {"type": "string"},
            },
        },
    ),
    McpToolDefinition(
        name="oracle_run_cobol_vectors",
        description="Executes immutable COBOL reference semantics over boundary test vectors.",
        scope="Isolated COBOL reference execution against immutable source",
        approvalPolicy="Deterministic · No network / read-only FS",
        requiresHumanApproval=False,
        inputSchema={
            "type": "object",
            "required": ["runId"],
            "properties": {"runId": {"type": "string"}},
        },
    ),
    McpToolDefinition(
        name="oracle_run_go_vectors",
        description="Executes generated Go target against identical boundary vectors and compares against COBOL Lane A.",
        scope="Compile & execute generated Go target against identical vectors",
        approvalPolicy="Deterministic · Resource-capped sandbox",
        requiresHumanApproval=False,
        inputSchema={
            "type": "object",
            "required": ["runId"],
            "properties": {"runId": {"type": "string"}},
        },
    ),
    McpToolDefinition(
        name="apply_bounded_go_patch",
        description="Applies a focused Go-side repair proposal (max 3 attempts); COBOL oracle remains immutable.",
        scope="Write focused diff to generated Go target (max 3 attempts)",
        approvalPolicy="Human-approval required · COBOL oracle immutable",
        requiresHumanApproval=True,
        inputSchema={
            "type": "object",
            "required": ["runId", "humanApproved"],
            "properties": {
                "runId": {"type": "string"},
                "humanApproved": {"type": "boolean"},
            },
        },
    ),
]


def invoke_mcp_tool(
    tool_name: str,
    args: dict[str, Any],
    store: SqliteStateStore,
    config: EngineConfig,
) -> dict[str, Any]:
    started = time.perf_counter()
    tool_def = next((t for t in MCP_TOOL_REGISTRY if t.name == tool_name), None)
    if tool_def is None:
        raise ValidationError(f'Unknown MCP tool "{tool_name}".', 404)

    raw_run_id = args.get("runId")
    run_id = raw_run_id.strip() if isinstance(raw_run_id, str) else ""
    if not run_id:
        raise ValidationError("MCP tool invocation requires args.runId.")
    human_approved = args.get("humanApproved") is True

    run = store.get_run(run_id)

    def record_result(status: str, summary: str, output: Any) -> dict[str, Any]:
        duration_ms = int((time.perf_counter() - started) * 1000)
        rec = McpInvocationRecord(
            id=f"mcp-{secrets.token_hex(4)}",
            toolName=tool_def.name,
            invokedAt=utc_now_iso(),
            runId=run.runId,
            humanApproved=human_approved,
            status=status,  # type: ignore[arg-type]
            summary=summary,
            durationMs=duration_ms,
        )
        run.mcpInvocations.append(rec)
        store.save_run(run)
        log_event(
            LOGGER,
            "mcp_invoke",
            run_id=run.runId,
            tool=tool_def.name,
            status=status,
            duration_ms=duration_ms,
        )
        return {
            "toolName": tool_def.name,
            "record": rec.model_dump(mode="json"),
            "output": output,
        }

    if tool_def.requiresHumanApproval and not human_approved:
        return record_result(
            "blocked",
            f"Policy blocked {tool_def.name}: explicit humanApproved=true is required.",
            {
                "blocked": True,
                "reason": "Human approval required by MCP execution policy.",
            },
        )

    if tool_def.name == "cobc_preprocess_gate":
        raw_flags = args.get("compilerFlags")
        flags = (
            raw_flags.strip()
            if isinstance(raw_flags, str) and raw_flags.strip()
            else run.compilerFlags
        )
        run.compilerFlags = flags
        result, mode = execute_build_parity_check(run.stagedFiles, flags, config)
        if not result.passed:
            clear_downstream_from_build(run)
        run.buildCheck = result
        return record_result(
            "success" if result.passed else "blocked",
            result.summary,
            {"result": result.model_dump(mode="json"), "executionMode": mode},
        )

    if tool_def.name == "oracle_run_cobol_vectors":
        if not run.buildCheck or not run.buildCheck.passed:
            return record_result(
                "blocked",
                "Build-parity gate must pass before running COBOL reference oracle.",
                {"blocked": True},
            )
        vectors = run.customVectors or load_boundary_vectors()
        results = [
            {
                "vectorId": v.id,
                "input": v.input.model_dump(mode="json"),
                "cobolOutput": evaluate_cobol_oracle(v.input).model_dump(mode="json"),
            }
            for v in vectors
        ]
        return record_result(
            "success",
            f"Executed immutable COBOL reference oracle over {len(results)} boundary vectors.",
            {"vectorsExecuted": len(results), "results": results},
        )

    if tool_def.name == "oracle_run_go_vectors":
        if not run.generation:
            return record_result(
                "blocked",
                "Generate Go target before running Oracle Lane B verification.",
                {"blocked": True},
            )
        summary, lane_a, lane_b = execute_verification_diamond(
            revision=run.goRevision,
            config=config,
            vectors=run.customVectors,
            go_code=run.generation.goCode,
        )
        apply_verification_result_to_run(
            run,
            summary,
            lane_b_mode=lane_b,
            max_attempts=config.max_repair_attempts,
        )
        return record_result(
            "success",
            f"Dual-oracle run complete ({summary.passed}/{summary.total} matched).",
            {
                "summary": summary.model_dump(mode="json"),
                "laneAMode": lane_a,
                "laneBMode": lane_b,
            },
        )

    # apply_bounded_go_patch
    if not run.verification or not run.generation:
        return record_result(
            "blocked",
            "Verification must run and find mismatches before applying a Go patch.",
            {"blocked": True},
        )
    if run.pendingAppliedRevision:
        return record_result(
            "blocked",
            "Independent verification rerun is required before applying another Go patch.",
            {"blocked": True},
        )

    proposal = run.activeProposal or propose_bounded_go_repair(
        go_code=run.generation.goCode,
        current_revision=run.goRevision,
        verification=run.verification,
        repair_history=run.repairHistory,
        max_attempts=config.max_repair_attempts,
    )
    if proposal is None:
        return record_result(
            "blocked",
            "No eligible repair proposal available or repair budget exhausted.",
            {"blocked": True},
        )

    next_rev, rec = apply_patch_to_run(
        run,
        proposal,
        max_attempts=config.max_repair_attempts,
    )

    return record_result(
        "success",
        f"Applied {proposal.id} ({proposal.ruleId}) -> Go {next_rev}; independent rerun required.",
        {
            "proposal": proposal.model_dump(mode="json"),
            "record": rec.model_dump(mode="json"),
            "nextRevision": next_rev,
        },
    )
