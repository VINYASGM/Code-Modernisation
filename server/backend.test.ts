import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  SAMPLE_COBOL_FILENAME,
  SAMPLE_COBOL_SOURCE,
  SAMPLE_COPYBOOK_FILENAME,
  SAMPLE_COPYBOOK_SOURCE,
} from '../web/src/engine/sampleSlice.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { RunStore } from './store.ts';
import type { SignedVerificationReceipt } from './types.ts';

async function startTestServer() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coldboot-test-data-'));
  const { app, config, store } = createApp({
    dataDir,
    geminiApiKey: null,
    serveStaticDist: false,
  });
  await store.init();

  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const close = async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await fs.rm(dataDir, { recursive: true, force: true });
  };

  return { baseUrl, dataDir, config, close };
}

async function apiJson<T = Record<string, unknown>>(
  baseUrl: string,
  method: string,
  route: string,
  body?: unknown
): Promise<{ status: number; data: T }> {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test('health and demo-slice endpoints return expected metadata', async () => {
  const ctx = await startTestServer();
  try {
    const health = await apiJson<{ status: string; toolchains: { gemini: { configured: boolean } } }>(
      ctx.baseUrl,
      'GET',
      '/api/health'
    );
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    assert.equal(health.data.toolchains.gemini.configured, false);

    const demo = await apiJson<{
      cobol: { filename: string };
      copybook: { filename: string };
      boundaryTestVectors: unknown[];
    }>(ctx.baseUrl, 'GET', '/api/demo-slice');
    assert.equal(demo.status, 200);
    assert.equal(demo.data.cobol.filename, SAMPLE_COBOL_FILENAME);
    assert.equal(demo.data.copybook.filename, SAMPLE_COPYBOOK_FILENAME);
    assert.equal(demo.data.boundaryTestVectors.length, 30);
  } finally {
    await ctx.close();
  }
});

test('full stateful modernization, verification, bounded repair, approval, and Ed25519 receipt flow', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Create run
    const created = await apiJson<{ run: { runId: string; runStatus: string } }>(
      ctx.baseUrl,
      'POST',
      '/api/runs',
      { projectName: 'Backend Integration Test' }
    );
    assert.equal(created.status, 201);
    const runId = created.data.run.runId;
    assert.equal(created.data.run.runStatus, 'IDLE');

    // 2. Stage COBOL only -> Build Check must block
    const stageCbl = await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/files`, {
      name: SAMPLE_COBOL_FILENAME,
      kind: 'cbl',
      content: SAMPLE_COBOL_SOURCE,
      sourceOrigin: 'prepared-demo',
    });
    assert.equal(stageCbl.status, 200);

    const blockedCheck = await apiJson<{
      run: { runStatus: string };
      buildCheck: { passed: boolean; blockers: Array<{ code: string }> };
    }>(ctx.baseUrl, 'POST', `/api/runs/${runId}/build-check`, {});
    assert.equal(blockedCheck.status, 200);
    assert.equal(blockedCheck.data.buildCheck.passed, false);
    assert.equal(blockedCheck.data.buildCheck.blockers[0].code, 'MISSING_SYSLIB_COPYBOOK');
    assert.equal(blockedCheck.data.run.runStatus, 'BLOCKED');

    // Downstream analyze must be rejected while blocked
    const blockedAnalyze = await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/analyze`, {});
    assert.equal(blockedAnalyze.status, 409);

    // 3. Stage copybook -> Build Check passes
    await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/files`, {
      name: SAMPLE_COPYBOOK_FILENAME,
      kind: 'cpy',
      content: SAMPLE_COPYBOOK_SOURCE,
      sourceOrigin: 'prepared-demo',
    });

    const passedCheck = await apiJson<{ buildCheck: { passed: boolean } }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/build-check`,
      {}
    );
    assert.equal(passedCheck.status, 200);
    assert.equal(passedCheck.data.buildCheck.passed, true);

    // 4. Analyze + C4 Graph
    const analyzed = await apiJson<{
      analysis: { rules: unknown[]; hazards: unknown[] };
      c4Graph: { programId: string; nodes: unknown[] };
    }>(ctx.baseUrl, 'POST', `/api/runs/${runId}/analyze`, {});
    assert.equal(analyzed.status, 200);
    assert.equal(analyzed.data.analysis.rules.length, 5);
    assert.equal(analyzed.data.analysis.hazards.length, 4);
    assert.equal(analyzed.data.c4Graph.programId, 'LOANACC');

    // 5. Generate Go v1
    const generated = await apiJson<{ generation: { revision: string; goCode: string } }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/generate`,
      {}
    );
    assert.equal(generated.status, 200);
    assert.equal(generated.data.generation.revision, 'v1');

    // 6. Verify v1 -> 25/30 pass, activeProposal REP-01
    const verifyV1 = await apiJson<{
      verification: { passed: number; failed: number };
      activeProposal: { id: string } | null;
      run: { runStatus: string };
    }>(ctx.baseUrl, 'POST', `/api/runs/${runId}/verify`, {});
    assert.equal(verifyV1.status, 200);
    assert.equal(verifyV1.data.verification.passed, 25);
    assert.equal(verifyV1.data.verification.failed, 5);
    assert.equal(verifyV1.data.activeProposal?.id, 'REP-01');
    assert.equal(verifyV1.data.run.runStatus, 'MISMATCH_FOUND');

    // Cannot approve before passing
    const prematureApprove = await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/approve`, {});
    assert.equal(prematureApprove.status, 409);

    // 7. Apply REP-01 -> v2 (pending rerun) -> Verify v2 -> 28/30 pass
    const apply1 = await apiJson<{ nextRevision: string; run: { runStatus: string } }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/repair/apply`,
      {}
    );
    assert.equal(apply1.status, 200);
    assert.equal(apply1.data.nextRevision, 'v2');
    assert.equal(apply1.data.run.runStatus, 'RUNNING');

    const verifyV2 = await apiJson<{
      verification: { passed: number; failed: number };
      activeProposal: { id: string } | null;
    }>(ctx.baseUrl, 'POST', `/api/runs/${runId}/verify`, {});
    assert.equal(verifyV2.status, 200);
    assert.equal(verifyV2.data.verification.passed, 28);
    assert.equal(verifyV2.data.verification.failed, 2);
    assert.equal(verifyV2.data.activeProposal?.id, 'REP-02');

    // 8. Apply REP-02 -> v3 -> Verify v3 -> 30/30 pass
    const apply2 = await apiJson<{ nextRevision: string }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/repair/apply`,
      {}
    );
    assert.equal(apply2.status, 200);
    assert.equal(apply2.data.nextRevision, 'v3');

    const verifyV3 = await apiJson<{
      verification: { passed: number; failed: number };
      run: { runStatus: string; repairHistory: Array<{ state: string }> };
    }>(ctx.baseUrl, 'POST', `/api/runs/${runId}/verify`, {});
    assert.equal(verifyV3.status, 200);
    assert.equal(verifyV3.data.verification.passed, 30);
    assert.equal(verifyV3.data.verification.failed, 0);
    assert.equal(verifyV3.data.run.runStatus, 'VERIFIED_SCOPED');
    assert.equal(verifyV3.data.run.repairHistory[1].state, 'verified-rerun');

    // 9. Approve scoped build
    const approved = await apiJson<{ run: { approved: boolean } }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/approve`,
      {}
    );
    assert.equal(approved.status, 200);
    assert.equal(approved.data.run.approved, true);

    // 10. Receipt stays UNSIGNED by default, and Ed25519 sign/verify works + detects tampering
    const unsignedReceiptRes = await apiJson<{
      receipt: { status: string; ed25519: { signatureStatus: string } };
    }>(ctx.baseUrl, 'GET', `/api/runs/${runId}/receipt`);
    assert.equal(unsignedReceiptRes.status, 200);
    assert.equal(unsignedReceiptRes.data.receipt.status, 'VERIFIED_SCOPED');
    assert.equal(unsignedReceiptRes.data.receipt.ed25519.signatureStatus, 'UNSIGNED');

    const signedRes = await apiJson<{ signedReceipt: SignedVerificationReceipt }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/receipt/sign`,
      { signerIdentity: 'ci-verifier@coldboot' }
    );
    assert.equal(signedRes.status, 200);
    assert.equal(signedRes.data.signedReceipt.ed25519.signatureStatus, 'SIGNED');

    const verifySigOk = await apiJson<{ valid: boolean }>(
      ctx.baseUrl,
      'POST',
      '/api/receipts/verify',
      { signedReceipt: signedRes.data.signedReceipt }
    );
    assert.equal(verifySigOk.status, 200);
    assert.equal(verifySigOk.data.valid, true);

    const tampered = structuredClone(signedRes.data.signedReceipt);
    tampered.verification.matches = 999;
    const verifySigTampered = await apiJson<{ valid: boolean; payloadSha256Matches: boolean }>(
      ctx.baseUrl,
      'POST',
      '/api/receipts/verify',
      { signedReceipt: tampered }
    );
    assert.equal(verifySigTampered.status, 200);
    assert.equal(verifySigTampered.data.valid, false);
    assert.equal(verifySigTampered.data.payloadSha256Matches, false);

    // 11. Verify persistence across RunStore reload
    const reloadedStore = new RunStore({ ...loadConfig(), dataDir: ctx.dataDir });
    const reloaded = await reloadedStore.getRun(runId);
    assert.equal(reloaded.approved, true);
    assert.equal(reloaded.verification?.passed, 30);
  } finally {
    await ctx.close();
  }
});

