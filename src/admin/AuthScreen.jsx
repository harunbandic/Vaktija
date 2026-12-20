import React, { useState } from 'react';
import { getAdminClient } from '../lib/supabase.js';
import { Emblem } from '../components/icons.jsx';

// Poruke Supabase Auth-a na bosanskom
export function authMessage(error) {
  const msg = error?.message || String(error || '');
  const code = error?.code || '';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return 'Pogrešan email ili lozinka.';
  if (code === 'user_already_exists' || /already registered/i.test(msg)) return 'Nalog s ovim emailom već postoji. Prijavite se.';
  if (code === 'weak_password' || /password should be/i.test(msg)) return 'Lozinka je preslaba. Koristite najmanje 8 znakova, sa slovima i brojevima.';
  if (code === 'email_not_confirmed') return 'Email još nije potvrđen. Otvorite link koji smo vam poslali.';
  if (code === 'email_address_invalid' || /invalid format|is invalid/i.test(msg)) return 'Email adresa nije ispravna.';
  if (code === 'email_address_not_authorized' || code === 'over_email_send_rate_limit')
    return 'Slanje emailova trenutno ne radi. Pokušajte kasnije ili se javite administratoru.';
  if (/failed to fetch|network/i.test(msg)) return 'Nema veze sa serverom. Provjerite internet.';
  return msg;
}

// Prijava: lijevo znak i uzorak (kao na TV-u), desno obrazac. Na mobitelu je znak traka na vrhu.
function AuthLayout({ children }) {
  return (
    <div className="auth-page">
      <aside className="auth-brand">
        <div className="auth-brand-mark">
          <Emblem className="auth-emblem" />
          TV Vaktija
        </div>
        <p className="auth-brand-line">Vaktija, obavještenja i postavke za ekrane u vašem džematu, s bilo kojeg mjesta.</p>
        <p className="auth-brand-foot">Kad sačuvate izmjenu, TV-ovi je prikažu za nekoliko sekundi.</p>
      </aside>
      <main className="auth-panel">{children}</main>
    </div>
  );
}

function PasswordInput({ label, ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <label>
      {label}
      <span className="password-field">
        <input type={shown ? 'text' : 'password'} required {...props} />
        <button type="button" className="password-toggle" onClick={() => setShown((v) => !v)} aria-pressed={shown}>
          {shown ? 'Sakrij' : 'Prikaži'}
        </button>
      </span>
    </label>
  );
}

const redirectUrl = () => `${window.location.origin}${window.location.pathname}`;

export default function AuthScreen() {
  const sb = getAdminClient();
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { type: 'error' | 'ok', text }

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'login') {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectUrl() } });
        if (error) throw error;
        if (!data.session) setMsg({ type: 'ok', text: `Poslali smo email na ${email}. Otvorite link u njemu da potvrdite nalog.` });
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
        if (error) throw error;
        setMsg({ type: 'ok', text: `Ako nalog postoji, na ${email} je poslan link za novu lozinku.` });
      }
    } catch (err) {
      setMsg({ type: 'error', text: authMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const titles = { login: 'Prijava', signup: 'Novi nalog', reset: 'Zaboravljena lozinka' };
  const buttons = { login: 'Prijavi se', signup: 'Napravi nalog', reset: 'Pošalji link' };

  return (
    <AuthLayout>
      <form className="auth" onSubmit={submit}>
        <h1>{titles[mode]}</h1>
        {mode === 'signup' && (
          <p className="admin-muted auth-lead">Nalog za upravljanje ekranima vašeg džemata: obavještenja, vremena namaza i ostale postavke.</p>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value.trim())} />
        </label>
        {mode !== 'reset' && (
          <PasswordInput
            label="Lozinka"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            minLength={mode === 'signup' ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {msg && <p className={msg.type === 'error' ? 'admin-error' : 'admin-ok'} role="alert">{msg.text}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Molimo sačekajte…' : buttons[mode]}
        </button>
        <div className="auth-links">
          {mode !== 'login' && (
            <button type="button" className="link" onClick={() => (setMode('login'), setMsg(null))}>
              Već imate nalog? Prijavite se
            </button>
          )}
          {mode !== 'signup' && (
            <button type="button" className="link" onClick={() => (setMode('signup'), setMsg(null))}>
              Nemate nalog? Napravite ga
            </button>
          )}
          {mode === 'login' && (
            <button type="button" className="link" onClick={() => (setMode('reset'), setMsg(null))}>
              Zaboravljena lozinka
            </button>
          )}
        </div>
      </form>
    </AuthLayout>
  );
}

// Nova lozinka nakon klika na link iz emaila
export function NewPasswordScreen({ onDone }) {
  const sb = getAdminClient();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password });
    setBusy(false);
    if (error) setMsg(authMessage(error));
    else onDone();
  };

  return (
    <AuthLayout>
      <form className="auth" onSubmit={submit}>
        <h1>Nova lozinka</h1>
        <p className="admin-muted auth-lead">Najmanje 8 znakova. Poslije toga ste odmah prijavljeni.</p>
        <PasswordInput
          label="Nova lozinka"
          autoComplete="new-password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {msg && <p className="admin-error" role="alert">{msg}</p>}
        <button type="submit" className="primary" disabled={busy}>
          Sačuvaj lozinku
        </button>
      </form>
    </AuthLayout>
  );
}
