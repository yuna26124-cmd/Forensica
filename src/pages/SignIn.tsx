import { useState } from 'react';
import { Form } from '../components/ui';
import { claimInvite } from '../lib/backend';
import { supabase } from '../lib/supabase';

type Mode = 'in' | 'up' | 'reset';
export function SignIn() {
  const [mode, setMode] = useState<Mode>('in');
  const [note, setNote] = useState('');
  const auth = supabase!.auth;
  const here = location.href.split('#')[0];
  const send = async (v: Record<string, string>) => {
    setNote('');
    const r = mode === 'in' ? await auth.signInWithPassword({ email: v.email, password: v.password })
      : mode === 'up' ? await auth.signUp({ email: v.email, password: v.password, options: { emailRedirectTo: here } })
        : await auth.resetPasswordForEmail(v.email, { redirectTo: here });
    if (r.error) { setNote(mode === 'in' ? 'That email and password don’t match an account, or the email hasn’t been confirmed yet.' : r.error.message); return false; }
    if (mode !== 'in') setNote('Check your email for the next step.');
    return true;
  };
  return <main className="signin"><h1>Forensica</h1><div className="panel"><h2>{{ in: 'Sign in', up: 'Create your account', reset: 'Reset your password' }[mode]}</h2>
    <Form key={mode} submit={{ in: 'Sign in', up: 'Create account', reset: 'Send reset email' }[mode]} onSave={send} validate={v => (mode === 'up' && v.password.length < 10 ? 'Use at least 10 characters.' : null)} fields={[{ name: 'email', label: 'School email', required: true }, ...(mode === 'reset' ? [] : [{ name: 'password', label: 'Password', type: 'password' as const, required: true }])]} />
    {note && <p role="status">{note}</p>}
    <div className="row">{mode !== 'in' && <button className="quiet" onClick={() => setMode('in')}>Sign in</button>}{mode !== 'up' && <button className="quiet" onClick={() => setMode('up')}>I have an invite code</button>}{mode !== 'reset' && <button className="quiet" onClick={() => setMode('reset')}>Forgot password</button>}</div></div></main>;
}
export function Claim({ onDone }: { onDone(): void }) {
  const [note, setNote] = useState('');
  return <main className="signin"><h1>Forensica</h1><div className="panel"><h2>Join your team</h2><Form submit="Join" intro="Enter the invite code your advisor or officer gave you." fields={[{ name: 'code', label: 'Invite code', required: true, maxLength: 10 }]} onSave={async v => { try { await claimInvite(v.code); onDone(); return true; } catch (e) { setNote(e instanceof Error ? e.message : 'That didn’t work.'); return false; } }} />{note && <p className="error" role="alert">{note}</p>}<button className="quiet" onClick={() => supabase!.auth.signOut()}>Sign out</button></div></main>;
}
export function NewPassword({ onDone }: { onDone(): void }) {
  return <main className="signin"><h1>Forensica</h1><div className="panel"><h2>Choose a new password</h2><Form submit="Save password" fields={[{ name: 'password', label: 'New password', type: 'password' as const, required: true }]} validate={v => (v.password.length < 10 ? 'Use at least 10 characters.' : null)} onSave={async v => { const r = await supabase!.auth.updateUser({ password: v.password }); if (!r.error) onDone(); return !r.error; }} /></div></main>;
}
