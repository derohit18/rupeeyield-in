import React, { useEffect, useMemo, useState } from 'react';
import { X, ExternalLink, Calculator, ShieldCheck, Hash } from 'lucide-react';
import { formatRate, formatRelativeTime } from '../utils/finance';
import BankLogo from './BankLogo';

function formatAxisDays(days) {
  if (days >= 365) {
    const yrs = days / 365;
    return yrs % 1 === 0 ? `${yrs}Y` : `${yrs.toFixed(1)}Y`;
  }
  if (days >= 45) return `${Math.round(days / 30.4)}m`;
  return `${Math.round(days)}d`;
}

function getNiceRateTicks(minRaw, maxRaw) {
  const rawSpan = Math.max(0.5, maxRaw - minRaw);
  const step = rawSpan <= 2.2 ? 0.5 : rawSpan <= 5.5 ? 1 : 2;
  const minR = Math.max(0, Math.floor((minRaw - 0.15) / step) * step);
  const maxR = Math.ceil((maxRaw + 0.15) / step) * step;
  const ticks = [];
  for (let v = minR; v <= maxR + 0.001; v += step) {
    ticks.push(Number(v.toFixed(2)));
  }
  return { minR, maxR, ticks };
}

function MiniYieldCurve({ t, slabs, tier }) {
  const [activeIdx, setActiveIdx] = useState(null);

  const pts = useMemo(
    () =>
      (slabs || [])
        .filter((s) => s.maxDays > 0)
        .map((s) => ({
          days: Math.min(3650, (s.minDays + s.maxDays) / 2),
          rate:
            tier === 'superSenior'
              ? s.superSeniorRate ?? s.seniorRate ?? s.generalRate
              : tier === 'senior'
                ? s.seniorRate ?? s.generalRate
                : s.generalRate,
          label: s.tenureLabel,
          isSpecial: Boolean(s.isSpecial),
        }))
        .filter((p) => typeof p.rate === 'number')
        .sort((a, b) => a.days - b.days),
    [slabs, tier]
  );

  if (pts.length < 2) return null;

  const W = 520;
  const H = 176;
  const PAD_L = 44;
  const PAD_R = 18;
  const PAD_T = 16;
  const PAD_B = 30;
  const PLOT_INSET_X = 10;

  const rates = pts.map((p) => p.rate);
  const peakRate = Math.max(...rates);
  const peakIdx = rates.indexOf(peakRate);
  const { minR, maxR, ticks } = getNiceRateTicks(Math.min(...rates), peakRate);

  const plotW = W - PAD_L - PAD_R - PLOT_INSET_X * 2;
  const xFor = (i) => PAD_L + PLOT_INSET_X + (i / (pts.length - 1)) * plotW;
  const yFor = (r) => H - PAD_B - ((r - minR) / Math.max(0.5, maxR - minR)) * (H - PAD_T - PAD_B);

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.rate).toFixed(1)}`).join(' ');
  const baseLineY = H - PAD_B;
  const areaPath = `${linePath} L ${xFor(pts.length - 1).toFixed(1)} ${baseLineY} L ${xFor(0).toFixed(1)} ${baseLineY} Z`;

  // Pick up to 5 evenly spaced non-overlapping X-axis tick indices
  const xTickCount = Math.min(5, pts.length);
  const xTickIndices = [];
  for (let k = 0; k < xTickCount; k++) {
    const idx = Math.round((k / (xTickCount - 1)) * (pts.length - 1));
    if (!xTickIndices.includes(idx)) xTickIndices.push(idx);
  }

  const shownIdx = activeIdx !== null && pts[activeIdx] ? activeIdx : null;
  const activePt = shownIdx !== null ? pts[shownIdx] : null;
  const tipPct = shownIdx !== null ? (xFor(shownIdx) / W) * 100 : 50;

  return (
    <div className="chart-card" onMouseLeave={() => setActiveIdx(null)}>
      <div className="chart-card-head">
        <span>{t.drawer.yieldCurve}</span>
        <span className="chart-peak-pill">
          {t.drawer.peak} {formatRate(peakRate)}
        </span>
      </div>

      <div className="chart-svg-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', height: 'auto', display: 'block' }}
          role="img"
          aria-label={t.drawer.yieldCurve}
        >
          <defs>
            <linearGradient id="ry-drawer-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Clean round Y-axis ticks & dashed horizontal gridlines */}
          {ticks.map((val) => {
            const y = yFor(val);
            return (
              <g key={val}>
                <line
                  x1={PAD_L}
                  x2={W - PAD_R}
                  y1={y}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 4"
                />
                <text
                  x={PAD_L - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--ink-tertiary)"
                  fontFamily="var(--font-mono)"
                >
                  {val % 1 === 0 ? `${val}%` : `${val.toFixed(1)}%`}
                </text>
              </g>
            );
          })}

          {/* Baseline axis */}
          <line x1={PAD_L} x2={W - PAD_R} y1={baseLineY} y2={baseLineY} stroke="var(--border-default)" strokeWidth="1" />

          {/* Area & Line */}
          <path d={areaPath} fill="url(#ry-drawer-area)" />
          <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

          {/* Active hover crosshair */}
          {shownIdx !== null && (
            <line
              x1={xFor(shownIdx)}
              x2={xFor(shownIdx)}
              y1={PAD_T}
              y2={baseLineY}
              stroke="var(--accent)"
              strokeOpacity="0.45"
              strokeDasharray="3 3"
            />
          )}

          {/* X-axis horizon ticks */}
          {xTickIndices.map((idx) => (
            <text
              key={idx}
              x={xFor(idx)}
              y={H - 10}
              textAnchor={idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle'}
              fontSize="10"
              fill="var(--ink-secondary)"
              fontFamily="var(--font-mono)"
            >
              {formatAxisDays(pts[idx].days)}
            </text>
          ))}

          {/* Interactive data dots */}
          {pts.map((p, i) => {
            const isPeak = i === peakIdx;
            const isActive = i === shownIdx;
            const strokeColor = isPeak || p.isSpecial ? 'var(--special)' : 'var(--accent)';
            return (
              <g key={i}>
                <circle
                  cx={xFor(i)}
                  cy={yFor(p.rate)}
                  r={isActive ? 5.6 : isPeak ? 4.4 : 3.2}
                  fill={isActive || isPeak ? strokeColor : 'var(--bg-surface)'}
                  stroke={strokeColor}
                  strokeWidth="2"
                />
                {/* Generous invisible hit area for mouse & mobile touch */}
                <circle
                  cx={xFor(i)}
                  cy={yFor(p.rate)}
                  r="11"
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setActiveIdx(i)}
                  onClick={() => setActiveIdx(i)}
                  onFocus={() => setActiveIdx(i)}
                >
                  <title>{`${p.label}: ${formatRate(p.rate)}`}</title>
                </circle>
              </g>
            );
          })}
        </svg>

        {activePt && (
          <div
            className="chart-tooltip"
            style={{
              left: `clamp(16px, ${tipPct}%, calc(100% - 16px))`,
              transform: tipPct > 72 ? 'translateX(-100%)' : tipPct < 28 ? 'translateX(0)' : 'translateX(-50%)',
            }}
          >
            <div className="chart-tooltip-title">{activePt.label}</div>
            <div className="chart-tooltip-row">
              <span className="chart-tooltip-val">{formatRate(activePt.rate)}</span>
              {activePt.isSpecial && <span className="badge badge-special">{t.table.specialFlag}</span>}
            </div>
          </div>
        )}
      </div>

      <div className="chart-hint">
        {t.compare?.hoverHint || 'Hover or tap points to inspect exact slab rates'}
      </div>
    </div>
  );
}

export default function DetailDrawer({ t, institution, tier, onClose, onOpenCalculator }) {
  useEffect(() => {
    if (!institution) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [institution, onClose]);

  if (!institution) return null;
  const meta = institution.scrapeMeta || {};
  const peakSlab = (institution.fdSlabs || []).reduce((best, s) => {
    const r = tier === 'senior' ? s.seniorRate ?? s.generalRate : s.generalRate;
    const br = best ? (tier === 'senior' ? best.seniorRate ?? best.generalRate : best.generalRate) : -1;
    return (r ?? -1) > (br ?? -1) ? s : best;
  }, null);

  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="drawer-bank-name">
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
              <span
                className={`badge ${
                  meta.status === 'live'
                    ? 'badge-live'
                    : meta.status === 'live-secondary'
                      ? 'badge-alt'
                      : meta.status === 'blocked'
                        ? 'badge-blocked'
                        : 'badge-snapshot'
                }`}
              >
                {meta.status === 'live'
                  ? t.drawer.liveScrape
                  : meta.status === 'live-secondary'
                    ? `${t.table.liveAlt} · ${meta.sourceLabel || 'ALT'}`
                    : meta.status === 'blocked'
                      ? t.drawer.blockedSnapshot
                      : t.drawer.snapshot}
              </span>
              <span className="badge badge-dicgc">{institution.safetyLabel}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '2px' }}>
              <BankLogo id={institution.id} name={institution.name} size={44} />
              <div>
                <h2 id="drawer-bank-name" style={{ fontSize: '1.45rem' }}>{institution.name}</h2>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)', marginTop: '3px' }}>
                  {institution.creditRating} · {t.drawer.minDeposit} {institution.minFdAmount}
                  {institution.effectiveDate ? ` · ${t.drawer.effective} ${institution.effectiveDate}` : ''}
                </p>
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close drawer">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              onClose();
              onOpenCalculator({
                rate:
                  (tier === 'senior'
                    ? peakSlab?.seniorRate ?? peakSlab?.generalRate
                    : peakSlab?.generalRate) || 7,
                label: `${institution.shortName} — ${peakSlab?.tenureLabel || 'Peak FD'}`,
                months: Math.max(6, Math.round(((peakSlab?.maxDays || 365) + (peakSlab?.minDays || 365)) / 2 / 30.4375)),
              });
            }}
          >
            <Calculator size={14} />
            <span>{t.drawer.calcMaturity}</span>
          </button>
          <a href={institution.officialUrl} target="_blank" rel="noreferrer" className="btn-secondary">
            <ExternalLink size={14} />
            <span>{t.drawer.officialSite}</span>
          </a>
        </div>

        <MiniYieldCurve t={t} slabs={institution.fdSlabs} tier={tier} />

        <div>
          <h3 className="drawer-section-title">
            {t.drawer.fullLadder} ({institution.fdSlabs?.length || 0} {t.drawer.slabs})
          </h3>
          <div className="table-scroll">
            <table className="ladder-table">
              <thead>
                <tr>
                  <th>{t.drawer.tenure}</th>
                  <th className="num">{t.drawer.general}</th>
                  <th className="num">{t.drawer.senior}</th>
                  <th className="num">{t.drawer.superSr}</th>
                </tr>
              </thead>
              <tbody>
                {(institution.fdSlabs || []).map((s, idx) => (
                  <tr key={idx}>
                    <td>
                      <span style={{ fontWeight: s.isSpecial ? 600 : 400 }}>{s.tenureLabel}</span>
                      {s.isSpecial && (
                        <span className="badge badge-special" style={{ marginLeft: '6px' }}>{t.table.specialFlag}</span>
                      )}
                      {s.nonCallableRate && (
                        <div style={{ fontSize: '0.68rem', color: 'var(--ink-tertiary)', fontFamily: 'var(--font-mono)' }}>
                          {t.drawer.nonCallable}: {formatRate(s.nonCallableRate)}
                        </div>
                      )}
                    </td>
                    <td className="num mono-num">{formatRate(s.generalRate)}</td>
                    <td className="num mono-num" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                      {formatRate(s.seniorRate)}
                    </td>
                    <td className="num mono-num" style={{ color: 'var(--ink-secondary)' }}>
                      {s.superSeniorRate ? formatRate(s.superSeniorRate) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h3 className="drawer-section-title">{t.drawer.rdSavingsRules}</h3>
          <div className="info-kv">
            <div className="kv-item">
              <div className="kv-label">{t.drawer.rdTitle}</div>
              <div className="kv-value">{institution.rdNote}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">{t.drawer.savingsTitle}</div>
              <div className="kv-value">
                {institution.savingsRate
                  ? `${formatRate(institution.savingsRate.baseRate)} – ${formatRate(institution.savingsRate.maxRate)} p.a.`
                  : t.drawer.noSavings}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-label">{t.drawer.srBonusTitle}</div>
              <div className="kv-value">{institution.seniorBonus}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">{t.drawer.penaltyTitle}</div>
              <div className="kv-value">{institution.prematurePenalty}</div>
            </div>
          </div>
        </div>

        {(institution.specialOfferings || []).length > 0 && (
          <div>
            <h3 className="drawer-section-title">{t.drawer.specialSchemesTitle}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {institution.specialOfferings.map((sp, i) => (
                <div key={i} className="kv-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: 'var(--text-sm)' }}>{sp.name}</strong>
                    <span className="mono-num" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                      {formatRate(sp.generalRate ?? sp.seniorRate)}
                    </span>
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-secondary)', marginTop: '4px' }}>
                    {sp.tenure} · {t.table.minLabel} {sp.minAmount} · {sp.highlights}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', fontSize: 'var(--text-xs)', color: 'var(--ink-secondary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '6px' }}>
            <ShieldCheck size={14} color="var(--accent)" />
            <span>{t.drawer.verifyTitle}</span>
          </div>
          <div>
            {t.drawer.method}: <span className="mono-num">{meta.method || '—'}</span> · HTTP <span className="mono-num">{meta.sourceHttpStatus ?? '—'}</span> · {t.drawer.checked} {formatRelativeTime(meta.lastAttemptedAt, t.brandSub === 'বাংলা')}
          </div>
          {meta.sha256 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '3px' }}>
              <Hash size={11} /> HTML SHA-256: <span className="mono-num">{meta.sha256}</span>
            </div>
          )}
          <div style={{ marginTop: '4px', color: 'var(--ink-tertiary)' }}>{meta.note}</div>
        </div>
      </aside>
    </div>
  );
}
