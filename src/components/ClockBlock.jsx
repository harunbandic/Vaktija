import React from 'react';
import { pad } from '../lib/dates.js';
import { Digits } from './icons.jsx';

export default function ClockBlock({ now, config }) {
  const text = config.showSeconds
    ? `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    : `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return (
    <section className="clock-block">
      <Digits className="clock-card surface" text={text} />
    </section>
  );
}
