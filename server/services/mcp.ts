import crypto from 'node:crypto';
import type { ServerConfig } from '../config.ts';
import type { RunStore } from '../store.ts';
import { clearDownstreamFromBuild, ValidationError } from '../store.ts';
import type { McpInvocationRecord, McpToolDefinition } from '../types.ts';
import { BOUNDARY_TEST_VECTORS } from '../../web/src/engine/sampleSlice.ts';
import { evaluateCobolOracle } from '../../web/src/engine/verification.ts';
import { executeServerBuildParityCheck } from './buildParity.ts';
import {
  executeServerVerificationDiamond,
  finalizeVerificationOnRun,
} from './oracle.ts';
import { applyPatchToRun, proposeBoundedGoRepair } from './repair.ts';

export const MCP_TOOL_REGISTRY: McpToolDefinition[] = [
  {
    name: 'cobc_preprocess_gate',
    description: 'Validates staged COBOL source and SYSLIB copybook resolution via cobc -E parity gate.',
    scope: 'Read-only SYSLIB resolution & syntax check',
    approvalPolicy: 'Deterministic · Auto-allowed in sandbox',
    requiresHumanApproval: false,
    inputSchema: {
      type: 'object',
      required: ['runId'],
      properties: {
        runId: { type: 'string' },
        compilerFlags: { type: 'string' },
      },
    },
  },
  {
    name: 'oracle_run_cobol_vectors',
    description: 'Executes immutable COBOL reference semantics over boundary test vectors.',
    scope: 'Isolated COBOL reference execution against immutable source',
    approvalPolicy: 'Deterministic · No network / read-only FS',
    requiresHumanApproval: false,
    inputSchema: {
      type: 'object',
      required: ['runId'],
      properties: {
        runId: { type: 'string' },
      },
    },
  },
  {
    name: 'oracle_run_go_vectors',
    description: 'Executes generated Go target against identical boundary vectors and compares against COBOL Lane A.',
    scope: 'Compile & execute generated Go target against identical vectors',
    approvalPolicy: 'Deterministic · Resource-capped sandbox',
    requiresHumanApproval: false,
    inputSchema: {
      type: 'object',
      required: ['runId'],
      properties: {
        runId: { type: 'string' },
      },
    },
  },
  {
    name: 'apply_bounded_go_patch',
    description: 'Applies a focused Go-side repair proposal (max 3 attempts); COBOL oracle remains immutable.',
    scope: 'Write focused diff to generated Go target (max 3 attempts)',
    approvalPolicy: 'Human-approval required · COBOL oracle immutable',
    requiresHumanApproval: true,
    inputSchema: {
      type: 'object',
      required: ['runId', 'humanApproved'],
      properties: {
        runId: { type: 'string' },
        humanApproved: { type: 'boolean' },
      },
    },
  },
];

export interface McpInvokeResult {
  toolName: string;
  record: McpInvocationRecord;
  output: unknown;
}

