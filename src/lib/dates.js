export const pad = (n) => String(n).padStart(2, '0');

export function isoDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatGregorian(d, t) {
  return `${t.days[d.getDay()]}, ${d.getDate()}. ${t.months[d.getMonth()]} ${d.getFullYear()}.`;
}

// Hidžretski datum preko ugrađenog Intl kalendara (Umm al-Qura).
// adjust = ručna korekcija u danima, jer se takvim IZ ponekad razlikuje za dan.
export function hijriParts(date, adjust = 0) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + adjust, 12);
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    }).formatToParts(d);
    const get = (type) => parseInt(parts.find((p) => p.type === type)?.value, 10);
    const res = { day: get('day'), month: get('month'), year: get('year') };
    return Number.isFinite(res.day) && Number.isFinite(res.month) ? res : null;
  } catch {
    return null;
  }
}

export function formatHijri(h, t) {
  if (!h) return '';
  return `${h.day}. ${t.hijriMonths[h.month - 1]} ${h.year}. ${t.hijriSuffix}`;
}

export function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}
