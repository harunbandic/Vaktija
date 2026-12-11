import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { channelName, cloudEnabled, getScreenClient, isNetworkError, splitDeviceKeys } from '../lib/supabase.js';
import pkg from '../../package.json';

// ID uređaja (Android ID): ostaje isti i kad se aplikacija ponovo instalira, pa server po njemu
// vrati TV-u stari ekran umjesto da traži novi kod. U pregledniku ga nema (null).
let deviceIdPromise;
const getDeviceId = () =>
  (deviceIdPromise ??= Capacitor.isNativePlatform()
    ? Device.getId().then((d) => d.identifier || null, () => null)
    : Promise.resolve(null));

// TV kao ekran u Supabase-u (faza 3):
//  * prvi put se prijavi kao anonimni korisnik i dobije kod za povezivanje
//  * kad ga admin poveže s džematom, preuzima postavke džemata i prati promjene uživo
//  * sve što dobije čuva lokalno, pa radi i bez interneta
//  * izmjene s TV-a šalje na server; bez interneta ih čuva i šalje kad se internet vrati

const CACHE_KEY = 'tvv:cloud';
const POLL_MS = 5 * 60 * 1000;

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveCache(c) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch {
    /* nema mjesta – nastavi bez keša */
  }
}

/**
 * @param {object} localConfig lokalne postavke TV-a (šalju se serveru dok TV nije povezan)
 * @returns {{ enabled, status, pairCode, paired, dzematName, screenName, config, overrides,
 *            pending, saveConfig, unpair, sync }}
 */
