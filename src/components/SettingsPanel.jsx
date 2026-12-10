import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BUNDLED } from '../data/bundled.js';
import { fetchLocations, loadCache, monthKey } from '../data/vaktijaApi.js';
import {
  KEYS,
  SABAH_MIN_BEFORE_SUNRISE as MIN,
  fmtHM,
  isSummerTime,
  parseHM,
  resolveSabah,
  resolveTeravija,
} from '../lib/schedule.js';

// Lokalni panel za postavke na samom TV-u (daljinski: strelice gore/dolje, OK, Back).
// U sljedećoj fazi istu konfiguraciju šalje web admin panel.

const PRAYER_LABELS = {
  zora: 'Zora', izlazak: 'Izlazak sunca', podne: 'Podne', ikindija: 'Ikindija', aksam: 'Akšam', jacija: 'Jacija',
};

// Polja u koja se kuca (tekst, broj, vrijeme, textarea) – ona se otvaraju tek na OK / klik
const isTextField = (el) =>
  el?.tagName === 'TEXTAREA' || (el?.tagName === 'INPUT' && el.type !== 'checkbox');

const fmtDate = (d) => `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.`;

// Provjera sabaha u džamiji prema vaktiji odabrane lokacije (keš s interneta + ugrađeni podaci).
// Danas: sabah mora biti između zore i (izlazak sunca − 20 min), inače se ne može sačuvati.
// Za naredne dane javlja kad će se fiksno vrijeme automatski pomjeriti jer izlazak dolazi ranije.
// Vakti (u minutama, s korekcijama) odabrane lokacije za dati dan; null ako nema podataka.
function makeDayTimes(draft) {
  const months = { ...(BUNDLED[draft.locationId] || {}), ...loadCache(draft.locationId).months };
  const offs = draft.offsets || {};
  return (d) => {
    const v = months[monthKey(d.getFullYear(), d.getMonth() + 1)]?.[d.getDate() - 1];
    if (!v) return null;
    return Object.fromEntries(KEYS.map((k, i) => [k, parseHM(v[i]) + (Number(offs[k]) || 0)]));
  };
}

function checkSabah(draft, now) {
  const dayTimes = makeDayTimes(draft);
  const s = draft.sabah || {};
  const res = { error: null, today: dayTimes(now), adjusted: null };

  if (s.mode === 'beforeSunrise') {
    if (!(Number(s.minutes) >= MIN)) res.error = `Sabah mora biti najmanje ${MIN} minuta prije izlaska sunca.`;
    return res;
  }
  if (s.mode !== 'fixed') return res;
  if (!/^\d{1,2}:\d{2}$/.test(s.fixed || '')) {
    res.error = 'Unesite vrijeme sabaha.';
    return res;
  }

  const want = parseHM(s.fixed);
  if (res.today) {
    const latest = res.today.izlazak - MIN;
    if (want > latest) {
      res.error = `Sabah mora biti najmanje ${MIN} minuta prije izlaska sunca. Danas je izlazak u ${fmtHM(res.today.izlazak)}, pa sabah može biti najkasnije u ${fmtHM(latest)}.`;
    } else if (want < res.today.zora) {
      res.error = `Sabah ne može biti prije zore (danas u ${fmtHM(res.today.zora)}).`;
    }
  }
  if (!res.error) {
    const days = [];
    for (let i = 1; i <= 366; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const t = dayTimes(d);
      if (t && resolveSabah(s, t.zora, t.izlazak)?.adjusted) days.push(d);
    }
    if (days.length) res.adjusted = { first: days[0], last: days[days.length - 1], count: days.length };
  }
  return res;
}

const noticesToText = (list) =>
  (list || []).map((n) => [n.text, n.start, n.end].filter((x, i) => i === 0 || x).join(' | ')).join('\n');

const textToNotices = (text) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [txt, start = '', end = ''] = line.split('|').map((s) => s.trim());
      return { id: `n${i + 1}`, text: txt, start, end };
    });

const contentToText = (list) =>
  (list || []).map((c) => (c.source ? `${c.text} | ${c.source}` : c.text)).join('\n');

const textToContent = (text) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [txt, source = ''] = line.split('|').map((s) => s.trim());
      return { id: `c${i + 1}`, text: txt, source };
    });

