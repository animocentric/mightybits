import path from 'node:path';
import fs from 'node:fs';
import express, { Router } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { config } from './config.js';
import { db } from './db/knex.js';
import { loadSessions, sameOrigin } from './middleware/auth.js';
import { errorHandler } from './middleware/error.js';
import { customerAuth, adminAuth } from './modules/auth/routes.js';
import { shop, media } from './modules/shop/routes.js';
import { account } from './modules/account/routes.js';
import { admin } from './modules/admin/routes.js';

export function createApp() {
  const app = express();
  if (config.TRUST_PROXY) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const api = Router();
  api.get('/health', async (_req, res) => {
    await db.raw('SELECT 1');
    res.json({ ok: true, time: new Date() });
  });
  api.use('/media', media);
  api.use(sameOrigin);
  api.use(loadSessions);
  api.use('/auth', customerAuth);
  api.use('/shop', shop);
  api.use('/account', account);
  api.use('/admin/auth', adminAuth);
  api.use('/admin', admin);
  api.use((_req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Unknown API route' } }));
  app.use('/api', api);

  // Serve the built storefront (single-app deployments).
  const webDist = process.env.WEB_DIST ? path.resolve(process.env.WEB_DIST) : path.resolve(import.meta.dirname, '../../frontend/dist');
  if (fs.existsSync(path.join(webDist, 'index.html'))) {
    app.use(express.static(webDist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(webDist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