test('validation guards, MCP approval policy, JSON-RPC, and SMT-LIB2 endpoints work properly', async () => {
  const ctx = await startTestServer();
  try {
    // Seeded full demo run
    const created = await apiJson<{ run: { runId: string; buildCheck: { passed: boolean } } }>(
      ctx.baseUrl,
      'POST',
      '/api/runs',
      { seedDemo: 'full' }
    );
    assert.equal(created.status, 201);
    const runId = created.data.run.runId;
    assert.equal(created.data.run.buildCheck.passed, true);

    // Unsafe compiler flag rejected
    const badFlag = await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/build-check`, {
      compilerFlags: '-std=ibm; rm -rf /',
    });
    assert.equal(badFlag.status, 400);

    // Path traversal filename rejected
    const badFilename = await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/files`, {
      name: '../../etc/passwd.cbl',
      kind: 'cbl',
      content: 'IDENTIFICATION DIVISION.',
    });
    assert.equal(badFilename.status, 400);

    // Prepare analysis -> generation -> verification for MCP test
    await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/analyze`, {});
    await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/generate`, {});
    await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/verify`, {});

    // MCP tools list via JSON-RPC
    const rpcList = await apiJson<{ result: { tools: unknown[] } }>(
      ctx.baseUrl,
      'POST',
      '/api/mcp/rpc',
      { jsonrpc: '2.0', id: 1, method: 'tools/list' }
    );
    assert.equal(rpcList.status, 200);
    assert.equal(rpcList.data.result.tools.length, 4);

    // MCP patch without humanApproved=true is blocked by policy
    const mcpBlocked = await apiJson<{ record: { status: string } }>(
      ctx.baseUrl,
      'POST',
      '/api/mcp/invoke',
      { toolName: 'apply_bounded_go_patch', args: { runId, humanApproved: false } }
    );
    assert.equal(mcpBlocked.status, 200);
    assert.equal(mcpBlocked.data.record.status, 'blocked');

    // MCP patch with humanApproved=true succeeds
    const mcpApplied = await apiJson<{
      record: { status: string };
      output: { nextRevision: string };
    }>(ctx.baseUrl, 'POST', '/api/mcp/invoke', {
      toolName: 'apply_bounded_go_patch',
      args: { runId, humanApproved: true },
    });
    assert.equal(mcpApplied.status, 200);
    assert.equal(mcpApplied.data.record.status, 'success');
    assert.equal(mcpApplied.data.output.nextRevision, 'v2');

    // SMT-LIB2 check returns valid script
    const smtRes = await apiJson<{ smtLib2: string; status: string }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/smt-check`,
      {}
    );
    assert.equal(smtRes.status, 200);
    assert.ok(smtRes.data.smtLib2.includes('(check-sat)'));

    // Stateless verify endpoint
    const statelessVerify = await apiJson<{ summary: { passed: number; failed: number } }>(
      ctx.baseUrl,
      'POST',
      '/api/verify',
      { revision: 'v3' }
    );
    assert.equal(statelessVerify.status, 200);
    assert.equal(statelessVerify.data.summary.passed, 30);
    assert.equal(statelessVerify.data.summary.failed, 0);

    // Custom non-LOANACC COBOL analysis & generation fallback
    const customAnalyze = await apiJson<{
      analysis: { rules: unknown[]; source: string };
      generation: { goCode: string };
    }>(ctx.baseUrl, 'POST', '/api/generate', {
      files: [
        {
          name: 'CUSTOMCALC.cbl',
          kind: 'cbl',
          content: `       IDENTIFICATION DIVISION.
       PROGRAM-ID. CUSTOMCALC.
       PROCEDURE DIVISION.
       0000-MAIN.
           GOBACK.`,
        },
      ],
    });
    assert.equal(customAnalyze.status, 200);
    assert.ok(customAnalyze.data.generation.goCode.includes('package customcalc'));
    assert.equal(customAnalyze.data.analysis.source, 'deterministic');

    // Removing a file clears downstream buildCheck
    const delFile = await apiJson<{ run: { buildCheck: unknown; stagedFiles: unknown[] } }>(
      ctx.baseUrl,
      'DELETE',
      `/api/runs/${runId}/files/cpy-loanrec.cpy`
    );
    assert.equal(delFile.status, 200);
    assert.equal(delFile.data.run.buildCheck, null);
    assert.equal(delFile.data.run.stagedFiles.length, 1);
  } finally {
    await ctx.close();
  }
});

