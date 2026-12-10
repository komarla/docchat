'use client';
import { useState } from 'react';
import { api } from '@/lib/api';

export default function AuthForm({ onDone }: { onDone: (email: string) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { onDone((await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify({ email, password }) })).email); }
    catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="flex h-full items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold">DocChat</h1>
        <p className="text-sm text-slate-600">Upload your documents and ask questions. Every answer shows its source. Your files are private to your account.</p>
        <input className="w-full rounded border px-3 py-2" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <input className="w-full rounded border px-3 py-2" type="password" placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button disabled={busy} className="w-full rounded bg-slate-900 py-2 text-white disabled:opacity-50">{mode === 'signup' ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="w-full text-sm text-slate-600 underline" onClick={() => setMode(mode === 'signup' ? 'login' : 'signup')}>
          {mode === 'signup' ? 'Have an account? Sign in' : 'New here? Create an account'}
        </button>
      </form>
    </main>
  );
}
