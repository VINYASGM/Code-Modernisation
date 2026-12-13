"""FastAPI control-plane routes matching the /api/* workbench contract."""

from __future__ import annotations

import asyncio
import json
import shutil
from typing import Any

from fastapi import APIRouter, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError as PydanticValidationError

from .analyzer import (
    analyze_cobol_sources,
    build_c4_dependency_graph,
    generate_go_target,
)
from .build_parity import create_staged_file, execute_build_parity_check, sha256_hex
from .config import EngineConfig
from .loanacc_slice import (
    DEFAULT_COMPILER_FLAGS,
    REPO_ROOT,
    SAMPLE_COBOL_FILENAME,
    SAMPLE_COPYBOOK_FILENAME,
    load_boundary_vectors,
    load_sample_cobol_source,
    load_sample_copybook_source,
)
from .mcp_server import MCP_TOOL_REGISTRY, invoke_mcp_tool
from .models import (
    GoRevision,
    RepairProposal,
    RunSession,
    TestVectorSpec,
    VerificationReceiptData,
    derive_run_status,
)
from .oracle import apply_verification_result_to_run, execute_verification_diamond
from .receipt import sign_receipt_with_ed25519, verify_signed_receipt
from .repair import apply_patch_to_run, propose_bounded_go_repair
from .smt import run_z3_equivalence_check
from .store import (
    RunNotFoundError,
    SqliteStateStore,
    ValidationError,
    clear_downstream_from_analysis,
    clear_downstream_from_build,
    clear_downstream_from_generation,
    utc_now_iso,
)


def _serialize_run(run: RunSession) -> dict[str, Any]:
    data = run.model_dump(mode="json")
    data["runStatus"] = derive_run_status(run)
    return data


async def _read_json_dict(
    request: Request, *, allow_empty: bool = True
) -> dict[str, Any]:
    raw = await request.body()
    if not raw.strip():
        if allow_empty:
            return {}
        raise ValidationError("Request body must be a JSON object.")
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ValidationError("Malformed JSON request body.") from exc
    if not isinstance(parsed, dict):
        raise ValidationError("Request body must be a JSON object.")
    return parsed


def _toolchain_status() -> dict[str, Any]:
    return {
        "cobc": {
            "available": shutil.which("cobc") is not None,
            "version": None,
            "path": shutil.which("cobc"),
        },
        "go": {
            "available": shutil.which("go") is not None,
            "version": None,
            "path": shutil.which("go"),
        },
        "z3": {
            "available": True,
            "version": "z3-solver (in-process)",
            "path": "python:z3",
        },
        "gemini": {"configured": False, "model": "replay"},
    }


