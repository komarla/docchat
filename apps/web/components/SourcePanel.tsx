'use client';
import { useEffect, useState } from 'react';
import { FileText, ShieldAlert, X } from 'lucide-react';
import { api, type Citation } from '@/lib/api';
import { Spinner } from '@/components/ui';

interface Chunk { content: string; page: number | null; name: string; version: number; is_current: boolean }
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Highlight the cited quote inside its passage, tolerating Markdown punctuation between words. */
function Highlighted({ text, quote }: { text: string; quote: string }) {
  const tokens = quote.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return <>{text}</>;
  let m: RegExpExecArray | null = null;
  try { m = new RegExp(tokens.map(esc).join('[\\s*_`|#>\\-–—]+'), 'i').exec(text); } catch { /* fall through */ }
  if (!m) return <>{text}</>;
  return <>{text.slice(0, m.index)}<mark className="rounded bg-amber-200/70 px-0.5 text-slate-900">{m[0]}</mark>{text.slice(m.index + m[0].length)}</>;
}

export default function SourcePanel({ cite, onClose }: { cite: Citation; onClose: () => void }) {
  const [chunk, setChunk] = useState<Chunk | null>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    setChunk(null); setGone(false);
    let live = true;
    api<Chunk>(`/documents/chunks/${cite.chunkId}`).then((c) => live && setChunk(c)).catch(() => live && setGone(true));
    return () => { live = false; };
  }, [cite.chunkId]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  return (
    <aside aria-label="Source" className="flex h-full flex-col bg-white">
      <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
        <div className="flex min-w-0 gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><FileText className="h-5 w-5" aria-hidden /></span>
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Source [{cite.n}]</p>
            <p className="truncate text-sm font-semibold text-slate-900" title={cite.documentName}>{cite.documentName}</p>
            <p className="mt-0.5 text-xs text-slate-500">Version {cite.version}{cite.page ? ` · Page ${cite.page}` : ''}</p>
          </div>
        </div>
        <button onClick={onClose} aria-label="Close source" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-5 w-5" /></button>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">Quoted evidence</p>
          <blockquote className="rounded-lg border-l-4 border-indigo-500 bg-indigo-50/60 px-3.5 py-3 text-sm italic leading-relaxed text-slate-800">“{cite.quote}”</blockquote>
        </div>
        {chunk && !chunk.is_current && (
          <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"><ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />This answer used an earlier version of the document. A newer version has since replaced it.</p>
        )}
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">In context</p>
          {!chunk && !gone && <div className="flex items-center gap-2 text-sm text-slate-500"><Spinner />Loading passage…</div>}
          {gone && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">The full passage is no longer available.</p>}
          {chunk && <p className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-[13px] leading-relaxed text-slate-700"><Highlighted text={chunk.content} quote={cite.quote} /></p>}
        </div>
      </div>
    </aside>
  );
}
