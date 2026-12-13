import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOUNDARY_TEST_VECTORS,
  DEFAULT_COMPILER_FLAGS,
  GENERATED_GO_REVISIONS,
  SAMPLE_COBOL_FILENAME,
  SAMPLE_COBOL_SOURCE,
  SAMPLE_COPYBOOK_FILENAME,
  SAMPLE_COPYBOOK_SOURCE,
} from './sampleSlice.ts';
import {
  buildVerificationReceipt,
  computeSha256Hex,
  createStagedFile,
  evaluateCobolOracle,
  executeVerificationDiamond,
  runBuildParityCheck,
} from './verification.ts';

test('build parity gate blocks when COPY LOANREC copybook is missing', () => {
  const cblOnly = [
    createStagedFile(SAMPLE_COBOL_FILENAME, 'cbl', SAMPLE_COBOL_SOURCE, 'prepared-demo'),
  ];
  const result = runBuildParityCheck(cblOnly, DEFAULT_COMPILER_FLAGS);
  assert.equal(result.passed, false);
  assert.equal(result.blockers.length, 1);
  assert.equal(result.blockers[0].code, 'MISSING_SYSLIB_COPYBOOK');
  assert.equal(result.blockers[0].missingCopybook, 'LOANREC.cpy');
  assert.equal(result.blockers[0].referencedAtLine, 18);
});

test('build parity gate passes when both LOANACC.cbl and LOANREC.cpy are staged', () => {
  const both = [
    createStagedFile(SAMPLE_COBOL_FILENAME, 'cbl', SAMPLE_COBOL_SOURCE, 'prepared-demo'),
    createStagedFile(SAMPLE_COPYBOOK_FILENAME, 'cpy', SAMPLE_COPYBOOK_SOURCE, 'prepared-demo'),
  ];
  const result = runBuildParityCheck(both, DEFAULT_COMPILER_FLAGS);
  assert.equal(result.passed, true);
  assert.equal(result.blockers.length, 0);
  assert.deepEqual(result.resolvedCopybooks, ['LOANREC']);
});

test('COBOL oracle preserves IBM ROUNDED half-up and ON SIZE ERROR semantics', () => {
  // Even-cent midpoint 2.505 -> IBM ROUNDED = 2.51
  const midpoint = evaluateCobolOracle({
    principal: 100.2,
    annualRate: 0.025,
    termMonths: 12,
    daysLate: 0,
  });
  assert.equal(midpoint.interest, 2.51);
  assert.equal(midpoint.totalDue, 102.71);
  assert.equal(midpoint.sizeError, false);

  // Exact $10,000.00 tier boundary at day 16 -> $50.00 HIGH_BALANCE
  const tier = evaluateCobolOracle({
    principal: 10000.0,
    annualRate: 0.05,
    termMonths: 12,
    daysLate: 16,
  });
  assert.equal(tier.lateFee, 50.0);
  assert.equal(tier.tierApplied, 'HIGH_BALANCE');

  // Size overflow above 999,999,999.99
  const overflow = evaluateCobolOracle({
    principal: 999999999.99,
    annualRate: 0.0,
    termMonths: 12,
    daysLate: 20,
  });
  assert.equal(overflow.sizeError, true);
  assert.equal(overflow.tierApplied, 'OVERFLOW');
  assert.equal(overflow.totalDue, 0);
});

test('Verification Diamond detects exact mismatches across Go revisions v1 -> v2 -> v3', () => {
  assert.equal(BOUNDARY_TEST_VECTORS.length, 30);

  // v1 has both rounding (3 vectors) and tier boundary (2 vectors) bugs => 25/30 pass, 5 fail
  const v1 = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v1');
  assert.equal(v1.total, 30);
  assert.equal(v1.passed, 25);
  assert.equal(v1.failed, 5);
  assert.deepEqual(
    v1.results.filter((r) => !r.passed).map((r) => r.vector.id),
    ['TV-07', 'TV-14', 'TV-19', 'TV-22', 'TV-26']
  );

  // v2 fixes RoundHalfUp => 28/30 pass, 2 tier boundary mismatches remain
  const v2 = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v2');
  assert.equal(v2.passed, 28);
  assert.equal(v2.failed, 2);
  assert.deepEqual(
    v2.results.filter((r) => !r.passed).map((r) => r.vector.id),
    ['TV-19', 'TV-26']
  );

  // v3 fixes >= 10000.00 => 30/30 pass
  const v3 = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v3');
  assert.equal(v3.passed, 30);
  assert.equal(v3.failed, 0);
  assert.equal(v3.passRatioPercent, 100);
});

