import type {
  GoRevision,
  RepairAttemptRecord,
  RepairDiffLine,
  RepairProposal,
  VerificationSummary,
} from '../../web/src/engine/types.ts';
import {
  GENERATED_GO_REVISIONS,
  REPAIR_PROPOSALS,
} from '../../web/src/engine/sampleSlice.ts';
import type { ServerConfig } from '../config.ts';
import { ValidationError } from '../store.ts';
import type { RunSession } from '../types.ts';
import { computeNodeSha256Hex } from './buildParity.ts';
import { generateGeminiJson } from './gemini.ts';

function nextRevisionFor(current: GoRevision): GoRevision {
  if (current === 'v1') return 'v2';
  return 'v3';
}

export async function proposeBoundedGoRepair(params: {
  cobolSource: string;
  goCode: string;
  currentRevision: GoRevision;
  verification: VerificationSummary;
  repairHistory: RepairAttemptRecord[];
  maxAttempts: number;
  config: ServerConfig;
}): Promise<RepairProposal | null> {
  if (params.verification.failed === 0) return null;
  if (params.repairHistory.length >= params.maxAttempts) return null;

  // Deterministic high-precision proposal when matching the LOANACC patterns
  if (
    params.currentRevision === 'v1' &&
    params.goCode.includes('RoundHalfEven(2)') &&
    params.verification.failedRuleIds.includes('RULE-03')
  ) {
    return structuredClone(REPAIR_PROPOSALS.v1);
  }

  if (
    (params.currentRevision === 'v2' || !params.goCode.includes('RoundHalfEven(2)')) &&
    params.goCode.includes('in.Principal.Gt(cobolrt.MustParse("10000.00"))') &&
    params.verification.failedRuleIds.includes('RULE-04')
  ) {
    const base = structuredClone(REPAIR_PROPOSALS.v2);
    return {
      ...base,
      attemptIndex: params.repairHistory.length + 1,
      targetRevision: params.currentRevision,
      nextRevision: nextRevisionFor(params.currentRevision),
    };
  }

  // Fallback to Gemini repair proposal for custom COBOL/Go slices
  if (params.config.geminiApiKey) {
    const failingVectors = params.verification.results
      .filter((r) => !r.passed)
      .slice(0, 8)
      .map((r) => ({
        id: r.vector.id,
        input: r.vector.input,
        cobolOutput: r.cobolOutput,
        goOutput: r.goOutput,
        deltas: r.deltas,
        ruleId: r.mismatchCauseRuleId,
      }));

    try {
      const proposal = await generateGeminiJson<{
        ruleId: string;
        title: string;
        mismatchExplanation: string;
        rationale: string;
        cobolLine: number;
        goLine: number;
        diff: RepairDiffLine[];
      }>({
        config: params.config,
        systemInstruction:
          'You are a bounded Go repair assistant. Propose a minimal Go-side patch ONLY (never modify COBOL). Return strict JSON matching RepairProposal fields.',
        prompt: `Current Go code (revision ${params.currentRevision}):
${params.goCode}

Immutable COBOL oracle reference:
${params.cobolSource}

Failing vectors:
${JSON.stringify(failingVectors, null, 2)}

Return JSON:
{
  "ruleId": "RULE-03",
  "title": string,
  "mismatchExplanation": string,
  "rationale": string,
  "cobolLine": number,
  "goLine": number,
  "diff": [{ "type": "context"|"remove"|"add", "lineNumber": number, "text": string }]
}`,
      });

      if (proposal && Array.isArray(proposal.diff) && proposal.diff.length > 0) {
        return {
          id: `REP-${String(params.repairHistory.length + 1).padStart(2, '0')}`,
          attemptIndex: params.repairHistory.length + 1,
          targetRevision: params.currentRevision,
          nextRevision: nextRevisionFor(params.currentRevision),
          ruleId: proposal.ruleId || params.verification.failedRuleIds[0] || 'RULE-03',
          title: proposal.title || 'Apply bounded Go alignment patch',
          affectedVectorIds: params.verification.results
            .filter((r) => !r.passed)
            .map((r) => r.vector.id),
          mismatchExplanation: proposal.mismatchExplanation || '',
          rationale: proposal.rationale || '',
          cobolLine: proposal.cobolLine || 1,
          goLine: proposal.goLine || 1,
          diff: proposal.diff,
        };
      }
    } catch {
      // Fall through if Gemini fails
    }
  }

  return null;
}

