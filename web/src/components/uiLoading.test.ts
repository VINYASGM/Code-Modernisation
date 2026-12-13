import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRunIndicatorController } from '../engine/runTiming.ts';
import {
  BOUNDARY_TEST_VECTORS,
  BUSINESS_RULES,
  COBOL_HAZARDS,
  DEFAULT_COMPILER_FLAGS,
  GENERATED_GO_REVISIONS,
  REPAIR_PROPOSALS,
  SAMPLE_COBOL_FILENAME,
  SAMPLE_COBOL_SOURCE,
  SAMPLE_COPYBOOK_FILENAME,
  SAMPLE_COPYBOOK_SOURCE,
} from '../engine/sampleSlice.ts';
import type {
  ApiRunSession,
  BuildCheckResult,
  McpInvocationRecord,
  SignedVerificationReceipt,
  SmtCheckResult,
} from '../engine/types.ts';
import {
  buildVerificationReceipt,
  computeSha256Hex,
  createStagedFile,
  executeVerificationDiamond,
  runBuildParityCheck,
} from '../engine/verification.ts';
import {
  executeAnalyzeAction,
  executeBuildCheckAction,
  executeGenerateAction,
  executeMcpToolAction,
  executeSmtCheckAction,
  executeVerifyAction,
} from '../engine/workspaceActions.ts';
import { HeaderBar } from './HeaderBar.tsx';
import { McpDrawer } from './McpDrawer.tsx';
import { ModernizationWorkspace } from './ModernizationWorkspace.tsx';
import { RepairPanel } from './RepairPanel.tsx';
import { ShadowSkeleton, type ShadowSkeletonVariant } from './ShadowSkeleton.tsx';
import { StageRail, type StageDescriptor } from './StageRail.tsx';
import { UploadBuildGate } from './UploadBuildGate.tsx';
import { VerificationDock } from './VerificationDock.tsx';
import { VerificationReceipt } from './VerificationReceipt.tsx';

function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeSampleFixtures() {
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
  const buildCheck: BuildCheckResult = runBuildParityCheck([cbl, cpy], DEFAULT_COMPILER_FLAGS);
  const verificationV1 = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v1');
  const verificationV3 = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v3');
  const unsignedReceipt = buildVerificationReceipt({
    runId: 'RUN-041',
    projectName: 'Legacy Modernization · LOANACC',
    sourceFile: cbl,
    copybookFile: cpy,
    goCode: GENERATED_GO_REVISIONS.v3,
    verification: verificationV3,
    repairHistory: [],
  });
  const signedReceipt: SignedVerificationReceipt = {
    ...unsignedReceipt,
    ed25519: {
      capabilityStatus: 'Implemented',
      signatureStatus: 'SIGNED',
      signerIdentity: 'coldboot-test-signer',
      publicKeyFingerprint: 'sha256:test-fingerprint',
      verificationNote: 'Signed for unit test verification.',
      signature: {
        algorithm: 'Ed25519',
        signedAt: '2026-01-01T00:00:00.000Z',
        signerIdentity: 'coldboot-test-signer',
        publicKeyPem: '-----BEGIN PUBLIC KEY-----\nTEST\n-----END PUBLIC KEY-----',
        publicKeyFingerprint: 'sha256:test-fingerprint',
        payloadSha256: computeSha256Hex('payload'),
        signatureBase64: 'dGVzdC1zaWduYXR1cmU=',
      },
    },
  };

  const smtResult: SmtCheckResult = {
    status: 'UNSAT_EQUIVALENT',
    solverAvailable: true,
    solverVersion: 'Z3 4.13.0',
    property: 'COBOL_Output(P,r,m,d) = Go_Output(P,r,m,d)',
    smtLib2: '(check-sat)',
    rawOutput: 'unsat',
    checkedAt: '2026-01-01T00:00:00.000Z',
  };

  const mcpRecord: McpInvocationRecord = {
    id: 'mcp-1',
    toolName: 'oracle_run_cobol_vectors',
    invokedAt: '2026-01-01T00:00:00.000Z',
    runId: 'RUN-041',
    humanApproved: false,
    status: 'success',
    summary: 'Executed 30 immutable COBOL vectors.',
    durationMs: 12,
  };

  const apiRun: ApiRunSession = {
    runId: 'RUN-041',
    sequenceNumber: 41,
    projectName: 'Legacy Modernization · LOANACC',
    languagePair: 'COBOL -> Go',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    stagedFiles: [cbl, cpy],
    compilerFlags: DEFAULT_COMPILER_FLAGS,
    buildCheck,
    analysis: {
      rules: BUSINESS_RULES,
      hazards: COBOL_HAZARDS,
      source: 'deterministic',
      analyzedAt: '2026-01-01T00:00:00.000Z',
    },
    goRevision: 'v1',
    goRevisions: { v1: GENERATED_GO_REVISIONS.v1 },
    generation: {
      goCode: GENERATED_GO_REVISIONS.v1,
      revision: 'v1',
      sha256: computeSha256Hex(GENERATED_GO_REVISIONS.v1),
      shortSha: computeSha256Hex(GENERATED_GO_REVISIONS.v1).slice(0, 10),
      source: 'deterministic',
      generatedAt: '2026-01-01T00:00:00.000Z',
    },
    customVectors: null,
    verification: verificationV1,
    repairHistory: [],
    activeProposal: REPAIR_PROPOSALS.v1,
    pendingAppliedRevision: false,
    approved: false,
    approvedAt: null,
    receipt: unsignedReceipt,
    signedReceipt: null,
    mcpInvocations: [mcpRecord],
    runStatus: 'MISMATCH_FOUND',
  };

  const stages: StageDescriptor[] = [
    { id: 'upload', number: '01', label: 'Upload', status: 'completed', detail: 'Staged', clickable: true },
    { id: 'build-check', number: '02', label: 'Build Check', status: 'completed', detail: 'Passed', clickable: true },
    { id: 'analyze', number: '03', label: 'Analyze', status: 'completed', detail: 'Extracted', clickable: true },
    { id: 'generate', number: '04', label: 'Generate', status: 'completed', detail: 'Generated', clickable: true },
    { id: 'verify-repair', number: '05', label: 'Verify & Repair', status: 'active', detail: 'Running', clickable: true },
    { id: 'receipt', number: '06', label: 'Receipt', status: 'pending', detail: 'Pending', clickable: false },
  ];

  return {
    cbl,
    cpy,
    buildCheck,
    verificationV1,
    verificationV3,
    unsignedReceipt,
    signedReceipt,
    smtResult,
    mcpRecord,
    apiRun,
    stages,
  };
}

