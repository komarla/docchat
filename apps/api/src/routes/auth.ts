import { Router, type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { config } from '../config.js';

const COOKIE = 'sid';
const SESSION_DAYS = 14;

function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`;
}
function verifyPassword(pw: string, stored: string): boolean {
  const [, saltHex, hashHex] = stored.split('$');
  const h = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64);
  return crypto.timingSafeEqual(h, Buffer.from(hashHex, 'hex'));
}
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

async function startSession(res: Response, userId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await pool.query('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ($1,$2,$3)', [sha(token), userId, expires]);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.secureCookies, expires, path: '/' });
}

declare global { namespace Express { interface Request { userId?: string } } }

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: 'Not signed in' });
  const r = await pool.query('SELECT user_id FROM sessions WHERE token_hash=$1 AND expires_at>now()', [sha(token)]);
  if (!r.rowCount) return res.status(401).json({ error: 'Session expired' });
  req.userId = r.rows[0].user_id;
  next();
}

const creds = z.object({ email: z.string().email().max(200).transform((s) => s.toLowerCase()), password: z.string().min(8).max(200) });
export const auth = Router();

auth.post('/signup', async (req, res) => {
  const p = creds.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Valid email and a password of 8+ characters required' });
  try {
    const r = await pool.query('INSERT INTO users (email,password_hash) VALUES ($1,$2) RETURNING id', [p.data.email, hashPassword(p.data.password)]);
    await startSession(res, r.rows[0].id);
    res.json({ email: p.data.email });
  } catch (e: any) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email already registered' });
    throw e;
  }
});

auth.post('/login', async (req, res) => {
  const p = creds.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid credentials' });
  const r = await pool.query('SELECT id,password_hash FROM users WHERE email=$1', [p.data.email]);
  // Always hash-compare to avoid leaking which emails exist via timing.
  const stored = r.rows[0]?.password_hash ?? hashPassword('dummy-password');
  const ok = verifyPassword(p.data.password, stored) && r.rowCount === 1;
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  await startSession(res, r.rows[0].id);
  res.json({ email: p.data.email });
});

auth.post('/logout', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) await pool.query('DELETE FROM sessions WHERE token_hash=$1', [sha(token)]);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

auth.get('/me', requireAuth, async (req, res) => {
  const r = await pool.query('SELECT email FROM users WHERE id=$1', [req.userId]);
  res.json({ email: r.rows[0].email });
});

// Account deletion: cascades to every row; blobs removed by the documents service.
auth.delete('/account', requireAuth, async (req, res) => {
  const { deleteAllUserFiles } = await import('../services/documents.js');
  await deleteAllUserFiles(req.userId!);
  await pool.query('DELETE FROM users WHERE id=$1', [req.userId]);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});
