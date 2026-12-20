import { pad } from './dates.js';

export const KEYS = ['zora', 'izlazak', 'podne', 'ikindija', 'aksam', 'jacija'];

export function parseHM(s) {
  const [h, m] = String(s).trim().split(':').map(Number);
  return h * 60 + (m || 0);
}

export function fmtHM(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

// Sabah u džamiji mora biti najmanje ovoliko minuta prije izlaska sunca.
export const SABAH_MIN_BEFORE_SUNRISE = 20;

/**
 * Vrijeme sabaha u džamiji (u minutama od ponoći) za dan s datom zorom i izlaskom sunca.
 * Fiksno vrijeme koje bi tog dana bilo kasnije od (izlazak − 20 min) pomjera se na tu granicu,
 * a vrijeme prije zore na zoru – jer se izlazak sunca mijenja tokom godine.
 * Vraća { minutes, adjusted } ili null ako se sabah ne prikazuje.
 */
export function resolveSabah(sabah, zoraMinutes, izlazakMinutes) {
  const latest = izlazakMinutes - SABAH_MIN_BEFORE_SUNRISE;
  let minutes;
  if (sabah?.mode === 'beforeSunrise') {
    minutes = izlazakMinutes - Math.max(SABAH_MIN_BEFORE_SUNRISE, Number(sabah.minutes) || 0);
  } else if (sabah?.mode === 'fixed' && sabah.fixed) {
    minutes = parseHM(sabah.fixed);
  } else {
    return null;
  }
  if (!Number.isFinite(minutes)) return null;
  if (minutes > latest) return { minutes: latest, adjusted: true };
  if (minutes < zoraMinutes) return { minutes: zoraMinutes, adjusted: true };
  return { minutes, adjusted: false };
}

/**
 * Vrijeme teravije (u minutama od ponoći) prema postavkama ramazana:
 * X minuta nakon akšama ili jacije, ili fiksno vrijeme. Nikad prije jacije-vakta.
 * Vraća { minutes, adjusted } ili null ako vrijeme nije ispravno.
 */
export function resolveTeravija(ramadan, aksamMinutes, jacijaMinutes) {
  const from = ramadan?.teravijaFrom || 'aksam';
  let minutes;
  if (from === 'fixed') {
    minutes = /^\d{1,2}:\d{2}$/.test(ramadan?.teravijaFixed || '') ? parseHM(ramadan.teravijaFixed) : NaN;
  } else {
    const base = from === 'jacija' ? jacijaMinutes : aksamMinutes;
    minutes = base + (Number(ramadan?.teravijaMinutes) || 0);
  }
  if (!Number.isFinite(minutes)) return null;
  if (minutes < jacijaMinutes) return { minutes: jacijaMinutes, adjusted: true };
  return { minutes, adjusted: false };
}

/** Da li je na dati dan ljetno računanje vremena (prema vremenskoj zoni uređaja). */
export function isSummerTime(date) {
  const y = date.getFullYear();
  const jan = new Date(y, 0, 1).getTimezoneOffset();
  const jul = new Date(y, 6, 1).getTimezoneOffset();
  return jan !== jul && date.getTimezoneOffset() === Math.min(jan, jul);
}

/** Vrijeme džume ('HH:MM') za dati dan: zimsko ili ljetno, prema postavkama. */
export function dzumaTimeFor(date, dzuma) {
  return (isSummerTime(date) ? dzuma?.summerTime : dzuma?.winterTime) || null;
}

const atMinutes = (base, minutes) =>
  new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, minutes, 0, 0);

/**
 * Pravi raspored za dan: vakti s džematskim korekcijama, džuma, sabah u džamiji, teravija,
 * te koji je vakat trenutni i koji je sljedeći.
 */