export function useCloudScreen(localConfig) {
  const [state, setState] = useState(() => ({ status: cloudEnabled ? 'connecting' : 'off', ...loadCache() }));
  const stateRef = useRef(state);
  stateRef.current = state;
  const localRef = useRef(localConfig);
  localRef.current = localConfig;
  const running = useRef(null);
  const again = useRef(false);
  const rtTokenRef = useRef(null);
  const [rtReady, setRtReady] = useState(false);

  const update = useCallback((patch) => {
    const cur = stateRef.current;
    // Ništa se nije promijenilo: ne crtaj ekran ponovo i ne piši u localStorage
    if (Object.keys(patch).every((k) => JSON.stringify(cur[k]) === JSON.stringify(patch[k]))) return;
    const next = { ...cur, ...patch };
    stateRef.current = next;
    const { status, error, ...persist } = next; // eslint-disable-line no-unused-vars
    saveCache(persist);
    setState(next);
  }, []);

  // Šalje izmjene napravljene na TV-u (i one sačuvane dok nije bilo interneta)
  const flush = useCallback(async (sb) => {
    const s = stateRef.current;
    if (!s.dzematId) return;
    if (s.pendingOverrides) {
      const { error } = await sb.rpc('screen_save_overrides', { p_overrides: s.pendingOverrides });
      if (error && isNetworkError(error)) throw error;
      update({ pendingOverrides: null });
    }
    if (s.pending) {
      const { data, error } = await sb.rpc('screen_save_config', {
        p_config: s.pending.config,
        p_expected: s.pending.base || null,
      });
      if (error) {
        if (isNetworkError(error)) throw error;
        update({ pending: null }); // npr. ekran je u međuvremenu odspojen
        return;
      }
      // ok: naša verzija je sačuvana; sukob: neko je sačuvao iz panela, pobjeđuje panel
      update({ pending: null, config: data.config, updatedAt: data.updated_at });
    }
  }, [update]);

  const runSync = useCallback(async (retried = false) => {
    const sb = getScreenClient();
    if (!sb) return;
    let { data: { session } } = await sb.auth.getSession();
    if (!session) {
      const { data, error } = await sb.auth.signInAnonymously();
      if (error) throw error;
      session = data.session;
    }
    // Realtime mora dobiti token prije pretplate; bez njega se kanal spoji kao neprijavljen
    // korisnik i baza mu (zbog pravila pristupa) ne šalje nikakve promjene.
    if (!rtTokenRef.current || rtTokenRef.current !== session.access_token) {
      await sb.realtime.setAuth(session.access_token);
      rtTokenRef.current = session.access_token;
      setRtReady(true);
    }
    await flush(sb);
    const args = { p_local_config: localRef.current, p_app_version: pkg.version };
    const deviceId = await getDeviceId();
    let { data, error } = await sb.rpc('screen_sync', deviceId ? { ...args, p_device_id: deviceId } : args);
    // Baza još nema migraciju 0002 (funkcija bez p_device_id): sinhronizuj kao prije
    if (error && error.code === 'PGRST202' && deviceId) {
      ({ data, error } = await sb.rpc('screen_sync', args));
    }
    // Korisnik ovog TV-a je obrisan u Supabase-u (stara sesija više ne važi):
    // odjavi se i registruj ponovo, TV dobija novi kod
    if (error && error.code === '23503' && !retried) {
      await sb.auth.signOut({ scope: 'local' });
      rtTokenRef.current = null;
      return runSync(true);
    }
    if (error) throw error;
    const s = stateRef.current;
    const patch = {
      status: data.dzemat_id ? 'paired' : 'unpaired',
      error: null,
      screenId: data.screen_id,
      screenName: data.name,
      pairCode: data.pair_code,
      dzematId: data.dzemat_id,
      dzematName: data.dzemat_name,
    };
    if (data.dzemat_id) {
      // dok čekaju neposlane izmjene s TV-a, ne prepisuj ih starijom verzijom sa servera
      if (!s.pending) Object.assign(patch, { config: data.config, updatedAt: data.updated_at });
      if (!s.pendingOverrides) patch.overrides = data.overrides || {};
    } else {
      Object.assign(patch, { config: null, updatedAt: null, overrides: null, pending: null, pendingOverrides: null });
    }
    update(patch);
  }, [flush, update]);

  // Jedna sinhronizacija u isto vrijeme; ako se traži nova dok traje, ponovi na kraju
  const sync = useCallback(async () => {
    if (!cloudEnabled) return;
    if (running.current) {
      again.current = true;
      return running.current;
    }
    running.current = (async () => {
      do {
        again.current = false;
        try {
          await runSync();
        } catch (e) {
          update({ status: stateRef.current.dzematId ? 'paired' : 'offline', error: e?.message || String(e) });
        }
      } while (again.current);
      running.current = null;
    })();
    return running.current;
  }, [runSync, update]);

  // Start, provjera svakih 5 minuta i kad se vrati internet
  useEffect(() => {
    if (!cloudEnabled) return undefined;
    sync();
    const timer = setInterval(sync, POLL_MS);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', sync);
    };
  }, [sync]);

  // Promjene uživo: red ovog ekrana (povezivanje, orijentacija) i postavke džemata
  const { screenId, dzematId } = state;
  useEffect(() => {
    const sb = getScreenClient();
    if (!sb || !screenId || !rtReady) return undefined;
    // Svaka sinhronizacija upiše "zadnji put viđen" u red ovog ekrana i to stigne nazad kao
    // promjena. Reaguj samo kad se promijenilo nešto što TV prikazuje, inače bi se vrtio u krug.
    const onScreen = (payload) => {
      const row = payload.new || {};
      const s = stateRef.current;
      const changed =
        payload.eventType !== 'UPDATE' ||
        (row.dzemat_id ?? null) !== (s.dzematId ?? null) ||
        (row.pair_code ?? null) !== (s.pairCode ?? null) ||
        (row.name ?? null) !== (s.screenName ?? null) ||
        (!s.pendingOverrides && JSON.stringify(row.overrides || {}) !== JSON.stringify(s.overrides || {}));
      if (changed) sync();
    };
    let channel = sb.channel(channelName(`screen-${screenId}`)).on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'screens', filter: `id=eq.${screenId}` },
      onScreen,
    );
    if (dzematId) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'dzemat_config', filter: `dzemat_id=eq.${dzematId}` },
        () => sync(),
      );
    }
    channel.subscribe();
    return () => {
      sb.removeChannel(channel);
    };
  }, [screenId, dzematId, rtReady, sync]);

  // Izmjena na TV-u dok je povezan: odmah se primijeni, pa pošalje na server
  const saveConfig = useCallback(
    (config) => {
      const { shared, device } = splitDeviceKeys(config);
      const s = stateRef.current;
      update({
        config: shared,
        overrides: { ...(s.overrides || {}), ...device },
        pending: { config: shared, base: s.pending ? s.pending.base : s.updatedAt },
        pendingOverrides: { ...(s.overrides || {}), ...device },
      });
      sync();
    },
    [sync, update],
  );

  const unpair = useCallback(async () => {
    const sb = getScreenClient();
    const id = stateRef.current.screenId;
    if (!sb || !id) return;
    const { error } = await sb.rpc('unpair_screen', { p_screen: id });
    if (error) {
      update({ error: error.message });
      return;
    }
    await sync();
  }, [sync, update]);

  const paired = Boolean(state.dzematId && state.config);
  return {
    enabled: cloudEnabled,
    status: state.status,
    error: state.error,
    pairCode: state.pairCode,
    paired,
    dzematName: state.dzematName,
    screenName: state.screenName,
    config: state.config,
    overrides: state.overrides || {},
    pending: Boolean(state.pending || state.pendingOverrides),
    saveConfig,
    unpair,
    sync,
  };
}
