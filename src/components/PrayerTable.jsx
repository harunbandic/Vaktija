import React from 'react';
import { fmtHM } from '../lib/schedule.js';
import { ARABIC } from './icons.jsx';

// Tabela "Vrijeme namaza": naziv | vrijeme | arapski naziv; trenutni vakat je istaknut.
export default function PrayerTable({ schedule, t }) {
  return (
    <section className="table surface">
      <div className="table-head">{t.prayerTimes}</div>
      {!schedule ? (
        <div className="no-data">{t.noData}</div>
      ) : (
        <div className="table-rows">
          {schedule.items.map((it, i) => {
            let key = it.key;
            let name = t.prayers[it.key];
            let time = fmtHM(it.minutes);
            let sub = null;

            if (it.dzuma) {
              key = 'dzuma';
              name = t.prayers.dzuma;
              time = fmtHM(it.dzumaMinutes);
              sub = `${t.prayers.podne} ${fmtHM(it.minutes)}`;
            } else if (it.teravija) {
              // ramazan: umjesto jacije piše teravija, a vrijeme jacije ide ispod
              key = 'teravija';
              name = t.prayers.teravija;
              time = fmtHM(it.teravijaMinutes);
              sub = `${t.prayers.jacija} ${fmtHM(it.minutes)}`;
            } else if (it.sabahMinutes != null) {
              sub = `${t.sabahInMosque} ${fmtHM(it.sabahMinutes)}`;
            } else if (it.teravijaMinutes != null) {
              sub = `${t.teravija} ${fmtHM(it.teravijaMinutes)}`;
            }

            return (
              <div key={it.key} className={`row${i === schedule.currentIndex ? ' is-current' : ''}`}>
                <div className="row-name">
                  <span className="row-label">{name}</span>
                  {sub && <span className="row-sub">{sub}</span>}
                </div>
                <div className="row-time">{time}</div>
                <div className="row-ar" lang="ar" dir="rtl">
                  {ARABIC[key]}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
