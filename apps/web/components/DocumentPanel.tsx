'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, FileText, FileType2, Trash2, UploadCloud } from 'lucide-react';
import { api, type Doc } from '@/lib/api';
import { cx, formatBytes, timeAgo } from '@/lib/format';
import { ConfirmDialog, Spinner, useToast } from '@/components/ui';

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT = ['.pdf', '.docx', '.txt', '.md'];

const statusStyle: Record<Doc['status'], string> = {
  queued: 'bg-slate-100 text-slate-600', processing: 'bg-amber-50 text-amber-700',
  ready: 'bg-emerald-50 text-emerald-700', failed: 'bg-red-50 text-red-700',
};
const statusText: Record<Doc['status'], string> = { queued: 'Queued', processing: 'Reading…', ready: 'Ready', failed: 'Failed' };

function FileIcon({ name }: { name: string }) {
  const ext = name.split('.').pop()?.toLowerCase();
  const tone = ext === 'pdf' ? 'bg-red-50 text-red-600' : ext === 'docx' ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-600';
  const I = ext === 'pdf' ? FileType2 : FileText;
  return <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', tone)}><I className="h-5 w-5" aria-hidden /></span>;
}

export default function DocumentPanel({ onCountChange, onDeleted }: { onCountChange?: (readyDocs: number) => void; onDeleted?: () => void }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState<{ doc: Doc; all: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const load = useCallback(() => api<Doc[]>('/documents').then(setDocs).catch((e) => toast('error', e.message)), [toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { onCountChange?.((docs ?? []).filter((d) => d.status === 'ready' && d.is_current).length); }, [docs, onCountChange]);

  const pending = (docs ?? []).some((d) => d.status === 'queued' || d.status === 'processing');
  useEffect(() => { if (!pending) return; const t = setInterval(load, 2000); return () => clearInterval(t); }, [pending, load]);

  async function upload(files: FileList | File[] | null) {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    for (const f of list) {
      if (!ACCEPT.some((e) => f.name.toLowerCase().endsWith(e))) { toast('error', `${f.name}: unsupported type. Use PDF, DOCX, TXT or MD.`); continue; }
      if (f.size > MAX_BYTES) { toast('error', `${f.name} is larger than 25 MB.`); continue; }
      setUploading((n) => n + 1);
      const fd = new FormData(); fd.append('file', f);
      try { await api('/documents', { method: 'POST', body: fd }); toast('info', `${f.name} uploaded. Reading it now…`); await load(); }
      catch (e: any) { toast('error', `${f.name}: ${e.message}`); }
      finally { setUploading((n) => n - 1); }
    }
    if (input.current) input.current.value = '';
  }

  async function doDelete() {
    if (!confirm) return;
    const { doc, all } = confirm;
    try {
      await api(all ? `/documents?name=${encodeURIComponent(doc.name)}` : `/documents/${doc.id}`, { method: 'DELETE' });
      toast('success', all ? `Deleted ${doc.name} and all its versions.` : `Deleted version ${doc.version} of ${doc.name}.`);
    } catch (e: any) { toast('error', e.message); }
    setConfirm(null); load(); onDeleted?.();
  }

  const names = [...new Set((docs ?? []).map((d) => d.name))];
  return (
    <section aria-label="Your documents" className="flex h-full flex-col bg-white">
      <div className="p-4 pb-3">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Library</h2>
        <div role="button" tabIndex={0} aria-label="Upload documents"
          onClick={() => input.current?.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
          className={cx('cursor-pointer rounded-xl border-2 border-dashed px-4 py-5 text-center transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-100',
            drag ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50')}>
          <span className={cx('mx-auto flex h-10 w-10 items-center justify-center rounded-full', drag ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-500')}>
            {uploading ? <Spinner className="h-5 w-5" /> : <UploadCloud className="h-5 w-5" aria-hidden />}
          </span>
          <p className="mt-2 text-sm font-medium text-slate-800">{uploading ? 'Uploading…' : drag ? 'Drop to upload' : 'Drop files or click to upload'}</p>
          <p className="mt-0.5 text-xs text-slate-500">PDF, DOCX, TXT, MD · up to 25 MB</p>
          <input ref={input} data-testid="file-input" type="file" multiple accept={ACCEPT.join(',')} className="hidden" onChange={(e) => upload(e.target.files)} />
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-slate-500">Same file name = new version. Only the newest version is used for answers.</p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {docs === null && <div className="space-y-2" aria-hidden>{[0, 1].map((i) => <div key={i} className="h-[72px] animate-pulse rounded-xl bg-slate-100" />)}</div>}
        {docs?.length === 0 && <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No documents yet.<br />Upload one to start asking questions.</p>}
        <ul className="space-y-2.5">
          {names.map((n) => {
            const versions = (docs ?? []).filter((d) => d.name === n);
            const top = versions[0];
            const isOpen = open[n];
            return (
              <li key={n} className="anim-fade-up overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-3 p-3">
                  <FileIcon name={n} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900" title={n}>{n}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                      <span className={cx('inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium', statusStyle[top.status])}>
                        {(top.status === 'processing' || top.status === 'queued') && <Spinner className="h-3 w-3" />}{statusText[top.status]}
                      </span>
                      <span>v{top.version}</span>
                      {top.page_count ? <span>· {top.page_count} {top.page_count === 1 ? 'page' : 'pages'}</span> : null}
                      <span>· {formatBytes(top.size_bytes)}</span>
                    </p>
                  </div>
                  <button onClick={() => setConfirm({ doc: top, all: true })} aria-label={`Delete ${n}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"><Trash2 className="h-4 w-4" /></button>
                </div>
                {top.status === 'failed' && top.error && <p role="alert" className="mx-3 mb-3 flex gap-2 rounded-lg bg-red-50 px-2.5 py-2 text-xs text-red-700"><AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />{top.error}</p>}
                {top.status === 'ready' && top.error && <p className="mx-3 mb-3 flex gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800"><AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />{top.error}</p>}
                {versions.length > 1 && (
                  <>
                    <button onClick={() => setOpen({ ...open, [n]: !isOpen })} aria-expanded={isOpen} className="flex w-full items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100">
                      {versions.length} versions<ChevronDown className={cx('h-4 w-4 transition', isOpen && 'rotate-180')} />
                    </button>
                    {isOpen && (
                      <ul className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
                        {versions.map((d) => (
                          <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="flex flex-wrap items-center gap-1.5 text-slate-600">
                              <b className="font-medium text-slate-800">v{d.version}</b>
                              {d.is_current && d.status === 'ready' ? <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">in use</span>
                                : d.status === 'ready' ? <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-slate-500">superseded</span>
                                : <span className={cx('rounded-full px-1.5 py-0.5', statusStyle[d.status])}>{statusText[d.status]}</span>}
                              <span className="text-slate-400">{timeAgo(d.created_at)}</span>
                            </span>
                            <button onClick={() => setConfirm({ doc: d, all: false })} className="text-slate-400 hover:text-red-600" aria-label={`Delete version ${d.version}`}>Delete</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {confirm && (
        <ConfirmDialog
          title={confirm.all ? `Delete "${confirm.doc.name}"?` : `Delete version ${confirm.doc.version}?`}
          body={<>This permanently removes {confirm.all ? 'the file and all its versions' : `version ${confirm.doc.version} of “${confirm.doc.name}”`}, its searchable text, and any chat answers that cited {confirm.all ? 'it' : 'it'}. This can’t be undone.</>}
          confirmLabel="Delete permanently" onConfirm={doDelete} onCancel={() => setConfirm(null)} />
      )}
    </section>
  );
}