test('ShadowSkeleton renders all 11 variants with ARIA status semantics and Neo-Brutalist attributes', () => {
  const variants: ShadowSkeletonVariant[] = [
    'gate',
    'staged-list',
    'build-check',
    'rules-list',
    'code-lines',
    'verification',
    'smt',
    'repair',
    'receipt',
    'mcp-trace',
    'workspace',
  ];

  for (const variant of variants) {
    const html = renderToStaticMarkup(createElement(ShadowSkeleton, { variant }));
    assert.match(html, /role="status"/, `${variant} missing role="status"`);
    assert.match(html, /aria-busy="true"/, `${variant} missing aria-busy="true"`);
    assert.match(html, /aria-live="polite"/, `${variant} missing aria-live="polite"`);
    assert.match(html, /data-testid="shadow-skeleton"/, `${variant} missing default data-testid`);
    assert.match(
      html,
      new RegExp(`data-skeleton-variant="${variant}"`),
      `${variant} missing data-skeleton-variant`
    );
    assert.match(html, /aria-hidden="true"/, `${variant} missing aria-hidden on decorative elements`);
    // Must contain visible descriptive text (stripped of tags)
    const textOnly = html.replace(/<[^>]+>/g, '').trim();
    assert.equal(textOnly.length > 0, true, `${variant} missing descriptive text`);
  }

  const customHtml = renderToStaticMarkup(
    createElement(ShadowSkeleton, {
      variant: 'verification',
      label: 'Executing 30 boundary vectors...',
      rows: 4,
      testId: 'custom-skeleton-id',
    })
  );
  assert.match(customHtml, /data-testid="custom-skeleton-id"/);
  assert.match(customHtml, /Executing 30 boundary vectors\.\.\./);
  assert.match(customHtml, /aria-label="Executing 30 boundary vectors\.\.\."/);
});

