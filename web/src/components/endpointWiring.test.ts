import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  BOUNDARY_TEST_VECTORS,
  BUSINESS_RULES,
  COBOL_HAZARDS,
  DEFAULT_COMPILER_FLAGS,
  GENERATED_GO_REVISIONS,
  SAMPLE_COBOL_FILENAME,
  SAMPLE_COBOL_SOURCE,
  SAMPLE_COPYBOOK_FILENAME,
  SAMPLE_COPYBOOK_SOURCE,
} from '../engine/sampleSlice.ts';
import type { ApiRunSession, C4Graph } from '../engine/types.ts';
import {
  buildVerificationReceipt,
  computeSha256Hex,
  createStagedFile,
  executeVerificationDiamond,
  runBuildParityCheck,
} from '../engine/verification.ts';
import { getC4GraphApi, verifyRunApi } from '../engine/apiClient.ts';
import {
  executeAnalyzeAction,
  executeDeleteRunAction,
  executeListRunsAction,
  executeResumeRunAction,
  executeSignReceiptAction,
  executeVerifyAction,
} from '../engine/workspaceActions.ts';
import { CustomVectorsEditor, parseCustomVectors } from './CustomVectorsEditor.tsx';
import { ModernizationWorkspace } from './ModernizationWorkspace.tsx';
import { RunHistoryMenu } from './RunHistoryMenu.tsx';
import { VerificationReceipt } from './VerificationReceipt.tsx';

