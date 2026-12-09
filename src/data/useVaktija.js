import { useCallback, useEffect, useRef, useState } from 'react';
import { loadCache, monthKey, saveCache, syncMonths } from './vaktijaApi.js';
import { BUNDLED } from './bundled.js';

const RESYNC_MS = 6 * 60 * 60 * 1000; // pokušaj osvježavanja svakih 6 sati

function dayFrom(months, date) {
  const key = monthKey(date.getFullYear(), date.getMonth() + 1);
  const arr = months?.[key];
  return arr ? arr[date.getDate() - 1] || null : null;
}

// Vraća vakte za danas i sutra, plus stanje sinhronizacije.
export function useVaktija(locationId, now) {
  const [cache, setCache] = useState(() => loadCache(locationId));
  const [syncState, setSyncState] = useState({ syncing: false, error: null });
  const busy = useRef(false);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSyncState({ syncing: true, error: null });
    try {
      const months = await syncMonths(locationId, new Date(), 12);
      setCache((prev) => saveCache(locationId, { fetchedAt: Date.now(), months: { ...prev.months, ...months } }));
      setSyncState({ syncing: false, error: null });
    } catch (e) {
      setSyncState({ syncing: false, error: e?.message || String(e) });
    } finally {
      busy.current = false;
    }
  }, [locationId]);

  // Nova lokacija -> učitaj njen keš i sinhronizuj
  useEffect(() => {
    setCache(loadCache(locationId));
    sync();
    const timer = setInterval(sync, RESYNC_MS);
    const onOnline = () => sync();
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [locationId, sync]);

  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const bundled = BUNDLED[locationId];

  let today = dayFrom(cache.months, now);
  let tomorrow = dayFrom(cache.months, tomorrowDate);
  let source = today ? 'cache' : 'none';
  if (!today && bundled) {
    today = dayFrom(bundled, now);
    if (today) source = 'demo';
  }
  if (!tomorrow && bundled) tomorrow = dayFrom(bundled, tomorrowDate);

  return {
    today,
    tomorrow,
    source, // 'cache' (stvarni podaci) | 'demo' (ugrađeni) | 'none'
    fetchedAt: cache.fetchedAt,
    syncing: syncState.syncing,
    error: syncState.error,
    sync,
  };
}
