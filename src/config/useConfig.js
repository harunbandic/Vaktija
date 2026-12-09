import { useCallback, useState } from 'react';
import { DEFAULT_CONFIG } from './defaultConfig.js';

const KEY = 'tvv:config';

// Spaja sačuvanu konfiguraciju sa zadanom, tako da nova polja iz novih verzija ne nedostaju.
function merge(saved) {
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

export function useConfig() {
  const [config, setState] = useState(load);

  const setConfig = useCallback((next) => {
    const merged = merge(next);
    setState(merged);
    try {
      localStorage.setItem(KEY, JSON.stringify(merged));
    } catch {
      /* npr. privatni način rada – nastavi bez spremanja */
    }
  }, []);

  const resetConfig = useCallback(() => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setState({ ...DEFAULT_CONFIG });
  }, []);

  return { config, setConfig, resetConfig };
}
