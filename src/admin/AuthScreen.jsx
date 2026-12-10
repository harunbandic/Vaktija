import React, { useState } from 'react';
import { getAdminClient } from '../lib/supabase.js';

// Poruke Supabase Auth-a na bosanskom
export function authMessage(error) {
  const msg = error?.message || String(error || '');
  const code = error?.code || '';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return 'Pogrešan email ili lozinka.';
  if (code === 'user_already_exists' || /already registered/i.test(msg)) return 'Nalog s ovim emailom već postoji. Prijavite se.';
  if (code === 'weak_password' || /password should be/i.test(msg)) return 'Lozinka mora imati najmanje 6 znakova.';
  if (code === 'email_not_confirmed') return 'Email još nije potvrđen. Otvorite link koji smo vam poslali.';
  if (code === 'email_address_invalid' || /invalid format|is invalid/i.test(msg)) return 'Email adresa nije ispravna.';
  if (code === 'email_address_not_authorized' || code === 'over_email_send_rate_limit')
    return 'Slanje emailova trenutno ne radi. Pokušajte kasnije ili se javite administratoru.';
  if (/failed to fetch|network/i.test(msg)) return 'Nema veze sa serverom. Provjerite internet.';
  return msg;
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
    <div className="admin-center">
      <form className="admin-card auth" onSubmit={submit}>
        <div className="admin-brand">TV Vaktija</div>
        <h1>{titles[mode]}</h1>
        {mode === 'signup' && (
          <p className="admin-muted">Nalog za upravljanje ekranima vašeg džemata: obavještenja, vremena namaza i ostale postavke.</p>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value.trim())} />
        </label>
        {mode !== 'reset' && (
          <label>
            Lozinka
            <input
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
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
    </div>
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
    <div className="admin-center">
      <form className="admin-card auth" onSubmit={submit}>
        <div className="admin-brand">TV Vaktija</div>
        <h1>Nova lozinka</h1>
        <label>
          Nova lozinka
          <input type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {msg && <p className="admin-error" role="alert">{msg}</p>}
        <button type="submit" className="primary" disabled={busy}>
          Sačuvaj lozinku
        </button>
      </form>
    </div>
  );
}
