import React, { useState } from 'react';

/**
 * Real official bank/NBFC logos stored locally in /public/logos/
 * (fetched directly from each bank's official website / favicon CDN).
 *
 * Background & aspect-ratio tuned per official asset:
 * - White-on-transparent official logos (bajaj, suryoday, axis, psb) sit on
 *   their official dark/brand backgrounds so they stay crisp in both themes.
 * - Dark/full-color wordmarks sit on clean white rounded pills.
 * - Wide lockups get proportional width so brand names stay readable.
 * - Tiny/unavailable icons (SBI, Union Bank, Indian Bank, BOI, PNB Housing)
 *   use crisp vector fallbacks rather than blurry 16px favicons.
 */

const REAL_LOGOS = {
  // White-on-transparent official brand logos -> official dark/brand pill backgrounds
  axis: { src: '/logos/axis.svg', bg: '#97144D', pad: 4, wide: true, ratio: 2.35 },
  bajaj: { src: '/logos/bajaj.png', bg: '#005DAC', pad: 4, wide: true, ratio: 2.35 },
  suryoday: { src: '/logos/suryoday.png', bg: '#0C2B52', pad: 4, wide: true, ratio: 2.4 },
  psb: { src: '/logos/psb.svg', bg: '#115E34', pad: 4, wide: true, ratio: 2.35 },
  centralbank: { src: '/logos/centralbank.png', bg: '#176FC1', pad: 3, wide: true, ratio: 2.85 },

  // Color/dark official vector SVGs & PNG wordmarks -> clean white pill backgrounds
  bob: { src: '/logos/bob.svg', bg: '#FFFFFF', pad: 3 },
  bom: { src: '/logos/bom.svg', bg: '#FFFFFF', pad: 2, wide: true, ratio: 2.45 },
  pnb: { src: '/logos/pnb.png', bg: '#FFFFFF', pad: 2, wide: true, ratio: 2.55 },
  hdfc: { src: '/logos/hdfc.svg', bg: '#FFFFFF', pad: 2, wide: true, ratio: 2.35 },
  icici: { src: '/logos/icici.svg', bg: '#FFFFFF', pad: 3, wide: true, ratio: 2.35 },
  kotak: { src: '/logos/kotak.svg', bg: '#FFFFFF', pad: 3, wide: true, ratio: 2.25 },
  idbi: { src: '/logos/idbi.svg', bg: '#FFFFFF', pad: 3, wide: true, ratio: 2.2 },
  bandhan: { src: '/logos/bandhan.png', bg: '#FFFFFF', pad: 3, wide: true, ratio: 2.25 },
  sundaram: { src: '/logos/sundaram.png', bg: '#FFFFFF', pad: 3, wide: true, ratio: 2.55 },
  shriram: { src: '/logos/shriram.svg', bg: '#FFFFFF', pad: 3, wide: true, ratio: 2.25 },
  lichfl: { src: '/logos/lichfl.png', bg: '#FFFFFF', pad: 2, wide: true, ratio: 2.0 },

  // High-res official square emblems (48px–192px)
  equitas: { src: '/logos/equitas.png', bg: '#FFFFFF', pad: 2 },
  canara: { src: '/logos/canara.png', bg: '#FFFFFF', pad: 2 },
  ucobank: { src: '/logos/ucobank.png', bg: '#FFFFFF', pad: 2 },
  au: { src: '/logos/au.png', bg: '#FFFFFF', pad: 2 },
  indusind: { src: '/logos/indusind.png', bg: '#FFFFFF', pad: 2 },
  indiapost: { src: '/logos/indiapost.png', bg: '#FFFFFF', pad: 2 },
  mahindra: { src: '/logos/mahindra.png', bg: '#FFFFFF', pad: 2 },
  iob: { src: '/logos/iob.png', bg: '#FFFFFF', pad: 2 },
  idfc: { src: '/logos/idfc.png', bg: '#FFFFFF', pad: 2 },
  rbl: { src: '/logos/rbl.png', bg: '#FFFFFF', pad: 2 },
  ujjivan: { src: '/logos/ujjivan.webp', bg: '#FFFFFF', pad: 2 },
};

// Crisp vector fallback for institutions without high-res downloadable files (or on load error)
const FALLBACK_SVGS = {
  sbi: () => (
    <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#009CDE" />
      <circle cx="18" cy="18" r="11" fill="#FFFFFF" />
      <circle cx="18" cy="17" r="3.4" fill="#009CDE" />
      <rect x="16.4" y="19.5" width="3.2" height="9.8" fill="#009CDE" />
    </svg>
  ),
  union: () => (
    <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#003D82" />
      <path d="M0 0h18v36H10C4.5 36 0 31.5 0 26V0z" fill="#E31E24" opacity="0.92" />
      <path d="M12.5 11v8.2a5.5 5.5 0 0 0 11 0V11" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  ),
  indianbank: () => (
    <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#003C71" />
      <circle cx="18" cy="18" r="10" fill="none" stroke="#FDB913" strokeWidth="2" />
      <text x="18" y="22.3" textAnchor="middle" fill="#FFFFFF" fontFamily="Inter,sans-serif" fontWeight="800" fontSize="11.5">IB</text>
    </svg>
  ),
  boi: () => (
    <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#003B73" />
      <polygon points="18,6 20.6,14 29,14 22.2,18.8 24.8,26.8 18,22 11.2,26.8 13.8,18.8 7,14 15.4,14" fill="#F47920" />
      <circle cx="18" cy="17.2" r="2.6" fill="#003B73" />
    </svg>
  ),
  pnbhousing: () => (
    <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#8F1239" />
      <path d="M8 18.5L18 9.5l10 9" fill="none" stroke="#F7C600" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 18v8h12v-8" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  ),
};

export default function BankLogo({ id, name, size = 36, className = '' }) {
  const [failed, setFailed] = useState(false);
  const real = REAL_LOGOS[id];

  // For compact slots (<= 24px), widen white/dark wordmarks slightly so they remain visible
  const isCompactWide = Boolean(real?.wide && size < 28);
  const isWide = Boolean(real?.wide && size >= 28);
  const radius = Math.round(Math.min(size, 38) * 0.26);
  const pillWidth = isWide
    ? `${Math.round(size * (real.ratio || 2.15))}px`
    : isCompactWide
      ? `${Math.round(size * 1.95)}px`
      : `${size}px`;

  if (real && !failed) {
    return (
      <span
        className={`bank-logo bank-logo-real ${className}`}
        title={name}
        aria-hidden="true"
        style={{
          width: pillWidth,
          height: `${size}px`,
          borderRadius: `${radius}px`,
          background: real.bg,
          padding: `${size < 24 ? 2 : real.pad ?? 2}px`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          overflow: 'hidden',
          border: '1px solid rgba(17, 19, 24, 0.10)',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.10)',
        }}
      >
        <img
          src={`${import.meta.env.BASE_URL}${real.src.replace(/^\//, '')}`}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </span>
    );
  }

  const Fallback = FALLBACK_SVGS[id];
  return (
    <span
      className={`bank-logo ${className}`}
      title={name}
      aria-hidden="true"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
        overflow: 'hidden',
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.14)',
        background: 'var(--bg-surface-muted)',
        color: 'var(--ink-primary)',
        fontWeight: 700,
        fontSize: `${Math.round(size * 0.34)}px`,
      }}
    >
      {Fallback ? Fallback() : (name || '?').slice(0, 2).toUpperCase()}
    </span>
  );
}
