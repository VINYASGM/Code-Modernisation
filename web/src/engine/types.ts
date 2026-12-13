export type PipelineStageId =
  | 'upload'
  | 'build-check'
  | 'analyze'
  | 'generate'
  | 'verify-repair'
  | 'receipt';

export type StageStatus = 'pending' | 'active' | 'completed' | 'blocked' | 'failed';

export type RunStatus =
  | 'IDLE'
  | 'BLOCKED'
  | 'RUNNING'
  | 'MISMATCH_FOUND'
  | 'VERIFIED_SCOPED'
  | 'REPAIR_EXHAUSTED';

export type GoRevision = 'v1' | 'v2' | 'v3';

export type CapabilityStatus = 'Planned' | 'In Progress' | 'Implemented';

export interface StagedFile {
  id: string;
  name: string;
  kind: 'cbl' | 'cpy';
  content: string;
  sizeBytes: number;
  sha256: string;
  shortSha: string;
  sourceOrigin: 'prepared-demo' | 'user-upload';
}

export interface BuildBlocker {
  code: string;
  missingCopybook: string;
  referencedInFile: string;
  referencedAtLine: number;
  explanation: string;
  recommendedAction: string;
}

export interface BuildCheckResult {
  passed: boolean;
  checkedAt: string;
  compilerFlags: string;
  referencedCopybooks: string[];
  resolvedCopybooks: string[];
  blockers: BuildBlocker[];
  summary: string;
}

export interface CobolHazard {
  id: string;
  line: number;
  endLine: number;
  severity: 'high' | 'medium';
  category: string;
  title: string;
  explanation: string;
  relatedRuleIds: string[];
}

export interface BusinessRule {
  id: string;
  title: string;
  plainLanguage: string;
  formula: string;
  cobolLineRange: [number, number];
  goLineRange: [number, number];
  extractionConfidence: string;
  hazardIds: string[];
}

export interface TestVectorInput {
  principal: number; // USD dollars with 2 decimal places
  annualRate: number; // decimal e.g. 0.045 for 4.5%
  termMonths: number; // integer months
  daysLate: number; // integer days past due
}

export interface TestVectorSpec {
  id: string;
  name: string;
  category:
    | 'Nominal'
    | 'Zero / Floor'
    | 'Rounding Midpoint'
    | 'Tier Boundary'
    | 'Late Fee'
    | 'Size Overflow';
  purpose: string;
  input: TestVectorInput;
}

export interface OracleOutput {
  interest: number;
  lateFee: number;
  totalDue: number;
  sizeError: boolean;
  tierApplied: 'STANDARD' | 'HIGH_BALANCE' | 'OVERFLOW';
}

export interface FieldDelta {
  field: 'interest' | 'lateFee' | 'totalDue' | 'sizeError';
  expected: string;
  actual: string;
  numericDelta: number | null;
}

export interface VectorVerificationResult {
  vector: TestVectorSpec;
  cobolOutput: OracleOutput;
  goOutput: OracleOutput;
  passed: boolean;
  deltas: FieldDelta[];
  mismatchCauseRuleId: string | null;
  cobolLine: number | null;
  goLine: number | null;
}

export interface VerificationSummary {
  revision: GoRevision;
  executedAt: string;
  total: number;
  passed: number;
  failed: number;
  passRatioPercent: number;
  comparisonPolicy: string;
  scopeStatement: string;
  results: VectorVerificationResult[];
  failedRuleIds: string[];
}

export interface RepairDiffLine {
  type: 'context' | 'remove' | 'add';
  lineNumber: number;
  text: string;
}

export interface RepairProposal {
  id: string;
  attemptIndex: number; // 1 or 2
  targetRevision: GoRevision;
  nextRevision: GoRevision;
  ruleId: string;
  title: string;
  affectedVectorIds: string[];
  mismatchExplanation: string;
  rationale: string;
  cobolLine: number;
  goLine: number;
  diff: RepairDiffLine[];
}

export interface RepairAttemptRecord {
  attemptNumber: number;
  proposalId: string;
  ruleId: string;
  summary: string;
  state: 'applied-pending-rerun' | 'verified-rerun';
  appliedAt: string;
  beforePassCount: number;
  afterPassCount: number | null;
  remainingMismatches: number | null;
}

