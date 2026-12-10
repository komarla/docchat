import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import { buildApp } from '../src/app.js';
import { migrate, pool, withUser } from '../src/db/pool.js';
import { processOne } from '../src/services/worker.js';
import { retrieve, overview, isOverviewQuestion } from '../src/services/retrieval.js';

const app = buildApp();
const agentFor = async (email: string) => {
  const a = request.agent(app);
  await a.post('/api/auth/signup').send({ email, password: 'correct-horse-battery' }).expect(200);
  return a;
};
const ingest = async (a: request.Agent, name: string, text: string) => {
  const r = await a.post('/api/documents').attach('file', Buffer.from(text), name).expect(202);
  while (await processOne());
  return r.body as { id: string };
};
const userId = async (email: string) => (await pool.query('SELECT id FROM users WHERE email=$1', [email])).rows[0].id as string;

const tag = Date.now();
const A = `a${tag}@t.dev`, B = `b${tag}@t.dev`;

beforeAll(async () => { await migrate(); });
afterAll(async () => {
  await pool.query('DELETE FROM users WHERE email = ANY($1)', [[A, B]]);
  await pool.end();
});

describe('auth', () => {
  it('rejects unauthenticated access', async () => {
    await request(app).get('/api/documents').expect(401);
  });
  it('rejects bad logins and duplicate signups', async () => {
    await request(app).post('/api/auth/login').send({ email: 'nobody@t.dev', password: 'whatever123' }).expect(401);
    const a = await agentFor(A);
    await request(app).post('/api/auth/signup').send({ email: A, password: 'correct-horse-battery' }).expect(409);
    await a.get('/api/auth/me').expect(200);
  });
});

describe('uploads', () => {
  it('rejects files that are not what they claim to be', async () => {
    const a = await agentFor(`c${tag}@t.dev`);
    await a.post('/api/documents').attach('file', Buffer.from([0, 1, 2, 3, 0, 0, 255]), 'evil.pdf').expect(415);
    await pool.query('DELETE FROM users WHERE email=$1', [`c${tag}@t.dev`]);
  });
});

describe('privacy, versions, deletion', () => {

  it('isolates tenants', async () => {
    const a = request.agent(app);
    await a.post('/api/auth/login').send({ email: A, password: 'correct-horse-battery' }).expect(200);
    const b = await agentFor(B);
    const doc = await ingest(a, 'secret.txt', 'The launch codename is PROJECT-ZEBRA-9731. It is confidential.');
    // B sees nothing
    expect((await b.get('/api/documents')).body).toEqual([]);
    await b.delete(`/api/documents/${doc.id}`).expect(404);
    const hitsB = await withUser(await userId(B), (c) => retrieve(c, 'What is the launch codename PROJECT-ZEBRA-9731?'));
    expect(hitsB).toEqual([]);
    const hitsA = await withUser(await userId(A), (c) => retrieve(c, 'What is the launch codename?'));
    expect(hitsA[0]?.content).toContain('ZEBRA');
    // RLS blocks even a query with no WHERE clause
    const raw = await withUser(await userId(B), (c) => c.query('SELECT * FROM chunks'));
    expect(raw.rowCount).toBe(0);
  });

  it('answers from the newest version only, and deletion removes everything', async () => {
    const a = request.agent(app);
    await a.post('/api/auth/login').send({ email: A, password: 'correct-horse-battery' }).expect(200);
    await ingest(a, 'policy.txt', 'Refund window: customers have 14 days to request a refund.');
    await ingest(a, 'policy.txt', 'Refund window: customers have 30 days to request a refund.');
    const uid = await userId(A);
    const hits = (await withUser(uid, (c) => retrieve(c, 'refund window days'))).filter((h) => h.documentName === 'policy.txt');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.content.includes('30 days'))).toBe(true);
    expect(hits.some((h) => h.content.includes('14 days'))).toBe(false);

    const docs = (await a.get('/api/documents')).body.filter((d: any) => d.name === 'policy.txt');
    expect(docs.map((d: any) => [d.version, d.is_current])).toEqual([[2, true], [1, false]]);
    const paths = (await pool.query('SELECT storage_path FROM documents WHERE name=$1 AND user_id=$2', ['policy.txt', uid])).rows.map((r) => r.storage_path);

    await a.delete('/api/documents').query({ name: 'policy.txt' }).expect(200);
    expect((await pool.query('SELECT count(*)::int n FROM documents WHERE name=$1 AND user_id=$2', ['policy.txt', uid])).rows[0].n).toBe(0);
    expect((await pool.query(`SELECT count(*)::int n FROM chunks WHERE content LIKE '%Refund window%' AND user_id=$1`, [uid])).rows[0].n).toBe(0);
    for (const p of paths) expect(fs.existsSync(p)).toBe(false);
  });

  it('deleting the current version falls back to the previous one', async () => {
    const a = request.agent(app);
    await a.post('/api/auth/login').send({ email: A, password: 'correct-horse-battery' }).expect(200);
    await ingest(a, 'rate.txt', 'The rate is 5 percent.');
    const v2 = await ingest(a, 'rate.txt', 'The rate is 7 percent.');
    await a.delete(`/api/documents/${v2.id}`).expect(200);
    const docs = (await a.get('/api/documents')).body.filter((d: any) => d.name === 'rate.txt');
    expect(docs).toHaveLength(1);
    expect(docs[0].is_current).toBe(true);
  });

  it('overview questions bypass topic matching but still only see current versions', async () => {
    expect(isOverviewQuestion('what is the info in my doc')).toBe(true);
    expect(isOverviewQuestion('Summarise the document')).toBe(true);
    expect(isOverviewQuestion('What is the refund window?')).toBe(false);
    const a = request.agent(app);
    await a.post('/api/auth/login').send({ email: A, password: 'correct-horse-battery' }).expect(200);
    await ingest(a, 'notes.txt', 'Quarterly notes: budget approved for hiring two engineers.');
    await ingest(a, 'notes.txt', 'Quarterly notes: budget approved for hiring five engineers.');
    const hits = (await withUser(await userId(A), (c) => overview(c))).filter((h) => h.documentName === 'notes.txt');
    expect(hits).toHaveLength(1);
    expect(hits[0].content).toContain('five');
  });
});
