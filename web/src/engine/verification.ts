import type {
  BuildBlocker,
  BuildCheckResult,
  FieldDelta,
  GoRevision,
  OracleOutput,
  RepairAttemptRecord,
  StagedFile,
  TestVectorInput,
  TestVectorSpec,
  VerificationReceiptData,
  VerificationSummary,
  VectorVerificationResult,
} from './types.ts';

const MAX_PIC_9V2_CENTS = 99999999999n; // 999,999,999.99 in cents
const HIGH_BALANCE_LIMIT_CENTS = 1000000n; // 10,000.00 in cents
const STANDARD_LATE_FEE_CENTS = 2500n; // 25.00 in cents
const HIGH_BALANCE_LATE_FEE_CENTS = 5000n; // 50.00 in cents

/**
 * Pure deterministic SHA-256 implementation (synchronous, works in Node tests & browser)
 * so artefact hashes on header & verification receipt are real digests of the actual text.
 */
export function computeSha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function createStagedFile(
  name: string,
  kind: 'cbl' | 'cpy',
  content: string,
  sourceOrigin: 'prepared-demo' | 'user-upload'
): StagedFile {
  const sha256 = computeSha256Hex(content);
  return {
    id: `${kind}-${name.toLowerCase()}`,
    name,
    kind,
    content,
    sizeBytes: new TextEncoder().encode(content).length,
    sha256,
    shortSha: sha256.slice(0, 10),
    sourceOrigin,
  };
}

