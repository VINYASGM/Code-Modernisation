import { createApp } from './app.ts';

const { app, config, store } = createApp();

async function main() {
  await store.init();

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[coldboot-backend] listening on http://0.0.0.0:${config.port} (env=${config.nodeEnv}, gemini=${
        config.geminiApiKey ? 'configured' : 'deterministic-fallback'
      })`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`[coldboot-backend] received ${signal}, shutting down...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (!process.env.VERCEL) {
  main().catch((err) => {
    console.error('[coldboot-backend] failed to start:', err);
    process.exit(1);
  });
}

export default app;
