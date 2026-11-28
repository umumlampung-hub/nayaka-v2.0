import type { IncomingMessage, ServerResponse } from 'node:http';
import { createNayakaApiApp } from '../serverApp.js';

const app = createNayakaApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const rawUrl = req.url || '/';
  if (!rawUrl.startsWith('/api/') && rawUrl !== '/api') {
    req.url = `/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  }
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
