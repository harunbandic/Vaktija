import React, { useEffect, useState } from 'react';
import { useConfig } from './config/useConfig.js';
import { useNow } from './hooks/useNow.js';
import { useViewport } from './hooks/useViewport.js';
import { useVaktija } from './data/useVaktija.js';
import { getStrings } from './lib/i18n.js';
import { hijriParts } from './lib/dates.js';
import { dailyContent } from './data/dailyContent.js';
import { activeNotices, activePrayerWindow, buildSchedule } from './lib/schedule.js';
import Header from './components/Header.jsx';
import ClockBlock from './components/ClockBlock.jsx';
import DateCards from './components/DateCards.jsx';
import PrayerTable from './components/PrayerTable.jsx';
import Countdown from './components/Countdown.jsx';
import Banner from './components/Banner.jsx';
import PrayerOverlay from './components/PrayerOverlay.jsx';
import SettingsPanel from './components/SettingsPanel.jsx';

const OPEN_KEYS = ['Enter', 'ContextMenu', 's', 'S'];

export default function App() {
  const { config, setConfig, resetConfig, cloud } = useConfig();
  const now = useNow();
  const vp = useViewport();
  const vaktija = useVaktija(config.locationId, now);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const t = getStrings(config.language);

  // Daljinski / tastatura: OK (Enter) otvara postavke
  useEffect(() => {
    if (settingsOpen) return undefined;
    const onKey = (e) => {
      if (OPEN_KEYS.includes(e.key)) {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen]);

  const hijri = hijriParts(now, Number(config.hijriAdjust) || 0);
  const isRamadan =
    config.ramadan.mode === 'on' || (config.ramadan.mode === 'auto' && hijri?.month === 9);

  const schedule = vaktija.today
    ? buildSchedule(now, vaktija.today, vaktija.tomorrow, config, isRamadan)
    : null;
  const prayerWindow = activePrayerWindow(now, schedule, config);
  const notices = activeNotices(config.notices);
  const daily = config.dailyVerse ? dailyContent(now) : null;

  // Tema: 'auto' = svijetla od izlaska sunca do akšama
  let theme = config.theme;
  if (theme === 'auto') {
    theme = schedule && now >= schedule.items[1].at && now < schedule.items[4].at ? 'light' : 'dark';
  }

  // Raspored i skaliranje: sve mjere u CSS-u su u "pikselima" dizajna 1920x1080 (ili 1080x1920)
  const rot = Number(config.rotate) || 0;
  const rotated = rot === 90 || rot === 270;
  const W = rotated ? vp.h : vp.w;
  const H = rotated ? vp.w : vp.h;
  const layout = config.orientation === 'auto' ? (H > W ? 'vertical' : 'horizontal') : config.orientation;
  const u = layout === 'horizontal' ? Math.min(W / 1920, H / 1080) : Math.min(W / 1080, H / 1920);

  const style = { '--u': `${u}px`, width: W, height: H };
  if (rot === 90) style.transform = `translateX(${vp.w}px) rotate(90deg)`;
  if (rot === 270) style.transform = `translateY(${vp.h}px) rotate(-90deg)`;

  return (
    <div
      className={`screen theme-${theme} layout-${layout}${prayerWindow ? ' is-dimmed' : ''}`}
      style={style}
      onDoubleClick={() => setSettingsOpen(true)}
    >
      <Header config={config} />
      <ClockBlock now={now} config={config} />
      <DateCards now={now} hijri={hijri} t={t} />
      <PrayerTable schedule={schedule} t={t} />
      <Countdown now={now} schedule={schedule} t={t} />
      <Banner
        now={now}
        welcome={config.welcome}
        notices={notices}
        daily={daily}
        content={config.content}
        rotateSeconds={config.rotateSeconds}
        t={t}
      />

      {prayerWindow && <PrayerOverlay now={now} win={prayerWindow} config={config} t={t} />}
      {settingsOpen && (
        <SettingsPanel
          config={config}
          now={now}
          cloud={cloud}
          onSave={(c) => {
            setConfig(c);
            setSettingsOpen(false);
          }}
          onReset={() => {
            resetConfig();
            setSettingsOpen(false);
          }}
          onSync={vaktija.sync}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
