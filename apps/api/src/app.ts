import 'express-async-errors';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { auth } from './routes/auth.js';
import { documents } from './routes/documents.js';
import { chat } from './routes/chat.js';
import { HttpError } from './services/documents.js';

export function buildApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(cors({ origin: config.webOrigin, credentials: true }));
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());
  // Auth endpoints: slow down credential stuffing.
  const tooMany = { error: 'Too many attempts. Please wait a few minutes and try again.' };
  app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, limit: config.loginLimit, message: tooMany }));
  app.use('/api/auth/signup', rateLimit({ windowMs: 60 * 60_000, limit: config.signupLimit, message: tooMany }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', auth);
  app.use('/api/documents', documents);
  app.use('/api/conversations', chat);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File too large (25 MB max)' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });
  return app;
}
