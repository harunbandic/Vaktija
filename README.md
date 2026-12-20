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
| `/?t=2027-02-12T18:00` | ramazan – jacija, a ispod nje teravija; odbrojavanje do jacije |
| `/?t=2027-02-12T18:50` | ramazan poslije jacije – odbrojavanje do teravije |
| `/?t=2027-07-09T12:30` | ljetni petak – DŽUMA-NAMAZ u 13:00 |
| `/?t=2026-12-11T12:20` | poslije džume – odbrojavanje do ikindije |
| `/?t=2026-12-08T13:58` | zatamnjen ekran (ikindija u toku) |
| `/?t=2026-12-07T23:40` | poslije jacije – odbrojavanje do sutrašnje zore |

U ramazanu tabela pokazuje jaciju, a ispod nje teraviju (zadano 2 sata nakon akšama; mijenja se u
postavkama, gdje se može uključiti i da teravija stoji umjesto jacije). Ramazanski mod se uključuje
sam prema hidžretskom datumu, ili ručno u postavkama
(Ramazanski mod = Uključen).

## Upravljanje

- **OK / Enter** (daljinski) ili dvoklik mišem otvara postavke (na ekranu nema natpisa o tome)
- **Strelice gore/dolje** pomjeraju kroz polja, **Back / Esc** zatvara
- **Vrati zadano** u postavkama vraća vrijednosti iz `defaultConfig.js` (spremljene postavke inače
  imaju prednost nad zadanim)
- Postavke se čuvaju na uređaju (localStorage). Kad je TV povezan s web admin panelom (faza 3),
  važe postavke džemata, a izmjene na TV-u se šalju na server.

## Struktura