export async function invokeMcpTool(params: {
  toolName: string;
  args: Record<string, unknown>;
  store: RunStore;
  config: ServerConfig;
}): Promise<McpInvokeResult> {
  const started = Date.now();
  const def = MCP_TOOL_REGISTRY.find((t) => t.name === params.toolName);
  if (!def) {
    throw new ValidationError(`Unknown MCP tool "${params.toolName}".`, 404);
  }

  const runId = typeof params.args.runId === 'string' ? params.args.runId.trim() : '';
  if (!runId) {
    throw new ValidationError('MCP tool invocation requires args.runId.');
  }
  const humanApproved = params.args.humanApproved === true;

  const run = await params.store.getRun(runId);

  const recordResult = async (
    status: McpInvocationRecord['status'],
    summary: string,
    output: unknown
  ): Promise<McpInvokeResult> => {
    const record: McpInvocationRecord = {
      id: `mcp-${crypto.randomBytes(4).toString('hex')}`,
      toolName: def.name,
      invokedAt: new Date().toISOString(),
      runId: run.runId,
      humanApproved,
      status,
      summary,
      durationMs: Date.now() - started,
    };
    run.mcpInvocations.push(record);
    await params.store.saveRun(run);
    return { toolName: def.name, record, output };
  };

  if (def.requiresHumanApproval && !humanApproved) {
    return recordResult(
      'blocked',
      `Policy blocked ${def.name}: explicit humanApproved=true is required.`,
      { blocked: true, reason: 'Human approval required by MCP execution policy.' }
    );
  }

  if (def.name === 'cobc_preprocess_gate') {
    const flags =
      typeof params.args.compilerFlags === 'string' && params.args.compilerFlags.trim()
        ? params.args.compilerFlags.trim()
        : run.compilerFlags;
    run.compilerFlags = flags;
    const out = await executeServerBuildParityCheck(run.stagedFiles, flags, params.config);
    if (!out.result.passed) {
      clearDownstreamFromBuild(run);
    }
    run.buildCheck = out.result;
    return recordResult(
      out.result.passed ? 'success' : 'blocked',
      out.result.summary,
      out
    );
  }

  if (def.name === 'oracle_run_cobol_vectors') {
    if (!run.buildCheck?.passed) {
      return recordResult(
        'blocked',
        'Build-parity gate must pass before running COBOL reference oracle.',
        { blocked: true }
      );
    }
    const vectors = run.customVectors ?? BOUNDARY_TEST_VECTORS;
    const results = vectors.map((v) => ({
      vectorId: v.id,
      input: v.input,
      cobolOutput: evaluateCobolOracle(v.input),
    }));
    return recordResult(
      'success',
      `Executed immutable COBOL reference oracle over ${results.length} boundary vectors.`,
      { vectorsExecuted: results.length, results }
    );
  }

  if (def.name === 'oracle_run_go_vectors') {
    if (!run.generation) {
      return recordResult(
        'blocked',
        'Generate Go target before running Oracle Lane B verification.',
        { blocked: true }
      );
    }
    const out = await executeServerVerificationDiamond({
      vectors: run.customVectors ?? BOUNDARY_TEST_VECTORS,
      revision: run.goRevision,
      goCode: run.generation.goCode,
      config: params.config,
    });
    await finalizeVerificationOnRun({ run, out, config: params.config });
    return recordResult(
      'success',
      `Dual-oracle run complete (${out.summary.passed}/${out.summary.total} matched).`,
      out
    );
  }

  // apply_bounded_go_patch
  if (!run.verification || !run.generation) {
    return recordResult(
      'blocked',
      'Verification must run and find mismatches before proposing/applying a Go patch.',
      { blocked: true }
    );
  }
  if (run.pendingAppliedRevision) {
    return recordResult(
      'blocked',
      'Independent verification rerun is required before applying another Go patch.',
      { blocked: true }
    );
  }
  const cblFile = run.stagedFiles.find((f) => f.kind === 'cbl');
  const proposal =
    run.activeProposal ??
    (await proposeBoundedGoRepair({
      cobolSource: cblFile?.content ?? '',
      goCode: run.generation.goCode,
      currentRevision: run.goRevision,
      verification: run.verification,
      repairHistory: run.repairHistory,
      maxAttempts: params.config.maxRepairAttempts,
      config: params.config,
    }));

  if (!proposal) {
    return recordResult(
      'blocked',
      'No eligible repair proposal available or repair budget exhausted.',
      { blocked: true }
    );
  }

  const applied = applyPatchToRun({
    run,
    proposal,
    maxAttempts: params.config.maxRepairAttempts,
  });

  return recordResult(
    'success',
    `Applied ${proposal.id} (${proposal.ruleId}) -> Go ${applied.nextRevision}; independent rerun required.`,
    { proposal, record: applied.record, nextRevision: applied.nextRevision }
  );
}
