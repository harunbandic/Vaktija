import React, { useCallback, useEffect, useState } from 'react';
import { cloudEnabled, getAdminClient } from '../lib/supabase.js';
import { DEFAULT_CONFIG } from '../config/defaultConfig.js';
import AuthScreen, { NewPasswordScreen } from './AuthScreen.jsx';
import SettingsTab from './SettingsTab.jsx';
import ScreensTab from './ScreensTab.jsx';
import { Emblem } from '../components/icons.jsx';

// Web admin panel: prijava, izbor džemata, postavke džemata i ekrani (TV-ovi).

const CURRENT_KEY = 'tvv:admin:dzemat';

export default function AdminApp() {
  const [session, setSession] = useState(undefined);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    const sb = getAdminClient();
    if (!sb) return undefined;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  let content;
  if (!cloudEnabled) {
    content = (
      <div className="admin-center">
        <div className="admin-card">Admin panel nije podešen (nedostaju Supabase podaci u .env).</div>
      </div>
    );
  } else if (session === undefined) {
    content = <div className="admin-center admin-muted">Učitavanje…</div>;
  } else if (recovery && session) {
    content = <NewPasswordScreen onDone={() => setRecovery(false)} />;
  } else if (!session) {
    content = <AuthScreen />;
  } else {
    content = <Dashboard session={session} />;
  }

  return <div className="admin theme-light">{content}</div>;
}

function CreateDzemat({ onCreated, onCancel }) {
  const sb = getAdminClient();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // Zadane postavke su za Jablanicu: novi džemat dobija svoj naziv, a medžlis upisuje sam
    const config = { ...DEFAULT_CONFIG, dzematName: name.trim(), orgLine2: '', welcome: `Dobro došli u ${name.trim()}` };
    const { data, error: err } = await sb.rpc('create_dzemat', { p_name: name.trim(), p_config: config });
    setBusy(false);
    if (err) setError(err.message);
    else onCreated(data);
  };

  return (
    <form className="admin-card" onSubmit={submit}>
      <h2>Novi džemat</h2>
      <p className="admin-muted">
        Ekrane (TV-ove) povezujete s džematom, a sve postavke se mijenjaju za cijeli džemat odjednom.
      </p>
      <label>
        Naziv džemata
        <input required maxLength={120} placeholder="npr. Džemat Jablanica I" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {error && <p className="admin-error">{error}</p>}
      <div className="admin-actions">
        <button type="submit" className="primary" disabled={busy || !name.trim()}>
          Napravi džemat
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Otkaži
          </button>
        )}
      </div>
    </form>
  );
}

function Dashboard({ session }) {
  const sb = getAdminClient();
  const [dzemati, setDzemati] = useState(null);
  const [current, setCurrent] = useState(() => localStorage.getItem(CURRENT_KEY));
  const [tab, setTab] = useState('settings');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    // Realtime mora imati token prije nego što kartice otvore kanale (inače ne dobijaju promjene)
    await sb.realtime.setAuth(session.access_token);
    const { data, error: err } = await sb
      .from('dzemat_admins')
      .select('dzemat_id, dzemati(id, name)')
      .eq('user_id', session.user.id);
    if (err) {
      setError(err.message);
      return;
    }
    const list = data
      .map((r) => r.dzemati)
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name, 'bs'));
    setDzemati(list);
  }, [sb, session.user.id, session.access_token]);

  useEffect(() => {
    load();
  }, [load]);

  // Odjava uvijek uspije na ovom uređaju, i kad server ne odgovori (npr. nema interneta)
  const logout = async () => {
    const { error: err } = await sb.auth.signOut();
    if (err) await sb.auth.signOut({ scope: 'local' });
  };

  const select = (id) => {
    setCurrent(id);
    localStorage.setItem(CURRENT_KEY, id);
  };

  if (error) return <div className="admin-center admin-error">{error}</div>;
  if (!dzemati) return <div className="admin-center admin-muted">Učitavanje…</div>;

  const active = dzemati.find((d) => d.id === current) || dzemati[0];

  const showTabs = Boolean(active && !creating);
  const header = (
    <header className="admin-header">
      <div className="admin-header-row">
        <div className="admin-brand">
          <Emblem className="admin-emblem" />
          TV Vaktija
        </div>
        {showTabs && (
          <select className="admin-dzemat" value={active.id} onChange={(e) => select(e.target.value)} aria-label="Džemat">
            {dzemati.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
        <div className="admin-user">
          {showTabs && (
            <button type="button" className="link" onClick={() => setCreating(true)}>
              + Novi džemat
            </button>
          )}
          <span className="admin-muted admin-email">{session.user.email}</span>
          <button type="button" onClick={logout}>
            Odjava
          </button>
        </div>
      </div>
      {showTabs && (
        <nav className="admin-tabs" role="tablist" aria-label="Dijelovi panela">
          <button type="button" role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')}>
            Postavke džemata
          </button>
          <button type="button" role="tab" aria-selected={tab === 'screens'} onClick={() => setTab('screens')}>
            Ekrani (TV-ovi)
          </button>
        </nav>
      )}
    </header>
  );

  if (!active || creating) {
    return (
      <>
        {header}
        <main className="admin-main narrow">
          {!active && <h1>Dobro došli</h1>}
          <CreateDzemat
            onCancel={active ? () => setCreating(false) : null}
            onCreated={async (id) => {
              await load();
              select(id);
              setCreating(false);
              setTab('screens');
            }}
          />
        </main>
      </>
    );
  }

  return (
    <>
      {header}
      <main className={tab === 'settings' ? 'admin-main wide' : 'admin-main'}>
        {tab === 'settings' ? (
          <SettingsTab key={active.id} dzematId={active.id} />
        ) : (
          <ScreensTab key={active.id} dzematId={active.id} />
        )}
      </main>
    </>
  );
}