```
src/
  App.jsx                  glavni ekran: raspored, tema, skaliranje, rotacija
  config/defaultConfig.js  sve postavke jednog ekrana (ovo kasnije dolazi iz admin panela)
  config/useConfig.js      čitanje/spremanje postavki (lokalno ili postavke džemata s servera)
  cloud/useCloudScreen.js  TV u Supabase-u: kod za povezivanje, postavke džemata uživo, rad bez interneta
  lib/supabase.js          Supabase klijenti (TV i admin imaju odvojene sesije)
  admin/                   web admin panel (admin.html): prijava, džemati, postavke, ekrani
  data/vaktijaApi.js       vaktija.ba API + keš (12 mjeseci unaprijed)
  data/useVaktija.js       vakti za danas/sutra, sinhronizacija svakih 6h i kad se vrati internet
  data/bundled.js          rezervni podaci ako uređaj nikad nije bio online
  data/dailyContent.js     zbirka za "ajet i hadis dana" (svaki dan novi par, prema datumu)
                           (Jablanica: decembar 2026 – novembar 2027)
  lib/schedule.js          trenutni/sljedeći vakat, džuma, sabah u džamiji, teravija, zatamnjenje
  lib/dates.js             gregorijanski i hidžretski datum, odbrojavanje
  lib/i18n.js              bosanski, engleski, njemački
  components/              Header, ClockBlock, DateCards, PrayerTable, Countdown, Banner,
                           PrayerOverlay, SettingsPanel (TV), SettingsForm (TV i web panel)
supabase/migrations/       baza: tabele, pravila pristupa (RLS) i funkcije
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
   Iz aplikacije se izlazi dugmetom Home.

Testirajte na pravom uređaju (Google TV Streamer, Xiaomi TV Box, Chromecast s Google TV-om).
Na Android TV-u sat se sinhronizuje preko interneta; ako ekran sedmicama radi bez mreže, sat može
zaostajati. Ekran ne prikazuje status sinhronizacije (statusna traka je uklonjena), pa povremeno
provjerite tačnost sata i postavite vremensku zonu uređaja na *Europe/Sarajevo*.

**APK s GitHuba:** svaki push na `main` napravi APK (Actions → „Android APK” → Artifacts →
`tv-vaktija-apk`). Potpisuje se stalnim ključem iz GitHub tajni `ANDROID_KEYSTORE_BASE64` i
`ANDROID_KEYSTORE_PASSWORD`, pa se nova verzija instalira preko stare (bez brisanja, TV ostaje
povezan). Ključ se čuva van repozitorija (repozitorij je javan); bez njega se sljedeća verzija
ne može instalirati preko postojeće, pa ga treba imati i na rezervnoj kopiji.

## Napomene

- **Podaci:** vremena dolaze s vaktija.ba (Islamska zajednica u BiH). Za komercijalnu upotrebu
  zatražite dozvolu. vaktija.ba pokriva BiH i Sandžak; za dijasporu treba dodati drugi izvor.
- **Hidžretski datum** računa se ugrađenim kalendarom Umm al-Qura; razliku od takvima IZ ispravite
  poljem "Korekcija hidžretskog datuma".
- **Brend:** koristite vlastiti naziv, logo i izgled.

## Faza 3: web admin panel (Supabase)

Postavke svih ekrana džemata mijenjaju se preko weba (laptop ili mobitel), na adresi `/admin`.
Svaki džemat pravi svoj nalog i vidi samo svoje ekrane i postavke.

**Kako radi:**

- TV se pri pokretanju prijavi kao anonimni korisnik i dobije **kod za povezivanje** (OK na
  daljinskom → vrh postavki).
- U panelu: **Ekrani → Poveži novi ekran** → upišite kod. Kvačica „Preuzmi postavke s ovog TV-a”
  postavke tog TV-a pretvara u postavke džemata.
- Promjena u panelu se na TV-u vidi za nekoliko sekundi (Realtime); TV se uz to javlja svakih
  5 minuta (zato panel zna je li ekran upaljen).
- Bez interneta TV radi sa zadnjim postavkama. Izmjene napravljene na TV-u šalju se kad se
  internet vrati; ako je neko u međuvremenu sačuvao iz panela, važi verzija iz panela.
- Orijentacija i rotacija se podešavaju po ekranu (Ekrani), sve ostalo za cijeli džemat.

**Podešavanje (jednom):**

1. Supabase projekat; URL i *publishable* ključ upisati u `.env` (ključ je javan; secret ključ
   nikad ne ide u aplikaciju).
2. Supabase → SQL Editor → pokrenuti redom `supabase/migrations/0001_init.sql`,
   `0002_device_id.sql` (TV ostaje povezan i nakon ponovne instalacije aplikacije) i
   `0003_security.sql` (ograničenje pogađanja koda, veličine postavki i šta TV smije mijenjati).
3. Authentication → Sign In / Providers: uključiti **Anonymous sign-ins**, a kod Email-a
   isključiti **Confirm email** dok se ne podesi vlastiti SMTP (ugrađeni Supabase email šalje
   samo članovima tima, 2 poruke na sat; bez SMTP-a ne radi ni „Zaboravljena lozinka”).
4. Vercel: importovati GitHub repo (postavke su u `vercel.json`); dobijeni URL upisati u
   Supabase → Authentication → URL Configuration → Site URL. Na Vercelu se objavljuje samo
   panel: glavna adresa (`/`) preusmjerava na `/admin`, a TV prikaz radi samo u APK-u.

**Sigurnost:** adresa baze i *publishable* ključ se vide u pregledniku (Inspect) i to je normalno:
šta ko smije određuju pravila u bazi (RLS), ne skrivanje ključa. Bez prijave se ne može pročitati
ni promijeniti ništa; prijavljeni admin vidi i mijenja samo svoje džemate i njihove ekrane, a TV
samo sebe i postavke svog džemata. Pogrešan kod za povezivanje smije se upisati najviše 10 puta u
15 minuta. Vercel šalje sigurnosna zaglavlja (`vercel.json`): stranica učitava kod samo sa svoje
adrese, razgovara samo sa Supabase-om i vaktija.ba i ne može se ugraditi u tuđu stranicu.
Preporuke u Supabase-u (Authentication): minimalna dužina lozinke 8; kad se podesi SMTP,
uključiti **Confirm email** (bez toga se neko može registrovati tuđim emailom); u URL Configuration
→ Redirect URLs dozvoliti samo Vercel adresu. CAPTCHA (Attack Protection) **ne uključivati** dok
je panel i TV ne podrže u kodu: tada bi prijava i povezivanje TV-ova prestali raditi.

Lokalno: `npm run dev` → TV na `http://localhost:5173/`, panel na `http://localhost:5173/admin.html`.

## Sljedeće faze

4. Logo i pozadina džemata (Supabase Storage), više admina po džematu, vlastiti SMTP za emailove,
   ažuriranje aplikacije na daljinu.
