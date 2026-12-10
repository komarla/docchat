'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, FileText, History, MessageSquarePlus, SearchX, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { api, type Msg, type Citation } from '@/lib/api';
import { cx } from '@/lib/format';
import { ConfirmDialog, Spinner, useToast } from '@/components/ui';

interface Conv { id: string; title: string }
const SUGGESTIONS = ['Summarise my documents', 'What are the key dates and numbers?', 'List any deadlines or obligations', 'What are the main risks mentioned?'];
const REFUSAL = "I couldn't find that in your documents.";

function Answer({ m, onOpen, active }: { m: Msg; onOpen: (c: Citation) => void; active?: number }) {
  const parts = m.content.split(/(\[\d+\])/g);
  return (
    <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">
      {parts.map((p, i) => {
        const n = /^\[(\d+)\]$/.exec(p)?.[1];
        const c = n ? m.citations.find((x) => x.n === Number(n)) : null;
        return c ? (
          <button key={i} onClick={() => onOpen(c)} title={`${c.documentName} · v${c.version}${c.page ? ` · p.${c.page}` : ''}`} aria-label={`Open source ${n}`}
            className={cx('mx-0.5 inline-flex h-[18px] min-w-[18px] -translate-y-px items-center justify-center rounded-md px-1 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400',
              active === c.n ? 'bg-indigo-600 text-white' : 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200')}>{n}</button>
        ) : <span key={i}>{p}</span>;
      })}
    </p>
  );
}

function Typing() {
  return (
    <div className="anim-fade-up flex items-center gap-3" role="status" aria-label="Searching your documents">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white"><Sparkles className="h-4 w-4" aria-hidden /></span>
      <div className="flex items-center gap-2 rounded-2xl rounded-tl-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">
        <span className="flex gap-1" aria-hidden><span className="dot h-1.5 w-1.5 rounded-full bg-indigo-500" /><span className="dot h-1.5 w-1.5 rounded-full bg-indigo-500" /><span className="dot h-1.5 w-1.5 rounded-full bg-indigo-500" /></span>
        Searching your documents…
      </div>
    </div>
  );
}

export default function ChatPanel({ readyDocs, source, onSource, reloadKey = 0 }: { readyDocs: number; source: Citation | null; onSource: (c: Citation | null) => void; reloadKey?: number }) {
  const [convs, setConvs] = useState<Conv[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const [delConv, setDelConv] = useState<Conv | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const toast = useToast();

  const loadConvs = () => api<Conv[]>('/conversations').then(setConvs).catch(() => {});
  useEffect(() => { loadConvs(); }, []);
  // A document was deleted: the server also removed answers that cited it, so refresh what we show.
  useEffect(() => {
    if (!reloadKey) return;
    loadConvs();
    if (active) api<Msg[]>(`/conversations/${active}/messages`).then(setMsgs).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, busy]);
  useEffect(() => { // auto-grow composer
    const el = ta.current; if (!el) return;
    el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  }, [text]);

  async function openConv(id: string) {
    setHistOpen(false); onSource(null); setActive(id);
    try { setMsgs(await api<Msg[]>(`/conversations/${id}/messages`)); } catch (e: any) { toast('error', e.message); }
  }
  function newChat() { setActive(null); setMsgs([]); onSource(null); setHistOpen(false); ta.current?.focus(); }
  async function removeConv() {
    if (!delConv) return;
    try { await api(`/conversations/${delConv.id}`, { method: 'DELETE' }); if (active === delConv.id) newChat(); toast('success', 'Conversation deleted.'); }
    catch (e: any) { toast('error', e.message); }
    setDelConv(null); loadConvs();
  }

  async function ask(q: string) {
    q = q.trim(); if (!q || busy) return;
    setBusy(true); setText('');
    setMsgs((m) => [...m, { id: 'tmp-' + Date.now(), role: 'user', content: q, citations: [] }]);
    try {
      let id = active;
      if (!id) { id = (await api<Conv>('/conversations', { method: 'POST' })).id; setActive(id); }
      const a = await api<Msg>(`/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ content: q }) });
      setMsgs((m) => [...m, a]);
      loadConvs();
    } catch (e: any) {
      toast('error', e.message);
      setMsgs((m) => m.slice(0, -1)); setText(q); // roll back so the question isn't lost
    } finally { setBusy(false); }
  }

  const empty = !msgs.length && !busy;
  return (
    <div className="relative flex h-full min-w-0 flex-col bg-slate-50">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
        <h2 className="truncate text-sm font-semibold text-slate-900">{convs.find((c) => c.id === active)?.title ?? 'New chat'}</h2>
        <div className="relative flex items-center gap-1.5">
          <button onClick={() => setHistOpen(!histOpen)} aria-expanded={histOpen} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"><History className="h-4 w-4" />History</button>
          <button onClick={newChat} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"><MessageSquarePlus className="h-4 w-4" />New chat</button>
          {histOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setHistOpen(false)} />
              <div className="anim-fade-up absolute right-0 top-full z-30 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                {!convs.length && <p className="px-4 py-5 text-center text-sm text-slate-500">No conversations yet.</p>}
                <ul className="max-h-72 overflow-y-auto py-1">
                  {convs.map((c) => (
                    <li key={c.id} className={cx('group flex items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-slate-50', c.id === active && 'bg-indigo-50')}>
                      <button className="min-w-0 flex-1 truncate text-left text-slate-700" onClick={() => openConv(c.id)}>{c.title}</button>
                      <button onClick={() => { setHistOpen(false); setDelConv(c); }} aria-label={`Delete conversation ${c.title}`} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100"><Trash2 className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto w-full max-w-3xl px-4 py-6">
          {empty && (
            <div className="anim-fade-up flex flex-col items-center pt-8 text-center sm:pt-16">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30"><Sparkles className="h-7 w-7" aria-hidden /></span>
              <h2 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">Ask your documents anything</h2>
              {readyDocs === 0 ? (
                <div className="mt-3 max-w-sm text-sm leading-relaxed text-slate-500">
                  <p>Upload a document in the library to get started. Answers come only from your files, with the exact source for every statement.</p>
                  <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1.5 font-medium text-indigo-700"><UploadCloud className="h-4 w-4" aria-hidden />Start by uploading a file</p>
                </div>
              ) : (
                <>
                  <p className="mt-2 max-w-md text-sm text-slate-500">Answers use only what&apos;s in your {readyDocs === 1 ? 'document' : `${readyDocs} documents`}, and every statement cites its source.</p>
                  <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                    {SUGGESTIONS.map((s) => (
                      <button key={s} onClick={() => ask(s)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 shadow-sm transition hover:-translate-y-px hover:border-indigo-300 hover:shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">{s}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="space-y-5">
            {msgs.map((m, i) => m.role === 'user' ? (
              <div key={m.id + i} className="anim-fade-up flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-md bg-indigo-600 px-4 py-2.5 text-[15px] leading-relaxed text-white shadow-sm">{m.content}</p>
              </div>
            ) : (
              <div key={m.id + i} className="anim-fade-up flex gap-3">
                <span className={cx('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white', m.content === REFUSAL ? 'bg-slate-400' : 'bg-indigo-600')}>{m.content === REFUSAL ? <SearchX className="h-4 w-4" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}</span>
                <div className={cx('min-w-0 max-w-[92%] rounded-2xl rounded-tl-md border bg-white px-4 py-3 shadow-sm', m.content === REFUSAL ? 'border-amber-200 bg-amber-50/50' : 'border-slate-200')}>
                  {m.content === REFUSAL ? (
                    <>
                      <p className="text-[15px] font-medium text-slate-800">{REFUSAL}</p>
                      <p className="mt-1 text-sm text-slate-500">Try rephrasing with a term from the document, or check the file has finished processing.</p>
                    </>
                  ) : <Answer m={m} onOpen={onSource} active={source?.n && m.citations.some((c) => c.chunkId === source.chunkId) ? source.n : undefined} />}
                  {m.citations.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                      {m.citations.map((c) => (
                        <button key={c.n} onClick={() => onSource(c)} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-2.5 text-xs text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-indigo-100 text-[10px] font-semibold text-indigo-700">{c.n}</span>
                          <FileText className="h-3 w-3 shrink-0" aria-hidden />
                          <span className="truncate">{c.documentName}</span><span className="shrink-0 text-slate-400">v{c.version}{c.page ? ` · p.${c.page}` : ''}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {!!m.droppedUnverified && <p className="mt-2 text-xs text-slate-400">Some statements were left out because they couldn&apos;t be verified against your documents.</p>}
                </div>
              </div>
            ))}
            {busy && <Typing />}
            <div ref={end} />
          </div>
        </div>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="border-t border-slate-200 bg-white p-3 sm:p-4">
        <div className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-2xl border border-slate-300 bg-white p-1.5 shadow-sm focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-100">
          <textarea ref={ta} rows={1} value={text} maxLength={2000} aria-label="Ask about your documents" placeholder={readyDocs ? 'Ask about your documents…' : 'Upload a document, then ask a question…'}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(text); } }}
            className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none" />
          <button disabled={busy || !text.trim()} aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 disabled:bg-slate-200 disabled:text-slate-400">
            {busy ? <Spinner /> : <ArrowUp className="h-5 w-5" />}
          </button>
        </div>
        <p className="mx-auto mt-2 max-w-3xl px-1 text-center text-[11px] text-slate-400">Answers are limited to your documents. Check the cited source for anything important. <span className="hidden sm:inline">Enter to send · Shift+Enter for a new line</span></p>
      </form>

      {delConv && <ConfirmDialog title="Delete this conversation?" body={<>“{delConv.title}” and its messages will be permanently removed.</>} confirmLabel="Delete" onConfirm={removeConv} onCancel={() => setDelConv(null)} />}
    </div>
  );
}
