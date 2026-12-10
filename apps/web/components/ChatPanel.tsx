'use client';
import { useEffect, useRef, useState } from 'react';
import { api, type Msg, type Citation } from '@/lib/api';

interface Conv { id: string; title: string }

function Answer({ m, onOpen }: { m: Msg; onOpen: (c: Citation) => void }) {
  // Render as plain text (React escapes it); turn [n] markers into source buttons.
  const parts = m.content.split(/(\[\d+\])/g);
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((p, i) => {
        const n = /^\[(\d+)\]$/.exec(p)?.[1];
        const c = n ? m.citations.find((x) => x.n === Number(n)) : null;
        return c ? (
          <button key={i} onClick={() => onOpen(c)} className="mx-0.5 rounded bg-blue-100 px-1 text-xs font-medium text-blue-800 hover:bg-blue-200" title={`${c.documentName} v${c.version}`}>{n}</button>
        ) : <span key={i}>{p}</span>;
      })}
    </p>
  );
}

export default function ChatPanel() {
  const [convs, setConvs] = useState<Conv[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [source, setSource] = useState<{ c: Citation; passage?: string; gone?: boolean } | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const loadConvs = () => api<Conv[]>('/conversations').then(setConvs);
  useEffect(() => { loadConvs(); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy]);

  async function open(id: string) {
    setActive(id); setSource(null); setErr('');
    setMsgs(await api<Msg[]>(`/conversations/${id}/messages`));
  }
  async function remove(id: string) {
    if (!confirm('Delete this conversation?')) return;
    await api(`/conversations/${id}`, { method: 'DELETE' });
    if (active === id) { setActive(null); setMsgs([]); }
    loadConvs();
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim(); if (!q || busy) return;
    setBusy(true); setErr(''); setText('');
    try {
      let id = active;
      if (!id) { id = (await api<Conv>('/conversations', { method: 'POST' })).id; setActive(id); }
      setMsgs((m) => [...m, { id: 'tmp', role: 'user', content: q, citations: [] }]);
      const a = await api<Msg>(`/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ content: q }) });
      setMsgs((m) => [...m, a]);
      loadConvs();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }
  async function showSource(c: Citation) {
    setSource({ c });
    try {
      const r = await api<{ content: string }>(`/documents/chunks/${c.chunkId}`);
      setSource({ c, passage: r.content });
    } catch { setSource({ c, gone: true }); }
  }

  return (
    <div className="flex h-full">
      <aside className="hidden w-48 shrink-0 flex-col border-r bg-white md:flex">
        <button onClick={() => { setActive(null); setMsgs([]); setSource(null); }} className="m-2 rounded border px-2 py-1 text-sm hover:bg-slate-100">+ New chat</button>
        <ul className="flex-1 overflow-y-auto text-sm">
          {convs.map((c) => (
            <li key={c.id} className={`group flex items-center justify-between px-2 py-1.5 ${c.id === active ? 'bg-slate-100' : ''}`}>
              <button className="truncate text-left" onClick={() => open(c.id)}>{c.title}</button>
              <button className="hidden text-xs text-slate-400 hover:text-red-600 group-hover:block" onClick={() => remove(c.id)} aria-label="Delete conversation">✕</button>
            </li>
          ))}
        </ul>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {!msgs.length && <p className="mt-10 text-center text-slate-500">Ask a question about your documents.<br /><span className="text-sm">Answers only use what's in them, and cite the source.</span></p>}
          {msgs.map((m, i) => (
            <div key={m.id + i} className={m.role === 'user' ? 'ml-auto max-w-[80%] rounded-lg bg-slate-900 px-3 py-2 text-white' : 'max-w-[90%] rounded-lg border bg-white px-3 py-2'}>
              {m.role === 'user' ? <p className="whitespace-pre-wrap">{m.content}</p> : <>
                <Answer m={m} onOpen={showSource} />
                {m.citations.length > 0 && (
                  <ol className="mt-2 space-y-0.5 border-t pt-2 text-xs text-slate-500">
                    {m.citations.map((c) => (
                      <li key={c.n}><button className="text-left hover:underline" onClick={() => showSource(c)}>[{c.n}] {c.documentName} · v{c.version}{c.page ? ` · p.${c.page}` : ''}</button></li>
                    ))}
                  </ol>
                )}
              </>}
            </div>
          ))}
          {busy && <p className="text-sm text-slate-500">Searching your documents…</p>}
          <div ref={end} />
        </div>
        {source && (
          <div className="border-t bg-blue-50 p-3 text-sm">
            <div className="flex justify-between"><b>{source.c.documentName} · v{source.c.version}{source.c.page ? ` · page ${source.c.page}` : ''}</b>
              <button onClick={() => setSource(null)} aria-label="Close source">✕</button></div>
            <p className="mt-1 italic">“{source.c.quote}”</p>
            {source.gone ? <p className="mt-1 text-slate-500">The full passage is no longer available.</p>
              : source.passage && <details className="mt-1"><summary className="cursor-pointer text-slate-600">Show surrounding passage</summary><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-white p-2 text-xs">{source.passage}</pre></details>}
          </div>
        )}
        {err && <p role="alert" className="px-4 text-sm text-red-600">{err}</p>}
        <form onSubmit={send} className="flex gap-2 border-t bg-white p-3">
          <input className="flex-1 rounded border px-3 py-2" placeholder="Ask about your documents…" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
          <button disabled={busy || !text.trim()} className="rounded bg-slate-900 px-4 text-white disabled:opacity-50">Ask</button>
        </form>
      </div>
    </div>
  );
}
