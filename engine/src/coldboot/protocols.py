"""Protocol boundaries isolating frontends, targets, sandboxes, and persistence."""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from .models import (
    AnalysisResult,
    BuildCheckResult,
    GoRevision,
    RunSession,
    StagedFile,
    TestVectorSpec,
    VerificationSummary,
)


@runtime_checkable
class SourceFrontend(Protocol):
    """Language cartridge responsible for build-parity checks and rule/hazard extraction."""

    def check_build_parity(
        self, files: list[StagedFile], compiler_flags: str
    ) -> tuple[BuildCheckResult, str]: ...

    def analyze(self, files: list[StagedFile]) -> AnalysisResult: ...


@runtime_checkable
class TargetBackend(Protocol):
    """Target language generator and bounded repair synthesizer."""

    def generate(self, files: list[StagedFile], revision: GoRevision) -> str: ...


@runtime_checkable
class SandboxDriver(Protocol):
    """Isolated execution driver for legacy oracle and target verification."""

    def verify_vectors(
        self,
        vectors: list[TestVectorSpec],
        revision: GoRevision,
        go_code: str | None = None,
    ) -> tuple[VerificationSummary, str, str]: ...


@runtime_checkable
class StateStore(Protocol):
    """Resumable run persistence boundary."""

    def init(self) -> None: ...
    def create_run(
        self,
        run_id: str | None = None,
        project_name: str | None = None,
        compiler_flags: str | None = None,
    ) -> RunSession: ...
    def get_run(self, run_id: str) -> RunSession: ...
    def list_runs(self) -> list[RunSession]: ...
    def save_run(self, run: RunSession) -> RunSession: ...
    def delete_run(self, run_id: str) -> None: ...
