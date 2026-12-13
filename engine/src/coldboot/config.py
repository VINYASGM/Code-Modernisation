"""Configuration and stderr-only JSON logging per ADR-0013."""

from __future__ import annotations

import json
import logging
import os
import sys
from dataclasses import dataclass
from pathlib import Path


def get_logger(name: str = "coldboot") -> logging.Logger:
    """Return a stderr-only structured logger (never writes to stdout)."""
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stderr)
        handler.setFormatter(logging.Formatter("%(message)s"))
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        logger.propagate = False
    return logger


def log_event(logger: logging.Logger, event: str, **fields: object) -> None:
    payload = {"event": event, **fields}
    logger.info(json.dumps(payload, sort_keys=True, default=str))


@dataclass(slots=True)
class EngineConfig:
    data_dir: Path
    max_upload_bytes: int = 524_288
    max_repair_attempts: int = 3
    execution_timeout_sec: int = 15
    egress_mode: str = "replay"

    @classmethod
    def from_env(cls, data_dir: Path | None = None) -> EngineConfig:
        base_dir = (
            data_dir
            or Path(os.environ.get("VERIFLOW_DATA_DIR", ".veriflow-data")).resolve()
        )
        return cls(
            data_dir=base_dir,
            max_upload_bytes=int(os.environ.get("VERIFLOW_MAX_UPLOAD_BYTES", "524288")),
            max_repair_attempts=3,
            execution_timeout_sec=int(
                os.environ.get("VERIFLOW_EXEC_TIMEOUT_SEC", "15")
            ),
            egress_mode=os.environ.get("COLDBOOT_EGRESS_MODE", "replay"),
        )