export function applyGoRepairPatch(params: {
  currentGoCode: string;
  proposal: RepairProposal;
  verification: VerificationSummary;
  repairHistory: RepairAttemptRecord[];
  maxAttempts: number;
}): {
  updatedGoCode: string;
  nextRevision: GoRevision;
  record: RepairAttemptRecord;
} {
  if (params.repairHistory.length >= params.maxAttempts) {
    throw new ValidationError(
      `Bounded repair limit (${params.maxAttempts} attempts) exhausted. COBOL oracle remains immutable.`,
      409
    );
  }

  const targetPath = (params.proposal.rationale + ' ' + params.proposal.title).toLowerCase();
  if (targetPath.includes('.cbl') && targetPath.includes('modify cobol')) {
    throw new ValidationError('Safety policy violation: COBOL oracle source is immutable.', 403);
  }

  let updatedGoCode = params.currentGoCode;

  // Apply exact line replacements from proposal.diff
  const removals = params.proposal.diff.filter((d) => d.type === 'remove');
  const additions = params.proposal.diff.filter((d) => d.type === 'add');

  if (
    params.proposal.id === 'REP-01' &&
    params.proposal.nextRevision === 'v2' &&
    params.currentGoCode.trim() === GENERATED_GO_REVISIONS.v1.trim()
  ) {
    updatedGoCode = GENERATED_GO_REVISIONS.v2;
  } else if (
    params.proposal.id === 'REP-02' &&
    params.proposal.nextRevision === 'v3' &&
    params.currentGoCode.trim() === GENERATED_GO_REVISIONS.v2.trim()
  ) {
    updatedGoCode = GENERATED_GO_REVISIONS.v3;
  } else {
    if (removals.length > 0 && removals.length === additions.length) {
      for (let i = 0; i < removals.length; i++) {
        if (!updatedGoCode.includes(removals[i].text)) {
          throw new ValidationError('Repair diff target line(s) did not match current Go source.', 409);
        }
        updatedGoCode = updatedGoCode.replace(removals[i].text, additions[i].text);
      }
    }
    if (updatedGoCode === params.currentGoCode) {
      throw new ValidationError('Repair proposal produced no changes to generated Go source.', 409);
    }
  }

  const record: RepairAttemptRecord = {
    attemptNumber: params.repairHistory.length + 1,
    proposalId: params.proposal.id,
    ruleId: params.proposal.ruleId,
    summary: params.proposal.title,
    state: 'applied-pending-rerun',
    appliedAt: new Date().toISOString(),
    beforePassCount: params.verification.passed,
    afterPassCount: null,
    remainingMismatches: null,
  };

  return {
    updatedGoCode,
    nextRevision: params.proposal.nextRevision,
    record,
  };
}

export function applyPatchToRun(params: {
  run: RunSession;
  proposal: RepairProposal;
  maxAttempts: number;
}): {
  nextRevision: GoRevision;
  record: RepairAttemptRecord;
} {
  const { run, proposal, maxAttempts } = params;
  if (!run.verification || !run.generation) {
    throw new ValidationError('Verification must run before applying a repair.', 409);
  }
  if (run.verification.failed === 0) {
    throw new ValidationError('All verification vectors already pass; no repair needed.', 409);
  }
  if (run.pendingAppliedRevision) {
    throw new ValidationError(
      'Independent verification rerun is required before applying another repair.',
      409
    );
  }

  const applied = applyGoRepairPatch({
    currentGoCode: run.generation.goCode,
    proposal,
    verification: run.verification,
    repairHistory: run.repairHistory,
    maxAttempts,
  });

  const goSha = computeNodeSha256Hex(applied.updatedGoCode);
  run.goRevision = applied.nextRevision;
  run.goRevisions[applied.nextRevision] = applied.updatedGoCode;
  run.generation = {
    ...run.generation,
    goCode: applied.updatedGoCode,
    revision: applied.nextRevision,
    sha256: goSha,
    shortSha: goSha.slice(0, 10),
    generatedAt: new Date().toISOString(),
  };
  run.repairHistory.push(applied.record);
  run.activeProposal = null;
  run.pendingAppliedRevision = true;
  run.approved = false;
  run.approvedAt = null;
  run.signedReceipt = null;

  return {
    nextRevision: applied.nextRevision,
    record: applied.record,
  };
}
