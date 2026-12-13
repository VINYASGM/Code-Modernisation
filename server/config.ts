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

export function loadConfig(): ServerConfig {
  const parsedPort = Number.parseInt(process.env.PORT ?? '3001', 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3001;

  return {
    port,
    nodeEnv: process.env.NODE_ENV ?? 'development',
    appUrl: process.env.APP_URL?.trim() || `http://localhost:${port}`,
    geminiApiKey: normalizeApiKey(process.env.GEMINI_API_KEY),
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
    dataDir: path.resolve(process.cwd(), process.env.VERIFLOW_DATA_DIR || '.veriflow-data'),
    maxUploadBytes: Number.parseInt(process.env.VERIFLOW_MAX_UPLOAD_BYTES ?? '524288', 10) || 524288,
    maxRepairAttempts: 3,
    executionTimeoutMs: Number.parseInt(process.env.VERIFLOW_EXEC_TIMEOUT_MS ?? '15000', 10) || 15000,
    serveStaticDist: process.env.SERVE_STATIC_DIST !== 'false',
  };
}
