import React, { useCallback, useEffect, useRef, useState } from 'react';
import { channelName, getAdminClient, splitDeviceKeys } from '../lib/supabase.js';
import { merge } from '../config/useConfig.js';
import { DEFAULT_CONFIG } from '../config/defaultConfig.js';
import SettingsForm from '../components/SettingsForm.jsx';

// Realtime i REST mogu isto vrijeme zapisati različito, pa se porede kao datumi
const sameTime = (a, b) => Boolean(a && b) && Date.parse(a) === Date.parse(b);

// Lijevi meni sa sekcijama obrasca (naslovi se čitaju iz same forme) i oznaka sekcije u kojoj ste
function useSections(rootRef, deps) {
  const [sections, setSections] = useState([]);
  const [current, setCurrent] = useState(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const sets = [...root.querySelectorAll('fieldset')];
    const list = sets.map((fs, i) => {
      fs.id = `sekcija-${i + 1}`;
      fs.tabIndex = -1;
      return { id: fs.id, title: fs.querySelector('legend')?.textContent || `Sekcija ${i + 1}` };
    });
    setSections(list);
    setCurrent((c) => c || list[0]?.id || null);
    // Trenutna sekcija: zadnja čiji je vrh prošao ispod zaglavlja (na dnu stranice zadnja)
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // ista linija na kojoj se sekcija zaustavi poslije klika u meniju (scroll-margin-top iz CSS-a)
        const line = (parseFloat(getComputedStyle(sets[0]).scrollMarginTop) || 120) + 30;
        const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
        let id = sets[0]?.id;
        for (const fs of sets) if (fs.getBoundingClientRect().top <= line) id = fs.id;
        if (atBottom) id = sets[sets.length - 1]?.id;
        if (id) setCurrent(id);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  // na mobitelu je meni traka koja se skrola vodoravno: drži trenutnu sekciju vidljivom
  useEffect(() => {
    const nav = document.querySelector('.settings-nav');
    const link = nav?.querySelector('[aria-current="true"]');
    if (!nav || !link || nav.scrollWidth <= nav.clientWidth) return;
    // bez animacije: dva glatka skrolanja u isto vrijeme bi zaustavila skok stranice na sekciju
    nav.scrollLeft = link.offsetLeft - nav.clientWidth / 2 + link.offsetWidth / 2;
  }, [current]);

  return [sections, current, setCurrent];
}

const goTo = (id, setCurrent) => (e) => {
  e.preventDefault();
  const el = document.getElementById(id);
  if (!el) return;
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // koliko još treba skrolati da sekcija dođe ispod zaglavlja (scroll-margin-top iz CSS-a)
  const offset = () => el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
  window.scrollTo({ top: window.scrollY + offset(), behavior: smooth ? 'smooth' : 'auto' });
  // glatko skrolanje ponekad prekine nešto drugo na stranici: ako nije stiglo, skoči direktno
  setTimeout(() => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (Math.abs(offset()) > 4 && window.scrollY < max - 2) window.scrollTo({ top: window.scrollY + offset() });
  }, 900);
  setCurrent(id);
  // fokus na sekciju (ne na polje), da se na mobitelu ne otvori tastatura
  el.focus({ preventScroll: true });
};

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
  const formRef = useRef(null);
  const [sections, currentSection, setCurrentSection] = useSections(formRef, [formKey, Boolean(row)]);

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

  // "Sačuvano" nestane samo; greška ostaje dok se ne pokuša ponovo
  useEffect(() => {
    if (status?.type !== 'ok') return undefined;
    const t = setTimeout(() => setStatus(null), 5000);
    return () => clearTimeout(t);
  }, [status]);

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
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Sekcije postavki">
        <p className="settings-nav-title">Sekcije</p>
        {sections.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            aria-current={s.id === currentSection ? 'true' : undefined}
            onClick={goTo(s.id, setCurrentSection)}
          >
            {s.title}
          </a>
        ))}
      </nav>
      <div className="settings admin-settings" ref={formRef}>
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
        {/* poruka iznad trake s dugmadima, da se vidi bez skrolanja */}
        <p className={`admin-toast${status ? ` is-${status.type}` : ''}`} role="status" aria-live="polite">
          {status?.text}
        </p>
      </div>
    </div>
  );
}