export function buildSchedule(now, todayVakat, tomorrowVakat, config, isRamadan) {
  const offs = config.offsets || {};
  const items = KEYS.map((key, i) => {
    const minutes = parseHM(todayVakat[i]) + (Number(offs[key]) || 0);
    return { key, minutes, at: atMinutes(now, minutes) };
  });

  const [zora, izlazak, podne, , aksam, jacija] = items;

  // Sabah u džamiji
  const sabah = resolveSabah(config.sabah, zora.minutes, izlazak.minutes);
  if (sabah) {
    zora.sabahMinutes = sabah.minutes;
    if (sabah.adjusted) zora.sabahAdjusted = true;
  }

  // Džuma petkom: vrijeme po zimskom ili ljetnom računanju vremena; nikad prije podne-vakta
  const dzumaTime = now.getDay() === 5 && config.dzuma?.enabled ? dzumaTimeFor(now, config.dzuma) : null;
  if (dzumaTime) {
    let m = parseHM(dzumaTime);
    if (Number.isFinite(m)) {
      if (m < podne.minutes) {
        m = podne.minutes;
        podne.dzumaAdjusted = true;
      }
      podne.dzuma = true;
      podne.dzumaMinutes = m;
      podne.dzumaAt = atMinutes(now, m);
    }
  }

  // Teravija u ramazanu: po defaultu ispod jacije; ako je uključeno, zamjenjuje jaciju
  // u tabeli i odbrojavanju.
  const teravija = isRamadan ? resolveTeravija(config.ramadan, aksam.minutes, jacija.minutes) : null;
  if (teravija) {
    jacija.teravijaMinutes = teravija.minutes;
    jacija.teravijaAt = atMinutes(now, teravija.minutes);
    if (teravija.adjusted) jacija.teravijaAdjusted = true;
    if (config.ramadan?.teravijaInsteadOfJacija === true) jacija.teravija = true;
  }

  // Trenutni = zadnji vakat koji je nastupio; prije zore je još uvijek jučerašnja jacija.
  const nowMs = now.getTime();
  let currentIndex = 5;
  items.forEach((it, i) => {
    if (it.at.getTime() <= nowMs) currentIndex = i;
  });

  let tomorrowZora = null;
  if (tomorrowVakat) {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const minutes = parseHM(tomorrowVakat[0]) + (Number(offs.zora) || 0);
    tomorrowZora = { key: 'zora', minutes, at: atMinutes(t, minutes), tomorrow: true };
  }

  // Sljedeći: petkom se umjesto podne-vakta odbrojava do džume (npr. "DŽUMA-NAMAZ"),
  // a u ramazanu umjesto jacije do teravije.
  const targetAt = (it) => (it.dzuma ? it.dzumaAt : it.teravija ? it.teravijaAt : it.at);
  const found = items.find((it) => targetAt(it).getTime() > nowMs);
  let next = found || tomorrowZora;
  if (found?.dzuma) next = { ...found, key: 'dzuma', at: found.dzumaAt };
  else if (found?.teravija) next = { ...found, key: 'teravija', at: found.teravijaAt };
  // Teravija ispod jacije: kad jacija prođe, odbrojava se do teravije (ako je kasnije od jacije)
  else if (!found && jacija.teravijaAt && jacija.teravijaAt.getTime() > nowMs) {
    next = { ...jacija, key: 'teravija', at: jacija.teravijaAt };
  }

  return { items, currentIndex, next, tomorrowZora };
}

/** Vraća aktivni "prozor" namaza (za zatamnjenje ekrana) ili null. */
export function activePrayerWindow(now, schedule, config) {
  const pd = config.prayerDim;
  if (!pd?.enabled || !schedule) return null;
  const delay = Number(pd.delay) || 0;
  const dur = Number(pd.duration) || 10;
  const [zora, , podne, ikindija, aksam, jacija] = schedule.items;

  const windows = [];
  if (zora.sabahMinutes != null) windows.push({ key: 'sabah', start: zora.sabahMinutes, dur });
  if (podne.dzuma) windows.push({ key: 'dzuma', start: podne.dzumaMinutes, dur: Number(pd.dzumaDuration) || 40 });
  else windows.push({ key: 'podne', start: podne.minutes + delay, dur });
  windows.push({ key: 'ikindija', start: ikindija.minutes + delay, dur });
  windows.push({ key: 'aksam', start: aksam.minutes + delay, dur });
  // U ramazanu se ekran zatamni za teraviju (s njom se klanja i jacija), a ne u vrijeme jacije –
  // bez obzira na to piše li u tabeli "Teravija" ili "Jacija".
  if (jacija.teravijaMinutes != null) {
    windows.push({ key: 'teravija', start: jacija.teravijaMinutes, dur: Number(pd.teravijaDuration) || 60 });
  } else {
    windows.push({ key: 'jacija', start: jacija.minutes + delay, dur });
  }

  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const w = windows.find((x) => nowMin >= x.start && nowMin < x.start + x.dur);
  return w ? { ...w, endsInMs: (w.start + w.dur - nowMin) * 60000 } : null;
}

/** Obavještenja koja imaju tekst (prikazuju se dok se ne obrišu). */
export function activeNotices(notices) {
  return (notices || []).filter((n) => n && n.text && String(n.text).trim());
}
