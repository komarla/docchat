import fs from 'node:fs/promises';
import pgvector from 'pgvector';
import { pool, withUser } from '../db/pool.js';
import { extract } from './extract.js';
import { chunk } from './chunker.js';
import { embed } from './embeddings.js';
import type { Kind } from './documents.js';

const kindOf = (mime: string): Kind => (mime === 'application/pdf' ? 'pdf' : mime.includes('wordprocessingml') ? 'docx' : 'text');

export async function processOne(): Promise<boolean> {
  // Claim with SKIP LOCKED so multiple workers could run safely.
  const claimed = await pool.query(
    `UPDATE documents SET status='processing' WHERE id = (
       SELECT id FROM documents WHERE status='queued' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
     RETURNING id,user_id,name,mime,storage_path`,
  );
  if (!claimed.rowCount) return false;
  const doc = claimed.rows[0];
  try {
    const ex = await extract(kindOf(doc.mime), doc.storage_path);
    const chunks = chunk(ex.text).filter((c) => c.content.trim().length > 0);
    if (!chunks.length) throw new Error('No readable text found. Scanned or image-only files need a vision-capable API key.');
    // Prefix the file name so queries mentioning it match; stored content stays pristine.
    const vectors = await embed(chunks.map((c) => `${doc.name}\n${c.content}`));

    await withUser(doc.user_id, async (c) => {
      const still = await c.query('SELECT 1 FROM documents WHERE id=$1', [doc.id]);
      if (!still.rowCount) return; // deleted while processing
      for (let i = 0; i < chunks.length; i++)
        await c.query(
          'INSERT INTO chunks (user_id,document_id,ord,page,content,embedding) VALUES ($1,$2,$3,$4,$5,$6)',
          [doc.user_id, doc.id, i, chunks[i].page, chunks[i].content, pgvector.toSql(vectors[i])],
        );
      // Atomic swap: older versions stop being retrievable in the same transaction the new one becomes visible.
      await c.query('UPDATE documents SET is_current=false WHERE name=$1 AND id<>$2', [doc.name, doc.id]);
      await c.query(
        `UPDATE documents SET status='ready', is_current=true, page_count=$2, error=$3 WHERE id=$1`,
        [doc.id, ex.pages, ex.warnings.join(' ') || null],
      );
    });
  } catch (e: any) {
    console.error('ingest failed', doc.id, e?.message);
    await withUser(doc.user_id, (c) =>
      c.query(`UPDATE documents SET status='failed', error=$2 WHERE id=$1`, [doc.id, String(e?.message ?? e).slice(0, 500)]),
    ).catch(() => {});
  }
  return true;
}

export function startWorker() {
  pool.query(`UPDATE documents SET status='queued' WHERE status='processing'`).catch(() => {});
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try { while (await processOne()); } finally { running = false; }
  }, 2000);
}