export interface VerificationReceiptData {
  runId: string;
  projectName: string;
  generatedAt: string;
  languagePair: string;
  executionEnvironment: string;
  status: 'VERIFIED_SCOPED' | 'FAILED_MISMATCHES' | 'REPAIR_EXHAUSTED';
  artefacts: {
    sourceFile: string;
    sourceSha256: string;
    copybookFile: string;
    copybookSha256: string;
    targetFile: string;
    targetRevision: GoRevision;
    targetSha256: string;
  };
  verification: {
    vectorsExecuted: number;
    matches: number;
    mismatches: number;
    passRatio: string;
    comparisonPolicy: string;
    scopeNote: string;
  };
  repairProvenance: {
    maxAttemptsAllowed: number;
    attemptsUsed: number;
    cobolOracleImmutable: true;
    history: RepairAttemptRecord[];
  };
  ed25519: {
    capabilityStatus: CapabilityStatus;
    signatureStatus: 'UNSIGNED' | 'SIGNED';
    signerIdentity: string;
    publicKeyFingerprint: string;
    verificationNote: string;
    signature?: Ed25519SignatureEnvelope;
  };
}

export interface Ed25519SignatureEnvelope {
  algorithm: 'Ed25519';
  signedAt: string;
  signerIdentity: string;
  publicKeyPem: string;
  publicKeyFingerprint: string;
  payloadSha256: string;
  signatureBase64: string;
}

export interface SignedVerificationReceipt extends Omit<VerificationReceiptData, 'ed25519'> {
  ed25519: {
    capabilityStatus: 'Implemented';
    signatureStatus: 'SIGNED';
    signerIdentity: string;
    publicKeyFingerprint: string;
    verificationNote: string;
    signature: Ed25519SignatureEnvelope;
  };
}

export interface SmtCheckResult {
  status: 'UNRUN' | 'UNSAT_EQUIVALENT' | 'SAT_COUNTEREXAMPLE' | 'ERROR';
  solverAvailable: boolean;
  solverVersion: string | null;
  property: string;
  smtLib2: string;
  rawOutput: string | null;
  checkedAt: string;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  scope: string;
  approvalPolicy: string;
  requiresHumanApproval: boolean;
  inputSchema: Record<string, unknown>;
}

export interface McpInvocationRecord {
  id: string;
  toolName: string;
  invokedAt: string;
  runId: string | null;
  humanApproved: boolean;
  status: 'success' | 'blocked' | 'error';
  summary: string;
  durationMs: number;
}

export interface ApiRunSession {
  runId: string;
  sequenceNumber: number;
  projectName: string;
  languagePair: 'COBOL -> Go';
  createdAt: string;
  updatedAt: string;
  stagedFiles: StagedFile[];
  compilerFlags: string;
  buildCheck: BuildCheckResult | null;
  analysis: {
    rules: BusinessRule[];
    hazards: CobolHazard[];
    source: 'gemini' | 'deterministic';
    model?: string;
    analyzedAt: string;
  } | null;
  goRevision: GoRevision;
  goRevisions: Partial<Record<GoRevision, string>>;
  generation: {
    goCode: string;
    revision: GoRevision;
    sha256: string;
    shortSha: string;
    source: 'gemini' | 'deterministic';
    model?: string;
    generatedAt: string;
  } | null;
  customVectors: TestVectorSpec[] | null;
  verification: VerificationSummary | null;
  repairHistory: RepairAttemptRecord[];
  activeProposal: RepairProposal | null;
  pendingAppliedRevision: boolean;
  approved: boolean;
  approvedAt: string | null;
  receipt: VerificationReceiptData | null;
  signedReceipt: SignedVerificationReceipt | null;
  mcpInvocations: McpInvocationRecord[];
  runStatus?: RunStatus;
}

export type C4Level = 'system' | 'container' | 'component';

export interface C4Node {
  id: string;
  title: string;
  role: string;
  level: C4Level;
  artifact: string;
  details: string;
  edgesTo: string[];
}

export interface C4Edge {
  from: string;
  to: string;
  label: string;
}

export interface C4Graph {
  programId: string;
  nodes: C4Node[];
  edges: C4Edge[];
  generatedAt: string;
  scope: string;
}

export interface FutureCapabilitySpec {
  id: 'z3' | 'mcp' | 'fortran' | 'c4' | 'ed25519';
  name: string;
  oneLinePurpose: string;
  locationLabel: string;
  targetRegionId: string;
  status: CapabilityStatus;
  dependency: string;
  honestScope: string;
}
