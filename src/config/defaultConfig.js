// Sve postavke jednog ekrana. U kasnijoj fazi ovo dolazi iz admin panela (Supabase),
// a do tada se čuva lokalno na uređaju (localStorage) i mijenja kroz panel za postavke na TV-u.

export const DEFAULT_CONFIG = {
  // Zaglavlje: tri reda teksta pored logoa
  orgLine1: 'Islamska zajednica u Bosni i Hercegovini',
  orgLine2: 'Medžlis Islamske zajednice Jablanica',
  dzematName: 'Džemat Jablanica I',
  locationId: 42, // indeks lokacije u vaktija.ba API-ju (42 = Jablanica, 77 = Sarajevo)
  locationName: 'Jablanica',
  // Logo: ime fajla iz foldera public/ (prazno = znak polumjeseca)
  logo: 'miz-logo.png', // miz.png s prozirnom pozadinom
  logoAlt: 'Islamska zajednica u Bosni i Hercegovini',
  // Zelena traka na dnu ekrana (prvi red, drugi red); smjenjuje se s obavještenjima i hadisima
  welcome: 'Medžlis Islamske zajednice Jablanica\nDobro došli u džemat Jablanica I',

  // Prikaz
  orientation: 'auto', // 'auto' | 'horizontal' | 'vertical'
  rotate: 0, // 0 | 90 | 270 – ako je TV fizički okrenut uspravno, a Android nije rotirao sliku
  theme: 'light', // 'light' | 'dark' | 'auto' (svijetla od izlaska sunca do akšama)
  language: 'bs', // 'bs' | 'en' | 'de'
  showSeconds: true,

  // Džematske korekcije (u minutama, mogu biti i negativne)
  offsets: { zora: 0, izlazak: 0, podne: 0, ikindija: 0, aksam: 0, jacija: 0 },

  // Sabah u džamiji
  sabah: {
    mode: 'fixed', // 'off' | 'beforeSunrise' | 'fixed'
    minutes: 35, // za 'beforeSunrise': koliko minuta prije izlaska sunca
    fixed: '06:00', // za 'fixed'
  },

  // Džuma (petkom zamjenjuje podne): zimsko / ljetno računanje vremena.
  // Ako je podne-vakat kasnije od zadanog vremena, džuma se pomjera na podne.
  dzuma: { enabled: true, winterTime: '12:00', summerTime: '13:00' },

  // Ramazan
  ramadan: {
    mode: 'auto', // 'auto' (prema hidžretskom datumu) | 'on' | 'off'
    showTeravija: true, // u tabeli i odbrojavanju umjesto jacije piše teravija
    // Vrijeme teravije: X minuta nakon akšama ili jacije, ili fiksno vrijeme.
    // Nikad ranije od jacije – tada se pomjera na jaciju.
    teravijaFrom: 'aksam', // 'aksam' | 'jacija' | 'fixed'
    teravijaMinutes: 120,
    teravijaFixed: '20:00',
  },

  // Hidžretski datum: ručna korekcija ±dan da se poklopi s takvimom IZ
  hijriAdjust: 0,

  // Zatamnjenje ekrana dok traje namaz
  prayerDim: {
    enabled: true,
    delay: 5, // koliko minuta nakon ezana počinje namaz
    duration: 12, // koliko traje zatamnjenje
    dzumaDuration: 40, // za džumu (hutba + namaz), od vremena džume
    teravijaDuration: 60, // u ramazanu: jacija i teravija, od vremena teravije
  },

  // Obavještenja (start/end: 'YYYY-MM-DD' ili prazno)
  notices: [
    { id: 'n1', text: 'Mekteb za djecu svake subote i nedjelje u 10:00.', start: '', end: '' },
    { id: 'n2', text: 'Molimo džematlije da automobile parkiraju na parkingu iza džamije.', start: '', end: '' },
  ],

  // Rotirajući sadržaj (hadisi, ajeti, poruke)
  content: [
    { id: 'c1', text: 'Zaista, uz teškoću je i olakšanje.', source: 'Kur’an, El-Inširah, 6' },
    { id: 'c2', text: 'Čistoća je pola vjerovanja.', source: 'Hadis, Muslim' },
  ],
  rotateSeconds: 12,

  // Upozorenje ako uređaj dugo nije sinhronizovao vaktiju
  syncWarningDays: 7,
};
