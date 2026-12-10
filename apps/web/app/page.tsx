'use client';
import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, FolderOpen, LogOut, MessageSquare, Trash2 } from 'lucide-react';
import { api, type Citation } from '@/lib/api';
import AuthForm from '@/components/AuthForm';
import DocumentPanel from '@/components/DocumentPanel';
import ChatPanel from '@/components/ChatPanel';
import SourcePanel from '@/components/SourcePanel';
import { ConfirmDialog, Logo, Spinner, useToast } from '@/components/ui';
import { cx } from '@/lib/format';
import { useMedia } from '@/lib/useMedia';

export default function Home() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [tab, setTab] = useState<'library' | 'chat'>('chat');
  const [ready, setReady] = useState(0);
  const [source, setSource] = useState<Citation | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [menu, setMenu] = useState(false);
  const [delAcct, setDelAcct] = useState(false);
  const toast = useToast();
  const wide = useMedia('(min-width: 1024px)');
  const onCount = useCallback((n: number) => setReady(n), []);

  useEffect(() => { api('/auth/me').then((r) => setEmail(r.email)).catch(() => setEmail(null)); }, []);

  if (email === undefined) return <div className="flex h-full items-center justify-center text-indigo-600"><Spinner className="h-6 w-6" /></div>;
  if (!email) return <AuthForm onDone={setEmail} />;

  async function logout() { await api('/auth/logout', { method: 'POST' }); setSource(null); setEmail(null); }
  async function deleteAccount() {
    try { await api('/auth/account', { method: 'DELETE' }); setDelAcct(false); setEmail(null); toast('success', 'Your account and all data were permanently deleted.'); }
    catch (e: any) { toast('error', e.message); }
  }
  const initial = email[0]?.toUpperCase();

  return (
    <div className="flex h-full flex-col">
      <header className="z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="flex items-center gap-2.5"><Logo className="h-8 w-8" /><span className="text-base font-semibold tracking-tight">DocChat</span></div>
        <div className="relative">
          <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Account menu" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">{initial}</span>
            <span className="hidden max-w-[180px] truncate text-sm text-slate-600 sm:block">{email}</span><ChevronDown className="h-4 w-4 text-slate-400" />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setMenu(false)} />
              <div role="menu" className="anim-fade-up absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                <p className="truncate border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500">Signed in as<br /><span className="text-sm font-medium text-slate-800">{email}</span></p>
                <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"><LogOut className="h-4 w-4" />Sign out</button>
                <button role="menuitem" onClick={() => { setMenu(false); setDelAcct(true); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" />Delete account</button>
              </div>
            </>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className={cx('min-h-0 w-full shrink-0 border-r border-slate-200 md:block md:w-80 lg:w-[340px]', tab === 'library' ? 'block' : 'hidden')}><DocumentPanel onCountChange={onCount} onDeleted={() => { setSource(null); setReloadKey((k) => k + 1); }} /></div>
        <div className={cx('min-h-0 min-w-0 flex-1 md:block', tab === 'chat' ? 'block' : 'hidden')}><ChatPanel readyDocs={ready} source={source} onSource={setSource} reloadKey={reloadKey} /></div>
        {source && wide && (
          <div className="anim-slide-in min-h-0 w-[380px] shrink-0 border-l border-slate-200"><SourcePanel cite={source} onClose={() => setSource(null)} /></div>
        )}
        {source && !wide && (
          <div className="fixed inset-0 z-40 flex items-end bg-slate-900/40" onMouseDown={(e) => e.target === e.currentTarget && setSource(null)}>
            <div className="anim-sheet-up h-[75vh] w-full overflow-hidden rounded-t-2xl shadow-2xl"><SourcePanel cite={source} onClose={() => setSource(null)} /></div>
          </div>
        )}
      </div>

      <nav aria-label="Sections" className="grid grid-cols-2 border-t border-slate-200 bg-white md:hidden">
        {([['library', FolderOpen, 'Library'], ['chat', MessageSquare, 'Chat']] as const).map(([k, I, label]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k} className={cx('flex flex-col items-center gap-0.5 py-2 text-xs font-medium', tab === k ? 'text-indigo-600' : 'text-slate-500')}><I className="h-5 w-5" />{label}</button>
        ))}
      </nav>

      {delAcct && <ConfirmDialog title="Delete your account?" body="This permanently deletes your account, every uploaded document, all searchable text and all chats. This can’t be undone." confirmLabel="Delete everything" onConfirm={deleteAccount} onCancel={() => setDelAcct(false)} />}
    </div>
  );
}
