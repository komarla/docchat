import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from './auth.js';
import { config } from '../config.js';
import { createDocument, listDocuments, deleteDocuments, HttpError } from '../services/documents.js';
import { withUser } from '../db/pool.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 1 } });
export const documents = Router();
documents.use(requireAuth);

documents.get('/', async (req, res) => res.json(await listDocuments(req.userId!)));

documents.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No file uploaded');
  // multer decodes names as latin1
  const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
  res.status(202).json(await createDocument(req.userId!, name, req.file.buffer));
});

documents.delete('/', async (req, res) => {
  const name = String(req.query.name ?? '');
  if (!name) throw new HttpError(400, 'name required');
  if (!(await deleteDocuments(req.userId!, { name }))) throw new HttpError(404, 'Not found');
  res.json({ ok: true });
});

documents.delete('/:id', async (req, res) => {
  if (!/^[0-9a-f-]{36}$/.test(req.params.id)) throw new HttpError(404, 'Not found');
  if (!(await deleteDocuments(req.userId!, { id: req.params.id }))) throw new HttpError(404, 'Not found');
  res.json({ ok: true });
});

// Source passage behind a citation (own data only, enforced by RLS).
documents.get('/chunks/:id', async (req, res) => {
  if (!/^[0-9a-f-]{36}$/.test(req.params.id)) throw new HttpError(404, 'Not found');
  const r = await withUser(req.userId!, (c) =>
    c.query(`SELECT c.content,c.page,d.name,d.version,d.is_current FROM chunks c JOIN documents d ON d.id=c.document_id WHERE c.id=$1`, [req.params.id]));
  if (!r.rowCount) throw new HttpError(404, 'Not found');
  res.json(r.rows[0]);
});
