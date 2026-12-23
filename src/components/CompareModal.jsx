import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getMatchedFdSlab, getRateForTier, formatRate } from '../utils/finance';
import BankLogo from './BankLogo';

const CURVE_COLORS = ['var(--tricolor-green)', 'var(--tricolor-navy)', 'var(--tricolor-saffron)', 'var(--warning)'];
const CURVE_COLORS_DARK = ['var(--tricolor-green)', 'var(--tricolor-navy)', 'var(--tricolor-saffron)', 'var(--warning)'];
const COMPARE_BUCKETS = [
  { id: 'short', fallbackLabel: '7–90d' },
  { id: '6m', fallbackLabel: '6m' },
  { id: '1y', fallbackLabel: '1Y' },
  { id: 'special', fallbackLabel: '400–555d' },
  { id: '2y', fallbackLabel: '2Y' },
  { id: '3y', fallbackLabel: '3Y' },
  { id: '5y', fallbackLabel: '5Y' },
  { id: '10y', fallbackLabel: '5–10Y' },
];

function getNiceRateTicks(minRaw, maxRaw) {
  const rawSpan = Math.max(1, maxRaw - minRaw);
  const step = rawSpan <= 3 ? 0.5 : 1;
  const minR = Math.max(0, Math.floor((minRaw - 0.35) / step) * step);
  const maxR = Math.ceil((maxRaw + 0.35) / step) * step;
  const ticks = [];
  for (let v = minR; v <= maxR + 0.001; v += step) {
    ticks.push(Number(v.toFixed(2)));
  }
  return { minR, maxR, ticks };
}

