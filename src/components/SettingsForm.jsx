import React, { useEffect, useMemo, useState } from 'react';
import { BUNDLED } from '../data/bundled.js';
import { fetchLocations, loadCache, monthKey, saveCache, syncMonths } from '../data/vaktijaApi.js';
import {
  KEYS,
  SABAH_MIN_BEFORE_SUNRISE as MIN,
  fmtHM,
  isSummerTime,
  parseHM,
  resolveSabah,
  resolveTeravija,
} from '../lib/schedule.js';

// Obrazac s postavkama ekrana. Koriste ga TV (SettingsPanel, daljinskim) i web admin panel.

const PRAYER_LABELS = {
  zora: 'Zora', izlazak: 'Izlazak sunca', podne: 'Podne', ikindija: 'Ikindija', aksam: 'Akšam', jacija: 'Jacija',
};

const fmtDate = (d) => `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.`;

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

// Provjera sabaha u džamiji prema vaktiji odabrane lokacije (keš s interneta + ugrađeni podaci).
// Danas: sabah mora biti između zore i (izlazak sunca − 20 min), inače se ne može sačuvati.
// Za naredne dane javlja kad će se fiksno vrijeme automatski pomjeriti jer izlazak dolazi ranije.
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

const noticesToText = (list) => (list || []).map((n) => n.text).join('\n');

const textToNotices = (text) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => ({ id: `n${i + 1}`, text: line }));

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

export default function SettingsForm({
  config,
  now,
  onSave,
  onCancel,
  onSync,
  onReset,
  cancelLabel = 'Otkaži',
  showDeviceFields = true, // orijentacija i rotacija (na TV-u da, u web panelu pod "Ekrani")
  fetchVaktija = false, // web panel: sam preuzme vaktiju za provjeru sabaha i teravije
  busy = false,
}) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(config)));
  const [openedAt] = useState(() => now || new Date());
  const [noticesText, setNoticesText] = useState(() => noticesToText(config.notices));
  const [contentText, setContentText] = useState(() => contentToText(config.content));
  const [locations, setLocations] = useState(null);
  const [vaktijaStamp, setVaktijaStamp] = useState(0);

  useEffect(() => {
    fetchLocations().then(setLocations).catch(() => setLocations(null));
  }, []);

  // U web panelu nema TV-a koji već čuva vaktiju: preuzmi je za odabranu lokaciju
  // (najviše jednom dnevno po lokaciji – vaktija.ba ograničava broj zahtjeva)
  useEffect(() => {
    if (!fetchVaktija) return undefined;
    const cached = loadCache(draft.locationId);
    if (cached.fetchedAt && Date.now() - cached.fetchedAt < 24 * 60 * 60 * 1000) return undefined;
    let alive = true;
    syncMonths(draft.locationId, openedAt, 12)
      .then((months) => {
        const prev = loadCache(draft.locationId);
        saveCache(draft.locationId, { fetchedAt: Date.now(), months: { ...prev.months, ...months } });
        if (alive) setVaktijaStamp((n) => n + 1);
      })
      .catch(() => {
        /* bez interneta: provjere koriste ugrađene podatke */
      });
    return () => {
      alive = false;
    };
  }, [fetchVaktija, draft.locationId, openedAt]);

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
    [draft.sabah, draft.offsets, draft.locationId, openedAt, vaktijaStamp], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const sabahError = sabahCheck.error;
  const today = sabahCheck.today;

  // Primjer za danas: kad bi teravija bila po trenutnim postavkama
  const teravijaToday = useMemo(() => {
    const d = makeDayTimes(draft)(openedAt);
    if (!d) return null;
    const r = resolveTeravija(draft.ramadan, d.aksam, d.jacija);
    return r && { ...r, aksam: d.aksam, jacija: d.jacija };
  }, [draft.ramadan, draft.offsets, draft.locationId, openedAt, vaktijaStamp]); // eslint-disable-line react-hooks/exhaustive-deps
  const teravijaFrom = draft.ramadan.teravijaFrom || 'aksam';

  const save = () => {
    if (sabahError) return;
    onSave({ ...draft, notices: textToNotices(noticesText), content: textToContent(contentText) });
  };

  return (
    <>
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
        {showDeviceFields && (
          <>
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
          </>
        )}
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
            checked={draft.ramadan.teravijaInsteadOfJacija === true}
            onChange={(e) => set('ramadan.teravijaInsteadOfJacija', e.target.checked)}
          />
          U ramazanu umjesto jacije prikaži teraviju (inače je teravija ispod jacije)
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
          Obavještenja – jedno po redu (prikazuje se dok ga ne obrišete)
          <textarea rows={4} value={noticesText} onChange={(e) => setNoticesText(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={draft.dailyVerse !== false} onChange={(e) => set('dailyVerse', e.target.checked)} />
          Ajet i hadis dana (svaki dan novi, iz ugrađene zbirke)
        </label>
        <label>
          Vlastite poruke, hadisi, ajeti (dodatno, prikazuju se svaki dan) – jedno po redu: <code>tekst | izvor</code>
          <textarea rows={4} value={contentText} onChange={(e) => setContentText(e.target.value)} />
        </label>
        <label>
          Promjena svakih (sekundi)
          <input type="number" min="3" value={draft.rotateSeconds} onChange={(e) => set('rotateSeconds', Number(e.target.value))} />
        </label>
      </fieldset>

      <div className="settings-actions">
        <button type="button" className="primary" onClick={save} disabled={!!sabahError || busy} title={sabahError || undefined}>
          Sačuvaj
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            {cancelLabel}
          </button>
        )}
        {onSync && (
          <button type="button" onClick={onSync}>
            Sinhronizuj vaktiju
          </button>
        )}
        {onReset && (
          <button type="button" className="danger" onClick={onReset}>
            Vrati zadano
          </button>
        )}
      </div>
    </>
  );
}
