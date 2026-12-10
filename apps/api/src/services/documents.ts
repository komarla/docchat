import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pool, withUser } from '../db/pool.js';
import { config } from '../config.js';

export type Kind = 'pdf' | 'docx' | 'text';

/** Decide file type from content (magic bytes), never from the client-supplied name/mime. */
export function sniff(buf: Buffer): { kind: Kind; mime: string } | null {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return { kind: 'pdf', mime: 'application/pdf' };
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    // zip container: accept only if it looks like a Word document
    if (buf.includes(Buffer.from('word/document.xml')))
      return { kind: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    return null;
  }
  const head = buf.subarray(0, 8192);
  if (head.includes(0)) return null;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return { kind: 'text', mime: 'text/plain' };
  } catch {
    return null;
  }
}

export async function createDocument(userId: string, rawName: string, buf: Buffer) {
  const type = sniff(buf);
  if (!type) throw new HttpError(415, 'Unsupported or corrupt file. Upload PDF, DOCX, TXT or MD.');
  const name = path.basename(rawName).replace(/[\u0000-\u001f]/g, '').slice(0, 200) || 'untitled';

  const dir = path.join(config.uploadDir, userId);
  await fs.mkdir(dir, { recursive: true });
  const storagePath = path.join(dir, crypto.randomUUID());
  await fs.writeFile(storagePath, buf, { mode: 0o600 });

  try {
    return await withUser(userId, async (c) => {
      const count = await c.query('SELECT count(*)::int n FROM documents');
      if (count.rows[0].n >= config.maxDocsPerUser) throw new HttpError(429, 'Document limit reached. Delete something first.');
      const prev = await c.query('SELECT coalesce(max(version),0)::int v FROM documents WHERE name=$1', [name]);
      const version = prev.rows[0].v + 1;
      // is_current is flipped by the worker only once the new version is fully ingested,
      // so the old version keeps answering until the new one is ready (and never after).
      const r = await c.query(
        `INSERT INTO documents (user_id,name,version,is_current,mime,size_bytes,storage_path)
         VALUES ($1,$2,$3,false,$4,$5,$6) RETURNING id,name,version,status`,
        [userId, name, version, type.mime, buf.length, storagePath],
      );
      return r.rows[0];
    });
  } catch (e) {
    await fs.rm(storagePath, { force: true });
    throw e;
  }
}

export async function listDocuments(userId: string) {
  return withUser(userId, async (c) =>
    (await c.query(
      `SELECT id,name,version,is_current,status,error,size_bytes,page_count,created_at
       FROM documents ORDER BY name, version DESC`,
    )).rows,
  );
}

/** Hard delete: rows (chunks cascade), blobs, and any chat answers derived from the documents. */
export async function deleteDocuments(userId: string, where: { id?: string; name?: string }) {
  const paths = await withUser(userId, async (c) => {
    const docs = where.id
      ? await c.query('SELECT id,name,storage_path FROM documents WHERE id=$1', [where.id])
      : await c.query('SELECT id,name,storage_path FROM documents WHERE name=$1', [where.name]);
    if (!docs.rowCount) return null;
    const ids: string[] = docs.rows.map((d) => d.id);

    // Remove assistant answers that cite these docs, plus the question that prompted each.
    const hits = await c.query(
      `SELECT id, conversation_id, created_at FROM messages m
       WHERE role='assistant' AND EXISTS (
         SELECT 1 FROM jsonb_array_elements(m.citations) x WHERE x->>'documentId' = ANY($1::text[]))`,
      [ids],
    );
    for (const h of hits.rows) {
      await c.query(
        `DELETE FROM messages WHERE id = (
           SELECT id FROM messages WHERE conversation_id=$1 AND role='user' AND created_at < $2
           ORDER BY created_at DESC LIMIT 1)`,
        [h.conversation_id, h.created_at],
      );
      await c.query('DELETE FROM messages WHERE id=$1', [h.id]);
    }
    await c.query('DELETE FROM documents WHERE id = ANY($1::uuid[])', [ids]);

    // If we removed the current version, promote the newest remaining ready version of that name.
    const names = [...new Set(docs.rows.map((d) => d.name))];
    for (const n of names) {
      const cur = await c.query('SELECT 1 FROM documents WHERE name=$1 AND is_current', [n]);
      if (!cur.rowCount)
        await c.query(
          `UPDATE documents SET is_current=true WHERE id = (
             SELECT id FROM documents WHERE name=$1 AND status='ready' ORDER BY version DESC LIMIT 1)`,
          [n],
        );
    }
    return docs.rows.map((d) => d.storage_path as string);
  });
  if (!paths) return false;
  await Promise.all(paths.map((p) => fs.rm(p, { force: true })));
  return true;
}

export async function deleteAllUserFiles(userId: string) {
  await fs.rm(path.join(config.uploadDir, userId), { recursive: true, force: true });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
