import React from 'react';

// Dvije kartice: gregorijanski (zeleno) i hidžretski datum (zlatno), s danom u sedmici okomito.
function DateCard({ kind, weekday, day, month, year }) {
  return (
    <div className={`date-card surface is-${kind}`}>
      <span className="date-tab" aria-hidden="true">
        {weekday.split('').map((ch, i) => (
          <span key={i}>{ch}</span>
        ))}
      </span>
      <span className="date-day">{day}.</span>
      <span className="date-my">
        <span className="date-month">{month}</span>
        <span className="date-year">{year}.</span>
      </span>
    </div>
  );
}

export default function DateCards({ now, hijri, t }) {
  const weekday = t.days[now.getDay()].slice(0, 3).toUpperCase();
  return (
    <section className="dates" aria-label={`${t.days[now.getDay()]}`}>
      <DateCard kind="greg" weekday={weekday} day={now.getDate()} month={t.months[now.getMonth()]} year={now.getFullYear()} />
      {hijri && (
        <DateCard kind="hijri" weekday={weekday} day={hijri.day} month={t.hijriMonths[hijri.month - 1]} year={hijri.year} />
      )}
    </section>
  );
}
