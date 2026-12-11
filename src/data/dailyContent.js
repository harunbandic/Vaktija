// Ajet i hadis dana: svaki dan po jedan iz ove zbirke. Izbor zavisi samo od datuma,
// pa svi ekrani prikazuju isto, a radi i bez interneta.
// Ajeti su kratki da stanu u traku, prema prijevodu Besima Korkuta. Kod dova je
// ponekad uzet samo tekst dove iz ajeta (bez uvoda "i oni koji govore", "reci" i sl.).
//
// Ajeti su ovdje složeni po temama radi preglednosti, a na ekranu se teme
// izmjenjuju, pa je svaki dan druga tema (vidi mixGroups ispod).

const AYAH_GROUPS = [
  // O namazu, džamiji i spominjanju Allaha
  [
  { text: 'Sjećajte se vi Mene, i Ja ću se vas sjetiti, i zahvaljujte Mi, i na blagodatima Mojim nemojte neblagodarni biti!', source: 'Kur’an, El-Bekare, 152' },
  { text: 'I obavljaj molitvu da bih ti uvijek na umu bio.', source: 'Kur’an, Ta-Ha, 14' },
  { text: 'One koji vjeruju i čija se srca, kad se Allah pomene, smiruju – a srca se doista, kad se Allah pomene, smiruju!', source: 'Kur’an, Er-Ra’d, 28' },
  { text: 'O vjernici, često Allaha spominjite i hvalite Ga ujutro i navečer!', source: 'Kur’an, El-Ahzab, 41–42' },
  { text: 'Ono što žele – vjernici će postići, oni koji molitvu svoju ponizno obavljaju.', source: 'Kur’an, El-Mu’minun, 1–2' },
  { text: 'Neka je uzvišen Allah, Gospodar istinski! Nema boga osim Njega, Gospodara svemira veličanstvenog!', source: 'Kur’an, El-Mu’minun, 116' },
  { text: 'Hvaljen neka je Allah, Gospodar svjetova!', source: 'Kur’an, El-Fatiha, 2' },
  { text: 'Sve što je na nebesima i na Zemlji hvali Allaha, i On je Silni i Mudri.', source: 'Kur’an, El-Hadid, 1' },
  { text: 'Džinne i ljude sam stvorio samo zato da Mi se klanjaju.', source: 'Kur’an, Ez-Zarijat, 56' },
  { text: 'O vjernici, kada se u petak na molitvu pozove, pohitajte da Allaha spomenete i ostavite kupoprodaju!', source: 'Kur’an, El-Džumu’a, 9' },
  ],
  // O nadi, olakšanju i strpljenju
  [
  { text: 'Ta, zaista, s mukom je i last, zaista, s mukom je i last!', source: 'Kur’an, El-Inširah, 5–6' },
  { text: 'Zato, kad završiš, nastavi s trudom, i samo se Gospodaru svome obrati!', source: 'Kur’an, El-Inširah, 7–8' },
  { text: 'O vjernici, tražite sebi pomoći u strpljivosti i obavljanju molitve! Allah je doista na strani strpljivih.', source: 'Kur’an, El-Bekare, 153' },
  { text: 'Kada ih kakva nevolja pogodi, oni samo kažu: ‚Mi smo Allahovi i mi ćemo se Njemu vratiti!‘', source: 'Kur’an, El-Bekare, 156' },
  { text: 'I strpljiv budi! Allah doista neće uskratiti nagradu onima koji dobra djela čine.', source: 'Kur’an, Hud, 115' },
  { text: 'Onome koji se u Allaha uzda, On mu je dosta. Allah je svemu već rok odredio.', source: 'Kur’an, Et-Talak, 3' },
  { text: 'Zato budi strpljiv, strpljenjem lijepim!', source: 'Kur’an, El-Me’aridž, 5' },
  { text: 'I ne gubite hrabrost i ne žalostite se – vi ćete pobijediti, ako ste pravi vjernici.', source: 'Kur’an, Ali Imran, 139' },
  ],
  // O lijepom ponašanju, dobroti i moralu
  [
  { text: 'Zar nagrada za dobro učinjeno djelo može biti nešto drugo do dobro?!', source: 'Kur’an, Er-Rahman, 60' },
  { text: 'Vjernici su samo braća, zato pomirite vaša dva brata i bojte se Allaha, da bi vam se milost ukazala.', source: 'Kur’an, El-Hudžurat, 10' },
  { text: 'A ko govori ljepše od onoga koji poziva Allahu, koji dobra djela čini i koji govori: ‚Ja sam doista musliman!‘', source: 'Kur’an, Fussilet, 33' },
  { text: 'Dobro i zlo nisu isto! Zlo lijepim uzvrati, pa će ti onaj s kojim si u neprijateljstvu odjednom postati kao prisni prijatelj.', source: 'Kur’an, Fussilet, 34' },
  { text: 'A ti si, zaista, najljepše ćudi!', source: 'Kur’an, El-Kalem, 4' },
  { text: 'A tebe smo samo kao milost svjetovima poslali.', source: 'Kur’an, El-Enbija, 107' },
  { text: 'Allah je, zaista, uz one koji se Njega boje i koji dobra djela čine.', source: 'Kur’an, En-Nahl, 128' },
  { text: 'Kada vas neko pozdravi, vi otpozdravite ljepšim pozdravom od njegova, ili ga uzvratite istim.', source: 'Kur’an, En-Nisa, 86' },
  { text: 'Onaj ko bude uradio koliko trun dobra – vidjet će ga, a onaj ko bude uradio koliko trun zla – vidjet će ga.', source: 'Kur’an, Ez-Zelzele, 7–8' },
  ],
  // Kur’anske dove (za porodicu, oprost i uputu)
  [
  { text: 'Gospodaru naš, podari nam u ženama našim i djeci našoj radost i učini da se čestiti na nas ugledaju!', source: 'Kur’an, El-Furkan, 74' },
  { text: 'Gospodaru naš, podaj nam dobro i na ovom i na onom svijetu, i sačuvaj nas patnje u ognju!', source: 'Kur’an, El-Bekare, 201' },
  { text: 'Gospodaru naš, ne dopusti srcima našim da skrenu, kada si nam već na Pravi put ukazao, i daruj nam Svoju milost!', source: 'Kur’an, Ali Imran, 8' },
  { text: 'Gospodaru moj, daj da ja i neki potomci moji obavljamo molitvu; Gospodaru naš, Ti usliši molbu našu!', source: 'Kur’an, Ibrahim, 40' },
  { text: 'Gospodaru naš, oprosti meni, i roditeljima mojim, i svim vjernicima – na Dan kad se bude polagao račun!', source: 'Kur’an, Ibrahim, 41' },
  { text: 'Gospodaru moj, smiluj se njima objema, kao što su me oni, kao malog, odgajali!', source: 'Kur’an, El-Isra, 24' },
  { text: 'Gospodaru moj, oprosti i smiluj se, Ti si najmilostiviji!', source: 'Kur’an, El-Mu’minun, 118' },
  { text: 'Gospodaru moj, Ti znanje moje proširi!', source: 'Kur’an, Ta-Ha, 114' },
  { text: 'Gospodaru moj, učini prostranim prsa moja i olakšaj zadatak moj!', source: 'Kur’an, Ta-Ha, 25–26' },
  { text: 'Nema boga osim Tebe, hvaljen neka si! Ja sam se, zaista, prema sebi ogriješio!', source: 'Kur’an, El-Enbija, 87' },
  { text: 'Gospodaru naš, sami smo sebi nepravdu učinili, i ako nam Ti ne oprostiš i ne smiluješ nam se, sigurno ćemo izgubljeni biti!', source: 'Kur’an, El-A’raf, 23' },
  { text: 'Reci: ‚On je Allah – Jedan! Allah je Utočište svakom! Nije rodio i rođen nije, i niko Mu ravan nije!‘', source: 'Kur’an, El-Ihlas, 1–4' },
  ],
];

