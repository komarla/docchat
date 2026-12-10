'use client';
import { useEffect, useRef, useState } from 'react';
import { api, type Doc } from '@/lib/api';

const badge: Record<Doc['status'], string> = {
  queued: 'bg-slate-200 text-slate-700', processing: 'bg-amber-100 text-amber-800',
  ready: 'bg-emerald-100 text-emerald-800', failed: 'bg-red-100 text-red-800',
};

export default function DocumentPanel() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [err, setErr] = useState('');
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = () => api<Doc[]>('/documents').then(setDocs).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const pending = docs.some((d) => d.status === 'queued' || d.status === 'processing');
  useEffect(() => { if (!pending) return; const t = setInterval(load, 2000); return () => clearInterval(t); }, [pending]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true); setErr('');
    for (const f of Array.from(files)) {
      const fd = new FormData(); fd.append('file', f);
      try { await api('/documents', { method: 'POST', body: fd }); } catch (e: any) { setErr(`${f.name}: ${e.message}`); }
    }
    setUploading(false); if (input.current) input.current.value = ''; load();
  }

  async function remove(d: Doc, all: boolean) {
    const msg = all
      ? `Permanently delete "${d.name}" and ALL its versions? Chat answers that cite it are deleted too. This cannot be undone.`
      : `Permanently delete version ${d.version} of "${d.name}"? This cannot be undone.`;
    if (!confirm(msg)) return;
    try { await api(all ? `/documents?name=${encodeURIComponent(d.name)}` : `/documents/${d.id}`, { method: 'DELETE' }); } catch (e: any) { setErr(e.message); }
    load();
  }

  const names = [...new Set(docs.map((d) => d.name))];
  return (
    <section className="flex h-full flex-col">
      <div className="border-b p-3">
        <label className="block cursor-pointer rounded border-2 border-dashed p-4 text-center text-sm text-slate-600 hover:bg-slate-100"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files); }}>
          {uploading ? 'Uploading…' : 'Drop files or click to upload'}
          <span className="block text-xs text-slate-400">PDF, DOCX, TXT, MD · up to 25 MB</span>
          <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => upload(e.target.files)} />
        </label>
        <p className="mt-2 text-xs text-slate-500">Uploading a file with the same name adds a new version; only the newest is used for answers.</p>
        {err && <p role="alert" className="mt-2 text-sm text-red-600">{err}</p>}
      </div>
      <ul className="flex-1 space-y-3 overflow-y-auto p-3">
        {!docs.length && <li className="text-sm text-slate-500">No documents yet.</li>}
        {names.map((n) => {
          const versions = docs.filter((d) => d.name === n);
          return (
            <li key={n} className="rounded border bg-white p-2">
              <div className="flex items-start justify-between gap-2">
                <span className="break-all text-sm font-medium">{n}</span>
                <button className="shrink-0 text-xs text-red-600 hover:underline" onClick={() => remove(versions[0], true)}>Delete all</button>
              </div>
              <ul className="mt-1 space-y-1">
                {versions.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex flex-wrap items-center gap-1">
                      <span className={`rounded px-1.5 py-0.5 ${badge[d.status]}`}>{d.status}</span>
                      v{d.version}{d.is_current && d.status === 'ready' && <b className="text-emerald-700">· in use</b>}
                      {!d.is_current && d.status === 'ready' && <span className="text-slate-400">· superseded</span>}
                      {d.page_count ? <span className="text-slate-400">· {d.page_count}p</span> : null}
                    </span>
                    <button className="text-slate-500 hover:text-red-600" onClick={() => remove(d, false)} aria-label={`Delete version ${d.version}`}>delete</button>
                    {d.error && <span className="basis-full text-slate-500">{d.error}</span>}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
