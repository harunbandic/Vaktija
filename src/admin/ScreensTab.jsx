import React, { useCallback, useEffect, useState } from 'react';
import { channelName, getAdminClient } from '../lib/supabase.js';

// Ekrani (TV-ovi) džemata: povezivanje kodom, naziv, orijentacija/rotacija, odspajanje.

const ONLINE_MS = 12 * 60 * 1000; // TV se javlja svakih 5 minuta

const fmtSeen = (iso) => {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}. u ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Mali TV koji pokazuje kako je ekran okačen (položeno / uspravno)
function TvGlyph({ orientation }) {
  const vertical = orientation === 'vertical';
  return (
    <svg className="tv-glyph" viewBox="0 0 40 40" aria-hidden="true">
      {vertical ? <rect x="12" y="4" width="16" height="27" rx="2" /> : <rect x="4" y="8" width="32" height="20" rx="2" />}
      <path d={vertical ? 'M16 36h8M20 31v5' : 'M14 34h12M20 28v6'} />
    </svg>
  );
}

function ScreenCard({ screen, onChanged }) {
  const sb = getAdminClient();
  const [name, setName] = useState(screen.name);
  const [error, setError] = useState(null);
  const ov = screen.overrides || {};
  const online = screen.last_seen_at && Date.now() - Date.parse(screen.last_seen_at) < ONLINE_MS;

  useEffect(() => setName(screen.name), [screen.name]);

  const patch = async (values) => {
    setError(null);
    const { error: err } = await sb.from('screens').update(values).eq('id', screen.id);
    if (err) setError(err.message);
    onChanged();
  };

  const unpair = async () => {
    if (!window.confirm(`Odspojiti ekran „${screen.name}”? TV će pokazati novi kod i raditi s lokalnim postavkama.`)) return;
    const { error: err } = await sb.rpc('unpair_screen', { p_screen: screen.id });
    if (err) setError(err.message);
    onChanged();
  };

  return (
    <div className="admin-card screen-card">
      <div className="screen-head">
        <TvGlyph orientation={ov.orientation} />
        <form
          className="screen-name"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && name.trim() !== screen.name) patch({ name: name.trim() });
          }}
        >
          <input aria-label="Naziv ekrana" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          {name.trim() && name.trim() !== screen.name && (
            <button type="submit" className="primary">
              Sačuvaj
            </button>
          )}
        </form>
        <span className={online ? 'screen-status on' : 'screen-status'}>
          <span className="screen-dot" aria-hidden="true" />
          {online ? 'Upaljen' : 'Ugašen'}
        </span>
      </div>
      <div className="screen-fields">
        <label>
          Orijentacija
          <select
            value={ov.orientation || 'auto'}
            onChange={(e) => patch({ overrides: { ...ov, orientation: e.target.value } })}
          >
            <option value="auto">Automatski</option>
            <option value="horizontal">Položeno (16:9)</option>
            <option value="vertical">Uspravno (9:16)</option>
          </select>
        </label>
        <label>
          Rotacija slike
          <select value={Number(ov.rotate) || 0} onChange={(e) => patch({ overrides: { ...ov, rotate: Number(e.target.value) } })}>
            <option value={0}>Bez rotacije</option>
            <option value={90}>90° (TV okrenut udesno)</option>
            <option value={270}>270° (TV okrenut ulijevo)</option>
          </select>
        </label>
      </div>
      <div className="screen-foot">
        <span className="admin-muted">
          {online
            ? 'Javio se prije nekoliko minuta'
            : screen.last_seen_at
              ? `Zadnji put viđen ${fmtSeen(screen.last_seen_at)}`
              : 'Još se nije javio'}
          {screen.app_version ? `, verzija ${screen.app_version}` : ''}
        </span>
        <button type="button" className="danger" onClick={unpair}>
          Odspoji
        </button>
      </div>
      {error && <p className="admin-error">{error}</p>}
    </div>
  );
}

function PairForm({ dzematId, isFirst, onPaired }) {
  const sb = getAdminClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [take, setTake] = useState(isFirst);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => setTake(isFirst), [isFirst]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { data, error } = await sb.rpc('claim_screen', {
      p_code: code,
      p_dzemat: dzematId,
      p_name: name.trim() || 'TV',
      p_take_config: take,
    });
    setBusy(false);
    if (error || !data) {
      // poslije migracije 0003 pogrešan kod vraća null (da se pokušaji mogu brojati)
      setMsg({ type: 'error', text: error ? error.message : 'Pogrešan kod ili je ekran već povezan.' });
      return;
    }
    setCode('');
    setName('');
    setMsg({
      type: 'ok',
      text: take
        ? 'Ekran je povezan, a njegove postavke su sada postavke džemata.'
        : 'Ekran je povezan i za nekoliko sekundi prikazuje postavke džemata.',
    });
    onPaired();
  };

  return (
    <form className="admin-card pair-form" onSubmit={submit}>
      <h2>Poveži novi ekran</h2>
      <ol className="pair-steps">
        <li>Upalite TV s aplikacijom TV Vaktija i pritisnite OK na daljinskom.</li>
        <li>U postavkama na vrhu piše kod od 6 znakova. Upišite ga ovdje.</li>
      </ol>
      <div className="pair-fields">
        <label>
          Kod s TV-a
          <input
            className="pair-code"
            required
            spellCheck={false}
            maxLength={8}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="npr. K7M-4QX"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </label>
        <label>
          Naziv ekrana
          <input maxLength={80} placeholder="npr. TV u haremu" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={take} onChange={(e) => setTake(e.target.checked)} />
        Preuzmi postavke s ovog TV-a (zamijeni trenutne postavke džemata onima koje su podešene na TV-u)
      </label>
      {msg && <p className={msg.type === 'error' ? 'admin-error' : 'admin-ok'}>{msg.text}</p>}
      <div className="admin-actions">
        <button type="submit" className="primary" disabled={busy || code.replace(/[^A-Za-z0-9]/g, '').length !== 6}>
          Poveži
        </button>
      </div>
    </form>
  );
}

export default function ScreensTab({ dzematId }) {
  const sb = getAdminClient();
  const [screens, setScreens] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const { data, error: err } = await sb
      .from('screens')
      .select('id, name, overrides, last_seen_at, app_version, created_at')
      .eq('dzemat_id', dzematId)
      .order('created_at');
    if (err) setError(err.message);
    else setScreens(data);
  }, [sb, dzematId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60 * 1000); // osvježi "upaljen / zadnji put viđen"
    const channel = sb
      .channel(channelName(`admin-screens-${dzematId}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'screens', filter: `dzemat_id=eq.${dzematId}` }, load)
      .subscribe();
    return () => {
      clearInterval(timer);
      sb.removeChannel(channel);
    };
  }, [sb, dzematId, load]);

  if (error) return <p className="admin-error">{error}</p>;
  if (!screens) return <p className="admin-muted">Učitavanje…</p>;

  return (
    <div className="screens">
      <PairForm dzematId={dzematId} isFirst={screens.length === 0} onPaired={load} />
      <h2 className="screens-title">
        Povezani ekrani <span className="admin-muted">{screens.length}</span>
      </h2>
      {screens.length === 0 ? (
        <p className="admin-muted screens-empty">Još nema povezanih ekrana. Upišite kod s TV-a iznad i ekran će se pojaviti ovdje.</p>
      ) : (
        screens.map((s) => <ScreenCard key={s.id} screen={s} onChanged={load} />)
      )}
    </div>
  );
}
