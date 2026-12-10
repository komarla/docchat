'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import AuthForm from '@/components/AuthForm';
import DocumentPanel from '@/components/DocumentPanel';
import ChatPanel from '@/components/ChatPanel';

export default function Home() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  useEffect(() => { api('/auth/me').then((r) => setEmail(r.email)).catch(() => setEmail(null)); }, []);
  if (email === undefined) return null;
  if (!email) return <AuthForm onDone={setEmail} />;

  async function logout() { await api('/auth/logout', { method: 'POST' }); setEmail(null); }
  async function deleteAccount() {
    if (!confirm('Delete your account and ALL documents and chats permanently?')) return;
    await api('/auth/account', { method: 'DELETE' }); setEmail(null);
  }
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b bg-white px-4 py-2">
        <b>DocChat</b>
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <span className="hidden sm:inline">{email}</span>
          <button onClick={logout} className="underline">Sign out</button>
          <button onClick={deleteAccount} className="text-red-600 underline">Delete account</button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="h-64 shrink-0 border-b bg-slate-50 md:h-auto md:w-80 md:border-b-0 md:border-r"><DocumentPanel /></div>
        <div className="min-h-0 flex-1"><ChatPanel /></div>
      </div>
    </div>
  );
}
