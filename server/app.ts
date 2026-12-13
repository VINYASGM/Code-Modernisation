import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { loadConfig, type ServerConfig } from './config.ts';
import { RunNotFoundError, RunStore, ValidationError } from './store.ts';
import { createApiRouter } from './routes/api.ts';

export interface AppInstance {
  app: express.Express;
  config: ServerConfig;
  store: RunStore;
}

export function createApp(overrides?: Partial<ServerConfig>): AppInstance {
  const config: ServerConfig = {
    ...loadConfig(),
    ...overrides,
  };
  const store = new RunStore(config);
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Basic security headers for API and static responses
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', createApiRouter(config, store));

  // Unmatched /api routes always return structured 404 JSON
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: `API route ${req.method} ${req.originalUrl} not found.`,
    });
  });

  // Serve built frontend static bundle if present and enabled
  if (config.serveStaticDist) {
    const webDistDir = path.resolve(process.cwd(), 'web', 'dist');
    const distDir = fs.existsSync(webDistDir)
      ? webDistDir
      : path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof RunNotFoundError) {
      res.status(404).json({ error: 'RUN_NOT_FOUND', message: err.message });
      return;
    }
    if (err instanceof ValidationError) {
      res.status(err.statusCode).json({ error: 'VALIDATION_ERROR', message: err.message });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'INVALID_JSON', message: 'Malformed JSON request body.' });
      return;
    }

    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: 'INTERNAL_ERROR', message });
  });

  return { app, config, store };
}