function makeApiRun(overrides: Partial<ApiRunSession> = {}): ApiRunSession {
  const cbl = createStagedFile(
    SAMPLE_COBOL_FILENAME,
    'cbl',
    SAMPLE_COBOL_SOURCE,
    'prepared-demo'
  );
  const cpy = createStagedFile(
    SAMPLE_COPYBOOK_FILENAME,
    'cpy',
    SAMPLE_COPYBOOK_SOURCE,
    'prepared-demo'
  );
  const buildCheck = runBuildParityCheck([cbl, cpy], DEFAULT_COMPILER_FLAGS);
  const verification = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v1');

  return {
    runId: 'RUN-041',
    sequenceNumber: 41,
    projectName: 'Legacy Modernization · LOANACC',
    languagePair: 'COBOL -> Go',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    stagedFiles: [cbl, cpy],
    compilerFlags: DEFAULT_COMPILER_FLAGS,
    buildCheck,
    analysis: null,
    goRevision: 'v1',
    goRevisions: {},
    generation: null,
    customVectors: null,
    verification,
    repairHistory: [],
    activeProposal: null,
    pendingAppliedRevision: false,
    approved: false,
    approvedAt: null,
    receipt: null,
    signedReceipt: null,
    mcpInvocations: [],
    runStatus: 'MISMATCH_FOUND',
    ...overrides,
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('run history actions hit list / resume / delete endpoints with correct methods', async () => {
  const originalFetch = globalThis.fetch;
  const run = makeApiRun();
  const calls: Array<{ url: string; method: string }> = [];

  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init?.method ?? 'GET';
    calls.push({ url, method });

    if (url.endsWith('/api/runs') && method === 'GET') {
      return jsonResponse({ runs: [run] });
    }
    if (url.endsWith('/api/runs/RUN-041') && method === 'GET') {
      return jsonResponse({ run });
    }
    if (url.endsWith('/api/runs/RUN-041') && method === 'DELETE') {
      return jsonResponse({ deleted: true, runId: 'RUN-041' });
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  };

  try {
    const runs = await executeListRunsAction({});
    assert.equal(runs.length, 1);
    assert.equal(runs[0].runId, 'RUN-041');

    const resumed = await executeResumeRunAction({ runId: 'RUN-041' });
    assert.equal(resumed.runId, 'RUN-041');

    const deleted = await executeDeleteRunAction({ runId: 'RUN-041' });
    assert.deepEqual(deleted, { deleted: true, runId: 'RUN-041' });

    assert.ok(
      calls.some((c) => c.url === '/api/runs' && c.method === 'GET'),
      'expected GET /api/runs'
    );
    assert.ok(
      calls.some((c) => c.url === '/api/runs/RUN-041' && c.method === 'GET'),
      'expected GET /api/runs/RUN-041'
    );
    assert.ok(
      calls.some((c) => c.url === '/api/runs/RUN-041' && c.method === 'DELETE'),
      'expected DELETE /api/runs/RUN-041'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('run history actions rethrow API errors', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/runs')) {
      return jsonResponse({ error: 'BOOM', message: 'list failed' }, 500);
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  try {
    await assert.rejects(() => executeListRunsAction({}), /list failed/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('RunHistoryMenu renders saved runs, marks the active run, and exposes resume/delete controls', () => {
  const active = makeApiRun();
  const other = makeApiRun({
    runId: 'RUN-042',
    sequenceNumber: 42,
    projectName: 'Second run',
    updatedAt: '2026-01-02T00:00:00.000Z',
  });

  const html = renderToStaticMarkup(
    createElement(RunHistoryMenu, {
      runs: [active, other],
      activeRunId: 'RUN-041',
      defaultOpen: true,
      onResumeRun: () => {},
      onDeleteRun: () => {},
    })
  );

  assert.match(html, /data-testid="run-history-menu"/);
  assert.match(html, /RUN-041/);
  assert.match(html, /RUN-042/);
  assert.match(
    html,
    /data-testid="run-history-item-RUN-041"[^>]*data-active="true"/,
    'active run should be marked'
  );
  assert.match(
    html,
    /data-testid="run-history-item-RUN-042"[^>]*data-active="false"/,
    'other runs should not be marked active'
  );
  assert.match(html, /data-testid="run-resume-RUN-042"/);
  assert.match(html, /data-testid="run-delete-RUN-042"/);
});

test('RunHistoryMenu renders an empty state when no runs are provided', () => {
  const html = renderToStaticMarkup(
    createElement(RunHistoryMenu, {
      runs: [],
      activeRunId: null,
      defaultOpen: true,
      onResumeRun: () => {},
      onDeleteRun: () => {},
    })
  );

  assert.match(html, /data-testid="run-history-menu"/);
  assert.match(html, /data-testid="run-history-empty"/);
});

function makeC4Graph(overrides: Partial<C4Graph> = {}): C4Graph {
  return {
    programId: 'PAYROLL',
    nodes: [
      {
        id: 'payroll-cbl',
        title: 'PAYROLL.cbl',
        role: 'Legacy COBOL Unit (Immutable Oracle)',
        level: 'component',
        artifact: 'IBM Enterprise COBOL · 120 LOC',
        details: 'Payroll program staged for analysis.',
        edgesTo: ['payroll-go'],
      },
      {
        id: 'payroll-go',
        title: 'payroll.go',
        role: 'Generated Go Target Artifact',
        level: 'component',
        artifact: 'package payroll',
        details: 'Generated traceable Go target.',
        edgesTo: ['verification-diamond'],
      },
      {
        id: 'verification-diamond',
        title: 'Verification Diamond',
        role: 'Independent Dual-Oracle Comparator',
        level: 'system',
        artifact: 'N vectors',
        details: 'Independent comparator sink.',
        edgesTo: [],
      },
    ],
    edges: [{ from: 'payroll-cbl', to: 'payroll-go', label: 'depends' }],
    generatedAt: '2026-01-01T00:00:00.000Z',
    scope: 'Static program + 0 CALL targets extracted',
    ...overrides,
  };
}

type WorkspaceProps = Parameters<typeof ModernizationWorkspace>[0];

function makeWorkspaceProps(overrides: Partial<WorkspaceProps> = {}): WorkspaceProps {
  const run = makeApiRun();
  const cobolFile = run.stagedFiles.find((f) => f.kind === 'cbl')!;
  const copybookFile = run.stagedFiles.find((f) => f.kind === 'cpy') ?? null;
  return {
    cobolFile,
    copybookFile,
    analyzed: true,
    generated: true,
    goCode: GENERATED_GO_REVISIONS.v1,
    goRevision: 'v1',
    goShortSha: 'sha',
    hazards: COBOL_HAZARDS,
    rules: BUSINESS_RULES,
    verification: null,
    selectedRuleId: null,
    selectedHazardId: null,
    highlightedMismatch: null,
    onSelectRule: () => {},
    onSelectHazard: () => {},
    onRunAnalysis: () => {},
    onRunGenerate: () => {},
    onRunVerification: () => {},
    ...overrides,
  };
}

test('getC4GraphApi fetches the dynamic graph and analyze action surfaces it', async () => {
  const originalFetch = globalThis.fetch;
  const run = makeApiRun();
  const graph = makeC4Graph();

  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/runs/RUN-041/analyze')) {
      return jsonResponse({
        run,
        analysis: { rules: [], hazards: [], source: 'deterministic' },
        c4Graph: graph,
      });
    }
    if (url.endsWith('/api/runs/RUN-041/c4-graph')) {
      return jsonResponse({ c4Graph: graph });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  try {
    const analyze = await executeAnalyzeAction({
      backendConnected: true,
      serverRunId: 'RUN-041',
    });
    assert.equal(analyze.mode, 'api');
    assert.ok(analyze.mode === 'api');
    assert.equal(analyze.c4Graph?.programId, 'PAYROLL');

    const fetched = await getC4GraphApi('RUN-041');
    assert.equal(fetched.programId, 'PAYROLL');
    assert.equal(fetched.nodes[0].title, 'PAYROLL.cbl');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ModernizationWorkspace renders a server-derived C4 graph instead of hardcoded nodes', () => {
  const html = renderToStaticMarkup(
    createElement(
      ModernizationWorkspace,
      makeWorkspaceProps({ defaultMode: 'c4', c4Graph: makeC4Graph() })
    )
  );

  assert.match(html, /PAYROLL\.cbl/);
  assert.match(html, /Static program \+ 0 CALL targets extracted/);
  assert.match(html, /data-testid="c4-node-payroll-cbl"/);
  assert.doesNotMatch(html, /LOANACC\.cbl/);
});

test('ModernizationWorkspace falls back to static C4 nodes when no graph is provided', () => {
  const html = renderToStaticMarkup(
    createElement(ModernizationWorkspace, makeWorkspaceProps({ defaultMode: 'c4' }))
  );

  assert.match(html, /LOANACC\.cbl/);
});


test('verifyRunApi sends custom vectors and executeVerifyAction forwards them', async () => {
  const originalFetch = globalThis.fetch;
  const run = makeApiRun();
  const custom = [
    { ...BOUNDARY_TEST_VECTORS[0], id: 'CUSTOM-1', name: 'Custom vector' },
  ];
  let capturedBody: unknown = null;

  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/runs/RUN-041/verify')) {
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      return jsonResponse({
        run,
        verification: run.verification,
        activeProposal: null,
        laneAMode: 'reference',
        laneBMode: 'reference',
      });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  try {
    await verifyRunApi('RUN-041', custom);
    assert.deepEqual(capturedBody, { vectors: custom });

    capturedBody = null;
    const res = await executeVerifyAction({
      backendConnected: true,
      serverRunId: 'RUN-041',
      goRevision: 'v1',
      vectors: BOUNDARY_TEST_VECTORS,
      customVectors: custom,
    });
    assert.equal(res.mode, 'api');
    assert.deepEqual(capturedBody, { vectors: custom });

    capturedBody = null;
    await verifyRunApi('RUN-041');
    assert.deepEqual(capturedBody, {});
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('parseCustomVectors validates JSON input', () => {
  assert.deepEqual(parseCustomVectors('   '), { vectors: null, error: null });

  const vector = BOUNDARY_TEST_VECTORS[0];
  const ok = parseCustomVectors(JSON.stringify([vector]));
  assert.equal(ok.error, null);
  assert.equal(ok.vectors?.length, 1);
  assert.equal(ok.vectors?.[0].id, vector.id);

  const badJson = parseCustomVectors('{not json');
  assert.ok(badJson.error);
  assert.equal(badJson.vectors, null);

  const notArray = parseCustomVectors(JSON.stringify({ id: 'x' }));
  assert.ok(notArray.error);

  const missingField = parseCustomVectors(JSON.stringify([{ id: 'x' }]));
  assert.ok(missingField.error);
});

test('CustomVectorsEditor renders the JSON editor and summary', () => {
  const vector = { ...BOUNDARY_TEST_VECTORS[0], id: 'CUSTOM-1', name: 'Custom' };
  const html = renderToStaticMarkup(
    createElement(CustomVectorsEditor, {
      initialVectors: [vector],
      onChange: () => {},
      defaultOpen: true,
    })
  );

  assert.match(html, /data-testid="custom-vectors-editor"/);
  assert.match(html, /data-testid="custom-vectors-input"/);
  assert.match(html, /CUSTOM-1/);
  assert.match(html, /1 custom vector/);
});

test('executeSignReceiptAction sends the signer identity to the sign endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody: unknown = null;
  let capturedMethod = '';

  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/runs/RUN-041/receipt/sign')) {
      capturedMethod = init?.method ?? 'GET';
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      return jsonResponse({ signedReceipt: { receiptId: 'REC-041', ed25519: { signatureStatus: 'SIGNED' } } });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  try {
    const res = await executeSignReceiptAction({
      backendConnected: true,
      serverRunId: 'RUN-041',
      signerIdentity: '  Auditor Priya  ',
    });
    assert.equal(capturedMethod, 'POST');
    assert.deepEqual(capturedBody, { signerIdentity: 'Auditor Priya' });
    assert.equal(res.signedReceipt.ed25519.signatureStatus, 'SIGNED');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('VerificationReceipt renders a signer identity input when wired', () => {
  const cbl = createStagedFile(SAMPLE_COBOL_FILENAME, 'cbl', SAMPLE_COBOL_SOURCE, 'prepared-demo');
  const cpy = createStagedFile(
    SAMPLE_COPYBOOK_FILENAME,
    'cpy',
    SAMPLE_COPYBOOK_SOURCE,
    'prepared-demo'
  );
  const verification = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v3');
  const receipt = buildVerificationReceipt({
    runId: 'RUN-041',
    projectName: 'Legacy Modernization · LOANACC',
    sourceFile: cbl,
    copybookFile: cpy,
    goCode: GENERATED_GO_REVISIONS.v3,
    verification,
    repairHistory: [],
  });

  const html = renderToStaticMarkup(
    createElement(VerificationReceipt, {
      receipt,
      expanded: true,
      signerIdentity: 'Auditor Priya',
      onSignerIdentityChange: () => {},
      onSignReceipt: () => {},
      onToggleExpanded: () => {},
      onJumpToWorkspace: () => {},
      onJumpToVerification: () => {},
    })
  );

  assert.match(html, /data-testid="signer-identity-input"/);
  assert.match(html, /value="Auditor Priya"/);
});
