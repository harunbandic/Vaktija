import React, { useCallback, useEffect, useRef, useState } from 'react';
import { channelName, getAdminClient, splitDeviceKeys } from '../lib/supabase.js';
import { merge } from '../config/useConfig.js';
import { DEFAULT_CONFIG } from '../config/defaultConfig.js';
import SettingsForm from '../components/SettingsForm.jsx';

// Realtime i REST mogu isto vrijeme zapisati različito, pa se porede kao datumi
const sameTime = (a, b) => Boolean(a && b) && Date.parse(a) === Date.parse(b);

// Postavke džemata – isti obrazac kao na TV-u, bez orijentacije i rotacije (one su pod "Ekrani").
export default function SettingsTab({ dzematId }) {
  const sb = getAdminClient();
  const [row, setRow] = useState(null); // { config, updated_at }
  const [formKey, setFormKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null); // { type: 'ok' | 'error', text }
  const [changedElsewhere, setChangedElsewhere] = useState(false);
  const known = useRef(null); // updated_at verzije koju forma prikazuje
  const savingRef = useRef(false);
  const eventDuringSave = useRef(null);

  const load = useCallback(async () => {
    const { data, error } = await sb.from('dzemat_config').select('config, updated_at').eq('dzemat_id', dzematId).single();
    if (error) {
      setStatus({ type: 'error', text: error.message });
      return;
    }
    known.current = data.updated_at;
    setRow(data);
    setFormKey((k) => k + 1);
    setChangedElsewhere(false);
  }, [sb, dzematId]);

  useEffect(() => {
    load();
  }, [load]);

  // Neko je sačuvao postavke na TV-u ili u drugom prozoru dok je ova forma otvorena
  useEffect(() => {
    const channel = sb
      .channel(channelName(`admin-config-${dzematId}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'dzemat_config', filter: `dzemat_id=eq.${dzematId}` },
        (payload) => {
          const at = payload.new?.updated_at;
          if (savingRef.current) {
            eventDuringSave.current = at;
            return;
          }
          if (at && !sameTime(at, known.current)) setChangedElsewhere(true);
        },
      )
      .subscribe();
    return () => {
      sb.removeChannel(channel);
    };
  }, [sb, dzematId]);

  const save = async (config) => {
    const { shared } = splitDeviceKeys(config);
    setSaving(true);
    savingRef.current = true;
    eventDuringSave.current = null;
    setStatus(null);
    const { data, error } = await sb
      .from('dzemat_config')
      .update({ config: shared })
      .eq('dzemat_id', dzematId)
      .select('updated_at')
      .single();
    savingRef.current = false;
    setSaving(false);
    if (error) {
      setStatus({ type: 'error', text: `Nije sačuvano: ${error.message}` });
      return false;
    }
    known.current = data.updated_at;
    setRow({ config: shared, updated_at: data.updated_at });
    setChangedElsewhere(Boolean(eventDuringSave.current && !sameTime(eventDuringSave.current, data.updated_at)));
    setStatus({ type: 'ok', text: 'Sačuvano. Povezani ekrani se osvježe za nekoliko sekundi.' });
    return true;
  };

  const reset = async () => {
    if (!window.confirm('Vratiti sve postavke džemata na zadane vrijednosti?')) return;
    if (await save({ ...DEFAULT_CONFIG })) setFormKey((k) => k + 1);
  };

  if (!row) return status ? <p className="admin-error">{status.text}</p> : <p className="admin-muted">Učitavanje…</p>;

  return (
    <div className="settings admin-settings">
      {changedElsewhere && (
        <div className="admin-banner" role="status">
          Postavke su u međuvremenu promijenjene (na TV-u ili u drugom prozoru). Ako sada sačuvate, te promjene će se
          prepisati.
          <button type="button" onClick={load}>
            Učitaj nove postavke
          </button>
        </div>
      )}
      <SettingsForm
        key={formKey}
        config={merge(row.config)}
        now={new Date()}
        onSave={save}
        onCancel={() => setFormKey((k) => k + 1)}
        cancelLabel="Poništi izmjene"
        onReset={reset}
        showDeviceFields={false}
        fetchVaktija
        busy={saving}
      />
      {status && (
        <p className={status.type === 'error' ? 'admin-error' : 'admin-ok'} role="status">
          {status.text}
        </p>
      )}
    </div>
  );
}