test('HeaderBar gates active spinner strictly on activeRunLabel and preserves idle STATUS: RUNNING text', () => {
  const baseProps = {
    runId: 'RUN-041',
    projectName: 'Legacy Modernization · LOANACC',
    runStatus: 'RUNNING' as const,
    stagedFileCount: 2,
    legacyShortSha: 'abc1234567',
    goShortSha: 'def7654321',
    goRevision: 'v1' as const,
    extractedRuleCount: 5,
    verification: null,
    repairAttemptsUsed: 0,
    maxRepairAttempts: 3,
    approved: false,
    onLoadFullDemo: () => {},
    onResetRun: () => {},
    onInspectReceipt: () => {},
    onApproveRun: () => {},
    onOpenMcpDrawer: () => {},
    primaryNextAction: { label: 'Run Dual Verification', onClick: () => {}, disabled: false },
  };

  // Idle between stages: runStatus === 'RUNNING' with activeRunLabel === null
  const idleHtml = renderToStaticMarkup(
    createElement(HeaderBar, { ...baseProps, activeRunLabel: null, isBusy: false })
  );
  assert.match(idleHtml, /data-testid="run-status-indicator"/);
  assert.match(idleHtml, /STATUS: RUNNING/);
  assert.doesNotMatch(idleHtml, /animate-spin/);
  assert.doesNotMatch(idleHtml, /aria-busy="true"/);

  // Active run: activeRunLabel non-null renders spinner + aria-busy="true"
  const activeHtml = renderToStaticMarkup(
    createElement(HeaderBar, {
      ...baseProps,
      activeRunLabel: 'Executing 30 boundary vectors...',
      isBusy: true,
    })
  );
  assert.match(activeHtml, /STATUS: RUNNING/);
  assert.match(activeHtml, /aria-busy="true"/);
  assert.match(activeHtml, /animate-spin/);

  // Approving state
  const { verificationV3 } = makeSampleFixtures();
  const approvingHtml = renderToStaticMarkup(
    createElement(HeaderBar, {
      ...baseProps,
      runStatus: 'VERIFIED_SCOPED',
      verification: verificationV3,
      isApproving: true,
    })
  );
  assert.match(approvingHtml, /Approving\.\.\./);
});

test('StageRail marks runningStageId with aria-busy and spinner', () => {
  const { stages } = makeSampleFixtures();
  const runningHtml = renderToStaticMarkup(
    createElement(StageRail, {
      stages,
      activeStage: 'verify-repair',
      runningStageId: 'verify-repair',
      onSelectStage: () => {},
    })
  );
  assert.match(runningHtml, /aria-busy="true"/);
  assert.match(runningHtml, /animate-spin/);

  const idleHtml = renderToStaticMarkup(
    createElement(StageRail, {
      stages,
      activeStage: 'verify-repair',
      runningStageId: null,
      onSelectStage: () => {},
    })
  );
  assert.doesNotMatch(idleHtml, /aria-busy="true"/);
  assert.doesNotMatch(idleHtml, /animate-spin/);
});

