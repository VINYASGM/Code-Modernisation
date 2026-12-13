import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type {
  GoRevision,
  RepairProposal,
  StagedFile,
  TestVectorSpec,
} from '../../web/src/engine/types.ts';
import {
  BOUNDARY_TEST_VECTORS,
  DEFAULT_COMPILER_FLAGS,
  FUTURE_CAPABILITIES,
  PROJECT_EVOLUTION_STAGES,
  SAMPLE_COBOL_FILENAME,
  SAMPLE_COBOL_SOURCE,
  SAMPLE_COPYBOOK_FILENAME,
  SAMPLE_COPYBOOK_SOURCE,
} from '../../web/src/engine/sampleSlice.ts';
import type { ServerConfig } from '../config.ts';
import {
  clearDownstreamFromAnalysis,
  clearDownstreamFromBuild,
  clearDownstreamFromGeneration,
  RunStore,
  ValidationError,
} from '../store.ts';
import { deriveRunStatus, type SignedVerificationReceipt } from '../types.ts';
import { analyzeCobolSources, buildC4DependencyGraph } from '../services/analyzer.ts';
import {
  computeNodeSha256Hex,
  createServerStagedFile,
  executeServerBuildParityCheck,
} from '../services/buildParity.ts';
import { generateGoTarget } from '../services/generator.ts';
import { invokeMcpTool, MCP_TOOL_REGISTRY } from '../services/mcp.ts';
import {
  executeServerVerificationDiamond,
  finalizeVerificationOnRun,
} from '../services/oracle.ts';
import {
  buildServerReceipt,
  signReceiptWithEd25519,
  verifySignedReceipt,
} from '../services/receipt.ts';
import { applyPatchToRun, proposeBoundedGoRepair } from '../services/repair.ts';
import { runZ3EquivalenceCheck } from '../services/smt.ts';
import { detectToolchains } from '../services/toolchains.ts';

type AsyncRoute = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function asyncHandler(fn: AsyncRoute) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function serializeRunResponse(run: Awaited<ReturnType<RunStore['getRun']>>) {
  return {
    ...run,
    runStatus: deriveRunStatus(run),
  };
}

function assertJsonObject(body: unknown, message = 'Request body must be a JSON object.'): Record<string, unknown> {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError(message);
  }
  return body as Record<string, unknown>;
}

function normalizeTestVectors(raw: unknown): TestVectorSpec[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) {
    throw new ValidationError('vectors must be an array.');
  }
  return raw.map((item, idx) => {
    const v = item as Partial<TestVectorSpec>;
    if (!v || typeof v !== 'object' || !v.input || typeof v.input !== 'object') {
      throw new ValidationError(`Invalid test vector at index ${idx}.`);
    }
    const { principal, annualRate, termMonths, daysLate } = v.input;
    if (
      typeof principal !== 'number' ||
      !Number.isFinite(principal) ||
      typeof annualRate !== 'number' ||
      !Number.isFinite(annualRate) ||
      typeof termMonths !== 'number' ||
      !Number.isFinite(termMonths) ||
      typeof daysLate !== 'number' ||
      !Number.isFinite(daysLate)
    ) {
      throw new ValidationError(`Invalid numeric input fields in test vector at index ${idx}.`);
    }
    return {
      id: String(v.id || `TV-${String(idx + 1).padStart(2, '0')}`),
      name: String(v.name || `Custom Vector ${idx + 1}`),
      category: v.category ?? 'Nominal',
      purpose: String(v.purpose || 'Custom verification vector'),
      input: {
        principal,
        annualRate,
        termMonths,
        daysLate,
      },
    };
  });
}

