// Komunikacija s vaktija.ba API-jem + lokalni keš za offline rad.
//
// Format API-ja:
//   GET /vaktija/v1/lokacije           -> ["Banovići", "Banja Luka", ...]  (indeks = id lokacije)
//   GET /vaktija/v1/{id}/{godina}/{mj} -> { id, lokacija, godina, mjesec, dan: [{ vakat: ["5:18","6:54",...] }, ...] }
//   vakat = [zora, izlazak sunca, podne, ikindija, akšam, jacija]
//
// NAPOMENA: za komercijalni proizvod zatražite dozvolu za korištenje podataka.

const API = 'https://api.vaktija.ba/vaktija/v1';
const CACHE_KEY = (id) => `tvv:vaktija:${id}`;

export const monthKey = (y, m) => `${y}-${String(m).padStart(2, '0')}`; // m: 1-12

async function getJson(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const LOCATIONS_KEY = 'tvv:lokacije';
const LOCATIONS_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

// Lista lokacija se rijetko mijenja: čuva se 7 dana, da se vaktija.ba ne opterećuje
// (API ograničava broj zahtjeva i privremeno blokira preglednik koji ih šalje previše).
export async function fetchLocations() {
  let cached = null;
  try {
    cached = JSON.parse(localStorage.getItem(LOCATIONS_KEY));
  } catch {
    /* ignore */
  }
  if (cached?.list?.length && Date.now() - cached.fetchedAt < LOCATIONS_MAX_AGE) return cached.list;
  try {
    const data = await getJson(`${API}/lokacije`);
    if (!Array.isArray(data)) throw new Error('Neočekivan format lokacija');
    try {
      localStorage.setItem(LOCATIONS_KEY, JSON.stringify({ fetchedAt: Date.now(), list: data }));
    } catch {
      /* ignore */
    }
    return data;
  } catch (e) {
    if (cached?.list?.length) return cached.list; // bolje stara lista nego nikakva
    throw e;
  }
}

export async function fetchMonth(id, year, month) {
  const data = await getJson(`${API}/${id}/${year}/${month}`);
  if (!data || !Array.isArray(data.dan)) throw new Error('Neočekivan format vaktije');
  return data.dan.map((d) => d.vakat);
}

// Preuzima tekući mjesec + narednih (count-1) mjeseci. Ono što uspije se vraća,
// tako da i djelimična sinhronizacija ima koristi.
export async function syncMonths(id, fromDate, count = 12) {
  const jobs = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(fromDate.getFullYear(), fromDate.getMonth() + i, 1);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    jobs.push(fetchMonth(id, y, m).then((days) => [monthKey(y, m), days]));
  }
  const results = await Promise.allSettled(jobs);
  const months = {};
  let lastError = null;
  for (const r of results) {
    if (r.status === 'fulfilled') months[r.value[0]] = r.value[1];
    else lastError = r.reason;
  }
  if (Object.keys(months).length === 0) throw lastError || new Error('Sinhronizacija nije uspjela');
  return months;
}

export function loadCache(id) {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY(id)));
    if (c && c.months) return c;
  } catch {
    /* ignore */
  }
  return { fetchedAt: null, months: {} };
}

export function saveCache(id, cache) {
  // Briše mjesece starije od prošlog mjeseca da keš ne raste unedogled.
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const minKey = monthKey(prev.getFullYear(), prev.getMonth() + 1);
  const months = {};
  for (const [k, v] of Object.entries(cache.months)) if (k >= minKey) months[k] = v;
  const clean = { ...cache, months };
  try {
    localStorage.setItem(CACHE_KEY(id), JSON.stringify(clean));
  } catch {
    /* ignore */
  }
  return clean;
}
