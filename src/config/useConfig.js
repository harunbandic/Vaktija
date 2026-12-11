import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_CONFIG } from './defaultConfig.js';
import { useCloudScreen } from '../cloud/useCloudScreen.js';

const KEY = 'tvv:config';

// Primjeri iz ranijih verzija: obavještenja više ne postoje, a ajet i hadis su sada u
// zbirci "ajet i hadis dana". Uklanjaju se iz sačuvanih postavki.
const OLD_EXAMPLES = [
  'Mekteb za djecu svake subote i nedjelje u 10:00.',
  'Molimo džematlije da automobile parkiraju na parkingu iza džamije.',
  'Zaista, uz teškoću je i olakšanje.',
  'Čistoća je pola vjerovanja.',
];
const cleanList = (list) =>
  (Array.isArray(list) ? list : []).filter((x) => x && x.text && !OLD_EXAMPLES.includes(String(x.text).trim()));

// Spaja sačuvanu konfiguraciju sa zadanom, tako da nova polja iz novih verzija ne nedostaju.
export function merge(saved) {
  const out = mergeRaw(saved);
  out.notices = cleanList(out.notices);
  out.content = cleanList(out.content);
  return out;
}

function mergeRaw(saved) {
  const out = { ...DEFAULT_CONFIG };
  if (!saved || typeof saved !== 'object') return out;
  for (const k of Object.keys(DEFAULT_CONFIG)) {
    if (!(k in saved)) continue;
    const def = DEFAULT_CONFIG[k];
    const val = saved[k];
    if (def && typeof def === 'object' && !Array.isArray(def) && val && typeof val === 'object') {
      out[k] = { ...def, ...val };
    } else {
      out[k] = val;
    }
  }
  return out;
}

function load() {
  try {
    return merge(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function store(config) {
  try {
    localStorage.setItem(KEY, JSON.stringify(config));
  } catch {
    /* npr. privatni način rada – nastavi bez spremanja */
  }
}

// Postavke TV-a. Dok TV nije povezan s džematom (admin panel), važe lokalne postavke.
// Kad je povezan, važe postavke džemata + orijentacija/rotacija ovog ekrana, a izmjene na
// TV-u idu na server (važi zadnja sačuvana promjena, s TV-a ili iz panela).
export function useConfig() {
  const [local, setLocal] = useState(load);
  const cloud = useCloudScreen(local);

  const cloudConfig = useMemo(
    () => (cloud.paired ? merge({ ...cloud.config, ...cloud.overrides }) : null),
    [cloud.paired, cloud.config, cloud.overrides],
  );

  // Dok je povezan, zadnje postavke džemata se čuvaju i lokalno: ako se TV odspoji,
  // ekran ostaje isti umjesto da se vrati na stare lokalne postavke.
  const cloudJson = cloudConfig ? JSON.stringify(cloudConfig) : null;
  useEffect(() => {
    if (!cloudJson) return;
    const c = JSON.parse(cloudJson);
    store(c);
    setLocal(c);
  }, [cloudJson]);

  const { paired, saveConfig, sync } = cloud;

  // Nepovezan TV javlja svoje postavke serveru, da ih admin može preuzeti pri povezivanju
  const localJson = JSON.stringify(local);
  const firstLocal = useRef(true);
  useEffect(() => {
    if (firstLocal.current) {
      firstLocal.current = false; // pri pokretanju se ionako sinhronizuje
      return;
    }
    if (!paired) sync();
  }, [localJson]); // eslint-disable-line react-hooks/exhaustive-deps

  const setConfig = useCallback(
    (next) => {
      const merged = merge(next);
      if (paired) {
        saveConfig(merged);
      } else {
        store(merged);
        setLocal(merged);
      }
    },
    [paired, saveConfig],
  );

  const resetConfig = useCallback(() => {
    if (paired) {
      saveConfig({ ...DEFAULT_CONFIG });
      return;
    }
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setLocal({ ...DEFAULT_CONFIG });
  }, [paired, saveConfig]);

  return { config: cloudConfig || local, setConfig, resetConfig, cloud };
}
