"""Pydantic v2 contracts shared across the Python engine, FastAPI routes, and receipt schemas."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

GoRevision = Literal["v1", "v2", "v3"]
RunStatus = Literal[
    "IDLE",
    "BLOCKED",
    "RUNNING",
    "MISMATCH_FOUND",
    "VERIFIED_SCOPED",
    "REPAIR_EXHAUSTED",
]
CapabilityStatus = Literal["Planned", "In Progress", "Implemented"]


class StagedFile(BaseModel):
    id: str
    name: str
    kind: Literal["cbl", "cpy"]
    content: str
    sizeBytes: int
    sha256: str
    shortSha: str
    sourceOrigin: Literal["prepared-demo", "user-upload"]


class BuildBlocker(BaseModel):
    code: str
    missingCopybook: str
    referencedInFile: str
    referencedAtLine: int
    explanation: str
    recommendedAction: str


class BuildCheckResult(BaseModel):
    passed: bool
    checkedAt: str
    compilerFlags: str
    referencedCopybooks: list[str]
    resolvedCopybooks: list[str]
    blockers: list[BuildBlocker]
    summary: str


class CobolHazard(BaseModel):
    id: str
    line: int
    endLine: int
    severity: Literal["high", "medium"]
    category: str
    title: str
    explanation: str
    relatedRuleIds: list[str]


class BusinessRule(BaseModel):
    id: str
    title: str
    plainLanguage: str
    formula: str
    cobolLineRange: tuple[int, int]
    goLineRange: tuple[int, int]
    extractionConfidence: str
    hazardIds: list[str]


class TestVectorInput(BaseModel):
    principal: float
    annualRate: float
    termMonths: int
    daysLate: int


class TestVectorSpec(BaseModel):
    id: str
    name: str
    category: str
    purpose: str
    input: TestVectorInput


class OracleOutput(BaseModel):
    interest: float
    lateFee: float
    totalDue: float
    sizeError: bool
    tierApplied: Literal["STANDARD", "HIGH_BALANCE", "OVERFLOW"]


class FieldDelta(BaseModel):
    field: Literal["interest", "lateFee", "totalDue", "sizeError"]
    expected: str
    actual: str
    numericDelta: float | None = None


class VectorVerificationResult(BaseModel):
    vector: TestVectorSpec
    cobolOutput: OracleOutput
    goOutput: OracleOutput
    passed: bool
    deltas: list[FieldDelta]
    mismatchCauseRuleId: str | None = None
    cobolLine: int | None = None
    goLine: int | None = None


class VerificationSummary(BaseModel):
    revision: GoRevision
    executedAt: str
    total: int
    passed: int
    failed: int
    passRatioPercent: float
    comparisonPolicy: str
    scopeStatement: str
    results: list[VectorVerificationResult]
    failedRuleIds: list[str]


class RepairDiffLine(BaseModel):
    type: Literal["context", "remove", "add"]
    lineNumber: int
    text: str


class RepairProposal(BaseModel):
    id: str
    attemptIndex: int
    targetRevision: GoRevision
    nextRevision: GoRevision
    ruleId: str
    title: str
    affectedVectorIds: list[str]
    mismatchExplanation: str
    rationale: str
    cobolLine: int
    goLine: int
    diff: list[RepairDiffLine]


class RepairAttemptRecord(BaseModel):
    attemptNumber: int
    proposalId: str
    ruleId: str
    summary: str
    state: Literal["applied-pending-rerun", "verified-rerun"]
    appliedAt: str
    beforePassCount: int
    afterPassCount: int | None = None
    remainingMismatches: int | None = None


class Ed25519SignatureEnvelope(BaseModel):
    algorithm: Literal["Ed25519"] = "Ed25519"
    signedAt: str
    signerIdentity: str
    publicKeyPem: str
    publicKeyFingerprint: str
    payloadSha256: str
    signatureBase64: str


class ReceiptEd25519Block(BaseModel):
    capabilityStatus: CapabilityStatus
    signatureStatus: Literal["UNSIGNED", "SIGNED"]
    signerIdentity: str
    publicKeyFingerprint: str
    verificationNote: str
    signature: Ed25519SignatureEnvelope | None = None


class ReceiptArtefacts(BaseModel):
    sourceFile: str
    sourceSha256: str
    copybookFile: str
    copybookSha256: str
    targetFile: str
    targetRevision: GoRevision
    targetSha256: str


class ReceiptVerificationBlock(BaseModel):
    vectorsExecuted: int
    matches: int
    mismatches: int
    passRatio: str
    comparisonPolicy: str
    scopeNote: str


class ReceiptRepairProvenance(BaseModel):
    maxAttemptsAllowed: int
    attemptsUsed: int
    cobolOracleImmutable: Literal[True] = True
    history: list[RepairAttemptRecord]


class VerificationReceiptData(BaseModel):
    runId: str
    projectName: str
    generatedAt: str
    languagePair: str
    executionEnvironment: str
    status: Literal["VERIFIED_SCOPED", "FAILED_MISMATCHES", "REPAIR_EXHAUSTED"]
    artefacts: ReceiptArtefacts
    verification: ReceiptVerificationBlock
    repairProvenance: ReceiptRepairProvenance
    ed25519: ReceiptEd25519Block


class AnalysisResult(BaseModel):
    rules: list[BusinessRule]
    hazards: list[CobolHazard]
    source: Literal["gemini", "deterministic"]
    model: str | None = None
    analyzedAt: str


class GenerationResult(BaseModel):
    goCode: str
    revision: GoRevision
    sha256: str
    shortSha: str
    source: Literal["gemini", "deterministic"]
    model: str | None = None
    generatedAt: str


class SmtCheckResult(BaseModel):
    status: Literal["UNRUN", "UNSAT_EQUIVALENT", "SAT_COUNTEREXAMPLE", "ERROR"]
    solverAvailable: bool
    solverVersion: str | None = None
    property: str
    smtLib2: str
    rawOutput: str | None = None
    checkedAt: str


class McpToolDefinition(BaseModel):
    name: str
    description: str
    scope: str
    approvalPolicy: str
    requiresHumanApproval: bool
    inputSchema: dict[str, Any]


class McpInvocationRecord(BaseModel):
    id: str
    toolName: str
    invokedAt: str
    runId: str | None = None
    humanApproved: bool
    status: Literal["success", "blocked", "error"]
    summary: str
    durationMs: int


class RunSession(BaseModel):
    runId: str
    sequenceNumber: int
    projectName: str
    languagePair: Literal["COBOL -> Go"] = "COBOL -> Go"
    createdAt: str
    updatedAt: str
    stagedFiles: list[StagedFile] = Field(default_factory=list)
    compilerFlags: str = "-std=ibm -ftruncate"
    buildCheck: BuildCheckResult | None = None
    analysis: AnalysisResult | None = None
    goRevision: GoRevision = "v1"
    goRevisions: dict[str, str] = Field(default_factory=dict)
    generation: GenerationResult | None = None
    customVectors: list[TestVectorSpec] | None = None
    verification: VerificationSummary | None = None
    repairHistory: list[RepairAttemptRecord] = Field(default_factory=list)
    activeProposal: RepairProposal | None = None
    pendingAppliedRevision: bool = False
    approved: bool = False
    approvedAt: str | None = None
    receipt: VerificationReceiptData | None = None
    signedReceipt: VerificationReceiptData | None = None
    mcpInvocations: list[McpInvocationRecord] = Field(default_factory=list)


def derive_run_status(run: RunSession) -> RunStatus:
    """Compute canonical run state machine status from persisted run artefacts."""
    if run.buildCheck and not run.buildCheck.passed:
        return "BLOCKED"
    if run.verification:
        if run.pendingAppliedRevision:
            return "RUNNING"
        if run.verification.failed == 0:
            return "VERIFIED_SCOPED"
        if len(run.repairHistory) >= 3:
            return "REPAIR_EXHAUSTED"
        return "MISMATCH_FOUND"
    if (run.buildCheck and run.buildCheck.passed) or run.analysis or run.generation:
        return "RUNNING"
    return "IDLE"
