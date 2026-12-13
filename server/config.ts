import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  appUrl: string;
  geminiApiKey: string | null;
  geminiModel: string;
  dataDir: string;
  maxUploadBytes: number;
  maxRepairAttempts: number;
  executionTimeoutMs: number;
  serveStaticDist: boolean;
}

function normalizeApiKey(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_GEMINI_API_KEY') return null;
  return trimmed;
}

function resolveDataDir(): string {
  const configured = process.env.VERIFLOW_DATA_DIR?.trim();
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
  }
  // Vercel Functions expose a read-only filesystem except for os.tmpdir().
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), 'veriflow-data');
  }
  return path.resolve(process.cwd(), '.veriflow-data');
}

function resolveServeStaticDist(): boolean {
  if (process.env.SERVE_STATIC_DIST === 'true') return true;
  if (process.env.SERVE_STATIC_DIST === 'false') return false;
  // The Docker/Render image sets this explicitly. On Vercel the SPA is served
  // by the `web` service, so the API service must not try to serve static files.
  return !process.env.VERCEL;
}

export function loadConfig(): ServerConfig {
  const parsedPort = Number.parseInt(process.env.PORT ?? '3001', 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3001;

  return {
    port,
    nodeEnv: process.env.NODE_ENV ?? 'development',
    appUrl: process.env.APP_URL?.trim() || `http://localhost:${port}`,
    geminiApiKey: normalizeApiKey(process.env.GEMINI_API_KEY),
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
    dataDir: resolveDataDir(),
    maxUploadBytes: Number.parseInt(process.env.VERIFLOW_MAX_UPLOAD_BYTES ?? '524288', 10) || 524288,
    maxRepairAttempts: 3,
    executionTimeoutMs: Number.parseInt(process.env.VERIFLOW_EXEC_TIMEOUT_MS ?? '15000', 10) || 15000,
    serveStaticDist: resolveServeStaticDist(),
  };
}
