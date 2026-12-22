import React, { useMemo, useState } from 'react';
import { ArrowRight, Lock, Unlock } from 'lucide-react';
import { formatRate } from '../utils/finance';
import BankLogo from './BankLogo';

export default function SpecialOfferings({ t, institutions, tier, onOpenCalculator, onInspectInstitution }) {
  const [catFilter, setCatFilter] = useState('ALL');

  const offerings = useMemo(() => {
    const out = [];
    for (const inst of institutions) {
      if (catFilter !== 'ALL' && inst.category !== catFilter) continue;
      for (const sp of inst.specialOfferings || []) {
        const displayRate =
          tier === 'superSenior'
            ? sp.superSeniorRate ?? sp.seniorRate ?? sp.generalRate
            : tier === 'senior'
              ? sp.seniorRate ?? sp.generalRate
              : sp.generalRate ?? sp.seniorRate;
        out.push({ inst, sp, displayRate });
      }
    }
    return out.sort((a, b) => (b.displayRate ?? 0) - (a.displayRate ?? 0));
  }, [institutions, catFilter, tier]);

  return (
    <section aria-labelledby="special-heading">
      <div className="section-header">
        <div>
          <h2 id="special-heading" className="section-title">{t.special.title}</h2>
          <p className="section-sub">{t.special.sub}</p>
        </div>

        <div className="chip-group">
          {['ALL', 'PSU', 'Private', 'SFB', 'NBFC', 'Govt'].map((c) => (
            <button
              key={c}
              id={`special-cat-${c.toLowerCase()}`}
              type="button"
              className={`cat-pill ${catFilter === c ? 'active' : ''}`}
              onClick={() => setCatFilter(c)}
            >
              {c === 'ALL' ? t.special.allSchemes : t.categories[c]}
            </button>
          ))}
        </div>
      </div>

      <div className="special-grid">
        {offerings.map(({ inst, sp, displayRate }, idx) => (
          <article key={`${inst.id}-${sp.name}-${idx}`} className="special-card">
            <div>
              <div className="special-card-top">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '11px', minWidth: 0 }}>
                  <BankLogo id={inst.id} name={inst.name} size={34} />
                  <div style={{ minWidth: 0 }}>
                    <div className="special-bank">
                      {inst.shortName} · {t.categories[inst.category]}
                    </div>
                    <h3 className="special-name">{sp.name}</h3>
                  </div>
                </div>
                <div style={{ flexShrink: 0 }}>
                  <div className="special-rate-big">{formatRate(displayRate)}</div>
                  <div className="special-rate-caption">
                    {sp.generalRate === null
                      ? t.special.seniorOnly
                      : tier === 'superSenior' && sp.superSeniorRate
                        ? t.special.superSenior
                        : tier === 'senior'
                          ? t.special.senior
                          : t.special.general}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '12px', marginBottom: '12px' }}>
                <span className="badge badge-special">{sp.tenure}</span>
                <span className="badge badge-dicgc">
                  {sp.callable ? (
                    <>
                      <Unlock size={10} /> {t.special.callable}
                    </>
                  ) : (
                    <>
                      <Lock size={10} /> {t.special.nonCallable}
                    </>
                  )}
                </span>
                <span className="badge badge-dicgc">{t.table.minLabel} {sp.minAmount}</span>
              </div>

              <p className="special-highlight">{sp.highlights}</p>
            </div>

            <div className="special-meta">
              <button
                type="button"
                onClick={() => onInspectInstitution(inst)}
                style={{ color: 'var(--ink-secondary)', fontWeight: 500, fontSize: 'var(--text-xs)' }}
              >
                {t.special.viewLadder}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.74rem' }}
                onClick={() =>
                  onOpenCalculator({
                    rate: displayRate || 7,
                    label: `${inst.shortName} — ${sp.name}`,
                    months: sp.tenure.includes('5 Year')
                      ? 60
                      : sp.tenure.includes('3')
                        ? 36
                        : sp.tenure.includes('555')
                          ? 18
                          : 15,
                  })
                }
              >
                <span>{t.special.calculate}</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
