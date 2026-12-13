import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { ServerConfig } from '../config.ts';
import type { ToolchainStatus } from '../types.ts';

const execFileAsync = promisify(execFile);

export interface ExecResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
}

export async function runBinary(
  command: string,
  args: string[],
  options?: { cwd?: string; timeoutMs?: number }
): Promise<ExecResult> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd: options?.cwd,
      timeout: options?.timeoutMs ?? 10000,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
    });
    return {
      ok: true,
      stdout: stdout ?? '',
      stderr: stderr ?? '',
      exitCode: 0,
    };
  } catch (err: unknown) {
    const e = err as {
      stdout?: string;
      stderr?: string;
      code?: number | string;
      message?: string;
    };
    return {
      ok: false,
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? e.message ?? 'Execution failed',
      exitCode: typeof e.code === 'number' ? e.code : 1,
    };
  }
}

async function probeBinary(
  command: string,
  versionArgs: string[]
): Promise<{ available: boolean; version: string | null; path: string | null }> {
  const res = await runBinary(command, versionArgs, { timeoutMs: 4000 });
  if (!res.ok) {
    return { available: false, version: null, path: null };
  }
  const firstLine = (res.stdout || res.stderr).split(/\r?\n/).find((l) => l.trim().length > 0) ?? null;
  const whichCmd = process.platform === 'win32' ? 'where' : 'which';
  const whichRes = await runBinary(whichCmd, [command], { timeoutMs: 3000 });
  const binPath = whichRes.ok
    ? (whichRes.stdout.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? null)
    : null;
  return {
    available: true,
    version: firstLine?.trim() ?? null,
    path: binPath,
  };
}

let cachedToolchainProbe: { status: ToolchainStatus; expiresAt: number } | null = null;

export async function detectToolchains(
  config: ServerConfig,
  forceRefresh = false
): Promise<ToolchainStatus> {
  const now = Date.now();
  if (!forceRefresh && cachedToolchainProbe && cachedToolchainProbe.expiresAt > now) {
    return {
      ...cachedToolchainProbe.status,
      gemini: {
        configured: Boolean(config.geminiApiKey),
        model: config.geminiModel,
      },
    };
  }

  const [cobc, go, z3] = await Promise.all([
    probeBinary('cobc', ['--version']),
    probeBinary('go', ['version']),
    probeBinary('z3', ['--version']),
  ]);

  const status: ToolchainStatus = {
    cobc,
    go,
    z3,
    gemini: {
      configured: Boolean(config.geminiApiKey),
      model: config.geminiModel,
    },
  };

  cachedToolchainProbe = {
    status,
    expiresAt: now + 30_000,
  };

  return status;
}
