import pgvector from 'pgvector';
import type pg from 'pg';
import { embedQuery } from './embeddings.js';

export interface Hit {
  id: string; documentId: string; documentName: string; version: number;
  page: number | null; content: string; sim: number; lexical: boolean;
}

/** Hybrid search (vector + full-text) fused with reciprocal rank fusion. Current, ready versions only. */
export async function retrieve(c: pg.PoolClient, query: string, k = 8): Promise<Hit[]> {
  const vec = pgvector.toSql(await embedQuery(query));
  const terms = [...new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])].slice(0, 24);
  const tsq = terms.join(' | ');
  const r = await c.query(
    `WITH live AS (
       SELECT c.id, c.embedding, c.tsv FROM chunks c
       JOIN documents d ON d.id=c.document_id AND d.is_current AND d.status='ready'
     ),
     v AS (SELECT id, row_number() OVER (ORDER BY embedding <=> $1::vector) r FROM live ORDER BY embedding <=> $1::vector LIMIT 30),
     t AS (
       SELECT id, row_number() OVER (ORDER BY ts_rank_cd(tsv, q) DESC) r
       FROM live, to_tsquery('english', $2) q WHERE $2 <> '' AND tsv @@ q
       ORDER BY ts_rank_cd(tsv, q) DESC LIMIT 30
     )
     SELECT c.id, c.document_id, d.name, d.version, c.page, c.content,
            1 - (c.embedding <=> $1::vector) AS sim, (t.id IS NOT NULL) AS lexical,
            coalesce(1.0/(60+v.r),0) + coalesce(1.0/(60+t.r),0) AS score
     FROM chunks c JOIN documents d ON d.id=c.document_id
     LEFT JOIN v ON v.id=c.id LEFT JOIN t ON t.id=c.id
     WHERE v.id IS NOT NULL OR t.id IS NOT NULL
     ORDER BY score DESC LIMIT $3`,
    [vec, tsq, k],
  );
  return r.rows.map((x) => ({
    id: x.id, documentId: x.document_id, documentName: x.name, version: x.version,
    page: x.page, content: x.content, sim: Number(x.sim), lexical: x.lexical,
  }));
}
