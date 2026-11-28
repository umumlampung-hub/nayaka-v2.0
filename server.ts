import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  createNayakaApiApp,
  pullFromGasToServerCache,
  resolveEffectiveGasConfig,
} from './serverApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = createNayakaApiApp();

  // Boot warm-up jika GAS_WEB_APP_URL atau config server sudah tersedia
  if (resolveEffectiveGasConfig().url) {
    void pullFromGasToServerCache(true);
  }

  // --- VITE DEV MIDDLEWARE / STATIC PRODUCTION ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`NAYAKA server running at http://${HOST}:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

void startServer();