export function createApiRouter(config: ServerConfig, store: RunStore): express.Router {
  const router = express.Router();

  // Health & toolchain discovery
  router.get(
    '/health',
    asyncHandler(async (_req, res) => {
      await store.init();
      const toolchains = await detectToolchains(config);
      res.json({
        status: 'ok',
        service: 'coldboot-veriflow-backend',
        timestamp: new Date().toISOString(),
        toolchains,
        limits: {
          maxUploadBytes: config.maxUploadBytes,
          maxRepairAttempts: config.maxRepairAttempts,
          executionTimeoutMs: config.executionTimeoutMs,
        },
      });
    })
  );

  // Prepared demo slice & roadmap metadata
  router.get('/demo-slice', (_req, res) => {
    res.json({
      cobol: {
        filename: SAMPLE_COBOL_FILENAME,
        kind: 'cbl',
        content: SAMPLE_COBOL_SOURCE,
        sha256: computeNodeSha256Hex(SAMPLE_COBOL_SOURCE),
      },
      copybook: {
        filename: SAMPLE_COPYBOOK_FILENAME,
        kind: 'cpy',
        content: SAMPLE_COPYBOOK_SOURCE,
        sha256: computeNodeSha256Hex(SAMPLE_COPYBOOK_SOURCE),
      },
      defaultCompilerFlags: DEFAULT_COMPILER_FLAGS,
      boundaryTestVectors: BOUNDARY_TEST_VECTORS,
      futureCapabilities: FUTURE_CAPABILITIES,
      projectEvolutionStages: PROJECT_EVOLUTION_STAGES,
    });
  });

  // Run CRUD
  router.get(
    '/runs',
    asyncHandler(async (_req, res) => {
      const runs = await store.listRuns();
      res.json({
        runs: runs.map(serializeRunResponse),
      });
    })
  );

  router.post(
    '/runs',
    asyncHandler(async (req, res) => {
      const body = assertJsonObject(req.body) as {
        runId?: string;
        projectName?: string;
        compilerFlags?: string;
        seedDemo?: 'full' | 'cobol-only';
      };

      const run = await store.createRun({
        runId: body.runId,
        projectName: body.projectName,
        compilerFlags: body.compilerFlags,
      });

      if (body.seedDemo === 'full' || body.seedDemo === 'cobol-only') {
        const cbl = createServerStagedFile({
          name: SAMPLE_COBOL_FILENAME,
          kind: 'cbl',
          content: SAMPLE_COBOL_SOURCE,
          sourceOrigin: 'prepared-demo',
          maxBytes: config.maxUploadBytes,
        });
        run.stagedFiles.push(cbl);
        if (body.seedDemo === 'full') {
          const cpy = createServerStagedFile({
            name: SAMPLE_COPYBOOK_FILENAME,
            kind: 'cpy',
            content: SAMPLE_COPYBOOK_SOURCE,
            sourceOrigin: 'prepared-demo',
            maxBytes: config.maxUploadBytes,
          });
          run.stagedFiles.push(cpy);
        }
        const checkOut = await executeServerBuildParityCheck(
          run.stagedFiles,
          run.compilerFlags,
          config
        );
        run.buildCheck = checkOut.result;
        await store.saveRun(run);
      }

      res.status(201).json({ run: serializeRunResponse(run) });
    })
  );

  router.get(
    '/runs/:runId',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      res.json({ run: serializeRunResponse(run) });
    })
  );

  router.delete(
    '/runs/:runId',
    asyncHandler(async (req, res) => {
      await store.deleteRun(req.params.runId);
      res.json({ deleted: true, runId: req.params.runId });
    })
  );

  // Stage 01: Upload / stage files
  router.post(
    '/runs/:runId/files',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      const body = (req.body ?? {}) as {
        files?: Array<{
          name: string;
          kind: 'cbl' | 'cpy';
          content: string;
          sourceOrigin?: 'prepared-demo' | 'user-upload';
        }>;
        name?: string;
        kind?: 'cbl' | 'cpy';
        content?: string;
        sourceOrigin?: 'prepared-demo' | 'user-upload';
      };

      const incoming = Array.isArray(body.files)
        ? body.files
        : body.name && body.kind && body.content !== undefined
        ? [
            {
              name: body.name,
              kind: body.kind,
              content: body.content,
              sourceOrigin: body.sourceOrigin,
            },
          ]
        : [];

      if (incoming.length === 0) {
        throw new ValidationError('Provide a file ({ name, kind, content }) or files array.');
      }

      clearDownstreamFromBuild(run);
      for (const item of incoming) {
        if (
          !item ||
          typeof item !== 'object' ||
          typeof item.name !== 'string' ||
          typeof item.kind !== 'string' ||
          typeof item.content !== 'string'
        ) {
          throw new ValidationError('Each staged file entry requires string name, kind, and content.');
        }
        if (
          item.sourceOrigin !== undefined &&
          item.sourceOrigin !== 'prepared-demo' &&
          item.sourceOrigin !== 'user-upload'
        ) {
          throw new ValidationError('sourceOrigin must be "prepared-demo" or "user-upload".');
        }
        const staged = createServerStagedFile({
          name: item.name,
          kind: item.kind,
          content: item.content,
          sourceOrigin: item.sourceOrigin ?? 'user-upload',
          maxBytes: config.maxUploadBytes,
        });
        run.stagedFiles = [...run.stagedFiles.filter((f) => f.id !== staged.id), staged];
      }

      const saved = await store.saveRun(run);
      res.json({ run: serializeRunResponse(saved) });
    })
  );

  router.delete(
    '/runs/:runId/files/:fileId',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      const before = run.stagedFiles.length;
      run.stagedFiles = run.stagedFiles.filter((f) => f.id !== req.params.fileId);
      if (run.stagedFiles.length === before) {
        throw new ValidationError(`Staged file "${req.params.fileId}" not found in run.`, 404);
      }
      clearDownstreamFromBuild(run);
      const saved = await store.saveRun(run);
      res.json({ run: serializeRunResponse(saved) });
    })
  );

  // Stage 02: Build-Parity Gate
  router.post(
    '/runs/:runId/build-check',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      const body = (req.body ?? {}) as { compilerFlags?: string };
      if (typeof body.compilerFlags === 'string' && body.compilerFlags.trim()) {
        run.compilerFlags = body.compilerFlags.trim();
      }

      const out = await executeServerBuildParityCheck(
        run.stagedFiles,
        run.compilerFlags,
        config
      );
      run.buildCheck = out.result;
      if (!out.result.passed) {
        clearDownstreamFromBuild(run);
        run.buildCheck = out.result;
      }

      const saved = await store.saveRun(run);
      res.json({
        run: serializeRunResponse(saved),
        buildCheck: out.result,
        executionMode: out.executionMode,
      });
    })
  );

  // Stage 03: Source Analysis & C4 Graph
  router.post(
    '/runs/:runId/analyze',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      if (!run.buildCheck?.passed) {
        throw new ValidationError(
          'Stage 02 Build-Parity Gate must pass before source analysis can run.',
          409
        );
      }
      const body = (req.body ?? {}) as { preferGemini?: boolean };
      const analysis = await analyzeCobolSources({
        stagedFiles: run.stagedFiles,
        config,
        preferGemini: body.preferGemini,
      });
      clearDownstreamFromAnalysis(run);
      run.analysis = analysis;
      const c4Graph = buildC4DependencyGraph(run.stagedFiles);
      const saved = await store.saveRun(run);
      res.json({
        run: serializeRunResponse(saved),
        analysis,
        c4Graph,
      });
    })
  );

  router.get(
    '/runs/:runId/c4-graph',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      res.json({
        c4Graph: buildC4DependencyGraph(run.stagedFiles),
      });
    })
  );

  // Stage 04: Go Target Generation
  router.post(
    '/runs/:runId/generate',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      if (!run.buildCheck?.passed || !run.analysis) {
        throw new ValidationError(
          'Stage 03 Source Analysis must complete before Go code generation.',
          409
        );
      }
      const body = (req.body ?? {}) as { revision?: GoRevision; preferGemini?: boolean };
      const revision: GoRevision =
        body.revision === 'v2' || body.revision === 'v3' ? body.revision : 'v1';

      const generation = await generateGoTarget({
        stagedFiles: run.stagedFiles,
        rules: run.analysis.rules,
        revision,
        config,
        preferGemini: body.preferGemini,
      });

      clearDownstreamFromGeneration(run);
      run.goRevision = revision;
      run.goRevisions[revision] = generation.goCode;
      run.generation = generation;

      const saved = await store.saveRun(run);
      res.json({
        run: serializeRunResponse(saved),
        generation,
      });
    })
  );

  // Stage 05: Verification Diamond (Dual-Oracle)
  router.post(
    '/runs/:runId/verify',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      if (!run.generation) {
        throw new ValidationError(
          'Stage 04 Go target must be generated before running verification.',
          409
        );
      }
      const body = (req.body ?? {}) as { vectors?: unknown };
      const customVectors = normalizeTestVectors(body.vectors);
      if (customVectors) {
        run.customVectors = customVectors;
      }

      const vectors = run.customVectors ?? BOUNDARY_TEST_VECTORS;
      const out = await executeServerVerificationDiamond({
        vectors,
        revision: run.goRevision,
        goCode: run.generation.goCode,
        config,
      });

      await finalizeVerificationOnRun({ run, out, config });

      const saved = await store.saveRun(run);
      res.json({
        run: serializeRunResponse(saved),
        verification: out.summary,
        activeProposal: saved.activeProposal,
        laneAMode: out.laneAMode,
        laneBMode: out.laneBMode,
      });
    })
  );

  // Stage 05: Bounded AI Repair (Propose & Apply)
  router.post(
    '/runs/:runId/repair/propose',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      if (!run.verification || !run.generation) {
        throw new ValidationError('Verification must run before proposing a repair.', 409);
      }
      if (run.verification.failed === 0) {
        res.json({ proposal: null, remainingAttempts: config.maxRepairAttempts - run.repairHistory.length });
        return;
      }
      const cblFile = run.stagedFiles.find((f) => f.kind === 'cbl');
      const proposal = await proposeBoundedGoRepair({
        cobolSource: cblFile?.content ?? '',
        goCode: run.generation.goCode,
        currentRevision: run.goRevision,
        verification: run.verification,
        repairHistory: run.repairHistory,
        maxAttempts: config.maxRepairAttempts,
        config,
      });

      run.activeProposal = proposal;
      await store.saveRun(run);

      res.json({
        proposal,
        remainingAttempts: Math.max(0, config.maxRepairAttempts - run.repairHistory.length),
      });
    })
  );

  router.post(
    '/runs/:runId/repair/apply',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      if (!run.verification || !run.generation) {
        throw new ValidationError('Verification must run before applying a repair.', 409);
      }
      const body = (req.body ?? {}) as { proposal?: RepairProposal };
      const proposal = body.proposal ?? run.activeProposal;
      if (!proposal) {
        throw new ValidationError('No active repair proposal available to apply.', 409);
      }

      const applied = applyPatchToRun({
        run,
        proposal,
        maxAttempts: config.maxRepairAttempts,
      });

      const saved = await store.saveRun(run);
      res.json({
        run: serializeRunResponse(saved),
        record: applied.record,
        nextRevision: applied.nextRevision,
      });
    })
  );

  // Approve scoped build
  router.post(
    '/runs/:runId/approve',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      if (!run.verification || run.verification.failed > 0 || run.pendingAppliedRevision) {
        throw new ValidationError(
          'Cannot approve run until all verification vectors pass with no pending repair reruns.',
          409
        );
      }
      run.approved = true;
      run.approvedAt = new Date().toISOString();
      const saved = await store.saveRun(run);
      res.json({ run: serializeRunResponse(saved) });
    })
  );

  // Stage 06: Verification Receipt & Ed25519 signing/verification
  router.get(
    '/runs/:runId/receipt',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      if (!run.verification || !run.generation) {
        throw new ValidationError('Verification receipt is unavailable until verification runs.', 409);
      }
      const cblFile = run.stagedFiles.find((f) => f.kind === 'cbl')!;
      const cpyFile = run.stagedFiles.find((f) => f.kind === 'cpy') ?? null;

      const receipt =
        run.receipt ??
        buildServerReceipt({
          runId: run.runId,
          projectName: run.projectName,
          sourceFile: cblFile,
          copybookFile: cpyFile,
          goCode: run.generation.goCode,
          verification: run.verification,
          repairHistory: run.repairHistory,
          maxAttemptsAllowed: config.maxRepairAttempts,
        });

      res.json({
        receipt,
        signedReceipt: run.signedReceipt,
      });
    })
  );

  router.post(
    '/runs/:runId/receipt/sign',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      if (!run.verification || !run.generation) {
        throw new ValidationError('Verification receipt is unavailable until verification runs.', 409);
      }
      const body = assertJsonObject(req.body) as { signerIdentity?: unknown };
      if (body.signerIdentity !== undefined && typeof body.signerIdentity !== 'string') {
        throw new ValidationError('signerIdentity must be a string.');
      }
      const signerIdentity = body.signerIdentity;
      const cblFile = run.stagedFiles.find((f) => f.kind === 'cbl')!;
      const cpyFile = run.stagedFiles.find((f) => f.kind === 'cpy') ?? null;

      const receipt =
        run.receipt ??
        buildServerReceipt({
          runId: run.runId,
          projectName: run.projectName,
          sourceFile: cblFile,
          copybookFile: cpyFile,
          goCode: run.generation.goCode,
          verification: run.verification,
          repairHistory: run.repairHistory,
          maxAttemptsAllowed: config.maxRepairAttempts,
        });

      const signedReceipt = await signReceiptWithEd25519({
        receipt,
        config,
        signerIdentity,
      });
      run.receipt = receipt;
      run.signedReceipt = signedReceipt;
      await store.saveRun(run);

      res.json({ signedReceipt });
    })
  );

  router.post(
    '/receipts/verify',
    asyncHandler(async (req, res) => {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        throw new ValidationError('Provide a signedReceipt object to verify.');
      }
      const body = req.body as { signedReceipt?: SignedVerificationReceipt } | SignedVerificationReceipt;
      const target =
        body && 'signedReceipt' in body && body.signedReceipt
          ? body.signedReceipt
          : (body as SignedVerificationReceipt);
      if (!target || typeof target !== 'object' || Array.isArray(target)) {
        throw new ValidationError('Provide a signedReceipt object to verify.');
      }
      const verification = verifySignedReceipt(target);
      res.json(verification);
    })
  );

  // Z3 SMT-LIB2 Equivalence Check
  router.post(
    '/runs/:runId/smt-check',
    asyncHandler(async (req, res) => {
      const run = await store.getRun(req.params.runId);
      const smtResult = await runZ3EquivalenceCheck({
        revision: run.goRevision,
        config,
      });
      res.json(smtResult);
    })
  );

  // Controlled MCP Execution Plane
  router.get('/mcp/tools', (_req, res) => {
    res.json({ tools: MCP_TOOL_REGISTRY });
  });

  router.post(
    '/mcp/invoke',
    asyncHandler(async (req, res) => {
      const body = (req.body ?? {}) as {
        toolName?: string;
        args?: Record<string, unknown>;
      };
      if (!body.toolName) {
        throw new ValidationError('Provide toolName in request body.');
      }
      const result = await invokeMcpTool({
        toolName: body.toolName,
        args: body.args ?? {},
        store,
        config,
      });
      res.json(result);
    })
  );

  router.post(
    '/mcp/rpc',
    asyncHandler(async (req, res) => {
      const rpc = (req.body ?? {}) as {
        jsonrpc?: string;
        id?: string | number | null;
        method?: string;
        params?: Record<string, unknown>;
      };
      const id = rpc.id ?? null;

      if (rpc.method === 'initialize') {
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            serverInfo: { name: 'coldboot-mcp-server', version: '1.0.0' },
            capabilities: { tools: {} },
          },
        });
        return;
      }

      if (rpc.method === 'tools/list') {
        res.json({
          jsonrpc: '2.0',
          id,
          result: { tools: MCP_TOOL_REGISTRY },
        });
        return;
      }

      if (rpc.method === 'tools/call') {
        const name = typeof rpc.params?.name === 'string' ? rpc.params.name : '';
        const args =
          rpc.params?.arguments && typeof rpc.params.arguments === 'object'
            ? (rpc.params.arguments as Record<string, unknown>)
            : {};
        const invoked = await invokeMcpTool({
          toolName: name,
          args,
          store,
          config,
        });
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(invoked, null, 2) }],
            isError: invoked.record.status === 'error',
          },
        });
        return;
      }

      res.status(400).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unsupported JSON-RPC method "${rpc.method ?? ''}"` },
      });
    })
  );

  // Stateless convenience endpoints for direct evaluation without persistent sessions
  router.post(
    '/build-check',
    asyncHandler(async (req, res) => {
      const body = (req.body ?? {}) as {
        files?: Array<{ name: string; kind: 'cbl' | 'cpy'; content: string }>;
        compilerFlags?: string;
      };
      if (!Array.isArray(body.files)) {
        throw new ValidationError('Provide files array.');
      }
      const staged: StagedFile[] = body.files.map((f) =>
        createServerStagedFile({
          name: f.name,
          kind: f.kind,
          content: f.content,
          sourceOrigin: 'user-upload',
          maxBytes: config.maxUploadBytes,
        })
      );
      const out = await executeServerBuildParityCheck(
        staged,
        body.compilerFlags ?? DEFAULT_COMPILER_FLAGS,
        config
      );
      res.json(out);
    })
  );

  router.post(
    '/analyze',
    asyncHandler(async (req, res) => {
      const body = (req.body ?? {}) as {
        files?: Array<{ name: string; kind: 'cbl' | 'cpy'; content: string }>;
        preferGemini?: boolean;
      };
      if (!Array.isArray(body.files) || body.files.length === 0) {
        throw new ValidationError('Provide files array containing at least one .cbl file.');
      }
      const staged: StagedFile[] = body.files.map((f) =>
        createServerStagedFile({
          name: f.name,
          kind: f.kind,
          content: f.content,
          sourceOrigin: 'user-upload',
          maxBytes: config.maxUploadBytes,
        })
      );
      const analysis = await analyzeCobolSources({
        stagedFiles: staged,
        config,
        preferGemini: body.preferGemini,
      });
      const c4Graph = buildC4DependencyGraph(staged);
      res.json({ analysis, c4Graph });
    })
  );

  router.post(
    '/generate',
    asyncHandler(async (req, res) => {
      const body = (req.body ?? {}) as {
        files?: Array<{ name: string; kind: 'cbl' | 'cpy'; content: string }>;
        revision?: GoRevision;
        preferGemini?: boolean;
      };
      if (!Array.isArray(body.files) || body.files.length === 0) {
        throw new ValidationError('Provide files array containing at least one .cbl file.');
      }
      const staged: StagedFile[] = body.files.map((f) =>
        createServerStagedFile({
          name: f.name,
          kind: f.kind,
          content: f.content,
          sourceOrigin: 'user-upload',
          maxBytes: config.maxUploadBytes,
        })
      );
      const analysis = await analyzeCobolSources({ stagedFiles: staged, config });
      const generation = await generateGoTarget({
        stagedFiles: staged,
        rules: analysis.rules,
        revision: body.revision ?? 'v1',
        config,
        preferGemini: body.preferGemini,
      });
      res.json({ generation, analysis });
    })
  );

  router.post(
    '/verify',
    asyncHandler(async (req, res) => {
      const body = (req.body ?? {}) as {
        revision?: GoRevision;
        goCode?: string;
        vectors?: unknown;
      };
      const revision: GoRevision =
        body.revision === 'v2' || body.revision === 'v3' ? body.revision : 'v1';
      const vectors = normalizeTestVectors(body.vectors);
      const out = await executeServerVerificationDiamond({
        vectors,
        revision,
        goCode: typeof body.goCode === 'string' ? body.goCode : undefined,
        config,
      });
      res.json(out);
    })
  );

  router.post(
    '/smt-check',
    asyncHandler(async (req, res) => {
      const body = (req.body ?? {}) as { revision?: GoRevision };
      const revision: GoRevision =
        body.revision === 'v2' || body.revision === 'v3' ? body.revision : 'v1';
      const result = await runZ3EquivalenceCheck({ revision, config });
      res.json(result);
    })
  );

  return router;
}
