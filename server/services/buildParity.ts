import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { BuildBlocker, BuildCheckResult, StagedFile } from '../../web/src/engine/types.ts';
import { DEFAULT_COMPILER_FLAGS } from '../../web/src/engine/sampleSlice.ts';
import { runBuildParityCheck } from '../../web/src/engine/verification.ts';
import { ValidationError } from '../store.ts';
import type { ServerConfig } from '../config.ts';
import { detectToolchains, runBinary } from './toolchains.ts';

const ALLOWED_COBC_FLAG_REGEX = /^-(?:std=[a-z0-9-]+|f[a-z0-9-]+|W[a-z0-9-]*|free|fixed|binary-size=[a-z0-9-]+)$/i;
const SAFE_FILENAME_REGEX = /^[A-Za-z0-9._-]{1,128}$/;

export function computeNodeSha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export function sanitizeStageFilename(rawName: string, kind: 'cbl' | 'cpy'): string {
  const trimmed = rawName.trim();
  if (
    !trimmed ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    !SAFE_FILENAME_REGEX.test(trimmed)
  ) {
    throw new ValidationError(
      `Invalid filename "${rawName}". Use alphanumeric, dot, underscore, or dash characters only (no path separators).`
    );
  }
  const base = trimmed;
  const lower = base.toLowerCase();
  if (kind === 'cbl' && !lower.endsWith('.cbl') && !lower.endsWith('.cob')) {
    return `${base}.cbl`;
  }
  if (kind === 'cpy' && !lower.endsWith('.cpy')) {
    return `${base}.cpy`;
  }
  return base;
}

export function createServerStagedFile(params: {
  name: string;
  kind: 'cbl' | 'cpy';
  content: string;
  sourceOrigin: 'prepared-demo' | 'user-upload';
  maxBytes: number;
}): StagedFile {
  const { kind, content, sourceOrigin, maxBytes } = params;
  if (kind !== 'cbl' && kind !== 'cpy') {
    throw new ValidationError('File kind must be "cbl" or "cpy".');
  }
  if (typeof content !== 'string' || !content.trim()) {
    throw new ValidationError('File content must be a non-empty string.');
  }
  const sizeBytes = Buffer.byteLength(content, 'utf8');
  if (sizeBytes > maxBytes) {
    throw new ValidationError(`File exceeds maximum allowed size of ${maxBytes} bytes.`, 413);
  }

  const name = sanitizeStageFilename(params.name, kind);
  const sha256 = computeNodeSha256Hex(content);
  return {
    id: `${kind}-${name.toLowerCase()}`,
    name,
    kind,
    content,
    sizeBytes,
    sha256,
    shortSha: sha256.slice(0, 10),
    sourceOrigin,
  };
}

export function parseSafeCobcFlags(compilerFlags: string): string[] {
  const raw = (compilerFlags || DEFAULT_COMPILER_FLAGS).trim();
  if (!raw) return ['-std=ibm', '-ftruncate'];
  const tokens = raw.split(/\s+/).filter(Boolean);
  const safe: string[] = [];
  for (const token of tokens) {
    if (!ALLOWED_COBC_FLAG_REGEX.test(token)) {
      throw new ValidationError(
        `Unsupported or unsafe cobc compiler flag "${token}". Allowed patterns: -std=*, -f*, -W*, -free, -fixed.`
      );
    }
    safe.push(token);
  }
  return safe;
}

export interface ServerBuildCheckOutput {
  result: BuildCheckResult;
  executionMode: 'gnucobol-cobc-e' | 'deterministic-copy-parser';
  preprocessedSource?: string;
}

export async function executeServerBuildParityCheck(
  files: StagedFile[],
  compilerFlags: string,
  config: ServerConfig
): Promise<ServerBuildCheckOutput> {
  const safeFlags = parseSafeCobcFlags(compilerFlags);
  const normalizedFlags = safeFlags.join(' ');
  const deterministic = runBuildParityCheck(files, normalizedFlags);

  if (!deterministic.passed) {
    return {
      result: deterministic,
      executionMode: 'deterministic-copy-parser',
    };
  }

  const toolchains = await detectToolchains(config);
  if (!toolchains.cobc.available) {
    return {
      result: deterministic,
      executionMode: 'deterministic-copy-parser',
    };
  }

  // Real GnuCOBOL cobc -E verification inside an isolated temporary directory
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coldboot-cobc-'));
  try {
    for (const file of files) {
      const safeName = path.basename(file.name);
      await fs.writeFile(path.join(tmpDir, safeName), file.content, 'utf8');
    }

    const cblFiles = files.filter((f) => f.kind === 'cbl');
    const blockers: BuildBlocker[] = [];
    let preprocessedSource = '';

    for (const cbl of cblFiles) {
      const targetPath = path.join(tmpDir, path.basename(cbl.name));
      const execRes = await runBinary(
        'cobc',
        ['-E', ...safeFlags, '-I', tmpDir, targetPath],
        { cwd: tmpDir, timeoutMs: config.executionTimeoutMs }
      );
      if (!execRes.ok) {
        blockers.push({
          code: 'COBC_PREPROCESS_ERROR',
          missingCopybook: '—',
          referencedInFile: cbl.name,
          referencedAtLine: 1,
          explanation: `GnuCOBOL preprocess (cobc -E ${normalizedFlags}) failed: ${execRes.stderr.trim() || execRes.stdout.trim()}`,
          recommendedAction: 'Fix the COBOL syntax or missing SYSLIB copybook reported by cobc -E and rerun Build Check.',
        });
      } else {
        preprocessedSource += execRes.stdout;
      }
    }

    if (blockers.length > 0) {
      return {
        result: {
          ...deterministic,
          passed: false,
          blockers,
          summary: `Build parity blocked by cobc -E: ${blockers.length} error(s) detected.`,
        },
        executionMode: 'gnucobol-cobc-e',
      };
    }

    return {
      result: {
        ...deterministic,
        summary: `${deterministic.summary} Verified with native GnuCOBOL (cobc -E).`,
      },
      executionMode: 'gnucobol-cobc-e',
      preprocessedSource,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
