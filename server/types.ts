import type {
  BuildCheckResult,
  BusinessRule,
  CobolHazard,
  GoRevision,
  RepairAttemptRecord,
  RepairProposal,
  RunStatus,
  StagedFile,
  TestVectorSpec,
  VerificationReceiptData,
  VerificationSummary,
} from '../web/src/engine/types.ts';

export interface ToolchainStatus {
  cobc: { available: boolean; version: string | null; path: string | null };
  go: { available: boolean; version: string | null; path: string | null };
  z3: { available: boolean; version: string | null; path: string | null };
  gemini: { configured: boolean; model: string };
}

export interface C4NodeSpec {
  id: string;
  title: string;
  role: string;
  level: 'system' | 'container' | 'component';
  artifact: string;
  details: string;
  edgesTo: string[];
}

export interface C4GraphResult {
  programId: string;
  nodes: C4NodeSpec[];
  edges: Array<{ from: string; to: string; label: string }>;
  generatedAt: string;
  scope: string;
}

export interface AnalysisResult {
  rules: BusinessRule[];
  hazards: CobolHazard[];
  source: 'gemini' | 'deterministic';
  model?: string;
  analyzedAt: string;
}

export interface GenerationResult {
  goCode: string;
  revision: GoRevision;
  sha256: string;
  shortSha: string;
  source: 'gemini' | 'deterministic';
  model?: string;
  generatedAt: string;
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

export interface RunSession {
  runId: string;
  sequenceNumber: number;
  projectName: string;
  languagePair: 'COBOL -> Go';
  createdAt: string;
  updatedAt: string;
  stagedFiles: StagedFile[];
  compilerFlags: string;
  buildCheck: BuildCheckResult | null;
  analysis: AnalysisResult | null;
  goRevision: GoRevision;
  goRevisions: Partial<Record<GoRevision, string>>;
  generation: GenerationResult | null;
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
}

export function deriveRunStatus(run: RunSession): RunStatus {
  if (run.buildCheck && !run.buildCheck.passed) return 'BLOCKED';
  if (run.verification) {
    if (run.pendingAppliedRevision) return 'RUNNING';
    if (run.verification.failed === 0) return 'VERIFIED_SCOPED';
    if (run.repairHistory.length >= 3) return 'REPAIR_EXHAUSTED';
    return 'MISMATCH_FOUND';
  }
  if (run.buildCheck?.passed || run.analysis || run.generation) return 'RUNNING';
  return 'IDLE';
}
