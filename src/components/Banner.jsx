import React from 'react';

// Duži tekst se prikazuje manjim slovima da stane u traku
const LONG_TEXT = 120;
const VERY_LONG_TEXT = 200;

// Zelena traka na dnu: pozdravna poruka, obavještenja, ajet i hadis dana, pa vlastite poruke.
// Indeks se računa iz sata, pa svi ekrani istog džemata prikazuju isto u isto vrijeme.
export default function Banner({ now, welcome, notices, daily, content, rotateSeconds, t }) {
  const items = [
    ...(welcome && welcome.trim() ? [{ id: 'welcome', kind: 'welcome', text: welcome.trim() }] : []),
    ...notices.map((n) => ({ ...n, kind: 'notice', label: t.notice })),
    ...(daily ? [{ ...daily.ayah, kind: 'content', label: t.ayahOfDay }, { ...daily.hadith, kind: 'content', label: t.hadithOfDay }] : []),
    ...(content || []).filter((c) => c.text).map((c) => ({ ...c, kind: 'content', label: t.message })),
  ];
  if (items.length === 0) return <section className="banner is-empty" />;

  const period = Math.max(3, Number(rotateSeconds) || 12);
  const secs = now.getTime() / 1000;
  const idx = Math.floor(secs / period) % items.length;
  const frac = (secs % period) / period;
  const sizeOf = (it) => {
    const len = it.kind === 'welcome' ? 0 : it.text.length;
    return len > VERY_LONG_TEXT ? ' is-very-long' : len > LONG_TEXT ? ' is-long' : '';
  };

  // Svi tekstovi su složeni jedan preko drugog u istoj ćeliji, a vidi se samo trenutni.
  // Traka je zato uvijek visoka koliko najduži tekst, pa se ne mijenja (i ne pomjera ostatak
  // ekrana) kad dođe duži ili kraći tekst; tekstovi se samo pretapaju.
  return (
    <section className="banner">
      <div className="banner-stack">
        {items.map((it, i) => (
          <div
            key={`${it.id || ''}-${i}`}
            className={`banner-body banner-${it.kind}${sizeOf(it)}${i === idx ? ' is-active' : ''}`}
            aria-hidden={i === idx ? undefined : 'true'}
          >
            {it.label && <div className="banner-label">{it.label}</div>}
            <p className="banner-text">{it.text}</p>
            {it.source && <p className="banner-source">{it.source}</p>}
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <div className="banner-segments">
          {items.map((it, i) => (
            <span key={`${it.id || ''}-${i}`} className={i === idx ? 'seg on' : 'seg'}>
              <span style={{ transform: `scaleX(${i < idx ? 1 : i === idx ? frac : 0})` }} />
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
