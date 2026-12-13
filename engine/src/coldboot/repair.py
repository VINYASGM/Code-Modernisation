"""Bounded Go-side repair proposal and application (COBOL oracle immutable)."""

from __future__ import annotations

from .build_parity import sha256_hex
from .loanacc_slice import GENERATED_GO_REVISIONS, REPAIR_PROPOSALS
from .models import (
    GoRevision,
    RepairAttemptRecord,
    RepairProposal,
    RunSession,
    VerificationSummary,
)
from .store import ValidationError, utc_now_iso


def propose_bounded_go_repair(
    go_code: str,
    current_revision: GoRevision,
    verification: VerificationSummary,
    repair_history: list[RepairAttemptRecord],
    max_attempts: int = 3,
) -> RepairProposal | None:
    if verification.failed == 0 or len(repair_history) >= max_attempts:
        return None

    if (
        current_revision == "v1"
        and "RoundHalfEven(2)" in go_code
        and "RULE-03" in verification.failedRuleIds
    ):
        return REPAIR_PROPOSALS["v1"].model_copy(deep=True)

    if (
        (current_revision == "v2" or "RoundHalfEven(2)" not in go_code)
        and 'in.Principal.Gt(cobolrt.MustParse("10000.00"))' in go_code
        and "RULE-04" in verification.failedRuleIds
    ):
        base = REPAIR_PROPOSALS["v2"].model_copy(deep=True)
        base.attemptIndex = len(repair_history) + 1
        base.targetRevision = current_revision
        base.nextRevision = "v3"
        return base

    return None


def apply_go_repair_patch(
    current_go_code: str,
    proposal: RepairProposal,
    verification: VerificationSummary,
    repair_history: list[RepairAttemptRecord],
    max_attempts: int = 3,
) -> tuple[str, GoRevision, RepairAttemptRecord]:
    if len(repair_history) >= max_attempts:
        raise ValidationError(
            f"Bounded repair limit ({max_attempts} attempts) exhausted. COBOL oracle remains immutable.",
            409,
        )

    check_text = f"{proposal.rationale} {proposal.title}".lower()
    if ".cbl" in check_text and "modify cobol" in check_text:
        raise ValidationError(
            "Safety policy violation: COBOL oracle source is immutable.", 403
        )

    updated = current_go_code
    removals = [d for d in proposal.diff if d.type == "remove"]
    additions = [d for d in proposal.diff if d.type == "add"]
    if (
        proposal.id == "REP-01"
        and proposal.nextRevision == "v2"
        and current_go_code.strip() == GENERATED_GO_REVISIONS["v1"].strip()
    ):
        updated = GENERATED_GO_REVISIONS["v2"]
    elif (
        proposal.id == "REP-02"
        and proposal.nextRevision == "v3"
        and current_go_code.strip() == GENERATED_GO_REVISIONS["v2"].strip()
    ):
        updated = GENERATED_GO_REVISIONS["v3"]
    else:
        if len(removals) > 0 and len(removals) == len(additions):
            for rem, add in zip(removals, additions, strict=True):
                if rem.text not in updated:
                    raise ValidationError(
                        "Repair diff target line(s) did not match current Go source.",
                        409,
                    )
                updated = updated.replace(rem.text, add.text, 1)
        if updated == current_go_code:
            raise ValidationError(
                "Repair proposal produced no changes to generated Go source.", 409
            )

    record = RepairAttemptRecord(
        attemptNumber=len(repair_history) + 1,
        proposalId=proposal.id,
        ruleId=proposal.ruleId,
        summary=proposal.title,
        state="applied-pending-rerun",
        appliedAt=utc_now_iso(),
        beforePassCount=verification.passed,
        afterPassCount=None,
        remainingMismatches=None,
    )
    return updated, proposal.nextRevision, record


def apply_patch_to_run(
    run: RunSession,
    proposal: RepairProposal,
    max_attempts: int = 3,
) -> tuple[GoRevision, RepairAttemptRecord]:
    """Apply a bounded Go repair patch to a RunSession and invalidate stale approvals."""
    if not run.verification or not run.generation:
        raise ValidationError("Verification must run before applying a repair.", 409)
    if run.verification.failed == 0:
        raise ValidationError(
            "All verification vectors already pass; no repair needed.", 409
        )
    if run.pendingAppliedRevision:
        raise ValidationError(
            "Independent verification rerun is required before applying another repair.",
            409,
        )

    updated_code, next_rev, rec = apply_go_repair_patch(
        current_go_code=run.generation.goCode,
        proposal=proposal,
        verification=run.verification,
        repair_history=run.repairHistory,
        max_attempts=max_attempts,
    )
    go_sha = sha256_hex(updated_code)
    run.goRevision = next_rev
    run.goRevisions[next_rev] = updated_code
    run.generation.goCode = updated_code
    run.generation.revision = next_rev
    run.generation.sha256 = go_sha
    run.generation.shortSha = go_sha[:10]
    run.generation.generatedAt = utc_now_iso()
    run.repairHistory.append(rec)
    run.activeProposal = None
    run.pendingAppliedRevision = True
    run.approved = False
    run.approvedAt = None
    run.signedReceipt = None
    return next_rev, rec
