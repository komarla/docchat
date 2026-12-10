'use client';
import { useState } from 'react';
import { Eye, EyeOff, FileSearch, Lock, History, Quote } from 'lucide-react';
import { api } from '@/lib/api';
import { Logo, Spinner } from '@/components/ui';
import { cx } from '@/lib/format';

const points = [
  { icon: Quote, title: 'Answers you can verify', text: 'Every statement cites the exact passage, document, version and page. If it isn\'t in your files, it says so.' },
  { icon: Lock, title: 'Private by design', text: 'Your documents and everything derived from them are visible only to you, enforced in the database.' },
  { icon: History, title: 'Version-aware', text: 'Upload a newer version and answers come from it, never from the old one.' },
];

export default function AuthForm({ onDone }: { onDone: (email: string) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { onDone((await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify({ email, password }) })).email); }
    catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  const field = 'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-100';

  return (
    <main className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-violet-400/20 blur-3xl" />
        <div className="relative flex items-center gap-3"><Logo className="h-9 w-9" /><span className="text-xl font-semibold tracking-tight">DocChat</span></div>
        <div className="relative max-w-lg">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">Ask your documents.<br />Trust the answer.</h1>
          <p className="mt-4 text-lg text-indigo-100">Upload contracts, policies, manuals and reports, then ask in plain language.</p>
          <ul className="mt-10 space-y-6">
            {points.map(({ icon: I, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20"><I className="h-5 w-5" aria-hidden /></span>
                <span><span className="block font-medium">{title}</span><span className="block text-sm leading-relaxed text-indigo-100">{text}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-indigo-200">Wrong answers are worse than no answers.</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden"><Logo /><span className="text-lg font-semibold">DocChat</span></div>
          <div role="tablist" aria-label="Account" className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-medium">
            {(['signup', 'login'] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setErr(''); }}
                className={cx('rounded-lg py-2 transition', mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>
                {m === 'signup' ? 'Create account' : 'Sign in'}
              </button>
            ))}
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">{mode === 'signup' ? 'Get started' : 'Welcome back'}</h2>
          <p className="mt-1 text-sm text-slate-500">{mode === 'signup' ? 'Create an account to upload and chat with your documents.' : 'Sign in to continue to your documents.'}</p>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
              <input id="email" className={field} type="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">Password</label>
              <div className="relative">
                <input id="password" className={cx(field, 'pr-11')} type={show ? 'text' : 'password'} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-slate-600">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {err && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-[15px] font-medium text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 disabled:opacity-60">
              {busy && <Spinner />}{mode === 'signup' ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-slate-500"><FileSearch className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />Your files stay in your account. Delete a document or your whole account at any time and it is permanently removed.</p>
        </div>
      </section>
    </main>
  );
}
