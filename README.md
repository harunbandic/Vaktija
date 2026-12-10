# TV Vaktija – prikaz za ekrane u džamijama (faza 1)

React + Vite aplikacija koja na TV-u prikazuje namaska vremena, sat, odbrojavanje do sljedećeg vakta,
obavještenja i hadise. Radi offline nakon prve sinhronizacije.

Podešena je za **Medžlis IZ Jablanica – Džemat Jablanica I** (vaktija za Jablanicu), u stilu ekrana
Islamske zajednice: svijetla pozadina s geometrijskim uzorkom, zelena i zlatna boja, logo IZ,
tabela „Vrijeme namaza” s arapskim nazivima i zelena traka s dobrodošlicom.

## Zadane postavke džemata

Sve je u `src/config/defaultConfig.js`, a mijenja se i u panelu postavki na samom ekranu.

| Postavka | Vrijednost |
| --- | --- |
| Zaglavlje | Islamska zajednica u Bosni i Hercegovini / Medžlis Islamske zajednice Jablanica / Džemat Jablanica I |
| Logo | `public/miz-logo.png` (logo IZ s prozirnom pozadinom; original je `public/miz.png`) |
| Lokacija | Jablanica (vaktija.ba id `42`) |
| Sabah u džamiji | fiksno u **06:00** |
| Džuma | **12:00** po zimskom, **13:00** po ljetnom računanju vremena |
| Traka dole | „Medžlis Islamske zajednice Jablanica / Dobro došli u džemat Jablanica I” |

**Sabah:** fiksno vrijeme mora biti najmanje **20 minuta prije izlaska sunca**. Panel ne dozvoljava
spremanje ako to nije ispunjeno za danas, a dane kad je izlazak ranije ekran sam pomjeri sabah na
20 minuta prije izlaska (i nikad prije zore).

**Džuma:** petkom u tabeli umjesto podne piše „Džuma” (s vremenom podne-vakta ispod), a odbrojavanje
glasi **DŽUMA-NAMAZ**. Zimsko/ljetno vrijeme se prepoznaje po vremenskoj zoni uređaja
(mora biti *Europe/Sarajevo*). Ako podne-vakat nastupi poslije zadanog vremena, džuma je tog dana u
vrijeme vakta – npr. 12. 2. 2027. podne je u 12:05, pa je i džuma u 12:05 (zimi se to desi na
nekoliko petaka u januaru i februaru).

## Pokretanje

```bash
npm install
npm run dev        # razvoj: http://localhost:5173
npm run build      # produkcija -> folder dist/
npm run preview    # pregled builda
```

## Testiranje u bilo koje vrijeme

Dodajte `?t=` u URL da simulirate vrijeme:

| URL | Šta vidite |
| --- | --- |
| `/?t=2026-12-11T10:30` | zimski petak – DŽUMA-NAMAZ u 12:00 |
| `/?t=2027-02-12T11:50` | petak kad je podne u 12:05 – džuma u 12:05 (ramazan) |
| `/?t=2027-02-12T18:50` | ramazan – teravija umjesto jacije, odbrojavanje do teravije |
| `/?t=2027-07-09T12:30` | ljetni petak – DŽUMA-NAMAZ u 13:00 |
| `/?t=2026-12-11T12:20` | poslije džume – odbrojavanje do ikindije |
| `/?t=2026-12-08T13:58` | zatamnjen ekran (ikindija u toku) |
| `/?t=2026-12-07T23:40` | poslije jacije – odbrojavanje do sutrašnje zore |

U ramazanu tabela umjesto jacije pokazuje teraviju (zadano 2 sata nakon akšama; mijenja se u
postavkama). Ramazanski mod se uključuje sam prema hidžretskom datumu, ili ručno u postavkama
(Ramazanski mod = Uključen).

## Upravljanje

- **OK / Enter** (daljinski) ili dvoklik mišem otvara postavke (na ekranu nema natpisa o tome)
- **Strelice gore/dolje** pomjeraju kroz polja, **Back / Esc** zatvara
- **Vrati zadano** u postavkama vraća vrijednosti iz `defaultConfig.js` (spremljene postavke inače
  imaju prednost nad zadanim)