export default function SettingsPanel({ config, now, onSave, onReset, onSync, onClose }) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(config)));
  const [openedAt] = useState(() => now || new Date());
  const [noticesText, setNoticesText] = useState(() => noticesToText(config.notices));
  const [contentText, setContentText] = useState(() => contentToText(config.content));
  const [locations, setLocations] = useState(null);
  const panelRef = useRef(null);

  // Polje koje se trenutno uređuje. Sva ostala tekstualna polja su "zaključana" (readOnly),
  // pa kretanje strelicama ne otvara tastaturu ni birač vremena.
  const [editing, setEditing] = useState(null);
  const editingRef = useRef(null);
  editingRef.current = editing;

  useLayoutEffect(() => {
    panelRef.current?.querySelectorAll('input, textarea').forEach((el) => {
      if (!isTextField(el)) return;
      el.readOnly = el !== editing;
      el.classList.toggle('editing', el === editing);
    });
  });

  const startEdit = (el) => {
    el.readOnly = false;
    el.classList.add('editing');
    setEditing(el);
    // ponovni fokus nakon otključavanja otvara tastaturu na Androidu
    el.blur();
    el.focus();
    if (el.type === 'time') {
      try {
        el.showPicker?.();
      } catch {
        /* birač nije dostupan – vrijeme se unosi tastaturom */
      }
    } else if (el.type !== 'number') {
      const end = el.value.length;
      try {
        el.setSelectionRange(end, end);
      } catch {
        /* neki tipovi polja ne podržavaju kursor */
      }
    }
  };

  const stopEdit = (el) => {
    setEditing(null);
    if (!el) return;
    el.readOnly = true;
    el.classList.remove('editing');
    // ponovni fokus zatvara tastaturu, a polje ostaje označeno
    el.blur();
    el.focus();
  };

  useEffect(() => {
    fetchLocations().then(setLocations).catch(() => setLocations(null));
    panelRef.current?.querySelector('input, select, button')?.focus();
  }, []);

  // Fokus otišao na drugo polje (dodir, miš) – završi uređivanje prethodnog
  useEffect(() => {
    const panel = panelRef.current;
    const onFocusIn = (e) => {
      if (editingRef.current && e.target !== editingRef.current) setEditing(null);
    };
    panel.addEventListener('focusin', onFocusIn);
    return () => panel.removeEventListener('focusin', onFocusIn);
  }, []);

  // Daljinski: gore/dolje kroz polja, OK otvara polje za uređivanje,
  // Back/OK završava uređivanje, Back van uređivanja zatvara postavke.
  useEffect(() => {
    const onKey = (e) => {
      const isBack = e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack';
      const ed = editingRef.current;

      if (ed) {
        if (isBack || (e.key === 'Enter' && ed.tagName !== 'TEXTAREA')) {
          e.preventDefault();
          stopEdit(ed);
        }
        return; // dok se uređuje, strelice i tipke rade normalno unutar polja
      }

      if (isBack) {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        // preskoči onemogućena polja (npr. Sačuvaj dok je vrijeme sabaha neispravno)
        const els = [...panelRef.current.querySelectorAll('input, select, textarea, button')].filter((el) => !el.disabled);
        const i = els.indexOf(document.activeElement);
        const n = e.key === 'ArrowDown' ? Math.min(els.length - 1, i + 1) : Math.max(0, i - 1);
        els[n]?.focus();
        els[n]?.scrollIntoView({ block: 'nearest' });
        return;
      }

      const el = document.activeElement;
      if (e.key !== 'Enter' || !el || !panelRef.current.contains(el)) return;
      if (isTextField(el)) {
        e.preventDefault();
        startEdit(el);
      } else if (el.type === 'checkbox') {
        e.preventDefault();
        el.click();
      } else if (el.tagName === 'SELECT' && el.showPicker) {
        e.preventDefault();
        try {
          el.showPicker();
        } catch {
          /* ostaje zadano ponašanje */
        }
      }
      // dugmad: Enter ih klikne sam
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  // Miš / dodir: klik na zaključano polje ga otvara za uređivanje
  const onPanelClick = (e) => {
    const el = e.target;
    if (isTextField(el) && editingRef.current !== el) startEdit(el);
  };

  const set = (path, value) =>
    setDraft((d) => {
      const copy = JSON.parse(JSON.stringify(d));
      const keys = path.split('.');
      let obj = copy;
      keys.slice(0, -1).forEach((k) => (obj = obj[k]));
      obj[keys[keys.length - 1]] = value;
      return copy;
    });

  const sabahCheck = useMemo(
    () => checkSabah(draft, openedAt),
    [draft.sabah, draft.offsets, draft.locationId, openedAt], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const sabahError = sabahCheck.error;
  const today = sabahCheck.today;

  // Primjer za danas: kad bi teravija bila po trenutnim postavkama
  const teravijaToday = useMemo(() => {
    const d = makeDayTimes(draft)(openedAt);
    if (!d) return null;
    const r = resolveTeravija(draft.ramadan, d.aksam, d.jacija);
    return r && { ...r, aksam: d.aksam, jacija: d.jacija };
  }, [draft.ramadan, draft.offsets, draft.locationId, openedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const teravijaFrom = draft.ramadan.teravijaFrom || 'aksam';

  const save = () => {
    if (sabahError) return;
    onSave({ ...draft, notices: textToNotices(noticesText), content: textToContent(contentText) });
  };

  return (
    <div className="settings-backdrop" onDoubleClick={(e) => e.stopPropagation()}>
      <div className="settings" ref={panelRef} role="dialog" aria-label="Postavke" onClick={onPanelClick}>
        <h2>Postavke ekrana</h2>
        <p className="settings-help">
          Strelice gore/dolje: kretanje kroz polja · OK: uredi polje · OK ili Back: završi uređivanje · Back: zatvori
        </p>

        <fieldset>
          <legend>Džemat i lokacija</legend>
          <label>
            Zaglavlje – 1. red
            <input value={draft.orgLine1 || ''} onChange={(e) => set('orgLine1', e.target.value)} />
          </label>
          <label>
            Zaglavlje – 2. red (medžlis)
            <input value={draft.orgLine2 || ''} onChange={(e) => set('orgLine2', e.target.value)} />
          </label>
          <label>
            Naziv džemata (3. red)
            <input value={draft.dzematName} onChange={(e) => set('dzematName', e.target.value)} />
          </label>
          <label>
            Lokacija (vaktija.ba)
            {locations ? (
              <select
                value={draft.locationId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  set('locationId', id);
                  set('locationName', locations[id]);
                }}
              >
                {locations.map((name, i) => (
                  <option key={i} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="row">
                <input
                  type="number"
                  min="0"
                  value={draft.locationId}
                  onChange={(e) => set('locationId', Number(e.target.value))}
                />
                <input value={draft.locationName} onChange={(e) => set('locationName', e.target.value)} />
              </span>
            )}
          </label>
        </fieldset>

        <fieldset>
          <legend>Prikaz</legend>
          <label>
            Orijentacija
            <select value={draft.orientation} onChange={(e) => set('orientation', e.target.value)}>
              <option value="auto">Automatski</option>
              <option value="horizontal">Položeno (16:9)</option>
              <option value="vertical">Uspravno (9:16)</option>
            </select>
          </label>
          <label>
            Rotacija slike
            <select value={draft.rotate} onChange={(e) => set('rotate', Number(e.target.value))}>
              <option value={0}>Bez rotacije</option>
              <option value={90}>90° (TV okrenut udesno)</option>
              <option value={270}>270° (TV okrenut ulijevo)</option>
            </select>
          </label>
          <label>
            Tema
            <select value={draft.theme} onChange={(e) => set('theme', e.target.value)}>
              <option value="dark">Tamna</option>
              <option value="light">Svijetla</option>
              <option value="auto">Automatski (dan/noć)</option>
            </select>
          </label>
          <label>
            Jezik
            <select value={draft.language} onChange={(e) => set('language', e.target.value)}>
              <option value="bs">Bosanski</option>
              <option value="en">English</option>
              <option value="de">Deutsch</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={draft.showSeconds} onChange={(e) => set('showSeconds', e.target.checked)} />
            Prikaži sekunde
          </label>
        </fieldset>

        <fieldset>
          <legend>Vremena u džamiji</legend>
          <label>
            Sabah u džamiji
            <select value={draft.sabah.mode} onChange={(e) => set('sabah.mode', e.target.value)}>
              <option value="off">Ne prikazuj</option>
              <option value="beforeSunrise">X minuta prije izlaska sunca</option>
              <option value="fixed">Fiksno vrijeme</option>
            </select>
          </label>
          {draft.sabah.mode === 'beforeSunrise' && (
            <label>
              Minuta prije izlaska sunca
              <input
                type="number"
                min={MIN}
                value={draft.sabah.minutes}
                aria-invalid={!!sabahError}
                aria-describedby="sabah-help"
                onChange={(e) => set('sabah.minutes', Number(e.target.value))}
              />
              <span id="sabah-help" className={sabahError ? 'field-error' : 'field-hint'} role={sabahError ? 'alert' : undefined}>
                {sabahError || `Najmanje ${MIN} minuta.`}
              </span>
            </label>
          )}
          {draft.sabah.mode === 'fixed' && (
            <label>
              Vrijeme sabaha
              <input
                type="time"
                value={draft.sabah.fixed}
                min={today ? fmtHM(today.zora) : undefined}
                max={today ? fmtHM(today.izlazak - MIN) : undefined}
                aria-invalid={!!sabahError}
                aria-describedby="sabah-help"
                onChange={(e) => set('sabah.fixed', e.target.value)}
              />
              <span id="sabah-help" className={sabahError ? 'field-error' : 'field-hint'} role={sabahError ? 'alert' : undefined}>
                {sabahError ||
                  (today
                    ? `Danas: zora ${fmtHM(today.zora)}, izlazak ${fmtHM(today.izlazak)} – sabah najkasnije u ${fmtHM(today.izlazak - MIN)}.`
                    : `Najmanje ${MIN} minuta prije izlaska sunca.`)}
              </span>
            </label>
          )}
          {draft.sabah.mode === 'fixed' && sabahCheck.adjusted && (
            <p className="field-note">
              Od {fmtDate(sabahCheck.adjusted.first)} do {fmtDate(sabahCheck.adjusted.last)} izlazak sunca je ranije, pa će se
              sabah tih dana ({sabahCheck.adjusted.count}) automatski pomjeriti na {MIN} minuta prije izlaska sunca.
            </p>
          )}
          <label className="check">
            <input type="checkbox" checked={draft.dzuma.enabled} onChange={(e) => set('dzuma.enabled', e.target.checked)} />
            Prikaži džumu petkom
          </label>
          <label>
            Džuma – zimsko računanje vremena
            <input type="time" value={draft.dzuma.winterTime || ''} onChange={(e) => set('dzuma.winterTime', e.target.value)} />
          </label>
          <label>
            Džuma – ljetno računanje vremena
            <input type="time" value={draft.dzuma.summerTime || ''} onChange={(e) => set('dzuma.summerTime', e.target.value)} />
          </label>
          <p className="field-note">
            Sada je {isSummerTime(now || new Date()) ? 'ljetno' : 'zimsko'} računanje vremena. Petkom se umjesto podne odbrojava
            „DŽUMA-NAMAZ”; ako je podne-vakat kasnije od zadanog vremena, džuma se tog dana pomjera na podne.
          </p>
          <div className="offsets">
            <span className="offsets-title">Korekcije vakta (min)</span>
            {KEYS.map((k) => (
              <label key={k}>
                {PRAYER_LABELS[k]}
                <input
                  type="number"
                  value={draft.offsets[k]}
                  onChange={(e) => set(`offsets.${k}`, Number(e.target.value))}
                />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Ramazan i datum</legend>
          <label>
            Ramazanski mod
            <select value={draft.ramadan.mode} onChange={(e) => set('ramadan.mode', e.target.value)}>
              <option value="auto">Automatski</option>
              <option value="on">Uključen</option>
              <option value="off">Isključen</option>
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.ramadan.showTeravija !== false}
              onChange={(e) => set('ramadan.showTeravija', e.target.checked)}
            />
            U ramazanu umjesto jacije prikaži teraviju
          </label>
          <label>
            Vrijeme teravije
            <select value={teravijaFrom} onChange={(e) => set('ramadan.teravijaFrom', e.target.value)}>
              <option value="aksam">X minuta nakon akšama</option>
              <option value="jacija">X minuta nakon jacije</option>
              <option value="fixed">Fiksno vrijeme</option>
            </select>
          </label>
          {teravijaFrom === 'fixed' ? (
            <label>
              Teravija u
              <input
                type="time"
                value={draft.ramadan.teravijaFixed || ''}
                onChange={(e) => set('ramadan.teravijaFixed', e.target.value)}
              />
            </label>
          ) : (
            <label>
              Minuta nakon {teravijaFrom === 'jacija' ? 'jacije' : 'akšama'}
              <input
                type="number"
                min="0"
                value={draft.ramadan.teravijaMinutes}
                onChange={(e) => set('ramadan.teravijaMinutes', Number(e.target.value))}
              />
            </label>
          )}
          <p className="field-note">
            {teravijaToday
              ? `Po ovim postavkama danas bi teravija bila u ${fmtHM(teravijaToday.minutes)} (akšam ${fmtHM(teravijaToday.aksam)}, jacija ${fmtHM(teravijaToday.jacija)}).`
              : 'Teravija se računa svaki dan prema vaktiji.'}{' '}
            {teravijaToday?.adjusted
              ? 'To je prije jacije, pa se teravija pomjera na vrijeme jacije.'
              : 'Teravija nikad nije prije jacije – ako bi bila, pomjera se na jaciju.'}
          </p>
          <label>
            Korekcija hidžretskog datuma (dana)
            <input type="number" min="-2" max="2" value={draft.hijriAdjust} onChange={(e) => set('hijriAdjust', Number(e.target.value))} />
          </label>
        </fieldset>

        <fieldset>
          <legend>Zatamnjenje tokom namaza</legend>
          <label className="check">
            <input type="checkbox" checked={draft.prayerDim.enabled} onChange={(e) => set('prayerDim.enabled', e.target.checked)} />
            Uključeno
          </label>
          <label>
            Početak (min nakon ezana)
            <input type="number" value={draft.prayerDim.delay} onChange={(e) => set('prayerDim.delay', Number(e.target.value))} />
          </label>
          <label>
            Trajanje (min)
            <input type="number" value={draft.prayerDim.duration} onChange={(e) => set('prayerDim.duration', Number(e.target.value))} />
          </label>
          <label>
            Trajanje džume (min)
            <input
              type="number"
              value={draft.prayerDim.dzumaDuration}
              onChange={(e) => set('prayerDim.dzumaDuration', Number(e.target.value))}
            />
          </label>
          <label>
            Trajanje jacije i teravije u ramazanu (min)
            <input
              type="number"
              value={draft.prayerDim.teravijaDuration}
              onChange={(e) => set('prayerDim.teravijaDuration', Number(e.target.value))}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>Oglasna tabla</legend>
          <label>
            Pozdravna poruka na zelenoj traci (svaki red ide u novi red)
            <textarea rows={2} value={draft.welcome || ''} onChange={(e) => set('welcome', e.target.value)} />
          </label>
          <label>
            Obavještenja – jedno po redu: <code>tekst | od 2026-12-01 | do 2026-12-31</code>
            <textarea rows={4} value={noticesText} onChange={(e) => setNoticesText(e.target.value)} />
          </label>
          <label>
            Hadisi, ajeti, poruke – jedno po redu: <code>tekst | izvor</code>
            <textarea rows={4} value={contentText} onChange={(e) => setContentText(e.target.value)} />
          </label>
          <label>
            Promjena svakih (sekundi)
            <input type="number" min="3" value={draft.rotateSeconds} onChange={(e) => set('rotateSeconds', Number(e.target.value))} />
          </label>
        </fieldset>

        <div className="settings-actions">
          <button className="primary" onClick={save} disabled={!!sabahError} title={sabahError || undefined}>
            Sačuvaj
          </button>
          <button onClick={onClose}>Otkaži</button>
          <button onClick={onSync}>Sinhronizuj vaktiju</button>
          <button className="danger" onClick={onReset}>Vrati zadano</button>
        </div>
      </div>
    </div>
  );
}
