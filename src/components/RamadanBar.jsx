import React from 'react';
import { formatCountdown } from '../lib/dates.js';
import { fmtHM } from '../lib/schedule.js';
import { Digits } from './icons.jsx';

export default function RamadanBar({ now, schedule, t }) {
  const [zora, , , , aksam, jacija] = schedule.items;
  const fasting = now >= zora.at && now < aksam.at;
  // Tokom posta odbrojava do iftara; poslije akšama do sutrašnjeg sehura; prije zore do današnjeg.
  const target = fasting ? aksam.at : now >= aksam.at ? schedule.tomorrowZora?.at : zora.at;
  const label = fasting ? t.iftar : t.sehur;

  return (
    <section className="ramadan surface">
      <span className="ramadan-title">{t.ramadan}</span>
      <span className="ramadan-item">
        {t.sehur} <b>{fmtHM(zora.minutes)}</b>
      </span>
      <span className="ramadan-item">
        {t.iftar} <b>{fmtHM(aksam.minutes)}</b>
      </span>
      {jacija.teravijaMinutes != null && (
        <span className="ramadan-item">
          {t.teravija} <b>{fmtHM(jacija.teravijaMinutes)}</b>
        </span>
      )}
      {target && (
        <span className="ramadan-count">
          {label} {t.until} <Digits className="ramadan-count-value" text={formatCountdown(target - now)} />
        </span>
      )}
    </section>
  );
}
