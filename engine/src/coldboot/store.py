"""SQLite WAL StateStore implementation per ADR-0013."""

from __future__ import annotations

import re
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from .models import RunSession

SAFE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
DEFAULT_COMPILER_FLAGS = "-std=ibm -ftruncate"


class RunNotFoundError(Exception):
    def __init__(self, run_id: str) -> None:
        super().__init__(f'Run "{run_id}" was not found.')
        self.run_id = run_id


class ValidationError(Exception):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def assert_safe_id(value: str, label: str = "ID") -> str:
    trimmed = value.strip()
    if not SAFE_ID_RE.match(trimmed):
        raise ValidationError(f"Invalid {label}: must match {SAFE_ID_RE.pattern}")
    return trimmed


def utc_now_iso() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


def clear_downstream_from_build(run: RunSession) -> None:
    run.buildCheck = None
    run.analysis = None
    run.goRevision = "v1"
    run.goRevisions = {}
    run.generation = None
    run.verification = None
    run.repairHistory = []
    run.activeProposal = None
    run.pendingAppliedRevision = False
    run.approved = False
    run.approvedAt = None
    run.receipt = None
    run.signedReceipt = None


def clear_downstream_from_analysis(run: RunSession) -> None:
    run.goRevision = "v1"
    run.goRevisions = {}
    run.generation = None
    run.verification = None
    run.repairHistory = []
    run.activeProposal = None
    run.pendingAppliedRevision = False
    run.approved = False
    run.approvedAt = None
    run.receipt = None
    run.signedReceipt = None


def clear_downstream_from_generation(run: RunSession) -> None:
    run.verification = None
    run.repairHistory = []
    run.activeProposal = None
    run.pendingAppliedRevision = False
    run.approved = False
    run.approvedAt = None
    run.receipt = None
    run.signedReceipt = None


class SqliteStateStore:
    """Thread-safe SQLite WAL persistence implementing the StateStore protocol."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self._initialized = False

    def _connect(self) -> sqlite3.Connection:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.db_path, timeout=5.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA synchronous=NORMAL")
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA busy_timeout=5000")
        return conn

    def init(self) -> None:
        if self._initialized:
            return
        with self._connect() as conn:
            version = conn.execute("PRAGMA user_version").fetchone()[0]
            if version < 1:
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS run_sequences (
                        id INTEGER PRIMARY KEY CHECK (id = 1),
                        last_seq INTEGER NOT NULL
                    )
                    """
                )
                conn.execute(
                    """
                    INSERT OR IGNORE INTO run_sequences (id, last_seq)
                    VALUES (1, 40)
                    """
                )
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS runs (
                        run_id TEXT PRIMARY KEY,
                        sequence_number INTEGER NOT NULL,
                        updated_at TEXT NOT NULL,
                        payload_json TEXT NOT NULL
                    )
                    """
                )
                conn.execute("PRAGMA user_version = 1")
        self._initialized = True

    def _next_sequence(self, conn: sqlite3.Connection) -> int:
        row = conn.execute("SELECT last_seq FROM run_sequences WHERE id = 1").fetchone()
        current = int(row["last_seq"]) if row else 40
        max_row = conn.execute("SELECT MAX(sequence_number) AS m FROM runs").fetchone()
        if max_row and max_row["m"] is not None:
            current = max(current, int(max_row["m"]))
        nxt = current + 1
        conn.execute("UPDATE run_sequences SET last_seq = ? WHERE id = 1", (nxt,))
        return nxt

    def create_run(
        self,
        run_id: str | None = None,
        project_name: str | None = None,
        compiler_flags: str | None = None,
    ) -> RunSession:
        self.init()
        if run_id is not None and not isinstance(run_id, str):
            raise ValidationError("runId must be a string.")
        if project_name is not None and not isinstance(project_name, str):
            raise ValidationError("projectName must be a string.")
        if compiler_flags is not None and not isinstance(compiler_flags, str):
            raise ValidationError("compilerFlags must be a string.")
        with self._connect() as conn:
            seq = self._next_sequence(conn)
            resolved_id = (
                assert_safe_id(run_id, "runId") if run_id else f"RUN-{seq:03d}"
            )
            exists = conn.execute(
                "SELECT 1 FROM runs WHERE run_id = ?", (resolved_id,)
            ).fetchone()
            if exists:
                raise ValidationError(f'Run "{resolved_id}" already exists.', 409)

            now = utc_now_iso()
            run = RunSession(
                runId=resolved_id,
                sequenceNumber=seq,
                projectName=(project_name or "").strip()
                or "Legacy Modernization · LOANACC",
                createdAt=now,
                updatedAt=now,
                compilerFlags=(compiler_flags or "").strip() or DEFAULT_COMPILER_FLAGS,
            )
            conn.execute(
                "INSERT INTO runs (run_id, sequence_number, updated_at, payload_json) VALUES (?, ?, ?, ?)",
                (run.runId, run.sequenceNumber, run.updatedAt, run.model_dump_json()),
            )
            return run

    def get_run(self, run_id: str) -> RunSession:
        self.init()
        safe_id = assert_safe_id(run_id, "runId")
        with self._connect() as conn:
            row = conn.execute(
                "SELECT payload_json FROM runs WHERE run_id = ?", (safe_id,)
            ).fetchone()
        if not row:
            raise RunNotFoundError(safe_id)
        return RunSession.model_validate_json(row["payload_json"])

    def list_runs(self) -> list[RunSession]:
        self.init()
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT payload_json FROM runs ORDER BY updated_at DESC"
            ).fetchall()
        return [RunSession.model_validate_json(r["payload_json"]) for r in rows]

    def save_run(self, run: RunSession) -> RunSession:
        self.init()
        safe_id = assert_safe_id(run.runId, "runId")
        run.updatedAt = utc_now_iso()
        payload = run.model_dump_json()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO runs (run_id, sequence_number, updated_at, payload_json)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(run_id) DO UPDATE SET
                    sequence_number = excluded.sequence_number,
                    updated_at = excluded.updated_at,
                    payload_json = excluded.payload_json
                """,
                (safe_id, run.sequenceNumber, run.updatedAt, payload),
            )
        return RunSession.model_validate_json(payload)

    def delete_run(self, run_id: str) -> None:
        self.init()
        safe_id = assert_safe_id(run_id, "runId")
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM runs WHERE run_id = ?", (safe_id,))
            if cur.rowcount == 0:
                raise RunNotFoundError(safe_id)
