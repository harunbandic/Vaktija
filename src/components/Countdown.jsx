import React from 'react';
import { formatCountdown } from '../lib/dates.js';
import { ARABIC, Digits } from './icons.jsx';

// Odbrojavanje do sljedećeg vakta: "AKŠAM-NAMAZ | المغرب" + 00:00:57
export default function Countdown({ now, schedule, t }) {
  const next = schedule?.next;
  if (!next) return <section className="countdown surface is-empty" />;
  return (
    <section className="countdown surface">
      <div className="countdown-label">
        <span>{t.countdownName(next.key, t.prayers[next.key])}</span>
        <span className="countdown-sep">|</span>
        <span className="countdown-ar" lang="ar" dir="rtl">
          {ARABIC[next.key]}
        </span>
      </div>
      <Digits className="countdown-value" text={formatCountdown(next.at - now)} />
    </section>
  );
}
