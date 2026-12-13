"""Stage 02 Build-Parity Gate and safe staging helpers."""

from __future__ import annotations

import hashlib
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from .config import EngineConfig
from .loanacc_slice import DEFAULT_COMPILER_FLAGS
from .models import BuildBlocker, BuildCheckResult, StagedFile
from .store import ValidationError, utc_now_iso

ALLOWED_COBC_FLAG_RE = re.compile(
    r"^-(?:std=[a-z0-9-]+|f[a-z0-9-]+|W[a-z0-9-]*|free|fixed|binary-size=[a-z0-9-]+)$",
    re.IGNORECASE,
)
SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9._-]{1,128}$")
COPY_STMT_RE = re.compile(
    r"^\s*COPY\s+['\"]?([A-Z0-9_-]+)['\"]?(?:\s+(?:IN|OF|REPLACING)\b|\s*\.|\s*$)",
    re.IGNORECASE,
)
FIXED_SEQ_PREFIX_RE = re.compile(r"^\d{6}([ \t].*)$")


def _extract_copy_references(content: str) -> list[tuple[int, str]]:
    """Extract (1-based line, copybook name) pairs while ignoring COBOL comments."""
    refs: list[tuple[int, str]] = []
    for idx, line_text in enumerate(content.splitlines(), start=1):
        # Fixed-format col 7 comment indicator (* or /) with blank or 6-digit sequence area
        if (
            len(line_text) >= 7
            and line_text[6] in ("*", "/")
            and (line_text[:6].strip() == "" or line_text[:6].isdigit())
        ):
            continue
        if line_text.lstrip().startswith("*"):
            continue
        seq_match = FIXED_SEQ_PREFIX_RE.match(line_text)
        normalized = seq_match.group(1) if seq_match else line_text
        match = COPY_STMT_RE.match(normalized)
        if match:
            refs.append((idx, match.group(1).upper()))
    return refs


