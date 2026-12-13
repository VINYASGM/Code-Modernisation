import type {
  ApiRunSession,
  BuildCheckResult,
  BusinessRule,
  C4Graph,
  CobolHazard,
  GoRevision,
  McpInvocationRecord,
  McpToolDefinition,
  RepairAttemptRecord,
  RepairProposal,
  SignedVerificationReceipt,
  SmtCheckResult,
  TestVectorSpec,
  VerificationSummary,
} from './types.ts';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const text = await res.text();
  let payload: Record<string, unknown> = {};
  if (text) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      if (!res.ok) {
        throw new ApiError(res.status, 'HTTP_ERROR', text.trim() || res.statusText || 'Request failed');
      }
      throw new ApiError(res.status, 'INVALID_JSON', 'Backend returned a non-JSON response.');
    }
  }

  if (!res.ok) {
    throw new ApiError(
      res.status,
      String(payload.error ?? 'HTTP_ERROR'),
      String(payload.message ?? res.statusText ?? 'Request failed')
    );
  }
  return payload as T;
}

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
  toolchains: {
    cobc: { available: boolean; version: string | null; path: string | null };
    go: { available: boolean; version: string | null; path: string | null };
    z3: { available: boolean; version: string | null; path: string | null };
    gemini: { configured: boolean; model: string };
  };
}

export function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health', { signal });
}

export function createRun(
  params: {
    projectName?: string;
    compilerFlags?: string;
    seedDemo?: 'full' | 'cobol-only';
  },
  signal?: AbortSignal
): Promise<{ run: ApiRunSession }> {
  return requestJson<{ run: ApiRunSession }>('/api/runs', {
    method: 'POST',
    body: JSON.stringify(params),
    signal,
  });
}

export function getRunApi(runId: string, signal?: AbortSignal): Promise<{ run: ApiRunSession }> {
  return requestJson<{ run: ApiRunSession }>(`/api/runs/${encodeURIComponent(runId)}`, {
    signal,
  });
}

export function listRunsApi(signal?: AbortSignal): Promise<{ runs: ApiRunSession[] }> {
  return requestJson<{ runs: ApiRunSession[] }>('/api/runs', { signal });
}

export function deleteRunApi(
  runId: string,
  signal?: AbortSignal
): Promise<{ deleted: boolean; runId: string }> {
  return requestJson(`/api/runs/${encodeURIComponent(runId)}`, { method: 'DELETE', signal });
}

export function stageFiles(
  runId: string,
  files: Array<{
    name: string;
    kind: 'cbl' | 'cpy';
    content: string;
    sourceOrigin?: 'prepared-demo' | 'user-upload';
  }>,
  signal?: AbortSignal
): Promise<{ run: ApiRunSession }> {
  return requestJson<{ run: ApiRunSession }>(`/api/runs/${encodeURIComponent(runId)}/files`, {
    method: 'POST',
    body: JSON.stringify({ files }),
    signal,
  });
}

export function removeStagedFile(
  runId: string,
  fileId: string,
  signal?: AbortSignal
): Promise<{ run: ApiRunSession }> {
  return requestJson<{ run: ApiRunSession }>(
    `/api/runs/${encodeURIComponent(runId)}/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE', signal }
  );
}

export function runBuildCheckApi(
  runId: string,
  compilerFlags: string,
  signal?: AbortSignal
): Promise<{ run: ApiRunSession; buildCheck: BuildCheckResult; executionMode: string }> {
  return requestJson(`/api/runs/${encodeURIComponent(runId)}/build-check`, {
    method: 'POST',
    body: JSON.stringify({ compilerFlags }),
    signal,
  });
}

export function analyzeRunApi(
  runId: string,
  signal?: AbortSignal
): Promise<{
  run: ApiRunSession;
  analysis: { rules: BusinessRule[]; hazards: CobolHazard[]; source: string };
  c4Graph?: C4Graph;
}> {
  return requestJson(`/api/runs/${encodeURIComponent(runId)}/analyze`, {
    method: 'POST',
    body: JSON.stringify({}),
    signal,
  });
}

export function getC4GraphApi(
  runId: string,
  signal?: AbortSignal
): Promise<C4Graph> {
  return requestJson<{ c4Graph: C4Graph }>(
    `/api/runs/${encodeURIComponent(runId)}/c4-graph`,
    { signal }
  ).then((res) => res.c4Graph);
}

export function generateGoApi(
  runId: string,
  revision: GoRevision = 'v1',
  signal?: AbortSignal
): Promise<{
  run: ApiRunSession;
  generation: { goCode: string; revision: GoRevision; sha256: string; shortSha: string };
}> {
  return requestJson(`/api/runs/${encodeURIComponent(runId)}/generate`, {
    method: 'POST',
    body: JSON.stringify({ revision }),
    signal,
  });
}

export function verifyRunApi(
  runId: string,
  vectors?: TestVectorSpec[],
  signal?: AbortSignal
): Promise<{
  run: ApiRunSession;
  verification: VerificationSummary;
  activeProposal: RepairProposal | null;
  laneAMode: string;
  laneBMode: string;
}> {
  const body = vectors && vectors.length > 0 ? { vectors } : {};
  return requestJson(`/api/runs/${encodeURIComponent(runId)}/verify`, {
    method: 'POST',
    body: JSON.stringify(body),
    signal,
  });
}

export function applyRepairApi(
  runId: string,
  proposal?: RepairProposal,
  signal?: AbortSignal
): Promise<{ run: ApiRunSession; record: RepairAttemptRecord; nextRevision: GoRevision }> {
  return requestJson(`/api/runs/${encodeURIComponent(runId)}/repair/apply`, {
    method: 'POST',
    body: JSON.stringify(proposal ? { proposal } : {}),
    signal,
  });
}

export function approveRunApi(
  runId: string,
  signal?: AbortSignal
): Promise<{ run: ApiRunSession }> {
  return requestJson(`/api/runs/${encodeURIComponent(runId)}/approve`, {
    method: 'POST',
    body: JSON.stringify({}),
    signal,
  });
}

export function signReceiptApi(
  runId: string,
  signerIdentity?: string,
  signal?: AbortSignal
): Promise<{ signedReceipt: SignedVerificationReceipt }> {
  return requestJson(`/api/runs/${encodeURIComponent(runId)}/receipt/sign`, {
    method: 'POST',
    body: JSON.stringify(signerIdentity ? { signerIdentity } : {}),
    signal,
  });
}

export function verifyReceiptApi(
  signedReceipt: SignedVerificationReceipt,
  signal?: AbortSignal
): Promise<{
  valid: boolean;
  reason: string;
  payloadSha256Matches: boolean;
  signatureVerified: boolean;
}> {
  return requestJson('/api/receipts/verify', {
    method: 'POST',
    body: JSON.stringify({ signedReceipt }),
    signal,
  });
}

export function runSmtCheckApi(runId: string, signal?: AbortSignal): Promise<SmtCheckResult> {
  return requestJson(`/api/runs/${encodeURIComponent(runId)}/smt-check`, {
    method: 'POST',
    body: JSON.stringify({}),
    signal,
  });
}

export function listMcpToolsApi(signal?: AbortSignal): Promise<{ tools: McpToolDefinition[] }> {
  return requestJson('/api/mcp/tools', { signal });
}

export function invokeMcpToolApi(
  toolName: string,
  args: Record<string, unknown>,
  signal?: AbortSignal
): Promise<{ toolName: string; record: McpInvocationRecord; output: unknown }> {
  return requestJson('/api/mcp/invoke', {
    method: 'POST',
    body: JSON.stringify({ toolName, args }),
    signal,
  });
}
