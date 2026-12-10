import React from 'react';

// Ikona "utišaj mobitel" (putanje prema Lucide, ISC licenca)
export function SilenceIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5" />
      <path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

// Rezervni znak (polumjesec sa zvijezdom) kad logo nije postavljen ili se ne može učitati
export function Emblem({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M27.5 12.5a12 12 0 1 0 8 18.6 10 10 0 1 1-8-18.6Z" fill="currentColor" />
      <path
        d="m33.2 15.6 1 2.6 2.7.1-2.1 1.7.8 2.7-2.4-1.6-2.3 1.6.7-2.7-2.1-1.7 2.8-.1Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Brojevi fiksne širine – sat i odbrojavanje ne "plešu" dok se cifre mijenjaju.
export function Digits({ text, className }) {
  return (
    <span className={className}>
      {String(text)
        .split('')
        .map((ch, i) => (
          <span key={i} className={ch === ':' ? 'dg-sep' : 'dg'}>
            {ch}
          </span>
        ))}
    </span>
  );
}

// Arapski nazivi vakata (kao na takvimu IZ: zora = imsak)
export const ARABIC = {
  zora: 'الإمساك',
  izlazak: 'الشروق',
  podne: 'الظهر',
  ikindija: 'العصر',
  aksam: 'المغرب',
  jacija: 'العشاء',
  dzuma: 'الجمعة',
  teravija: 'التراويح',
};

// Logo iz foldera public/ (radi i kad se build učita iz lokalnog foldera, zbog base: './').
export const publicUrl = (file) => `${import.meta.env.BASE_URL}${String(file).replace(/^\/+/, '')}`;