def sha256_hex(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def sanitize_stage_filename(raw_name: str, kind: str) -> str:
    trimmed = raw_name.strip()
    if (
        not trimmed
        or "/" in trimmed
        or "\\" in trimmed
        or ".." in trimmed
        or not SAFE_FILENAME_RE.match(trimmed)
    ):
        raise ValidationError(
            f'Invalid filename "{raw_name}". Use alphanumeric, dot, underscore, or dash characters only.'
        )
    lower = trimmed.lower()
    if kind == "cbl" and not lower.endswith((".cbl", ".cob")):
        return f"{trimmed}.cbl"
    if kind == "cpy" and not lower.endswith(".cpy"):
        return f"{trimmed}.cpy"
    return trimmed


def create_staged_file(
    name: str,
    kind: str,
    content: str,
    source_origin: str,
    max_bytes: int = 524_288,
) -> StagedFile:
    if kind not in ("cbl", "cpy"):
        raise ValidationError('File kind must be "cbl" or "cpy".')
    if not isinstance(content, str) or not content.strip():
        raise ValidationError("File content must be a non-empty string.")
    size_bytes = len(content.encode("utf-8"))
    if size_bytes > max_bytes:
        raise ValidationError(
            f"File exceeds maximum allowed size of {max_bytes} bytes.", 413
        )

    safe_name = sanitize_stage_filename(name, kind)
    digest = sha256_hex(content)
    return StagedFile(
        id=f"{kind}-{safe_name.lower()}",
        name=safe_name,
        kind=kind,  # type: ignore[arg-type]
        content=content,
        sizeBytes=size_bytes,
        sha256=digest,
        shortSha=digest[:10],
        sourceOrigin=source_origin,  # type: ignore[arg-type]
    )


def parse_safe_cobc_flags(compiler_flags: str) -> list[str]:
    raw = (compiler_flags or DEFAULT_COMPILER_FLAGS).strip()
    if not raw:
        return ["-std=ibm", "-ftruncate"]
    tokens = raw.split()
    for token in tokens:
        if not ALLOWED_COBC_FLAG_RE.match(token):
            raise ValidationError(
                f'Unsupported or unsafe cobc compiler flag "{token}". Allowed: -std=*, -f*, -W*, -free, -fixed.'
            )
    return tokens


def run_build_parity_check(
    files: list[StagedFile],
    compiler_flags: str,
) -> BuildCheckResult:
    cbl_files = [f for f in files if f.kind == "cbl"]
    cpy_files = [f for f in files if f.kind == "cpy"]
    available_copybooks = {
        re.sub(r"\.cpy$", "", f.name, flags=re.IGNORECASE).upper() for f in cpy_files
    }

    blockers: list[BuildBlocker] = []
    referenced_copybooks: list[str] = []
    resolved_copybooks: list[str] = []

    if not cbl_files:
        blockers.append(
            BuildBlocker(
                code="NO_COBOL_SOURCE",
                missingCopybook="LOANACC.cbl",
                referencedInFile="Workspace Input",
                referencedAtLine=0,
                explanation="No primary COBOL source unit (.cbl) is staged.",
                recommendedAction="Stage LOANACC.cbl or upload a .cbl source file.",
            )
        )

    for file in [*cbl_files, *cpy_files]:
        for idx, copy_name in _extract_copy_references(file.content):
            if copy_name not in referenced_copybooks:
                referenced_copybooks.append(copy_name)
            if copy_name in available_copybooks:
                if copy_name not in resolved_copybooks:
                    resolved_copybooks.append(copy_name)
            else:
                blockers.append(
                    BuildBlocker(
                        code="MISSING_SYSLIB_COPYBOOK",
                        missingCopybook=f"{copy_name}.cpy",
                        referencedInFile=file.name,
                        referencedAtLine=idx,
                        explanation=(
                            f"Preprocess gate (cobc -E {compiler_flags.strip()}) halted: "
                            f'{file.name} line {idx} declares "COPY {copy_name}." which cannot '
                            "be resolved in SYSLIB."
                        ),
                        recommendedAction=f"Stage {copy_name}.cpy into Copybooks (SYSLIB) and rerun Build Check.",
                    )
                )

    passed = len(blockers) == 0
    flags_label = compiler_flags.strip() or DEFAULT_COMPILER_FLAGS
    return BuildCheckResult(
        passed=passed,
        checkedAt=utc_now_iso(),
        compilerFlags=flags_label,
        referencedCopybooks=referenced_copybooks,
        resolvedCopybooks=resolved_copybooks,
        blockers=blockers,
        summary=(
            f"Build parity confirmed: {len(cbl_files)} program unit and "
            f"{len(resolved_copybooks)} SYSLIB copybook(s) resolved under ({flags_label})."
            if passed
            else f"Build parity blocked: {len(blockers)} prerequisite failure(s) must be resolved before analysis."
        ),
    )


def execute_build_parity_check(
    files: list[StagedFile],
    compiler_flags: str,
    config: EngineConfig,
) -> tuple[BuildCheckResult, str]:
    safe_flags = parse_safe_cobc_flags(compiler_flags)
    normalized_flags = " ".join(safe_flags)
    deterministic = run_build_parity_check(files, normalized_flags)

    if not deterministic.passed or shutil.which("cobc") is None:
        return deterministic, "deterministic-copy-parser"

    with tempfile.TemporaryDirectory(prefix="coldboot-cobc-") as tmp_str:
        tmp_dir = Path(tmp_str)
        for file in files:
            (tmp_dir / Path(file.name).name).write_text(file.content, encoding="utf-8")

        blockers: list[BuildBlocker] = []
        for cbl in [f for f in files if f.kind == "cbl"]:
            target_path = tmp_dir / Path(cbl.name).name
            proc = subprocess.run(
                ["cobc", "-E", *safe_flags, "-I", str(tmp_dir), str(target_path)],
                cwd=tmp_dir,
                capture_output=True,
                text=True,
                timeout=config.execution_timeout_sec,
                shell=False,
                check=False,
            )
            if proc.returncode != 0:
                detail = proc.stderr.strip() or proc.stdout.strip() or "cobc -E failed"
                blockers.append(
                    BuildBlocker(
                        code="COBC_PREPROCESS_ERROR",
                        missingCopybook="—",
                        referencedInFile=cbl.name,
                        referencedAtLine=1,
                        explanation=f"GnuCOBOL preprocess (cobc -E {normalized_flags}) failed: {detail}",
                        recommendedAction="Fix COBOL syntax or SYSLIB copybook issues reported by cobc -E.",
                    )
                )

        if blockers:
            deterministic.passed = False
            deterministic.blockers = blockers
            deterministic.summary = (
                f"Build parity blocked by cobc -E: {len(blockers)} error(s) detected."
            )
            return deterministic, "gnucobol-cobc-e"

        deterministic.summary = (
            f"{deterministic.summary} Verified with native GnuCOBOL (cobc -E)."
        )
        return deterministic, "gnucobol-cobc-e"
