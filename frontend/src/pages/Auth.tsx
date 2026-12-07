import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MailCheck } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { useMe, type Customer } from '@/lib/store';
import { Button, Card, Field, Input } from '@/components/ui';
import { cn } from '@/lib/utils';

function Shell({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="container-x flex justify-center py-12">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <h1 className="text-3xl font-bold">{title}</h1>
        {sub && <p className="mt-1 text-sm text-ink-soft">{sub}</p>}
        <div className="mt-6">{children}</div>
      </Card>
    </div>
  );
}

function useSignedIn() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  return (c: Customer) => {
    qc.setQueryData(['me'], c);
    qc.removeQueries({ queryKey: ['account'] });
    toast.success(`Welcome, ${c.name.split(' ')[0]}!`);
    const next = sp.get('next');
    nav(next && next.startsWith('/') && !next.startsWith('//') ? next : '/account', { replace: true });
  };
}

/** Enter the 6-digit code that was emailed (via Resend). */
export function OtpStep({ email, onSubmit, onResend, busy, extra }: { email: string; onSubmit: (code: string) => void; onResend?: () => Promise<void>; busy: boolean; extra?: ReactNode }) {
  const [code, setCode] = useState('');
  const [resending, setResending] = useState(false);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(code); }}>
      <div className="flex gap-3 rounded-xl bg-leaf-soft/60 p-3 text-sm"><MailCheck className="size-5 shrink-0 text-leaf" /><span>We sent a 6-digit code to <b>{email}</b>. It expires in 10 minutes. Check spam if you don't see it.</span></div>
      <Field label="Verification code">
        <Input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-2xl font-bold tracking-[0.5em]" placeholder="••••••" />
      </Field>
      {extra}
      <Button type="submit" size="lg" className="w-full" loading={busy} disabled={code.length !== 6}>Verify</Button>
      {onResend && <button type="button" disabled={resending} className="w-full text-sm font-medium text-leaf hover:underline disabled:opacity-50" onClick={async () => { setResending(true); try { await onResend(); toast.success('New code sent'); } catch (e) { toast.error(errMsg(e)); } finally { setResending(false); } }}>Send a new code</button>}
    </form>
  );
}

export function Login() {
  const { data: me } = useMe();
  const done = useSignedIn();
  const [sp] = useSearchParams();
  const [mode, setMode] = useState<'password' | 'code'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (me && !challenge) return <Navigate to={sp.get('next') ?? '/account'} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'password') {
        const r = await api.post('/auth/login', { email, password });
        if (r.needs_verification) { setChallenge(r.challenge); toast.info('Please verify your email first'); } else done(r.customer);
      } else {
        const r = await api.post('/auth/otp', { email });
        setChallenge(r.challenge);
      }
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  const verify = async (code: string) => {
    setBusy(true);
    try { done((await api.post('/auth/verify', { challenge, code })).customer); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <Shell title="Sign in" sub={<>New here? <Link className="font-semibold text-leaf hover:underline" to={`/signup${sp.get('next') ? `?next=${sp.get('next')}` : ''}`}>Create an account</Link></>}>
      {challenge ? (
        <OtpStep email={email} busy={busy} onSubmit={verify} onResend={async () => { setChallenge((await api.post(mode === 'code' ? '/auth/otp' : '/auth/login', mode === 'code' ? { email } : { email, password })).challenge); }} />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 rounded-full bg-sage p-1 text-sm font-semibold">
            {(['password', 'code'] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} className={cn('rounded-full py-2', mode === m ? 'bg-paper shadow-sm' : 'text-ink-soft')}>{m === 'password' ? 'Password' : 'Email code'}</button>)}
          </div>
          <form className="space-y-4" onSubmit={submit}>
            <Field label="Email"><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            {mode === 'password' && <Field label="Password" hint={<Link to="/forgot-password" className="text-leaf hover:underline">Forgot password?</Link>}><Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>}
            <Button type="submit" size="lg" className="w-full" loading={busy}>{mode === 'password' ? 'Sign in' : 'Email me a code'}</Button>
          </form>
        </>
      )}
    </Shell>
  );
}

export function Signup() {
  const { data: me } = useMe();
  const done = useSignedIn();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (me && !challenge) return <Navigate to="/account" replace />;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { setChallenge((await api.post('/auth/signup', f)).challenge); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  const verify = async (code: string) => {
    setBusy(true);
    try { done((await api.post('/auth/verify', { challenge, code })).customer); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <Shell title={challenge ? 'Verify your email' : 'Create your account'} sub={!challenge && <>Already have one? <Link className="font-semibold text-leaf hover:underline" to="/login">Sign in</Link></>}>
      {challenge ? <OtpStep email={f.email} busy={busy} onSubmit={verify} onResend={async () => { setChallenge((await api.post('/auth/signup', f)).challenge); }} /> : (
        <form className="space-y-4" onSubmit={submit}>
          <Field label="Full name"><Input required autoComplete="name" value={f.name} onChange={set('name')} /></Field>
          <Field label="Email"><Input type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Mobile number" hint="For delivery updates"><Input required inputMode="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} placeholder="10-digit mobile" /></Field>
          <Field label="Password" hint="At least 8 characters"><Input type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>Create account</Button>
          <p className="text-center text-xs text-ink-soft">We'll email you a code to verify your address.</p>
        </form>
      )}
    </Shell>
  );
}

export function Forgot() {
  const done = useSignedIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => setChallenge((await api.post('/auth/password/forgot', { email })).challenge);
  return (
    <Shell title="Reset password" sub="We'll email you a code to set a new password.">
      {challenge ? (
        <OtpStep email={email} busy={busy} onResend={send}
          extra={<Field label="New password" hint="At least 8 characters"><Input type="password" minLength={8} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>}
          onSubmit={async (code) => { setBusy(true); try { done((await api.post('/auth/password/reset', { challenge, code, password })).customer); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); } }} />
      ) : (
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await send(); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); } }}>
          <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>Send code</Button>
        </form>
      )}
    </Shell>
  );
}
