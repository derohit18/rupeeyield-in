import React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import {
  getMatchedFdSlab,
  getRateForTier,
  formatRate,
  formatRelativeTime,
} from '../utils/finance';
import BankLogo from './BankLogo';

const PEAK_GROUPS = [
  { id: 'PSU', dot: 'var(--cat-psu)' },
  { id: 'Private', dot: 'var(--cat-private)' },
  { id: 'SFB', dot: 'var(--cat-sfb)' },
  { id: 'NBFC', dot: 'var(--cat-nbfc)' },
  { id: 'Govt', dot: 'var(--cat-govt)' },
];

export default function HeroOverview({
  t,
  institutions,
  tier,
  onTierChange,
  tenureBucket,
  lastUpdatedAt,
  liveCount,
  isScraping,
  isStatic = false,
  onSelectCategory,
  onInspectInstitution,
}) {
  const tiers = [
    { id: 'general', label: t.hero.tiers.general },
    { id: 'senior', label: t.hero.tiers.senior },
    { id: 'superSenior', label: t.hero.tiers.superSenior },
  ];

  const peaks = PEAK_GROUPS.map((grp) => {
    const items = institutions.filter((i) => i.category === grp.id);
    let best = null;
    for (const inst of items) {
      const slab = getMatchedFdSlab(inst, tenureBucket, tier);
      const rate = getRateForTier(slab, tier);
      if (rate !== null && (!best || rate > best.rate)) {
        best = { inst, slab, rate };
      }
    }
    return { ...grp, label: t.categories[grp.id], best };
  });

  const highestOverall = Math.max(...peaks.map((p) => p.best?.rate ?? -1));

  return (
    <section aria-labelledby="hero-heading">
      <div className="hero">
        <div>
          <p className="hero-eyebrow">{t.hero.eyebrow}</p>
          <h1 id="hero-heading" className="hero-title">
            {t.hero.titleStart}
            <span className="accent-word">{t.hero.titleAccent}</span>
          </h1>
          <p className="hero-desc">{t.hero.desc}</p>

          {/* Passive Auto-Refresh Status */}
          <div className="hero-refresh-row">
            <span className={`auto-refresh-pill ${isScraping ? 'is-syncing' : ''}`} role="status" aria-live="polite">
              {isScraping ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              <span>
                {isStatic
                  ? t.brandSub === 'বাংলা'
                    ? 'প্রতিদিন অটো-আপডেট (GitHub Actions)'
                    : 'Auto-updated daily (GitHub Actions)'
                  : isScraping
                    ? t.hero.autoSyncing
                    : t.hero.autoSynced}
              </span>
            </span>
            <span
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-tertiary)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {t.hero.refreshHint} {formatRelativeTime(lastUpdatedAt, t.brandSub === 'বাংলা')}
            </span>
          </div>
        </div>

        <div className="hero-controls">
          <span className="tier-label">{t.hero.tierLabel}</span>
          <div className="segmented" role="tablist" aria-label={t.hero.tierLabel}>
            {tiers.map((item) => (
              <button
                key={item.id}
                id={`tier-${item.id}`}
                type="button"
                role="tab"
                aria-selected={tier === item.id}
                className={`segmented-btn ${tier === item.id ? 'active' : ''}`}
                onClick={() => onTierChange(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="hero-meta-row">
            <span>{liveCount} {t.hero.liveFeeds}</span>
            <span>·</span>
            <span>
              {isStatic
                ? t.brandSub === 'বাংলা'
                  ? 'প্রতি ২৪ ঘণ্টায় অটো-আপডেট'
                  : 'Daily automated refresh'
                : t.hero.manualMode}
            </span>
          </div>
        </div>
      </div>

      <div className="peak-strip" aria-label="Top yield by institution type">
        {peaks.map((p) => {
          const isLeader = p.best && p.best.rate === highestOverall && highestOverall > 0;
          return (
            <button
              key={p.id}
              id={`peak-card-${p.id.toLowerCase()}`}
              type="button"
              className={`peak-card ${isLeader ? 'is-leader' : ''}`}
              onClick={() => {
                if (p.best?.inst) onInspectInstitution(p.best.inst);
                else onSelectCategory(p.id);
              }}
            >
              <div className="peak-cat">
                <span>{p.label}</span>
                {isLeader ? (
                  <span>{t.hero.bestTag}</span>
                ) : (
                  <span className="cat-dot" style={{ background: p.dot }} />
                )}
              </div>
              <div className="peak-rate">
                {p.best ? formatRate(p.best.rate) : '—'}
              </div>
              <div className="peak-footer">
                <span className="peak-bank" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  {p.best?.inst && <BankLogo id={p.best.inst.id} name={p.best.inst.name} size={20} />}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {p.best ? p.best.inst.shortName : t.hero.noSlab}
                  </span>
                </span>
                <span className="peak-tenure">
                  {p.best ? p.best.slab.tenureLabel : t.hero.tryOther}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