test('workspaceActions + controller keep UI in loading/skeleton state while t < minDurationMs (online & offline) and transition cleanly at t >= minDurationMs', async () => {
  const fx = makeSampleFixtures();
  const originalFetch = globalThis.fetch;
  let capturedSignals: AbortSignal[] = [];

  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (init?.signal) {
      capturedSignals.push(init.signal);
    }
    if (url.endsWith('/build-check')) {
      return new Response(
        JSON.stringify({ run: fx.apiRun, buildCheck: fx.buildCheck, executionMode: 'deterministic' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/analyze')) {
      return new Response(
        JSON.stringify({
          run: fx.apiRun,
          analysis: { rules: BUSINESS_RULES, hazards: COBOL_HAZARDS, source: 'deterministic' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/generate')) {
      return new Response(
        JSON.stringify({
          run: fx.apiRun,
          generation: fx.apiRun.generation,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/verify')) {
      return new Response(
        JSON.stringify({
          run: fx.apiRun,
          verification: fx.verificationV1,
          activeProposal: REPAIR_PROPOSALS.v1,
          laneAMode: 'reference',
          laneBMode: 'reference',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/smt-check')) {
      return new Response(JSON.stringify(fx.smtResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/api/mcp/invoke')) {
      return new Response(
        JSON.stringify({ toolName: 'oracle_run_cobol_vectors', record: fx.mcpRecord, output: {} }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/api/runs/RUN-041')) {
      return new Response(JSON.stringify({ run: fx.apiRun }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  try {
    let nowMs = 1000;
    let sleepGate = createDeferred<void>();
    const controller = createRunIndicatorController({
      minDurationMs: 650,
      now: () => nowMs,
      sleep: async (ms) => {
        await sleepGate.promise;
        nowMs += ms;
      },
    });

    // Helper to drive one timed action, inspect t < minDurationMs AFTER inner promise resolves, then release sleep
    const runAndInspect = async <T>(
      operation: Parameters<typeof controller.startRun>[0],
      label: string,
      fn: (signal: AbortSignal) => Promise<T>,
      assertPendingUi: () => void,
      assertResolvedUi: (value: T) => void
    ) => {
      sleepGate = createDeferred<void>();
      const p = controller.startRun(operation, label, fn);
      // Let inner async action (mocked fetch or offline calculation) finish immediately
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(controller.getSnapshot().active, true, `${operation} should still be active at t < minDurationMs`);
      assert.equal(controller.getSnapshot().isTestOrCodeRun, true);
      assert.equal(controller.getSnapshot().operation, operation);
      assertPendingUi();

      sleepGate.resolve();
      const timed = await p;
      assert.equal(controller.getSnapshot().active, false, `${operation} should be idle at t >= minDurationMs`);
      assertResolvedUi(timed.value);
    };

    // 1. Build-Parity Check (offline + online)
    await runAndInspect(
      'build-check',
      'Running cobc -E build-parity check...',
      (signal) =>
        executeBuildCheckAction({
          backendConnected: false,
          ensureServerRun: async () => null,
          stagedFiles: [fx.cbl, fx.cpy],
          compilerFlags: DEFAULT_COMPILER_FLAGS,
          signal,
        }),
      () => {
        const snap = controller.getSnapshot();
        const expandedHtml = renderToStaticMarkup(
          createElement(UploadBuildGate, {
            stagedFiles: [fx.cbl, fx.cpy],
            compilerFlags: DEFAULT_COMPILER_FLAGS,
            buildCheck: null,
            collapsed: false,
            buildChecking: snap.active && snap.operation === 'build-check',
            onToggleCollapsed: () => {},
            onCompilerFlagsChange: () => {},
            onStageDemoCobol: () => {},
            onStageDemoCopybook: () => {},
            onUploadLocalFile: () => {},
            onRemoveFile: () => {},
            onLoadFullDemo: () => {},
            onLoadCobolOnlyBlockerDemo: () => {},
            onRunBuildCheck: () => {},
          })
        );
        assert.match(expandedHtml, /data-testid="shadow-skeleton"/);
        assert.match(expandedHtml, /data-skeleton-variant="build-check"/);
        assert.match(expandedHtml, /disabled=""/);

        // Collapsed state also renders inline loading indicator
        const collapsedHtml = renderToStaticMarkup(
          createElement(UploadBuildGate, {
            stagedFiles: [fx.cbl, fx.cpy],
            compilerFlags: DEFAULT_COMPILER_FLAGS,
            buildCheck: fx.buildCheck,
            collapsed: true,
            buildChecking: true,
            onToggleCollapsed: () => {},
            onCompilerFlagsChange: () => {},
            onStageDemoCobol: () => {},
            onStageDemoCopybook: () => {},
            onUploadLocalFile: () => {},
            onRemoveFile: () => {},
            onLoadFullDemo: () => {},
            onLoadCobolOnlyBlockerDemo: () => {},
            onRunBuildCheck: () => {},
          })
        );
        assert.match(collapsedHtml, /aria-busy="true"/);
        assert.match(collapsedHtml, /animate-spin/);
      },
      (res) => {
        assert.equal(res.mode, 'offline');
        assert.equal(res.buildCheck.passed, true);
        const resolvedHtml = renderToStaticMarkup(
          createElement(UploadBuildGate, {
            stagedFiles: [fx.cbl, fx.cpy],
            compilerFlags: DEFAULT_COMPILER_FLAGS,
            buildCheck: res.buildCheck,
            collapsed: true,
            buildChecking: false,
            onToggleCollapsed: () => {},
            onCompilerFlagsChange: () => {},
            onStageDemoCobol: () => {},
            onStageDemoCopybook: () => {},
            onUploadLocalFile: () => {},
            onRemoveFile: () => {},
            onLoadFullDemo: () => {},
            onLoadCobolOnlyBlockerDemo: () => {},
            onRunBuildCheck: () => {},
          })
        );
        assert.match(resolvedHtml, /BUILD-PARITY PASSED/);
        assert.doesNotMatch(resolvedHtml, /data-testid="shadow-skeleton"/);
      }
    );

    // Also verify UploadBuildGate stagingFiles skeleton
    const stagingHtml = renderToStaticMarkup(
      createElement(UploadBuildGate, {
        stagedFiles: [fx.cbl],
        compilerFlags: DEFAULT_COMPILER_FLAGS,
        buildCheck: null,
        collapsed: false,
        stagingFiles: true,
        onToggleCollapsed: () => {},
        onCompilerFlagsChange: () => {},
        onStageDemoCobol: () => {},
        onStageDemoCopybook: () => {},
        onUploadLocalFile: () => {},
        onRemoveFile: () => {},
        onLoadFullDemo: () => {},
        onLoadCobolOnlyBlockerDemo: () => {},
        onRunBuildCheck: () => {},
      })
    );
    assert.match(stagingHtml, /data-skeleton-variant="staged-list"/);
    assert.match(stagingHtml, /disabled=""/);

    // Online build-check forwards AbortSignal to fetch
    await runAndInspect(
      'build-check',
      'Running cobc -E build-parity check...',
      (signal) =>
        executeBuildCheckAction({
          backendConnected: true,
          ensureServerRun: async () => 'RUN-041',
          stagedFiles: [fx.cbl, fx.cpy],
          compilerFlags: DEFAULT_COMPILER_FLAGS,
          signal,
        }),
      () => {},
      (res) => assert.equal(res.mode, 'api')
    );

    // 2. Source Analysis (offline + online) + ModernizationWorkspace ('code' and 'c4' modes)
    await runAndInspect(
      'analyze',
      'Analyzing COBOL source & extracting business rules...',
      (signal) => executeAnalyzeAction({ backendConnected: true, serverRunId: 'RUN-041', signal }),
      () => {
        const snap = controller.getSnapshot();
        const headerHtml = renderToStaticMarkup(
          createElement(HeaderBar, {
            runId: 'RUN-041',
            projectName: 'Legacy Modernization · LOANACC',
            runStatus: 'RUNNING',
            activeRunLabel: snap.label,
            isBusy: snap.active,
            stagedFileCount: 2,
            legacyShortSha: fx.cbl.shortSha,
            goShortSha: null,
            goRevision: null,
            extractedRuleCount: 0,
            verification: null,
            repairAttemptsUsed: 0,
            maxRepairAttempts: 3,
            approved: false,
            onLoadFullDemo: () => {},
            onResetRun: () => {},
            onInspectReceipt: () => {},
            onApproveRun: () => {},
            onOpenMcpDrawer: () => {},
            primaryNextAction: null,
          })
        );
        assert.match(headerHtml, /STATUS: RUNNING/);
        assert.match(headerHtml, /aria-busy="true"/);
        assert.match(headerHtml, /animate-spin/);

        const codeModeHtml = renderToStaticMarkup(
          createElement(ModernizationWorkspace, {
            cobolFile: fx.cbl,
            copybookFile: fx.cpy,
            analyzed: false,
            generated: false,
            goCode: GENERATED_GO_REVISIONS.v1,
            goRevision: 'v1',
            goShortSha: 'sha',
            hazards: COBOL_HAZARDS,
            rules: BUSINESS_RULES,
            verification: null,
            selectedRuleId: null,
            selectedHazardId: null,
            highlightedMismatch: null,
            analyzing: true,
            onSelectRule: () => {},
            onSelectHazard: () => {},
            onRunAnalysis: () => {},
            onRunGenerate: () => {},
            onRunVerification: () => {},
          })
        );
        assert.match(codeModeHtml, /data-skeleton-variant="rules-list"/);
        assert.match(codeModeHtml, /Analyzing Source\.\.\./);

        // In 'c4' mode, loading banner + ShadowSkeleton must STILL be visible
        const c4ModeHtml = renderToStaticMarkup(
          createElement(ModernizationWorkspace, {
            cobolFile: fx.cbl,
            copybookFile: fx.cpy,
            analyzed: false,
            generated: false,
            goCode: GENERATED_GO_REVISIONS.v1,
            goRevision: 'v1',
            goShortSha: 'sha',
            hazards: COBOL_HAZARDS,
            rules: BUSINESS_RULES,
            verification: null,
            selectedRuleId: null,
            selectedHazardId: null,
            highlightedMismatch: null,
            defaultMode: 'c4',
            analyzing: true,
            onSelectRule: () => {},
            onSelectHazard: () => {},
            onRunAnalysis: () => {},
            onRunGenerate: () => {},
            onRunVerification: () => {},
          })
        );
        assert.match(c4ModeHtml, /role="status"/);
        assert.match(c4ModeHtml, /data-skeleton-variant="rules-list"/);
      },
      (res) => assert.equal(res.mode, 'api')
    );

    // Offline analyze
    await runAndInspect(
      'analyze',
      'Analyzing COBOL source...',
      (signal) => executeAnalyzeAction({ backendConnected: false, serverRunId: null, signal }),
      () => {},
      (res) => assert.equal(res.mode, 'offline')
    );

    // 3. Go Target Generation (offline + online)
    await runAndInspect(
      'generate',
      'Generating traceable Go target...',
      (signal) =>
        executeGenerateAction({
          backendConnected: false,
          serverRunId: null,
          revision: 'v1',
          signal,
        }),
      () => {
        const wsHtml = renderToStaticMarkup(
          createElement(ModernizationWorkspace, {
            cobolFile: fx.cbl,
            copybookFile: fx.cpy,
            analyzed: true,
            generated: false,
            goCode: GENERATED_GO_REVISIONS.v1,
            goRevision: 'v1',
            goShortSha: 'sha',
            hazards: COBOL_HAZARDS,
            rules: BUSINESS_RULES,
            verification: null,
            selectedRuleId: 'RULE-03',
            selectedHazardId: null,
            highlightedMismatch: null,
            generating: true,
            onSelectRule: () => {},
            onSelectHazard: () => {},
            onRunAnalysis: () => {},
            onRunGenerate: () => {},
            onRunVerification: () => {},
          })
        );
        assert.match(wsHtml, /data-skeleton-variant="code-lines"/);
        assert.match(wsHtml, /Generating Go Target\.\.\./);
      },
      (res) => {
        assert.equal(res.mode, 'offline');
        const resolvedWs = renderToStaticMarkup(
          createElement(ModernizationWorkspace, {
            cobolFile: fx.cbl,
            copybookFile: fx.cpy,
            analyzed: true,
            generated: true,
            goCode: GENERATED_GO_REVISIONS.v1,
            goRevision: 'v1',
            goShortSha: fx.apiRun.generation!.shortSha,
            hazards: COBOL_HAZARDS,
            rules: BUSINESS_RULES,
            verification: null,
            selectedRuleId: 'RULE-03',
            selectedHazardId: null,
            highlightedMismatch: null,
            generating: false,
            onSelectRule: () => {},
            onSelectHazard: () => {},
            onRunAnalysis: () => {},
            onRunGenerate: () => {},
            onRunVerification: () => {},
          })
        );
        assert.doesNotMatch(resolvedWs, /data-testid="shadow-skeleton"/);
        assert.match(resolvedWs, /data-testid="r3-pane-a"/);
        assert.match(resolvedWs, /data-testid="r3-pane-b"/);
        assert.match(resolvedWs, /data-testid="r3-pane-c"/);
        assert.match(resolvedWs, /rule-card-RULE-03/);
        assert.match(resolvedWs, /loanacc\.go/);
      }
    );

    await runAndInspect(
      'generate',
      'Generating traceable Go target...',
      (signal) =>
        executeGenerateAction({
          backendConnected: true,
          serverRunId: 'RUN-041',
          revision: 'v1',
          signal,
        }),
      () => {},
      (res) => assert.equal(res.mode, 'api')
    );

    // 4. Dual-Oracle Verification (offline + online, diamond & z3 tabs, RepairPanel)
    await runAndInspect(
      'verify',
      'Running Dual Verification across 30 vectors...',
      (signal) =>
        executeVerifyAction({
          backendConnected: false,
          serverRunId: null,
          goRevision: 'v1',
          vectors: BOUNDARY_TEST_VECTORS,
          signal,
        }),
      () => {
        const snap = controller.getSnapshot();
        const diamondLoading = renderToStaticMarkup(
          createElement(VerificationDock, {
            generated: true,
            goRevision: 'v1',
            verification: null,
            selectedVectorId: 'TV-07',
            verifying: snap.active && snap.operation === 'verify',
            runningLabel: snap.label,
            onSelectVector: () => {},
            onRunVerification: () => {},
            onTraceMismatchToCode: () => {},
            onOpenRepairPanel: () => {},
          })
        );
        assert.match(diamondLoading, /data-testid="verification-running-indicator"/);
        assert.match(diamondLoading, /data-testid="shadow-skeleton"/);
        assert.match(diamondLoading, /data-skeleton-variant="verification"/);
        assert.match(diamondLoading, /Running Dual Verification\.\.\./);

        // Verification indicator also stays visible when Z3 tab is active
        const z3TabDuringVerify = renderToStaticMarkup(
          createElement(VerificationDock, {
            generated: true,
            goRevision: 'v1',
            verification: fx.verificationV1,
            selectedVectorId: 'TV-07',
            defaultTab: 'z3',
            verifying: true,
            runningLabel: snap.label,
            onSelectVector: () => {},
            onRunVerification: () => {},
            onTraceMismatchToCode: () => {},
            onOpenRepairPanel: () => {},
          })
        );
        assert.match(z3TabDuringVerify, /data-testid="verification-running-indicator"/);

        // ModernizationWorkspace & RepairPanel show Running/Rerunning Verification
        const wsVerifying = renderToStaticMarkup(
          createElement(ModernizationWorkspace, {
            cobolFile: fx.cbl,
            copybookFile: fx.cpy,
            analyzed: true,
            generated: true,
            goCode: GENERATED_GO_REVISIONS.v1,
            goRevision: 'v1',
            goShortSha: fx.apiRun.generation!.shortSha,
            hazards: COBOL_HAZARDS,
            rules: BUSINESS_RULES,
            verification: null,
            selectedRuleId: 'RULE-03',
            selectedHazardId: null,
            highlightedMismatch: null,
            verifying: true,
            onSelectRule: () => {},
            onSelectHazard: () => {},
            onRunAnalysis: () => {},
            onRunGenerate: () => {},
            onRunVerification: () => {},
          })
        );
        assert.match(wsVerifying, /Running Verification\.\.\./);

        const repairRerunning = renderToStaticMarkup(
          createElement(RepairPanel, {
            expanded: true,
            onToggleExpanded: () => {},
            verification: fx.verificationV1,
            activeProposal: REPAIR_PROPOSALS.v1,
            pendingAppliedRevision: true,
            repairHistory: [],
            maxAttempts: 3,
            verifying: true,
            onApplyProposal: () => {},
            onRerunVerification: () => {},
            onTraceProposalToCode: () => {},
          })
        );
        assert.match(repairRerunning, /Rerunning Verification\.\.\./);
      },
      (res) => {
        assert.equal(res.mode, 'offline');
        assert.equal(res.verification.total, 30);
        const resolvedDock = renderToStaticMarkup(
          createElement(VerificationDock, {
            generated: true,
            goRevision: 'v1',
            verification: res.verification,
            selectedVectorId: 'TV-07',
            verifying: false,
            onSelectVector: () => {},
            onRunVerification: () => {},
            onTraceMismatchToCode: () => {},
            onOpenRepairPanel: () => {},
          })
        );
        assert.doesNotMatch(resolvedDock, /data-testid="verification-running-indicator"/);
        assert.doesNotMatch(resolvedDock, /data-testid="shadow-skeleton"/);
        assert.match(resolvedDock, /data-testid="verification-summary-card"/);
        assert.match(resolvedDock, /data-testid="vector-detail-panel"/);
        assert.match(resolvedDock, /data-testid="vector-grid-panel"/);
        assert.match(resolvedDock, /data-testid="vector-btn-TV-07"/);
        assert.match(resolvedDock, /data-testid="vector-btn-TV-30"/);
      }
    );

    await runAndInspect(
      'verify',
      'Running Dual Verification across 30 vectors...',
      (signal) =>
        executeVerifyAction({
          backendConnected: true,
          serverRunId: 'RUN-041',
          goRevision: 'v1',
          vectors: BOUNDARY_TEST_VECTORS,
          signal,
        }),
      () => {},
      (res) => assert.equal(res.mode, 'api')
    );

    // 5. Z3 SMT Check
    await runAndInspect(
      'smt',
      'Running Z3 SMT formal equivalence check...',
      (signal) => executeSmtCheckAction({ serverRunId: 'RUN-041', signal }),
      () => {
        const smtLoadingHtml = renderToStaticMarkup(
          createElement(VerificationDock, {
            generated: true,
            goRevision: 'v1',
            verification: fx.verificationV1,
            selectedVectorId: 'TV-07',
            defaultTab: 'z3',
            smtLoading: true,
            onRunSmtCheck: () => {},
            onSelectVector: () => {},
            onRunVerification: () => {},
            onTraceMismatchToCode: () => {},
            onOpenRepairPanel: () => {},
          })
        );
        assert.match(smtLoadingHtml, /data-testid="smt-running-indicator"/);
        assert.match(smtLoadingHtml, /data-skeleton-variant="smt"/);
        assert.match(smtLoadingHtml, /Running Z3\.\.\./);
      },
      (res) => {
        assert.equal(res.status, 'UNSAT_EQUIVALENT');
        const smtResolvedHtml = renderToStaticMarkup(
          createElement(VerificationDock, {
            generated: true,
            goRevision: 'v1',
            verification: fx.verificationV1,
            selectedVectorId: 'TV-07',
            defaultTab: 'z3',
            smtResult: res,
            smtLoading: false,
            onRunSmtCheck: () => {},
            onSelectVector: () => {},
            onRunVerification: () => {},
            onTraceMismatchToCode: () => {},
            onOpenRepairPanel: () => {},
          })
        );
        assert.doesNotMatch(smtResolvedHtml, /data-testid="smt-running-indicator"/);
        assert.doesNotMatch(smtResolvedHtml, /data-testid="shadow-skeleton"/);
        assert.match(smtResolvedHtml, /UNSAT_EQUIVALENT/);
      }
    );

    // 6. MCP Tool Invocation
    await runAndInspect(
      'mcp-tool',
      'Invoking MCP tool oracle_run_cobol_vectors...',
      (signal) =>
        executeMcpToolAction({
          serverRunId: 'RUN-041',
          toolName: 'oracle_run_cobol_vectors',
          humanApproved: false,
          signal,
        }),
      () => {
        const mcpLoadingHtml = renderToStaticMarkup(
          createElement(McpDrawer, {
            open: true,
            onClose: () => {},
            backendConnected: true,
            runId: 'RUN-041',
            invocations: [],
            invokingToolName: 'oracle_run_cobol_vectors',
            onInvokeTool: () => {},
          })
        );
        assert.match(mcpLoadingHtml, /data-testid="mcp-running-indicator"/);
        assert.match(mcpLoadingHtml, /data-skeleton-variant="mcp-trace"/);
        assert.match(mcpLoadingHtml, /Running\.\.\./);
        assert.match(mcpLoadingHtml, /disabled=""/);
      },
      (res) => {
        assert.equal(res.record.toolName, 'oracle_run_cobol_vectors');
        const mcpResolvedHtml = renderToStaticMarkup(
          createElement(McpDrawer, {
            open: true,
            onClose: () => {},
            backendConnected: true,
            runId: 'RUN-041',
            invocations: [res.record],
            invokingToolName: null,
            onInvokeTool: () => {},
          })
        );
        assert.doesNotMatch(mcpResolvedHtml, /data-testid="mcp-running-indicator"/);
        assert.doesNotMatch(mcpResolvedHtml, /data-testid="shadow-skeleton"/);
        assert.match(mcpResolvedHtml, /oracle_run_cobol_vectors/);
      }
    );

    // Every online fetch call received an AbortSignal
    assert.equal(capturedSignals.length >= 6, true);
    for (const sig of capturedSignals) {
      assert.equal(sig instanceof AbortSignal, true);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('RepairPanel and VerificationReceipt render ShadowSkeleton and disabled controls during pending mutations', () => {
  const fx = makeSampleFixtures();

  const repairApplyingHtml = renderToStaticMarkup(
    createElement(RepairPanel, {
      expanded: true,
      onToggleExpanded: () => {},
      verification: fx.verificationV1,
      activeProposal: REPAIR_PROPOSALS.v1,
      pendingAppliedRevision: false,
      repairHistory: [],
      maxAttempts: 3,
      applyingRepair: true,
      onApplyProposal: () => {},
      onRerunVerification: () => {},
      onTraceProposalToCode: () => {},
    })
  );
  assert.match(repairApplyingHtml, /Applying Patch\.\.\./);
  assert.match(repairApplyingHtml, /data-skeleton-variant="repair"/);

  const signingHtml = renderToStaticMarkup(
    createElement(VerificationReceipt, {
      receipt: fx.unsignedReceipt,
      expanded: true,
      signing: true,
      onSignReceipt: () => {},
      onToggleExpanded: () => {},
      onJumpToWorkspace: () => {},
      onJumpToVerification: () => {},
    })
  );
  assert.match(signingHtml, /Signing\.\.\./);
  assert.match(signingHtml, /data-skeleton-variant="receipt"/);

  const verifyingSigHtml = renderToStaticMarkup(
    createElement(VerificationReceipt, {
      receipt: fx.signedReceipt,
      expanded: true,
      verifyingSignature: true,
      onVerifySignature: () => {},
      onToggleExpanded: () => {},
      onJumpToWorkspace: () => {},
      onJumpToVerification: () => {},
    })
  );
  assert.match(verifyingSigHtml, /Verifying\.\.\./);
  assert.match(verifyingSigHtml, /data-skeleton-variant="receipt"/);

  const resolvedReceiptHtml = renderToStaticMarkup(
    createElement(VerificationReceipt, {
      receipt: fx.signedReceipt,
      expanded: true,
      signing: false,
      verifyingSignature: false,
      onVerifySignature: () => {},
      onToggleExpanded: () => {},
      onJumpToWorkspace: () => {},
      onJumpToVerification: () => {},
    })
  );
  assert.doesNotMatch(resolvedReceiptHtml, /data-testid="shadow-skeleton"/);
  assert.match(resolvedReceiptHtml, /data-testid="ed25519-signing-section"/);
  assert.match(resolvedReceiptHtml, /data-testid="receipt-status-label"/);
});
