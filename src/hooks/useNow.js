import { useEffect, useState } from 'react';

// Pomak vremena za testiranje: dodajte ?t=2026-12-11T12:31 u URL
// da vidite kako ekran izgleda u bilo koje vrijeme (npr. džuma, zatamnjenje).
function readOffset() {
  try {
    const t = new URLSearchParams(window.location.search).get('t');
    if (!t) return 0;
    const target = new Date(t).getTime();
    return Number.isNaN(target) ? 0 : target - Date.now();
  } catch {
    return 0;
  }
}

const OFFSET = readOffset();
export const isTimeSimulated = OFFSET !== 0;

export function useNow() {
  const [now, setNow] = useState(() => new Date(Date.now() + OFFSET));

  useEffect(() => {
    let timer;
    const tick = () => {
      const d = new Date(Date.now() + OFFSET);
      setNow(d);
      // poravnaj se na početak sljedeće sekunde
      timer = setTimeout(tick, 1000 - (d.getMilliseconds() % 1000) + 5);
    };
    timer = setTimeout(tick, 1000 - (Date.now() % 1000));
    return () => clearTimeout(timer);
  }, []);

  return now;
}