test('MCP rerun gate, generation sha256 update, and RFC 8785 receipt canonicalization', async () => {
  const ctx = await startTestServer();
  try {
    const created = await apiJson<{ run: { runId: string } }>(ctx.baseUrl, 'POST', '/api/runs', {
      seedDemo: 'full',
    });
    const runId = created.data.run.runId;
    await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/analyze`, {});
    const genV1 = await apiJson<{ generation: { sha256: string } }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/generate`,
      {}
    );
    const v1Sha = genV1.data.generation.sha256;
    await apiJson(ctx.baseUrl, 'POST', `/api/runs/${runId}/verify`, {});

    // Apply REP-01 via MCP -> updates sha256/shortSha and blocks stacking before rerun
    const patch1 = await apiJson<{ record: { status: string }; output: { nextRevision: string } }>(
      ctx.baseUrl,
      'POST',
      '/api/mcp/invoke',
      { toolName: 'apply_bounded_go_patch', args: { runId, humanApproved: true } }
    );
    assert.equal(patch1.data.record.status, 'success');
    assert.equal(patch1.data.output.nextRevision, 'v2');

    const afterPatch1 = await apiJson<{
      run: { generation: { sha256: string; shortSha: string } };
    }>(ctx.baseUrl, 'GET', `/api/runs/${runId}`);
    assert.notEqual(afterPatch1.data.run.generation.sha256, v1Sha);
    assert.equal(
      afterPatch1.data.run.generation.shortSha,
      afterPatch1.data.run.generation.sha256.slice(0, 10)
    );

    const stackedPatch = await apiJson<{ record: { status: string } }>(
      ctx.baseUrl,
      'POST',
      '/api/mcp/invoke',
      { toolName: 'apply_bounded_go_patch', args: { runId, humanApproved: true } }
    );
    assert.equal(stackedPatch.data.record.status, 'blocked');

    // Re-verify via MCP -> updates repairHistory, activeProposal, and receipt
    const rerun = await apiJson<{ record: { status: string } }>(
      ctx.baseUrl,
      'POST',
      '/api/mcp/invoke',
      { toolName: 'oracle_run_go_vectors', args: { runId } }
    );
    assert.equal(rerun.data.record.status, 'success');

    const afterRerun = await apiJson<{
      run: {
        pendingAppliedRevision: boolean;
        repairHistory: Array<{ state: string; afterPassCount: number | null }>;
        activeProposal: { id: string } | null;
        receipt: { artefacts: { targetRevision: string } } | null;
      };
    }>(ctx.baseUrl, 'GET', `/api/runs/${runId}`);
    assert.equal(afterRerun.data.run.pendingAppliedRevision, false);
    assert.equal(afterRerun.data.run.repairHistory[0].state, 'verified-rerun');
    assert.equal(afterRerun.data.run.repairHistory[0].afterPassCount, 28);
    assert.equal(afterRerun.data.run.activeProposal?.id, 'REP-02');
    assert.equal(afterRerun.data.run.receipt?.artefacts.targetRevision, 'v2');

    // Sign receipt and verify that reordered JSON keys still verify (RFC 8785 JCS)
    const signedRes = await apiJson<{ signedReceipt: SignedVerificationReceipt }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/receipt/sign`,
      { signerIdentity: 'jcs-test@coldboot' }
    );
    const signed = signedRes.data.signedReceipt;
    const reordered = {
      ed25519: signed.ed25519,
      status: signed.status,
      verification: {
        scopeNote: signed.verification.scopeNote,
        comparisonPolicy: signed.verification.comparisonPolicy,
        passRatio: signed.verification.passRatio,
        mismatches: signed.verification.mismatches,
        matches: signed.verification.matches,
        vectorsExecuted: signed.verification.vectorsExecuted,
      },
      repairProvenance: signed.repairProvenance,
      artefacts: signed.artefacts,
      executionEnvironment: signed.executionEnvironment,
      languagePair: signed.languagePair,
      generatedAt: signed.generatedAt,
      projectName: signed.projectName,
      runId: signed.runId,
    };
    const verifiedReordered = await apiJson<{ valid: boolean; payloadSha256Matches: boolean }>(
      ctx.baseUrl,
      'POST',
      '/api/receipts/verify',
      { signedReceipt: reordered }
    );
    assert.equal(verifiedReordered.data.payloadSha256Matches, true);
    assert.equal(verifiedReordered.data.valid, true);
  } finally {
    await ctx.close();
  }
});

test('diagnostic edge cases: multi-copybook, fixed-format COPY, overflow attribution, negative termMonths, validation guards, and zero-float cobolrt', async () => {
  const { GO_COBOLRT_SOURCE, executeServerVerificationDiamond } = await import('./services/oracle.ts');
  assert.equal(/\bfloat(?:32|64)\b/.test(GO_COBOLRT_SOURCE), false);

  const ctx = await startTestServer();
  try {
    // 1. Validation guards: array JSON body, non-string projectName, NaN numeric fields -> 400 (never 500)
    const arrayBody = await apiJson(ctx.baseUrl, 'POST', '/api/runs', ['not-an-object']);
    assert.equal(arrayBody.status, 400);

    const badProjectName = await apiJson(ctx.baseUrl, 'POST', '/api/runs', { projectName: 123 });
    assert.equal(badProjectName.status, 400);

    // 2. Fixed-format COBOL + nested COPY + multiple copybooks staged together
    const created = await apiJson<{ run: { runId: string } }>(ctx.baseUrl, 'POST', '/api/runs', {});
    const runId = created.data.run.runId;

    const fixedCbl = [
      '000100 IDENTIFICATION DIVISION.',
      '000200 PROGRAM-ID. FIXEDTEST.',
      '000300*    COPY IGNOREDBYCOMMENT.',
      '000400     COPY LOANREC.',
      "000500     COPY 'AUDITREC'.",
      '000600 PROCEDURE DIVISION.',
      '000700     GOBACK.',
    ].join('\n');

    const staged = await apiJson<{ run: { stagedFiles: Array<{ name: string }> } }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${runId}/files`,
      {
        files: [
          { name: 'FIXEDTEST.cbl', kind: 'cbl', content: fixedCbl },
          {
            name: 'LOANREC.cpy',
            kind: 'cpy',
            content: '       01  LOAN-IN.\n           COPY SUBREC.',
          },
          { name: 'AUDITREC.cpy', kind: 'cpy', content: '       01  AUDIT-REC PIC X(8).' },
        ],
      }
    );
    assert.equal(staged.status, 200);
    assert.equal(staged.data.run.stagedFiles.length, 3);

    const blocked = await apiJson<{
      buildCheck: {
        passed: boolean;
        referencedCopybooks: string[];
        blockers: Array<{ missingCopybook: string }>;
      };
    }>(ctx.baseUrl, 'POST', `/api/runs/${runId}/build-check`, {});
    assert.equal(blocked.data.buildCheck.passed, false);
    assert.deepEqual(
      blocked.data.buildCheck.blockers.map((b) => b.missingCopybook),
      ['SUBREC.cpy']
    );
    assert.equal(blocked.data.buildCheck.referencedCopybooks.includes('IGNOREDBYCOMMENT'), false);

    // 3. Negative termMonths parity on v3 + bad vector validation -> 400
    const loanRun = await apiJson<{ run: { runId: string } }>(ctx.baseUrl, 'POST', '/api/runs', {
      seedDemo: 'full',
    });
    const loanRunId = loanRun.data.run.runId;
    await apiJson(ctx.baseUrl, 'POST', `/api/runs/${loanRunId}/analyze`, {});
    await apiJson(ctx.baseUrl, 'POST', `/api/runs/${loanRunId}/generate`, { revision: 'v3' });

    const badVector = await apiJson(ctx.baseUrl, 'POST', `/api/runs/${loanRunId}/verify`, {
      vectors: [{ input: { principal: 100, annualRate: 'bad', termMonths: 12, daysLate: 0 } }],
    });
    assert.equal(badVector.status, 400);

    const negTerm = await apiJson<{ verification: { passed: number; failed: number } }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${loanRunId}/verify`,
      {
        vectors: [
          {
            id: 'TV-NEG-TERM',
            name: 'Negative term',
            category: 'Zero / Floor',
            purpose: 'Negative term months parity',
            input: { principal: 100, annualRate: 0.1, termMonths: -5, daysLate: 20 },
          },
        ],
      }
    );
    assert.equal(negTerm.status, 200);
    assert.equal(negTerm.data.verification.passed, 1);
    assert.equal(negTerm.data.verification.failed, 0);

    // 4. Overflow (ON SIZE ERROR) mismatch attributes RULE-05 instead of RULE-04
    const brokenOverflowGo = (await import('../web/src/engine/sampleSlice.ts')).GENERATED_GO_REVISIONS.v3.replace(
      'if total.ExceedsMax9V2() {',
      'if false && total.ExceedsMax9V2() {'
    );
    const overflowOut = await executeServerVerificationDiamond({
      revision: 'v3',
      goCode: brokenOverflowGo,
      config: ctx.config,
    });
    const tv29 = overflowOut.summary.results.find((r) => r.vector.id === 'TV-29');
    assert.equal(tv29?.passed, false);
    assert.equal(tv29?.mismatchCauseRuleId, 'RULE-05');

    // 5. Tampered publicKeyFingerprint fails receipt verification
    const signedRes = await apiJson<{ signedReceipt: SignedVerificationReceipt }>(
      ctx.baseUrl,
      'POST',
      `/api/runs/${loanRunId}/receipt/sign`,
      { signerIdentity: 'audit@coldboot' }
    );
    const tamperedFp = structuredClone(signedRes.data.signedReceipt);
    tamperedFp.ed25519.publicKeyFingerprint = 'sha256:0000000000000000';
    const verifyTampered = await apiJson<{ valid: boolean }>(
      ctx.baseUrl,
      'POST',
      '/api/receipts/verify',
      { signedReceipt: tamperedFp }
    );
    assert.equal(verifyTampered.data.valid, false);
  } finally {
    await ctx.close();
  }
});
