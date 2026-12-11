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
  const item = items[idx];
  const len = item.kind === 'welcome' ? 0 : item.text.length;
  const size = len > VERY_LONG_TEXT ? ' is-very-long' : len > LONG_TEXT ? ' is-long' : '';

  return (
    <section className={`banner banner-${item.kind}${size}`}>
      <div className="banner-body" key={`${item.id}-${idx}`}>
        {item.label && <div className="banner-label">{item.label}</div>}
        <p className="banner-text">{item.text}</p>
        {item.source && <p className="banner-source">{item.source}</p>}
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