const COPY_REGEX = /^\s*COPY\s+['"]?([A-Z0-9_-]+)['"]?(?:\s+(?:IN|OF|REPLACING)\b|\s*\.|\s*$)/i;
const FIXED_SEQ_PREFIX_REGEX = /^\d{6}([ \t].*)$/;

function extractCopyReferences(content: string): Array<{ line: number; copyName: string }> {
  const refs: Array<{ line: number; copyName: string }> = [];
  const lines = content.split(/\r?\n/);
  lines.forEach((lineText, idx) => {
    if (
      lineText.length >= 7 &&
      (lineText[6] === '*' || lineText[6] === '/') &&
      (lineText.slice(0, 6).trim() === '' || /^\d{6}$/.test(lineText.slice(0, 6)))
    ) {
      return;
    }
    if (lineText.trimStart().startsWith('*')) return;
    const seqMatch = lineText.match(FIXED_SEQ_PREFIX_REGEX);
    const normalized = seqMatch ? seqMatch[1] : lineText;
    const match = normalized.match(COPY_REGEX);
    if (match) {
      refs.push({ line: idx + 1, copyName: match[1].toUpperCase() });
    }
  });
  return refs;
}

/**
 * Stage 02 Build-Parity Gate:
 * Parses COBOL COPY statements from staged .cbl and .cpy files and verifies every referenced
 * copybook exists in SYSLIB (.cpy staged files). Missing copybooks hard-block downstream stages.
 */
export function runBuildParityCheck(
  files: StagedFile[],
  compilerFlags: string,
  nowIso = new Date().toISOString()
): BuildCheckResult {
  const cblFiles = files.filter((f) => f.kind === 'cbl');
  const cpyFiles = files.filter((f) => f.kind === 'cpy');

  const availableCopybooks = new Set(
    cpyFiles.map((f) => f.name.replace(/\.cpy$/i, '').toUpperCase())
  );

  const blockers: BuildBlocker[] = [];
  const referencedCopybooks: string[] = [];
  const resolvedCopybooks: string[] = [];

  if (cblFiles.length === 0) {
    blockers.push({
      code: 'NO_COBOL_SOURCE',
      missingCopybook: 'LOANACC.cbl',
      referencedInFile: 'Workspace Input',
      referencedAtLine: 0,
      explanation: 'No primary COBOL source unit (.cbl) is staged. Build parity requires at least one compilable program unit.',
      recommendedAction: 'Stage LOANACC.cbl or upload a .cbl source file.',
    });
  }

  for (const file of [...cblFiles, ...cpyFiles]) {
    for (const { line, copyName } of extractCopyReferences(file.content)) {
      if (!referencedCopybooks.includes(copyName)) {
        referencedCopybooks.push(copyName);
      }
      if (availableCopybooks.has(copyName)) {
        if (!resolvedCopybooks.includes(copyName)) {
          resolvedCopybooks.push(copyName);
        }
      } else {
        blockers.push({
          code: 'MISSING_SYSLIB_COPYBOOK',
          missingCopybook: `${copyName}.cpy`,
          referencedInFile: file.name,
          referencedAtLine: line,
          explanation: `Preprocess gate (cobc -E ${compilerFlags.trim()}) halted: ${file.name} line ${line} declares "COPY ${copyName}." which cannot be resolved in SYSLIB. ColdBoot refuses to guess record layouts.`,
          recommendedAction: `Stage ${copyName}.cpy into Copybooks (SYSLIB) and rerun Build Check.`,
        });
      }
    }
  }

  const passed = blockers.length === 0;
  return {
    passed,
    checkedAt: nowIso,
    compilerFlags: compilerFlags.trim() || '-std=ibm -ftruncate',
    referencedCopybooks,
    resolvedCopybooks,
    blockers,
    summary: passed
      ? `Build parity confirmed: ${cblFiles.length} program unit and ${resolvedCopybooks.length} SYSLIB copybook(s) resolved under (${compilerFlags.trim() || '-std=ibm -ftruncate'}).`
      : `Build parity blocked: ${blockers.length} prerequisite failure(s) must be resolved before analysis.`,
  };
}

function toCents(amount: number): bigint {
  return BigInt(Math.round(amount * 100));
}

function toRateScaled5(rate: number): bigint {
  return BigInt(Math.round(rate * 100000));
}

function centsToDollars(cents: bigint): number {
  return Number(cents) / 100;
}

/**
 * Exact integer fixed-point division rounding to cents:
 * numerator / denominator where denominator = 12 * 100000 = 1,200,000
 */
function divideRoundedCents(
  numerator: bigint,
  denominator: bigint,
  mode: 'half-up' | 'half-even'
): bigint {
  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const twiceRem = remainder * 2n;

  let rounded = quotient;
  if (twiceRem > denominator) {
    rounded = quotient + 1n;
  } else if (twiceRem === denominator) {
    if (mode === 'half-up') {
      rounded = quotient + 1n;
    } else {
      // Half-Even (banker's rounding): round to nearest even digit
      if (quotient % 2n !== 0n) {
        rounded = quotient + 1n;
      }
    }
  }
  return negative ? -rounded : rounded;
}

/**
 * Oracle Lane A: Immutable IBM COBOL Reference Semantics for LOANACC.cbl
 * Uses exact COMP-3 BigInt decimal arithmetic, IBM ROUNDED (half-away-from-zero),
 * inclusive >= 10000.00 high-balance threshold, and PIC S9(9)V99 ON SIZE ERROR guard.
 */
export function evaluateCobolOracle(input: TestVectorInput): OracleOutput {
  const principalCents = toCents(input.principal);
  if (principalCents <= 0n || input.termMonths <= 0) {
    return {
      interest: 0,
      lateFee: 0,
      totalDue: 0,
      sizeError: false,
      tierApplied: 'STANDARD',
    };
  }

  const rateScaled = toRateScaled5(input.annualRate);
  const numerator = principalCents * rateScaled * BigInt(input.termMonths);
  const denominator = 12n * 100000n;
  const interestCents = divideRoundedCents(numerator, denominator, 'half-up');

  if (interestCents > MAX_PIC_9V2_CENTS) {
    return {
      interest: 0,
      lateFee: 0,
      totalDue: 0,
      sizeError: true,
      tierApplied: 'OVERFLOW',
    };
  }

  let lateFeeCents = 0n;
  let tierApplied: OracleOutput['tierApplied'] = 'STANDARD';

  if (input.daysLate > 15) {
    if (principalCents >= HIGH_BALANCE_LIMIT_CENTS) {
      lateFeeCents = HIGH_BALANCE_LATE_FEE_CENTS;
      tierApplied = 'HIGH_BALANCE';
    } else {
      lateFeeCents = STANDARD_LATE_FEE_CENTS;
      tierApplied = 'STANDARD';
    }
  }

  const totalCents = principalCents + interestCents + lateFeeCents;
  if (totalCents > MAX_PIC_9V2_CENTS) {
    return {
      interest: centsToDollars(interestCents),
      lateFee: centsToDollars(lateFeeCents),
      totalDue: 0,
      sizeError: true,
      tierApplied: 'OVERFLOW',
    };
  }

  return {
    interest: centsToDollars(interestCents),
    lateFee: centsToDollars(lateFeeCents),
    totalDue: centsToDollars(totalCents),
    sizeError: false,
    tierApplied,
  };
}

/**
 * Oracle Lane B: Generated Go Target Semantics across revisions v1, v2, v3
 * - v1: RoundHalfEven (bug on RULE-03) + strict Gt(10000.00) (bug on RULE-04)
 * - v2: RoundHalfUp (fixed RULE-03) + strict Gt(10000.00) (remaining bug on RULE-04)
 * - v3: RoundHalfUp + Gte(10000.00) (both bugs repaired -> 30/30 match)
 */
export function evaluateGoRevision(
  input: TestVectorInput,
  revision: GoRevision
): OracleOutput {
  const principalCents = toCents(input.principal);
  if (principalCents <= 0n || input.termMonths <= 0) {
    return {
      interest: 0,
      lateFee: 0,
      totalDue: 0,
      sizeError: false,
      tierApplied: 'STANDARD',
    };
  }

  const rateScaled = toRateScaled5(input.annualRate);
  const numerator = principalCents * rateScaled * BigInt(input.termMonths);
  const denominator = 12n * 100000n;
  const roundingMode = revision === 'v1' ? 'half-even' : 'half-up';
  const interestCents = divideRoundedCents(numerator, denominator, roundingMode);

  if (interestCents > MAX_PIC_9V2_CENTS) {
    return {
      interest: 0,
      lateFee: 0,
      totalDue: 0,
      sizeError: true,
      tierApplied: 'OVERFLOW',
    };
  }

  let lateFeeCents = 0n;
  let tierApplied: OracleOutput['tierApplied'] = 'STANDARD';

  if (input.daysLate > 15) {
    const isHighBalance =
      revision === 'v3'
        ? principalCents >= HIGH_BALANCE_LIMIT_CENTS
        : principalCents > HIGH_BALANCE_LIMIT_CENTS;

    if (isHighBalance) {
      lateFeeCents = HIGH_BALANCE_LATE_FEE_CENTS;
      tierApplied = 'HIGH_BALANCE';
    } else {
      lateFeeCents = STANDARD_LATE_FEE_CENTS;
      tierApplied = 'STANDARD';
    }
  }

  const totalCents = principalCents + interestCents + lateFeeCents;
  if (totalCents > MAX_PIC_9V2_CENTS) {
    return {
      interest: centsToDollars(interestCents),
      lateFee: centsToDollars(lateFeeCents),
      totalDue: 0,
      sizeError: true,
      tierApplied: 'OVERFLOW',
    };
  }

  return {
    interest: centsToDollars(interestCents),
    lateFee: centsToDollars(lateFeeCents),
    totalDue: centsToDollars(totalCents),
    sizeError: false,
    tierApplied,
  };
}

export function formatMoney(value: number): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Executes both Oracle Lane A (COBOL) and Oracle Lane B (Go revision) over the exact
 * same boundary test vector suite and computes real field-level diffs and traceability links.
 */
export function executeVerificationDiamond(
  vectors: TestVectorSpec[],
  revision: GoRevision,
  nowIso = new Date().toISOString()
): VerificationSummary {
  const results: VectorVerificationResult[] = vectors.map((vector) => {
    const cobolOutput = evaluateCobolOracle(vector.input);
    const goOutput = evaluateGoRevision(vector.input, revision);

    const deltas: FieldDelta[] = [];

    const interestDelta = Number((goOutput.interest - cobolOutput.interest).toFixed(2));
    if (interestDelta !== 0) {
      deltas.push({
        field: 'interest',
        expected: formatMoney(cobolOutput.interest),
        actual: formatMoney(goOutput.interest),
        numericDelta: interestDelta,
      });
    }

    const lateFeeDelta = Number((goOutput.lateFee - cobolOutput.lateFee).toFixed(2));
    if (lateFeeDelta !== 0) {
      deltas.push({
        field: 'lateFee',
        expected: formatMoney(cobolOutput.lateFee),
        actual: formatMoney(goOutput.lateFee),
        numericDelta: lateFeeDelta,
      });
    }

    const totalDelta = Number((goOutput.totalDue - cobolOutput.totalDue).toFixed(2));
    if (totalDelta !== 0) {
      deltas.push({
        field: 'totalDue',
        expected: formatMoney(cobolOutput.totalDue),
        actual: formatMoney(goOutput.totalDue),
        numericDelta: totalDelta,
      });
    }

    if (cobolOutput.sizeError !== goOutput.sizeError) {
      deltas.push({
        field: 'sizeError',
        expected: String(cobolOutput.sizeError),
        actual: String(goOutput.sizeError),
        numericDelta: null,
      });
    }

    const passed = deltas.length === 0 && cobolOutput.tierApplied === goOutput.tierApplied;

    let mismatchCauseRuleId: string | null = null;
    let cobolLine: number | null = null;
    let goLine: number | null = null;

    if (!passed) {
      if (interestDelta !== 0) {
        mismatchCauseRuleId = 'RULE-03';
        cobolLine = 37;
        goLine = 33;
      } else if (cobolOutput.sizeError !== goOutput.sizeError) {
        mismatchCauseRuleId = 'RULE-05';
        cobolLine = 60;
        goLine = 54;
      } else if (lateFeeDelta !== 0 || cobolOutput.tierApplied !== goOutput.tierApplied) {
        mismatchCauseRuleId = 'RULE-04';
        cobolLine = 47;
        goLine = 44;
      } else {
        mismatchCauseRuleId = 'RULE-05';
        cobolLine = 60;
        goLine = 54;
      }
    }

    return {
      vector,
      cobolOutput,
      goOutput,
      passed,
      deltas,
      mismatchCauseRuleId,
      cobolLine,
      goLine,
    };
  });

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  const failedRuleIds = Array.from(
    new Set(
      results
        .map((r) => r.mismatchCauseRuleId)
        .filter((id): id is string => id !== null)
    )
  );

  return {
    revision,
    executedAt: nowIso,
    total: results.length,
    passed: passedCount,
    failed: failedCount,
    passRatioPercent: results.length > 0 ? Number(((passedCount / results.length) * 100).toFixed(1)) : 0,
    comparisonPolicy: 'Exact decimal parity (tolerance = 0.00) + tier & ON SIZE ERROR flag equality',
    scopeStatement: `Results apply strictly to the ${results.length} executed boundary test vectors; finite vector agreement is not a formal mathematical proof over all inputs.`,
    results,
    failedRuleIds,
  };
}

export function buildVerificationReceipt(params: {
  runId: string;
  projectName: string;
  sourceFile: StagedFile;
  copybookFile: StagedFile | null;
  goCode: string;
  verification: VerificationSummary;
  repairHistory: RepairAttemptRecord[];
  maxAttemptsAllowed?: number;
  repairExhausted?: boolean;
  nowIso?: string;
}): VerificationReceiptData {
  const maxAttempts = params.maxAttemptsAllowed ?? 3;
  const goSha = computeSha256Hex(params.goCode);
  const effectiveCopybook: StagedFile = params.copybookFile ?? {
    id: 'cpy-none',
    name: 'NONE',
    kind: 'cpy',
    content: '',
    sizeBytes: 0,
    sha256: computeSha256Hex(''),
    shortSha: computeSha256Hex('').slice(0, 10),
    sourceOrigin: 'user-upload',
  };

  let status: VerificationReceiptData['status'] = 'FAILED_MISMATCHES';
  if (params.verification.failed === 0 && params.verification.total > 0) {
    status = 'VERIFIED_SCOPED';
  } else if (params.repairExhausted) {
    status = 'REPAIR_EXHAUSTED';
  }

  return {
    runId: params.runId,
    projectName: params.projectName,
    generatedAt: params.nowIso ?? new Date().toISOString(),
    languagePair: 'COBOL -> Go',
    executionEnvironment:
      'Deterministic Dual-Evaluator Reference Harness (Browser Sandbox · Prepared LOANACC Slice)',
    status,
    artefacts: {
      sourceFile: params.sourceFile.name,
      sourceSha256: params.sourceFile.sha256,
      copybookFile: effectiveCopybook.name,
      copybookSha256: effectiveCopybook.sha256,
      targetFile: 'loanacc.go',
      targetRevision: params.verification.revision,
      targetSha256: goSha,
    },
    verification: {
      vectorsExecuted: params.verification.total,
      matches: params.verification.passed,
      mismatches: params.verification.failed,
      passRatio: `${params.verification.passed}/${params.verification.total} (${params.verification.passRatioPercent.toFixed(1)}%)`,
      comparisonPolicy: params.verification.comparisonPolicy,
      scopeNote: params.verification.scopeStatement,
    },
    repairProvenance: {
      maxAttemptsAllowed: maxAttempts,
      attemptsUsed: params.repairHistory.length,
      cobolOracleImmutable: true,
      history: params.repairHistory,
    },
    ed25519: {
      capabilityStatus: 'Planned',
      signatureStatus: 'UNSIGNED',
      signerIdentity: 'Not configured (Planned 25-day capability)',
      publicKeyFingerprint: '— (No signing key provisioned)',
      verificationNote:
        'Ed25519 cryptographic signing is planned and not implemented in this build. Receipt is intentionally unsigned.',
    },
  };
}
