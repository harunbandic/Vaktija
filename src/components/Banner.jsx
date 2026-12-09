import React from 'react';

// Zelena traka na dnu: pozdravna poruka, pa obavještenja i hadisi/ajeti naizmjence.
// Indeks se računa iz sata, pa svi ekrani istog džemata prikazuju isto u isto vrijeme.
export default function Banner({ now, welcome, notices, content, rotateSeconds, t }) {
  const items = [
    ...(welcome && welcome.trim() ? [{ id: 'welcome', kind: 'welcome', text: welcome.trim() }] : []),
    ...notices.map((n) => ({ ...n, kind: 'notice' })),
    ...(content || []).filter((c) => c.text).map((c) => ({ ...c, kind: 'content' })),
  ];
  if (items.length === 0) return <section className="banner is-empty" />;

  const period = Math.max(3, Number(rotateSeconds) || 12);
  const secs = now.getTime() / 1000;
  const idx = Math.floor(secs / period) % items.length;
  const frac = (secs % period) / period;
  const item = items[idx];

  return (
    <section className={`banner banner-${item.kind}`}>
      <div className="banner-body" key={`${item.id}-${idx}`}>
        {item.kind !== 'welcome' && <div className="banner-label">{item.kind === 'notice' ? t.notice : t.message}</div>}
        <p className="banner-text">{item.text}</p>
        {item.source && <p className="banner-source">{item.source}</p>}
      </div>
      {items.length > 1 && (
        <div className="banner-segments">
          {items.map((it, i) => (
            <span key={it.id || i} className={i === idx ? 'seg on' : 'seg'}>
              <span style={{ transform: `scaleX(${i < idx ? 1 : i === idx ? frac : 0})` }} />
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