export default function CompareModal({ t, open, institutions, tier, theme, onClose }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const [focusInst, setFocusInst] = useState(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !institutions.length) return null;

  const palette = theme === 'dark' ? CURVE_COLORS_DARK : CURVE_COLORS;
  const getBucketLabel = (b) => t.compare?.buckets?.[b.id] || b.fallbackLabel;

  const matrix = COMPARE_BUCKETS.map((b) => {
    const entries = institutions.map((inst) => {
      const slab = getMatchedFdSlab(inst, b.id, tier);
      return {
        val: getRateForTier(slab, tier),
        slabLabel: slab?.tenureLabel || '',
        isSpecial: Boolean(slab?.isSpecial),
      };
    });
    const vals = entries.map((e) => e.val);
    const numeric = vals.filter((v) => typeof v === 'number');
    const maxVal = numeric.length ? Math.max(...numeric) : null;
    return { bucket: { ...b, label: getBucketLabel(b) }, entries, vals, maxVal };
  });

  const allRates = matrix.flatMap((m) => m.vals).filter((v) => typeof v === 'number');
  const { minR, maxR, ticks } = allRates.length
    ? getNiceRateTicks(Math.min(...allRates), Math.max(...allRates))
    : { minR: 3, maxR: 9, ticks: [3, 4, 5, 6, 7, 8, 9] };

  const W = 780;
  const H = 276;
  const PAD_L = 56;
  const PAD_R = 24;
  const PAD_T = 22;
  const PAD_B = 38;
  // Inner horizontal cushion so the leftmost dot NEVER touches Y-axis labels
  const PLOT_INSET_X = 28;
  const plotW = W - PAD_L - PAD_R - PLOT_INSET_X * 2;
  const baseLineY = H - PAD_B;

  const xFor = (idx) => PAD_L + PLOT_INSET_X + (idx / (COMPARE_BUCKETS.length - 1)) * plotW;
  const yFor = (r) => baseLineY - ((r - minR) / Math.max(0.5, maxR - minR)) * (baseLineY - PAD_T);
  const colStep = plotW / (COMPARE_BUCKETS.length - 1);

  const activeCol = hoverIdx !== null && matrix[hoverIdx] ? matrix[hoverIdx] : null;
  const tipPct = hoverIdx !== null ? (xFor(hoverIdx) / W) * 100 : 50;

  return (
    <div className="overlay center" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="compare-heading">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header" style={{ marginBottom: '18px' }}>
          <div>
            <h2 id="compare-heading" style={{ fontSize: '1.5rem' }}>{t.compare.title}</h2>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-secondary)', marginTop: '4px' }}>
              {t.compare.subPrefix} {institutions.length} {t.compare.subSuffix}{' '}
              <strong>{t.hero.tiers[tier]}</strong>
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close comparison">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
          {institutions.map((inst, idx) => {
            const color = palette[idx % palette.length];
            const isDim = focusInst !== null && focusInst !== inst.id;
            return (
              <button
                key={inst.id}
                type="button"
                className={`chart-legend-btn ${focusInst === inst.id ? 'active' : ''}`}
                style={{ opacity: isDim ? 0.45 : 1 }}
                onMouseEnter={() => setFocusInst(inst.id)}
                onMouseLeave={() => setFocusInst(null)}
                onClick={() => setFocusInst((cur) => (cur === inst.id ? null : inst.id))}
              >
                <span style={{ width: '12px', height: '4px', borderRadius: '999px', background: color, flexShrink: 0 }} />
                <BankLogo id={inst.id} name={inst.name} size={20} />
                <span>{inst.shortName}</span>
              </button>
            );
          })}
        </div>

        <div className="chart-card" style={{ marginBottom: '22px' }} onMouseLeave={() => setHoverIdx(null)}>
          <div className="chart-svg-wrap">
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={t.compare.title}>
              {/* Clean round Y-axis gridlines & ticks */}
              {ticks.map((r) => {
                const y = yFor(r);
                return (
                  <g key={r}>
                    <line x1={PAD_L} x2={W - PAD_R} y1={y} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 4" />
                    <text
                      x={PAD_L - 10}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="var(--ink-tertiary)"
                      fontFamily="var(--font-mono)"
                    >
                      {r % 1 === 0 ? `${r}%` : `${r.toFixed(1)}%`}
                    </text>
                  </g>
                );
              })}

              {/* Baseline */}
              <line x1={PAD_L} x2={W - PAD_R} y1={baseLineY} y2={baseLineY} stroke="var(--border-default)" strokeWidth="1" />

              {/* Hovered horizon band */}
              {hoverIdx !== null && (
                <g>
                  <rect
                    x={Math.max(PAD_L, xFor(hoverIdx) - colStep / 2)}
                    y={PAD_T}
                    width={Math.min(colStep, W - PAD_R - Math.max(PAD_L, xFor(hoverIdx) - colStep / 2))}
                    height={baseLineY - PAD_T}
                    fill="var(--accent)"
                    fillOpacity="0.06"
                    rx="4"
                  />
                  <line
                    x1={xFor(hoverIdx)}
                    x2={xFor(hoverIdx)}
                    y1={PAD_T}
                    y2={baseLineY}
                    stroke="var(--accent)"
                    strokeOpacity="0.45"
                    strokeDasharray="3 3"
                  />
                </g>
              )}

              {/* X-axis horizon labels */}
              {matrix.map((m, i) => (
                <text
                  key={m.bucket.id}
                  x={xFor(i)}
                  y={H - 12}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={hoverIdx === i ? '700' : '500'}
                  fill={hoverIdx === i ? 'var(--ink-primary)' : 'var(--ink-secondary)'}
                  fontFamily="var(--font-mono)"
                >
                  {m.bucket.label}
                </text>
              ))}

              {/* Curves */}
              {institutions.map((inst, sIdx) => {
                const color = palette[sIdx % palette.length];
                const isDim = focusInst !== null && focusInst !== inst.id;
                const pts = matrix
                  .map((m, i) =>
                    typeof m.vals[sIdx] === 'number'
                      ? { x: xFor(i), y: yFor(m.vals[sIdx]), val: m.vals[sIdx], label: m.bucket.label, idx: i }
                      : null
                  )
                  .filter(Boolean);
                if (!pts.length) return null;
                const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                return (
                  <g key={inst.id} style={{ opacity: isDim ? 0.2 : 1, transition: 'opacity 160ms ease' }}>
                    <path d={d} fill="none" stroke={color} strokeWidth={focusInst === inst.id ? '3.2' : '2.5'} strokeLinecap="round" strokeLinejoin="round" />
                    {pts.map((p, pi) => {
                      const isHot = hoverIdx === p.idx;
                      return (
                        <circle
                          key={pi}
                          cx={p.x}
                          cy={p.y}
                          r={isHot ? '5.4' : '4'}
                          fill={isHot ? color : 'var(--bg-surface)'}
                          stroke={color}
                          strokeWidth="2.2"
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* Invisible interactive column hit zones */}
              {matrix.map((m, i) => {
                const left = i === 0 ? PAD_L : xFor(i) - colStep / 2;
                const right = i === matrix.length - 1 ? W - PAD_R : xFor(i) + colStep / 2;
                return (
                  <rect
                    key={m.bucket.id}
                    x={left}
                    y={PAD_T}
                    width={Math.max(12, right - left)}
                    height={baseLineY - PAD_T + 26}
                    fill="transparent"
                    style={{ cursor: 'crosshair' }}
                    onMouseEnter={() => setHoverIdx(i)}
                    onClick={() => setHoverIdx(i)}
                  />
                );
              })}
            </svg>

            {activeCol && (
              <div
                className="chart-tooltip chart-tooltip-wide"
                style={{
                  left: `clamp(16px, ${tipPct}%, calc(100% - 16px))`,
                  transform: tipPct > 72 ? 'translateX(-100%)' : tipPct < 28 ? 'translateX(0)' : 'translateX(-50%)',
                }}
              >
                <div className="chart-tooltip-title">{activeCol.bucket.label}</div>
                {institutions.map((inst, sIdx) => {
                  const entry = activeCol.entries[sIdx];
                  const isWin = entry.val !== null && entry.val === activeCol.maxVal;
                  return (
                    <div key={inst.id} className="chart-tooltip-row" style={{ gap: '10px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '999px', background: palette[sIdx % palette.length], flexShrink: 0 }} />
                        <strong>{inst.shortName}</strong>
                      </span>
                      <span className="mono-num" style={{ fontWeight: isWin ? 700 : 500, color: isWin ? 'var(--accent)' : 'var(--ink-primary)' }}>
                        {formatRate(entry.val)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="chart-hint">
            {t.compare?.hoverHint || 'Hover or tap any horizon to compare exact slab rates'}
          </div>
        </div>

        <div className="table-scroll">
          <table className="ladder-table">
            <thead>
              <tr>
                <th>{t.compare.tenure}</th>
                {institutions.map((inst, idx) => (
                  <th key={inst.id} className="num">
                    <span style={{ color: palette[idx % palette.length] }}>●</span> {inst.shortName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.bucket.id}>
                  <td style={{ fontWeight: 500 }}>{row.bucket.label}</td>
                  {row.entries.map((entry, i) => {
                    const v = entry.val;
                    const isWin = v !== null && v === row.maxVal;
                    return (
                      <td
                        key={institutions[i].id}
                        className="num mono-num"
                        title={entry.slabLabel}
                        style={{
                          fontWeight: isWin ? 700 : 400,
                          color: isWin ? 'var(--accent)' : 'var(--ink-secondary)',
                        }}
                      >
                        {formatRate(v)}
                        {isWin ? ' ★' : ''}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td style={{ fontWeight: 500 }}>{t.compare.safetyTier}</td>
                {institutions.map((inst) => (
                  <td key={inst.id} className="num" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-secondary)' }}>
                    {inst.safetyLabel}
                  </td>
                ))}
              </tr>
              <tr>
                <td style={{ fontWeight: 500 }}>{t.compare.savingsPeak}</td>
                {institutions.map((inst) => (
                  <td key={inst.id} className="num mono-num" style={{ fontSize: 'var(--text-xs)' }}>
                    {inst.savingsRate ? formatRate(inst.savingsRate.maxRate) : '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