def create_app(config: EngineConfig | None = None) -> FastAPI:
    cfg = config or EngineConfig.from_env()
    store = SqliteStateStore(cfg.data_dir / "coldboot.sqlite3")
    store.init()

    app = FastAPI(title="ColdBoot Control Plane Engine", version="0.1.0")
    router = APIRouter(prefix="/api")

    @app.exception_handler(RunNotFoundError)
    async def _handle_not_found(_req: Request, exc: RunNotFoundError) -> JSONResponse:
        return JSONResponse(
            status_code=404,
            content={"error": "RUN_NOT_FOUND", "message": str(exc)},
        )

    @app.exception_handler(ValidationError)
    async def _handle_validation(_req: Request, exc: ValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": "VALIDATION_ERROR", "message": str(exc)},
        )

    @app.exception_handler(PydanticValidationError)
    async def _handle_pydantic_validation(
        _req: Request, exc: PydanticValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=400,
            content={"error": "VALIDATION_ERROR", "message": str(exc)},
        )

    @router.get("/health")
    async def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "service": "coldboot-python-engine",
            "timestamp": utc_now_iso(),
            "toolchains": _toolchain_status(),
            "limits": {
                "maxUploadBytes": cfg.max_upload_bytes,
                "maxRepairAttempts": cfg.max_repair_attempts,
                "executionTimeoutMs": cfg.execution_timeout_sec * 1000,
            },
        }

    @router.get("/demo-slice")
    async def demo_slice() -> dict[str, Any]:
        cbl = load_sample_cobol_source()
        cpy = load_sample_copybook_source()
        return {
            "cobol": {
                "filename": SAMPLE_COBOL_FILENAME,
                "kind": "cbl",
                "content": cbl,
                "sha256": sha256_hex(cbl),
            },
            "copybook": {
                "filename": SAMPLE_COPYBOOK_FILENAME,
                "kind": "cpy",
                "content": cpy,
                "sha256": sha256_hex(cpy),
            },
            "defaultCompilerFlags": DEFAULT_COMPILER_FLAGS,
            "boundaryTestVectors": [
                v.model_dump(mode="json") for v in load_boundary_vectors()
            ],
        }

    @router.get("/runs")
    async def list_runs() -> dict[str, Any]:
        runs = await asyncio.to_thread(store.list_runs)
        return {"runs": [_serialize_run(r) for r in runs]}

    @router.post("/runs", status_code=201)
    async def create_run_route(request: Request) -> dict[str, Any]:
        body = await _read_json_dict(request)
        run = await asyncio.to_thread(
            store.create_run,
            body.get("runId"),
            body.get("projectName"),
            body.get("compilerFlags"),
        )
        seed_demo = body.get("seedDemo")
        if seed_demo in ("full", "cobol-only"):
            cbl = create_staged_file(
                SAMPLE_COBOL_FILENAME,
                "cbl",
                load_sample_cobol_source(),
                "prepared-demo",
                cfg.max_upload_bytes,
            )
            run.stagedFiles.append(cbl)
            if seed_demo == "full":
                cpy = create_staged_file(
                    SAMPLE_COPYBOOK_FILENAME,
                    "cpy",
                    load_sample_copybook_source(),
                    "prepared-demo",
                    cfg.max_upload_bytes,
                )
                run.stagedFiles.append(cpy)
            result, _ = await asyncio.to_thread(
                execute_build_parity_check, run.stagedFiles, run.compilerFlags, cfg
            )
            run.buildCheck = result
            run = await asyncio.to_thread(store.save_run, run)
        return {"run": _serialize_run(run)}

    @router.get("/runs/{run_id}")
    async def get_run_route(run_id: str) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        return {"run": _serialize_run(run)}

    @router.delete("/runs/{run_id}")
    async def delete_run_route(run_id: str) -> dict[str, Any]:
        await asyncio.to_thread(store.delete_run, run_id)
        return {"deleted": True, "runId": run_id}

    @router.post("/runs/{run_id}/files")
    async def stage_files_route(run_id: str, request: Request) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        body = await _read_json_dict(request, allow_empty=False)
        incoming = (
            body["files"]
            if isinstance(body.get("files"), list)
            else (
                [
                    {
                        "name": body.get("name"),
                        "kind": body.get("kind"),
                        "content": body.get("content"),
                        "sourceOrigin": body.get("sourceOrigin"),
                    }
                ]
                if body.get("name")
                and body.get("kind")
                and body.get("content") is not None
                else []
            )
        )
        if not incoming:
            raise ValidationError(
                "Provide a file ({ name, kind, content }) or files array."
            )

        clear_downstream_from_build(run)
        for item in incoming:
            if (
                not isinstance(item, dict)
                or not isinstance(item.get("name"), str)
                or not isinstance(item.get("kind"), str)
                or not isinstance(item.get("content"), str)
            ):
                raise ValidationError(
                    "Each staged file entry requires string name, kind, and content."
                )
            source_origin = item.get("sourceOrigin")
            if source_origin not in (None, "prepared-demo", "user-upload"):
                raise ValidationError(
                    'sourceOrigin must be "prepared-demo" or "user-upload".'
                )
            staged = create_staged_file(
                item["name"],
                item["kind"],
                item["content"],
                source_origin or "user-upload",
                cfg.max_upload_bytes,
            )
            run.stagedFiles = [f for f in run.stagedFiles if f.id != staged.id] + [
                staged
            ]

        saved = await asyncio.to_thread(store.save_run, run)
        return {"run": _serialize_run(saved)}

    @router.delete("/runs/{run_id}/files/{file_id}")
    async def delete_file_route(run_id: str, file_id: str) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        before = len(run.stagedFiles)
        run.stagedFiles = [f for f in run.stagedFiles if f.id != file_id]
        if len(run.stagedFiles) == before:
            raise ValidationError(f'Staged file "{file_id}" not found in run.', 404)
        clear_downstream_from_build(run)
        saved = await asyncio.to_thread(store.save_run, run)
        return {"run": _serialize_run(saved)}

    @router.post("/runs/{run_id}/build-check")
    async def build_check_route(run_id: str, request: Request) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        body = await _read_json_dict(request)
        if isinstance(body.get("compilerFlags"), str) and body["compilerFlags"].strip():
            run.compilerFlags = body["compilerFlags"].strip()

        result, mode = await asyncio.to_thread(
            execute_build_parity_check, run.stagedFiles, run.compilerFlags, cfg
        )
        if not result.passed:
            clear_downstream_from_build(run)
        run.buildCheck = result
        saved = await asyncio.to_thread(store.save_run, run)
        return {
            "run": _serialize_run(saved),
            "buildCheck": result.model_dump(mode="json"),
            "executionMode": mode,
        }

    @router.post("/runs/{run_id}/analyze")
    async def analyze_route(run_id: str) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        if not run.buildCheck or not run.buildCheck.passed:
            raise ValidationError(
                "Stage 02 Build-Parity Gate must pass before source analysis can run.",
                409,
            )
        analysis = analyze_cobol_sources(run.stagedFiles)
        clear_downstream_from_analysis(run)
        run.analysis = analysis
        c4_graph = build_c4_dependency_graph(run.stagedFiles)
        saved = await asyncio.to_thread(store.save_run, run)
        return {
            "run": _serialize_run(saved),
            "analysis": analysis.model_dump(mode="json"),
            "c4Graph": c4_graph,
        }

    @router.get("/runs/{run_id}/c4-graph")
    async def c4_graph_route(run_id: str) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        return {"c4Graph": build_c4_dependency_graph(run.stagedFiles)}

    @router.post("/runs/{run_id}/generate")
    async def generate_route(run_id: str, request: Request) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        if not run.buildCheck or not run.buildCheck.passed or not run.analysis:
            raise ValidationError(
                "Stage 03 Source Analysis must complete before Go code generation.",
                409,
            )
        body = await _read_json_dict(request)
        rev_raw = body.get("revision")
        revision: GoRevision = rev_raw if rev_raw in ("v2", "v3") else "v1"
        generation = generate_go_target(run.stagedFiles, run.analysis.rules, revision)
        clear_downstream_from_generation(run)
        run.goRevision = revision
        run.goRevisions[revision] = generation.goCode
        run.generation = generation
        saved = await asyncio.to_thread(store.save_run, run)
        return {
            "run": _serialize_run(saved),
            "generation": generation.model_dump(mode="json"),
        }

    @router.post("/runs/{run_id}/verify")
    async def verify_route(run_id: str, request: Request) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        if not run.generation:
            raise ValidationError(
                "Stage 04 Go target must be generated before running verification.",
                409,
            )
        body = await _read_json_dict(request)
        if isinstance(body.get("vectors"), list):
            run.customVectors = [
                TestVectorSpec.model_validate(v) for v in body["vectors"]
            ]

        summary, lane_a, lane_b = await asyncio.to_thread(
            execute_verification_diamond,
            run.goRevision,
            cfg,
            run.customVectors,
            run.generation.goCode,
        )
        apply_verification_result_to_run(
            run,
            summary,
            lane_b_mode=lane_b,
            max_attempts=cfg.max_repair_attempts,
        )
        saved = await asyncio.to_thread(store.save_run, run)
        return {
            "run": _serialize_run(saved),
            "verification": summary.model_dump(mode="json"),
            "activeProposal": (
                saved.activeProposal.model_dump(mode="json")
                if saved.activeProposal
                else None
            ),
            "laneAMode": lane_a,
            "laneBMode": lane_b,
        }

    @router.post("/runs/{run_id}/repair/propose")
    async def repair_propose_route(run_id: str) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        if not run.verification or not run.generation:
            raise ValidationError(
                "Verification must run before proposing a repair.", 409
            )
        proposal = propose_bounded_go_repair(
            go_code=run.generation.goCode,
            current_revision=run.goRevision,
            verification=run.verification,
            repair_history=run.repairHistory,
            max_attempts=cfg.max_repair_attempts,
        )
        run.activeProposal = proposal
        await asyncio.to_thread(store.save_run, run)
        return {
            "proposal": proposal.model_dump(mode="json") if proposal else None,
            "remainingAttempts": max(
                0, cfg.max_repair_attempts - len(run.repairHistory)
            ),
        }

    @router.post("/runs/{run_id}/repair/apply")
    async def repair_apply_route(run_id: str, request: Request) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        if not run.verification or not run.generation:
            raise ValidationError(
                "Verification must run before applying a repair.", 409
            )
        body = await _read_json_dict(request)
        proposal = (
            RepairProposal.model_validate(body["proposal"])
            if body.get("proposal")
            else run.activeProposal
        )
        if not proposal:
            raise ValidationError("No active repair proposal available to apply.", 409)

        next_rev, rec = apply_patch_to_run(
            run,
            proposal,
            max_attempts=cfg.max_repair_attempts,
        )

        saved = await asyncio.to_thread(store.save_run, run)
        return {
            "run": _serialize_run(saved),
            "record": rec.model_dump(mode="json"),
            "nextRevision": next_rev,
        }

    @router.post("/runs/{run_id}/approve")
    async def approve_route(run_id: str) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        if (
            not run.verification
            or run.verification.failed > 0
            or run.pendingAppliedRevision
        ):
            raise ValidationError(
                "Cannot approve run until all verification vectors pass with no pending repair reruns.",
                409,
            )
        run.approved = True
        run.approvedAt = utc_now_iso()
        saved = await asyncio.to_thread(store.save_run, run)
        return {"run": _serialize_run(saved)}

    @router.get("/runs/{run_id}/receipt")
    async def get_receipt_route(run_id: str) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        if not run.verification or not run.generation or not run.receipt:
            raise ValidationError(
                "Verification receipt is unavailable until verification runs.", 409
            )
        return {
            "receipt": run.receipt.model_dump(mode="json"),
            "signedReceipt": (
                run.signedReceipt.model_dump(mode="json") if run.signedReceipt else None
            ),
        }

    @router.post("/runs/{run_id}/receipt/sign")
    async def sign_receipt_route(run_id: str, request: Request) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        if not run.verification or not run.generation or not run.receipt:
            raise ValidationError(
                "Verification receipt is unavailable until verification runs.", 409
            )
        body = await _read_json_dict(request)
        signer_identity = body.get("signerIdentity")
        if signer_identity is not None and not isinstance(signer_identity, str):
            raise ValidationError("signerIdentity must be a string.")
        signed = await asyncio.to_thread(
            sign_receipt_with_ed25519,
            run.receipt,
            cfg,
            signer_identity,
        )
        run.signedReceipt = signed
        await asyncio.to_thread(store.save_run, run)
        return {"signedReceipt": signed.model_dump(mode="json")}

    @router.post("/receipts/verify")
    async def verify_receipt_route(request: Request) -> dict[str, Any]:
        body = await _read_json_dict(request, allow_empty=False)
        raw = body.get("signedReceipt") if "signedReceipt" in body else body
        if not isinstance(raw, dict):
            raise ValidationError("Provide a signedReceipt object to verify.")
        parsed = VerificationReceiptData.model_validate(raw)
        return verify_signed_receipt(parsed)

    @router.post("/runs/{run_id}/smt-check")
    async def smt_check_route(run_id: str) -> dict[str, Any]:
        run = await asyncio.to_thread(store.get_run, run_id)
        res = await asyncio.to_thread(run_z3_equivalence_check, run.goRevision)
        return res.model_dump(mode="json")

    @router.post("/smt-check")
    async def stateless_smt_route(request: Request) -> dict[str, Any]:
        body = await _read_json_dict(request)
        rev_raw = body.get("revision")
        revision: GoRevision = rev_raw if rev_raw in ("v2", "v3") else "v1"
        res = await asyncio.to_thread(run_z3_equivalence_check, revision)
        return res.model_dump(mode="json")

    @router.get("/mcp/tools")
    async def mcp_tools_route() -> dict[str, Any]:
        return {"tools": [t.model_dump(mode="json") for t in MCP_TOOL_REGISTRY]}

    @router.post("/mcp/invoke")
    async def mcp_invoke_route(request: Request) -> dict[str, Any]:
        body = await _read_json_dict(request, allow_empty=False)
        tool_name = body.get("toolName")
        if not isinstance(tool_name, str) or not tool_name:
            raise ValidationError("Provide toolName in request body.")
        args = body.get("args")
        if args is not None and not isinstance(args, dict):
            raise ValidationError("args must be a JSON object.")
        return await asyncio.to_thread(
            invoke_mcp_tool,
            tool_name,
            args or {},
            store,
            cfg,
        )

    @router.post("/mcp/rpc")
    async def mcp_rpc_route(request: Request) -> JSONResponse:
        rpc = await _read_json_dict(request, allow_empty=False)
        req_id = rpc.get("id")
        method = rpc.get("method")
        if method == "initialize":
            return JSONResponse(
                {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "protocolVersion": "2024-11-05",
                        "serverInfo": {
                            "name": "coldboot-mcp-server",
                            "version": "1.0.0",
                        },
                        "capabilities": {"tools": {}},
                    },
                }
            )
        if method == "tools/list":
            return JSONResponse(
                {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "tools": [t.model_dump(mode="json") for t in MCP_TOOL_REGISTRY]
                    },
                }
            )
        if method == "tools/call":
            raw_params = rpc.get("params")
            if raw_params is not None and not isinstance(raw_params, dict):
                raise ValidationError("JSON-RPC params must be an object.")
            params = raw_params or {}
            raw_name = params.get("name")
            if raw_name is not None and not isinstance(raw_name, str):
                raise ValidationError("JSON-RPC params.name must be a string.")
            name = raw_name or ""
            raw_args = params.get("arguments")
            if raw_args is not None and not isinstance(raw_args, dict):
                raise ValidationError("JSON-RPC params.arguments must be an object.")
            args = raw_args or {}
            invoked = await asyncio.to_thread(invoke_mcp_tool, name, args, store, cfg)
            return JSONResponse(
                {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "content": [
                            {"type": "text", "text": json.dumps(invoked, indent=2)}
                        ],
                        "isError": invoked["record"]["status"] == "error",
                    },
                }
            )
        return JSONResponse(
            status_code=400,
            content={
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {
                    "code": -32601,
                    "message": f'Unsupported JSON-RPC method "{method}"',
                },
            },
        )

    @router.api_route(
        "/{full_path:path}",
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        include_in_schema=False,
    )
    async def api_not_found(request: Request) -> JSONResponse:
        return JSONResponse(
            status_code=404,
            content={
                "error": "NOT_FOUND",
                "message": f"API route {request.method} {request.url.path} not found.",
            },
        )

    app.include_router(router)

    web_dist = REPO_ROOT / "web" / "dist"
    if web_dist.exists():
        app.mount("/", StaticFiles(directory=web_dist, html=True), name="web-dist")

    return app
