import { createClient } from '@supabase/supabase-js';

// Supabase (faza 3). Bez .env aplikacija radi kao prije, samo s lokalnim postavkama.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const cloudEnabled = Boolean(url && key);

// TV i admin panel imaju odvojene sesije: TV je anonimni korisnik, admin se prijavljuje emailom.
// Odvojeni ključevi u localStorage sprječavaju da pregled TV-a u pregledniku preuzme admin sesiju.
const make = (storageKey) =>
  cloudEnabled
    ? createClient(url, key, { auth: { storageKey, persistSession: true, autoRefreshToken: true } })
    : null;

let screenClient;
let adminClient;
export const getScreenClient = () => (screenClient ??= make('tvv:auth:screen'));
export const getAdminClient = () => (adminClient ??= make('tvv:auth:admin'));

// Jedinstveno ime kanala za svako otvaranje: klijent bi inače vratio stari kanal s istim imenom
// koji se upravo zatvara, pa nova pretplata ne bi dobijala promjene.
export const channelName = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

// Postavke koje pripadaju ekranu (kako je TV okačen), a ne cijelom džematu
export const DEVICE_KEYS = ['orientation', 'rotate'];

export function splitDeviceKeys(config) {
  const shared = { ...config };
  const device = {};
  for (const k of DEVICE_KEYS) {
    if (k in shared) device[k] = shared[k];
    delete shared[k];
  }
  return { shared, device };
}

// Mrežna greška (nema interneta) ili greška iz baze? Greške iz baze imaju kod.
export const isNetworkError = (error) =>
  !error?.code || (typeof navigator !== 'undefined' && navigator.onLine === false);