// Miješa teme: svaka tema je ravnomjerno raspoređena kroz cijelu listu, a dva
// uzastopna dana nikad nisu ista tema.
function mixGroups(groups) {
  const next = groups.map(() => 0); // sljedeći neiskorišteni ajet u svakoj temi
  const pos = (g) => next[g] / groups[g].length; // koliko je tema "odmakla"
  const out = [];
  let last = -1;
  for (let n = groups.flat().length; n > 0; n--) {
    let pick = -1;
    groups.forEach((group, g) => {
      if (next[g] < group.length && g !== last && (pick < 0 || pos(g) < pos(pick))) pick = g;
    });
    if (pick < 0) pick = last; // ostala je samo jedna tema
    out.push(groups[pick][next[pick]++]);
    last = pick;
  }
  return out;
}

export const AYAHS = mixGroups(AYAH_GROUPS);

export const HADITHS = [
  { text: 'Djela se vrednuju prema namjerama.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Čistoća je pola vjerovanja.', source: 'Hadis, Muslim' },
  { text: 'Niko od vas neće biti pravi vjernik dok ne bude želio svome bratu ono što želi sebi.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Ko vjeruje u Allaha i Sudnji dan, neka govori dobro ili neka šuti.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Ko vjeruje u Allaha i Sudnji dan, neka počasti svoga komšiju.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Najbolji od vas je onaj ko nauči Kur’an i druge ga podučava.', source: 'Hadis, Buhari' },
  { text: 'Tvoj osmijeh u lice tvoga brata je sadaka.', source: 'Hadis, Tirmizi' },
  { text: 'Musliman je onaj od čijeg su jezika i ruku sigurni drugi muslimani.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Allahu su najdraža ona djela koja se stalno čine, makar bila i mala.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Olakšavajte, a ne otežavajte; radujte ljude, a ne odbijajte ih.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Jak nije onaj ko druge obara, nego je jak onaj ko se savlada kad se rasrdi.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Ko krene putem traženja znanja, Allah će mu olakšati put do Dženneta.', source: 'Hadis, Muslim' },
  { text: 'Lijepa riječ je sadaka.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Svako dobro djelo je sadaka.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Uklanjanje onoga što smeta s puta je sadaka.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Nećete ući u Džennet dok ne budete vjerovali, a nećete vjerovati dok se ne budete voljeli. Širite selam među sobom.', source: 'Hadis, Muslim' },
  { text: 'Allah ne gleda u vaša tijela i vaše likove, nego gleda u vaša srca i vaša djela.', source: 'Hadis, Muslim' },
  { text: 'Boj se Allaha gdje god bio, za lošim djelom učini dobro – izbrisat će ga, i lijepo se ophodi prema ljudima.', source: 'Hadis, Tirmizi' },
  { text: 'Vjernici su u međusobnoj ljubavi, samilosti i saosjećanju kao jedno tijelo.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Sadaka ne umanjuje imetak.', source: 'Hadis, Muslim' },
  { text: 'Ko ne zahvali ljudima, nije zahvalio ni Allahu.', source: 'Hadis, Ebu Davud i Tirmizi' },
  { text: 'Najbolji među vama su oni koji su najljepšeg ponašanja.', source: 'Hadis, Buhari' },
  { text: 'Allahu su najdraža mjesta na zemlji džamije.', source: 'Hadis, Muslim' },
  { text: 'Namaz u džematu vredniji je od namaza pojedinca dvadeset i sedam stepeni.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Ko nije milostiv prema ljudima, ni Allah neće biti milostiv prema njemu.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Iskoristi pet stvari prije pet: mladost prije starosti, zdravlje prije bolesti, bogatstvo prije siromaštva, slobodno vrijeme prije zauzetosti i život prije smrti.', source: 'Hadis, Hakim' },
  { text: 'Budi na ovom svijetu kao da si stranac ili putnik.', source: 'Hadis, Buhari' },
  { text: 'Dova je ibadet.', source: 'Hadis, Ebu Davud i Tirmizi' },
  { text: 'Najbolji dan u kojem je izašlo sunce je petak.', source: 'Hadis, Muslim' },
  { text: 'Ko posti ramazan vjerujući i nadajući se nagradi, bit će mu oprošteni prethodni grijesi.', source: 'Hadis, Buhari i Muslim' },
  { text: 'Ne srdi se!', source: 'Hadis, Buhari' },
  { text: 'Dvije su blagodati u kojima su mnogi ljudi zakinuti: zdravlje i slobodno vrijeme.', source: 'Hadis, Buhari' },
  { text: 'Zadovoljstvo Gospodara je u zadovoljstvu roditelja, a Njegova srdžba u srdžbi roditelja.', source: 'Hadis, Tirmizi' },
  { text: 'Ko uputi na dobro, ima nagradu kao onaj ko ga učini.', source: 'Hadis, Muslim' },
  { text: 'Allah je lijep i voli ljepotu.', source: 'Hadis, Muslim' },
  { text: 'Bogatstvo nije u mnoštvu imetka, nego je bogatstvo u zadovoljstvu duše.', source: 'Hadis, Buhari i Muslim' },
];

// Redni broj dana (po lokalnom datumu), isti na svim ekranima
const dayNumber = (date) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);

/** Ajet i hadis za dati dan. */
export function dailyContent(date) {
  const n = dayNumber(date);
  return {
    ayah: { id: `ayah-${n}`, ...AYAHS[n % AYAHS.length] },
    hadith: { id: `hadith-${n}`, ...HADITHS[n % HADITHS.length] },
  };
}
