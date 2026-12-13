import {
  analyzeRunApi,
  deleteRunApi,
  generateGoApi,
  getRunApi,
  invokeMcpToolApi,
  listRunsApi,
  runBuildCheckApi,
  runSmtCheckApi,
  signReceiptApi,
  verifyRunApi,
} from './apiClient.ts';
import type {
  ApiRunSession,
  BuildCheckResult,
  C4Graph,
  GoRevision,
  McpInvocationRecord,
  SignedVerificationReceipt,
  SmtCheckResult,
  StagedFile,
  TestVectorSpec,
  VerificationSummary,
} from './types.ts';
import { executeVerificationDiamond, runBuildParityCheck } from './verification.ts';

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    const err = new Error('The operation was aborted.');
    err.name = 'AbortError';
    throw err;
  }
}

export type BuildCheckActionResult =
  | { mode: 'api'; run: ApiRunSession; buildCheck: BuildCheckResult }
  | { mode: 'offline'; buildCheck: BuildCheckResult };

export async function executeListRunsAction(params: {
  signal?: AbortSignal;
}): Promise<ApiRunSession[]> {
  throwIfAborted(params.signal);
  const { runs } = await listRunsApi(params.signal);
  return runs;
}

export async function executeResumeRunAction(params: {
  runId: string;
  signal?: AbortSignal;
}): Promise<ApiRunSession> {
  throwIfAborted(params.signal);
  const { run } = await getRunApi(params.runId, params.signal);
  return run;
}

export async function executeDeleteRunAction(params: {
  runId: string;
  signal?: AbortSignal;
}): Promise<{ deleted: boolean; runId: string }> {
  throwIfAborted(params.signal);
  return deleteRunApi(params.runId, params.signal);
}

export async function executeSignReceiptAction(params: {
  backendConnected: boolean;
  serverRunId: string | null;
  signerIdentity?: string | null;
  signal?: AbortSignal;
}): Promise<{ signedReceipt: SignedVerificationReceipt }> {
  throwIfAborted(params.signal);
  if (!params.backendConnected || !params.serverRunId) {
    throw new Error('Ed25519 signing requires a backend connection.');
  }
  const signerIdentity = params.signerIdentity?.trim() || undefined;
  return signReceiptApi(params.serverRunId, signerIdentity, params.signal);
}

export async function executeBuildCheckAction(params: {
  backendConnected: boolean;
  ensureServerRun: (signal?: AbortSignal) => Promise<string | null>;
  stagedFiles: StagedFile[];
  compilerFlags: string;
  signal?: AbortSignal;
}): Promise<BuildCheckActionResult> {
  throwIfAborted(params.signal);

  if (params.backendConnected) {
    const activeId = await params.ensureServerRun(params.signal);
    if (activeId) {
      const { run, buildCheck } = await runBuildCheckApi(
        activeId,
        params.compilerFlags,
        params.signal
      );
      return { mode: 'api', run, buildCheck };
    }
  }

  const buildCheck = runBuildParityCheck(params.stagedFiles, params.compilerFlags);
  return { mode: 'offline', buildCheck };
}

export type AnalyzeActionResult =
  | { mode: 'api'; run: ApiRunSession; c4Graph?: C4Graph }
  | { mode: 'offline' };

export async function executeAnalyzeAction(params: {
  backendConnected: boolean;
  serverRunId: string | null;
  signal?: AbortSignal;
}): Promise<AnalyzeActionResult> {
  throwIfAborted(params.signal);

  if (params.backendConnected && params.serverRunId) {
    const { run, c4Graph } = await analyzeRunApi(params.serverRunId, params.signal);
    return { mode: 'api', run, c4Graph };
  }

  return { mode: 'offline' };
}

export type GenerateActionResult =
  | { mode: 'api'; run: ApiRunSession }
  | { mode: 'offline'; revision: GoRevision };

export async function executeGenerateAction(params: {
  backendConnected: boolean;
  serverRunId: string | null;
  revision?: GoRevision;
  signal?: AbortSignal;
}): Promise<GenerateActionResult> {
  throwIfAborted(params.signal);
  const revision = params.revision ?? 'v1';

  if (params.backendConnected && params.serverRunId) {
    const { run } = await generateGoApi(params.serverRunId, revision, params.signal);
    return { mode: 'api', run };
  }

  return { mode: 'offline', revision };
}

export type VerifyActionResult =
  | { mode: 'api'; run: ApiRunSession; verification: VerificationSummary }
  | { mode: 'offline'; verification: VerificationSummary };

export async function executeVerifyAction(params: {
  backendConnected: boolean;
  serverRunId: string | null;
  goRevision: GoRevision;
  vectors: TestVectorSpec[];
  customVectors?: TestVectorSpec[] | null;
  signal?: AbortSignal;
}): Promise<VerifyActionResult> {
  throwIfAborted(params.signal);

  if (params.backendConnected && params.serverRunId) {
    const { run, verification } = await verifyRunApi(
      params.serverRunId,
      params.customVectors ?? undefined,
      params.signal
    );
    return { mode: 'api', run, verification };
  }

  const verification = executeVerificationDiamond(
    params.customVectors ?? params.vectors,
    params.goRevision
  );
  return { mode: 'offline', verification };
}

export async function executeSmtCheckAction(params: {
  serverRunId: string;
  signal?: AbortSignal;
}): Promise<SmtCheckResult> {
  throwIfAborted(params.signal);
  return runSmtCheckApi(params.serverRunId, params.signal);
}

export async function executeMcpToolAction(params: {
  serverRunId: string;
  toolName: string;
  humanApproved: boolean;
  signal?: AbortSignal;
}): Promise<{ record: McpInvocationRecord; run: ApiRunSession }> {
  throwIfAborted(params.signal);
  const result = await invokeMcpToolApi(
    params.toolName,
    { runId: params.serverRunId, humanApproved: params.humanApproved },
    params.signal
  );
  const { run } = await getRunApi(params.serverRunId, params.signal);
  return { record: result.record, run };
}