test('Verification receipt stays honest on failing runs and keeps Ed25519 UNSIGNED', () => {
  const cbl = createStagedFile(SAMPLE_COBOL_FILENAME, 'cbl', SAMPLE_COBOL_SOURCE, 'prepared-demo');
  const cpy = createStagedFile(SAMPLE_COPYBOOK_FILENAME, 'cpy', SAMPLE_COPYBOOK_SOURCE, 'prepared-demo');

  // Known SHA-256 vector check for empty string
  assert.equal(
    computeSha256Hex(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );

  const v1 = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v1');
  const failingReceipt = buildVerificationReceipt({
    runId: 'RUN-041',
    projectName: 'Legacy Modernization · LOANACC',
    sourceFile: cbl,
    copybookFile: cpy,
    goCode: GENERATED_GO_REVISIONS.v1,
    verification: v1,
    repairHistory: [],
  });
  assert.equal(failingReceipt.status, 'FAILED_MISMATCHES');
  assert.equal(failingReceipt.ed25519.signatureStatus, 'UNSIGNED');
  assert.equal(failingReceipt.ed25519.capabilityStatus, 'Planned');

  const v3 = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v3');
  const passingReceipt = buildVerificationReceipt({
    runId: 'RUN-041',
    projectName: 'Legacy Modernization · LOANACC',
    sourceFile: cbl,
    copybookFile: cpy,
    goCode: GENERATED_GO_REVISIONS.v3,
    verification: v3,
    repairHistory: [],
  });
  assert.equal(passingReceipt.status, 'VERIFIED_SCOPED');
  assert.equal(passingReceipt.verification.matches, 30);
  assert.equal(passingReceipt.ed25519.signatureStatus, 'UNSIGNED');

  const noCopybookReceipt = buildVerificationReceipt({
    runId: 'RUN-042',
    projectName: 'Standalone COBOL',
    sourceFile: cbl,
    copybookFile: null,
    goCode: GENERATED_GO_REVISIONS.v3,
    verification: v3,
    repairHistory: [],
  });
  assert.equal(noCopybookReceipt.artefacts.copybookFile, 'NONE');
  assert.equal(noCopybookReceipt.artefacts.copybookSha256, computeSha256Hex(''));
});

test('build parity gate handles fixed-format COBOL sequence numbers, comments, quoted COPY, and nested copybooks', () => {
  const fixedCbl = createStagedFile(
    'FIXED.cbl',
    'cbl',
    [
      '000100 IDENTIFICATION DIVISION.',
      '000200 PROGRAM-ID. FIXED.',
      '000300*    COPY COMMENTEDOUT.',
      '000400     COPY LOANREC.',
      "000500     COPY 'AUDITREC'.",
      '000600 PROCEDURE DIVISION.',
      '000700     GOBACK.',
    ].join('\n'),
    'user-upload'
  );
  const loanRec = createStagedFile(
    'LOANREC.cpy',
    'cpy',
    '       01  LOAN-IN.\n           COPY SUBREC.',
    'user-upload'
  );
  const auditRec = createStagedFile('AUDITREC.cpy', 'cpy', '       01  AUDIT PIC X.', 'user-upload');

  const blocked = runBuildParityCheck([fixedCbl, loanRec, auditRec], DEFAULT_COMPILER_FLAGS);
  assert.equal(blocked.passed, false);
  assert.equal(blocked.referencedCopybooks.includes('COMMENTEDOUT'), false);
  assert.deepEqual(
    blocked.blockers.map((b) => b.missingCopybook),
    ['SUBREC.cpy']
  );

  const subRec = createStagedFile('SUBREC.cpy', 'cpy', '       05  SUB PIC X.', 'user-upload');
  const passed = runBuildParityCheck([fixedCbl, loanRec, auditRec, subRec], DEFAULT_COMPILER_FLAGS);
  assert.equal(passed.passed, true);
  assert.deepEqual(passed.resolvedCopybooks, ['LOANREC', 'AUDITREC', 'SUBREC']);
});

test('apiClient surfaces readable ApiError when server returns non-JSON 502 text', async () => {
  const { checkHealth, ApiError } = await import('./apiClient.ts');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('Bad Gateway: upstream unavailable', {
      status: 502,
      statusText: 'Bad Gateway',
      headers: { 'Content-Type': 'text/plain' },
    });
  try {
    await assert.rejects(
      () => checkHealth(),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 502 &&
        err.message.includes('Bad Gateway')
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