- Postavke se čuvaju na uređaju (localStorage). U fazi 3 ih šalje web admin panel.

## Struktura

```
src/
  App.jsx                  glavni ekran: raspored, tema, skaliranje, rotacija
  config/defaultConfig.js  sve postavke jednog ekrana (ovo kasnije dolazi iz admin panela)
  config/useConfig.js      čitanje/spremanje postavki
  data/vaktijaApi.js       vaktija.ba API + keš (12 mjeseci unaprijed)
  data/useVaktija.js       vakti za danas/sutra, sinhronizacija svakih 6h i kad se vrati internet
  data/bundled.js          rezervni podaci ako uređaj nikad nije bio online
                           (Jablanica: decembar 2026 – novembar 2027)
  lib/schedule.js          trenutni/sljedeći vakat, džuma, sabah u džamiji, teravija, zatamnjenje
  lib/dates.js             gregorijanski i hidžretski datum, odbrojavanje
  lib/i18n.js              bosanski, engleski, njemački
  components/              Header, ClockBlock, DateCards, PrayerTable, Countdown, Banner,
                           PrayerOverlay, SettingsPanel
```

Sve mjere u CSS-u (`src/styles.css`) su u "pikselima" dizajna 1920x1080 / 1080x1920
(`calc(var(--u) * N)`), pa izgled isto radi na svakoj veličini i rezoluciji ekrana.

Položeni raspored (16:9): lijevo sat, datumi (gregorijanski i hidžretski) i odbrojavanje – sat i
odbrojavanje su iste visine; desno tabela namaza; dole zelena traka.
Uspravni raspored (9:16) slaže sve jedno ispod drugog.

## Faza 2: pakovanje za Android TV (Capacitor)

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "TV Vaktija" ba.vasdomen.tvvaktija --web-dir=dist
npm run build && npx cap add android && npx cap sync
npx cap open android
```

U Android Studiju dodajte:

1. **Android TV launcher** – u `AndroidManifest.xml` uz `MAIN` dodajte kategoriju
   `android.intent.category.LEANBACK_LAUNCHER`, `<uses-feature android:name="android.software.leanback" android:required="false"/>`
   i `<uses-feature android:name="android.hardware.touchscreen" android:required="false"/>`, te banner (320x180).
2. **Pokretanje pri paljenju TV-a** – `BroadcastReceiver` za `android.intent.action.BOOT_COMPLETED`
   koji pokreće `MainActivity` (+ dozvola `RECEIVE_BOOT_COMPLETED`).
3. **Ekran uvijek upaljen** – u `MainActivity.onCreate`:
   `getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);`
4. **Puni ekran** – sakrijte sistemske trake (immersive mode).
5. **Back dugme** – presretnite ga da ne zatvara aplikaciju slučajno (postavke se zatvaraju u React-u).

Testirajte na pravom uređaju (Google TV Streamer, Xiaomi TV Box, Chromecast s Google TV-om).
Na Android TV-u sat se sinhronizuje preko interneta; ako ekran sedmicama radi bez mreže, sat može
zaostajati. Ekran ne prikazuje status sinhronizacije (statusna traka je uklonjena), pa povremeno
provjerite tačnost sata i postavite vremensku zonu uređaja na *Europe/Sarajevo*.

## Napomene

- **Podaci:** vremena dolaze s vaktija.ba (Islamska zajednica u BiH). Za komercijalnu upotrebu
  zatražite dozvolu. vaktija.ba pokriva BiH i Sandžak; za dijasporu treba dodati drugi izvor.
- **Hidžretski datum** računa se ugrađenim kalendarom Umm al-Qura; razliku od takvima IZ ispravite
  poljem "Korekcija hidžretskog datuma".
- **Brend:** koristite vlastiti naziv, logo i izgled.

## Sljedeće faze

3. Backend (Supabase) + web admin panel (Next.js): uparivanje ekrana kodom, postavke i obavještenja
   na daljinu, više ekrana po džematu, promjene uživo (Realtime).
4. Logo i pozadina džemata, praćenje da li je ekran online, ažuriranje aplikacije na daljinu.
