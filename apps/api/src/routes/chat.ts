import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from './auth.js';
import { withUser } from '../db/pool.js';
import { config } from '../config.js';
import { HttpError } from '../services/documents.js';
import { answerQuestion } from '../services/chat.js';

export const chat = Router();
chat.use(requireAuth);
const uuid = z.string().uuid();

chat.get('/', async (req, res) =>
  res.json((await withUser(req.userId!, (c) => c.query('SELECT id,title,created_at FROM conversations ORDER BY created_at DESC LIMIT 100'))).rows));

chat.post('/', async (req, res) =>
  res.json((await withUser(req.userId!, (c) => c.query('INSERT INTO conversations (user_id) VALUES ($1) RETURNING id,title,created_at', [req.userId]))).rows[0]));

chat.get('/:id/messages', async (req, res) => {
  const id = uuid.safeParse(req.params.id);
  if (!id.success) throw new HttpError(404, 'Not found');
  res.json((await withUser(req.userId!, (c) => c.query('SELECT id,role,content,citations,created_at FROM messages WHERE conversation_id=$1 ORDER BY created_at', [id.data]))).rows);
});

chat.delete('/:id', async (req, res) => {
  const id = uuid.safeParse(req.params.id);
  if (!id.success) throw new HttpError(404, 'Not found');
  await withUser(req.userId!, (c) => c.query('DELETE FROM conversations WHERE id=$1', [id.data]));
  res.json({ ok: true });
});

chat.post('/:id/messages', async (req, res) => {
  const id = uuid.safeParse(req.params.id);
  const body = z.object({ content: z.string().trim().min(1).max(2000) }).safeParse(req.body);
  if (!id.success) throw new HttpError(404, 'Not found');
  if (!body.success) throw new HttpError(400, 'Question must be 1-2000 characters');

  const result = await withUser(req.userId!, async (c) => {
    const conv = await c.query('SELECT 1 FROM conversations WHERE id=$1', [id.data]);
    if (!conv.rowCount) throw new HttpError(404, 'Not found');
    const used = await c.query(`SELECT count(*)::int n FROM messages WHERE role='user' AND created_at > now() - interval '1 day'`);
    if (used.rows[0].n >= config.maxMessagesPerDay) throw new HttpError(429, 'Daily message limit reached');

    const history = (await c.query('SELECT role,content FROM messages WHERE conversation_id=$1 ORDER BY created_at', [id.data])).rows;
    const answer = await answerQuestion(c, body.data.content, history);
    await c.query('INSERT INTO messages (conversation_id,user_id,role,content) VALUES ($1,$2,$3,$4)', [id.data, req.userId, 'user', body.data.content]);
    const m = await c.query(
      `INSERT INTO messages (conversation_id,user_id,role,content,citations) VALUES ($1,$2,'assistant',$3,$4) RETURNING id,role,content,citations,created_at`,
      [id.data, req.userId, answer.text, JSON.stringify(answer.citations)]);
    if (!history.length)
      await c.query('UPDATE conversations SET title=$2 WHERE id=$1', [id.data, body.data.content.slice(0, 60)]);
    return { ...m.rows[0], refused: answer.refused, droppedUnverified: answer.droppedUnverified };
  });
  res.json(result);
});
