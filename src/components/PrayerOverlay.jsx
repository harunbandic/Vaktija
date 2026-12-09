import React from 'react';
import { pad } from '../lib/dates.js';
import { Digits, Emblem, SilenceIcon, publicUrl } from './icons.jsx';

// Zatamnjen ekran dok traje namaz – manje svjetla i bez pokreta koji ometaju.
export default function PrayerOverlay({ now, win, config, t }) {
  return (
    <div className="overlay">
      {config.logo ? (
        <img className="overlay-logo" src={publicUrl(config.logo)} alt="" />
      ) : (
        <Emblem className="overlay-logo" />
      )}
      <div className="overlay-name">{t.prayers[win.key]}</div>
      <div className="overlay-title">{t.prayerInProgress}</div>
      <Digits className="overlay-clock" text={`${pad(now.getHours())}:${pad(now.getMinutes())}`} />
      <div className="overlay-note">
        <SilenceIcon className="overlay-icon" />
        {t.silencePhones}
      </div>
    </div>
  );
}
