import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ServerConfig } from './config.ts';
import type { RunSession } from './types.ts';
import { DEFAULT_COMPILER_FLAGS } from '../web/src/engine/sampleSlice.ts';

const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

export class RunNotFoundError extends Error {
  constructor(runId: string) {
    super(`Run "${runId}" was not found.`);
    this.name = 'RunNotFoundError';
  }
}

export class ValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = statusCode;
  }
}

export function assertSafeId(id: string, label = 'ID'): string {
  const trimmed = id.trim();
  if (!SAFE_ID_REGEX.test(trimmed)) {
    throw new ValidationError(`Invalid ${label}: must match ${SAFE_ID_REGEX.source}`);
  }
  return trimmed;
}

export function clearDownstreamFromBuild(run: RunSession): void {
  run.buildCheck = null;
  run.analysis = null;
  run.goRevision = 'v1';
  run.goRevisions = {};
  run.generation = null;
  run.verification = null;
  run.repairHistory = [];
  run.activeProposal = null;
  run.pendingAppliedRevision = false;
  run.approved = false;
  run.approvedAt = null;
  run.receipt = null;
  run.signedReceipt = null;
}

export function clearDownstreamFromAnalysis(run: RunSession): void {
  run.goRevision = 'v1';
  run.goRevisions = {};
  run.generation = null;
  run.verification = null;
  run.repairHistory = [];
  run.activeProposal = null;
  run.pendingAppliedRevision = false;
  run.approved = false;
  run.approvedAt = null;
  run.receipt = null;
  run.signedReceipt = null;
}

export function clearDownstreamFromGeneration(run: RunSession): void {
  run.verification = null;
  run.repairHistory = [];
  run.activeProposal = null;
  run.pendingAppliedRevision = false;
  run.approved = false;
  run.approvedAt = null;
  run.receipt = null;
  run.signedReceipt = null;
}

export class RunStore {
  private readonly runsDir: string;
  private readonly sequenceFile: string;
  private readonly cache = new Map<string, RunSession>();
  private initialized = false;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(private readonly config: ServerConfig) {
    this.runsDir = path.join(config.dataDir, 'runs');
    this.sequenceFile = path.join(config.dataDir, 'sequence.json');
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await fs.mkdir(this.runsDir, { recursive: true });
    const entries = await fs.readdir(this.runsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const fullPath = path.join(this.runsDir, entry.name);
      try {
        const raw = await fs.readFile(fullPath, 'utf8');
        const parsed = JSON.parse(raw) as RunSession;
        if (parsed && typeof parsed.runId === 'string') {
          this.cache.set(parsed.runId, parsed);
        }
      } catch {
        // Ignore corrupted or partial run files on startup
      }
    }
    this.initialized = true;
  }

  private enqueueWrite(op: () => Promise<void>): Promise<void> {
    const next = this.writeQueue.then(op, op);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  private async atomicWriteJson(targetPath: string, data: unknown): Promise<void> {
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmpPath, targetPath);
  }

  private async nextSequenceNumber(): Promise<number> {
    let current = 40;
    try {
      const raw = await fs.readFile(this.sequenceFile, 'utf8');
      const parsed = JSON.parse(raw) as { lastSequence?: number };
      if (typeof parsed.lastSequence === 'number' && Number.isFinite(parsed.lastSequence)) {
        current = parsed.lastSequence;
      }
    } catch {
      // First run starts at 41
    }
    for (const run of this.cache.values()) {
      if (run.sequenceNumber > current) {
        current = run.sequenceNumber;
      }
    }
    const next = current + 1;
    await this.atomicWriteJson(this.sequenceFile, { lastSequence: next });
    return next;
  }

  async createRun(options?: {
    runId?: string;
    projectName?: string;
    compilerFlags?: string;
  }): Promise<RunSession> {
    await this.init();
    if (options?.runId !== undefined && typeof options.runId !== 'string') {
      throw new ValidationError('runId must be a string.');
    }
    if (options?.projectName !== undefined && typeof options.projectName !== 'string') {
      throw new ValidationError('projectName must be a string.');
    }
    if (options?.compilerFlags !== undefined && typeof options.compilerFlags !== 'string') {
      throw new ValidationError('compilerFlags must be a string.');
    }
    const seq = await this.nextSequenceNumber();
    const runId = options?.runId
      ? assertSafeId(options.runId, 'runId')
      : `RUN-${String(seq).padStart(3, '0')}`;

    if (this.cache.has(runId)) {
      throw new ValidationError(`Run "${runId}" already exists.`, 409);
    }

    const now = new Date().toISOString();
    const run: RunSession = {
      runId,
      sequenceNumber: seq,
      projectName: options?.projectName?.trim() || 'Legacy Modernization · LOANACC',
      languagePair: 'COBOL -> Go',
      createdAt: now,
      updatedAt: now,
      stagedFiles: [],
      compilerFlags: options?.compilerFlags?.trim() || DEFAULT_COMPILER_FLAGS,
      buildCheck: null,
      analysis: null,
      goRevision: 'v1',
      goRevisions: {},
      generation: null,
      customVectors: null,
      verification: null,
      repairHistory: [],
      activeProposal: null,
      pendingAppliedRevision: false,
      approved: false,
      approvedAt: null,
      receipt: null,
      signedReceipt: null,
      mcpInvocations: [],
    };

    await this.saveRun(run);
    return structuredClone(run);
  }

  async getRun(runId: string): Promise<RunSession> {
    await this.init();
    const safeId = assertSafeId(runId, 'runId');
    const found = this.cache.get(safeId);
    if (!found) {
      throw new RunNotFoundError(safeId);
    }
    return structuredClone(found);
  }

  async listRuns(): Promise<RunSession[]> {
    await this.init();
    return Array.from(this.cache.values())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((r) => structuredClone(r));
  }

  async saveRun(run: RunSession): Promise<RunSession> {
    await this.init();
    const safeId = assertSafeId(run.runId, 'runId');
    run.updatedAt = new Date().toISOString();
    const snapshot = structuredClone(run);
    this.cache.set(safeId, snapshot);
    const targetPath = path.join(this.runsDir, `${safeId}.json`);
    await this.enqueueWrite(() => this.atomicWriteJson(targetPath, snapshot));
    return structuredClone(snapshot);
  }

  async deleteRun(runId: string): Promise<void> {
    await this.init();
    const safeId = assertSafeId(runId, 'runId');
    if (!this.cache.has(safeId)) {
      throw new RunNotFoundError(safeId);
    }
    this.cache.delete(safeId);
    const targetPath = path.join(this.runsDir, `${safeId}.json`);
    await this.enqueueWrite(async () => {
      try {
        await fs.unlink(targetPath);
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') throw err;
      }
    });
  }
}
