import React, { useMemo, useState } from 'react';
import { calculateFD, calculateRD, formatINR, formatRate } from '../utils/finance';

function formatCompactINR(val) {
  const n = Number(val) || 0;
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(n >= 100000000 ? 0 : 1)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(n >= 1000000 ? 0 : 1)}L`;
  if (n >= 1000) return `₹${Math.round(n / 1000)}K`;
  return `₹${Math.round(n)}`;
}

function getNiceMoneyTicks(maxVal) {
  const safeMax = Math.max(1000, maxVal * 1.08);
  const rawStep = safeMax / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * pow;
  const top = Math.ceil(safeMax / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + 0.1; v += step) ticks.push(v);
  return { maxY: top, ticks };
}

function HorizonGrowthChart({ t, mode, amount, monthly, rate, months, payout, taxSlab }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const series = useMemo(() => {
    const step = months <= 18 ? 1 : months <= 48 ? 2 : months <= 84 ? 3 : 6;
    const points = [];
    for (let m = 0; m <= months; m += step) {
      if (m === 0) {
        points.push({
          month: 0,
          invested: mode === 'rd' ? 0 : amount,
          grossValue: mode === 'rd' ? 0 : amount,
          netValue: mode === 'rd' ? 0 : amount,
        });
      } else {
        const calc =
          mode === 'rd'
            ? calculateRD({ monthlyDeposit: monthly, annualRate: rate, tenureMonths: m, taxSlab })
            : calculateFD({ principal: amount, annualRate: rate, tenureMonths: m, payout, taxSlab });
        points.push({
          month: m,
          invested: mode === 'rd' ? calc.totalDeposited : calc.principal,
          grossValue: calc.maturityAmount,
          netValue: calc.netMaturity,
        });
      }
    }
    if (points[points.length - 1]?.month !== months) {
      const calc =
        mode === 'rd'
          ? calculateRD({ monthlyDeposit: monthly, annualRate: rate, tenureMonths: months, taxSlab })
          : calculateFD({ principal: amount, annualRate: rate, tenureMonths: months, payout, taxSlab });
      points.push({
        month: months,
        invested: mode === 'rd' ? calc.totalDeposited : calc.principal,
        grossValue: calc.maturityAmount,
        netValue: calc.netMaturity,
      });
    }
    return points;
  }, [mode, amount, monthly, rate, months, payout, taxSlab]);

  if (series.length < 2) return null;

  const W = 780;
  const H = 252;
  const PAD_L = 62;
  const PAD_R = 24;
  const PAD_T = 20;
  const PAD_B = 36;
  const PLOT_INSET_X = 16;
  const baseLineY = H - PAD_B;
  const plotW = W - PAD_L - PAD_R - PLOT_INSET_X * 2;

  const peakVal = Math.max(...series.map((p) => (taxSlab > 0 ? p.grossValue : p.netValue)));
  const { maxY, ticks } = getNiceMoneyTicks(peakVal);

  const xFor = (m) => PAD_L + PLOT_INSET_X + (m / Math.max(1, months)) * plotW;
  const yFor = (val) => baseLineY - (val / Math.max(1, maxY)) * (baseLineY - PAD_T);

  const invPath = series.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.month).toFixed(1)} ${yFor(p.invested).toFixed(1)}`).join(' ');
  const netPath = series.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.month).toFixed(1)} ${yFor(p.netValue).toFixed(1)}`).join(' ');
  const grossPath = series.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.month).toFixed(1)} ${yFor(p.grossValue).toFixed(1)}`).join(' ');
  const netArea = `${netPath} L ${xFor(series[series.length - 1].month).toFixed(1)} ${baseLineY} L ${xFor(0).toFixed(1)} ${baseLineY} Z`;

  const formatHorizonTick = (m) => {
    if (m === 0) return '0';
    if (m % 12 === 0) return `${m / 12} ${t.calc.horizonYearLabel}`;
    return `${m} ${t.calc.horizonMonthLabel}`;
  };

  const xTickCount = Math.min(6, series.length);
  const xTickIndices = [];
  for (let k = 0; k < xTickCount; k++) {
    const idx = Math.round((k / (xTickCount - 1)) * (series.length - 1));
    if (!xTickIndices.includes(idx)) xTickIndices.push(idx);
  }

  const activePt = hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null;
  const tipPct = activePt ? (xFor(activePt.month) / W) * 100 : 50;

  return (
    <div className="panel calc-chart-panel" onMouseLeave={() => setHoverIdx(null)}>
      <div className="chart-card-head" style={{ marginBottom: '12px' }}>
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-base)', fontWeight: 700, color: 'var(--ink-primary)', letterSpacing: 0 }}>
            {t.calc.horizonTitle}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)', marginTop: '2px', fontFamily: 'var(--font-sans)' }}>
            {t.calc.horizonSub}
          </div>
        </div>
        <div className="calc-chart-legend">
          <span className="calc-chart-legend-item">
            <span className="calc-chart-dot" style={{ background: 'var(--accent)' }} />
            {t.calc.horizonNetValue}
          </span>
          {taxSlab > 0 && (
            <span className="calc-chart-legend-item">
              <span className="calc-chart-dot" style={{ background: 'var(--special)' }} />
              {t.calc.horizonGrossValue}
            </span>
          )}
          <span className="calc-chart-legend-item">
            <span className="calc-chart-dot" style={{ background: 'var(--ink-tertiary)' }} />
            {t.calc.horizonInvested}
          </span>
        </div>
      </div>

      <div className="chart-card" style={{ padding: '12px 12px 8px' }}>
        <div className="chart-svg-wrap">
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={t.calc.horizonTitle}>
            <defs>
              <linearGradient id="ry-horizon-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {ticks.map((val) => {
              const y = yFor(val);
              return (
                <g key={val}>
                  <line x1={PAD_L} x2={W - PAD_R} y1={y} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 4" />
                  <text x={PAD_L - 10} y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--ink-tertiary)" fontFamily="var(--font-mono)">
                    {formatCompactINR(val)}
                  </text>
                </g>
              );
            })}

            <line x1={PAD_L} x2={W - PAD_R} y1={baseLineY} y2={baseLineY} stroke="var(--border-default)" strokeWidth="1" />

            <path d={netArea} fill="url(#ry-horizon-area)" />
            <path d={invPath} fill="none" stroke="var(--ink-tertiary)" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" />
            {taxSlab > 0 && (
              <path d={grossPath} fill="none" stroke="var(--special)" strokeWidth="2" strokeOpacity="0.85" strokeLinecap="round" strokeLinejoin="round" />
            )}
            <path d={netPath} fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

            {xTickIndices.map((idx) => (
              <text
                key={idx}
                x={xFor(series[idx].month)}
                y={H - 12}
                textAnchor={idx === 0 ? 'start' : idx === series.length - 1 ? 'end' : 'middle'}
                fontSize="10.5"
                fill="var(--ink-secondary)"
                fontFamily="var(--font-mono)"
              >
                {formatHorizonTick(series[idx].month)}
              </text>
            ))}

            {activePt && (
              <g>
                <line x1={xFor(activePt.month)} x2={xFor(activePt.month)} y1={PAD_T} y2={baseLineY} stroke="var(--accent)" strokeOpacity="0.45" strokeDasharray="3 3" />
                <circle cx={xFor(activePt.month)} cy={yFor(activePt.netValue)} r="4.8" fill="var(--accent)" stroke="var(--bg-surface)" strokeWidth="2" />
                <circle cx={xFor(activePt.month)} cy={yFor(activePt.invested)} r="3.6" fill="var(--ink-tertiary)" stroke="var(--bg-surface)" strokeWidth="1.5" />
                {taxSlab > 0 && (
                  <circle cx={xFor(activePt.month)} cy={yFor(activePt.grossValue)} r="3.8" fill="var(--special)" stroke="var(--bg-surface)" strokeWidth="1.5" />
                )}
              </g>
            )}

            {series.map((p, i) => {
              const prevX = i === 0 ? PAD_L : (xFor(series[i - 1].month) + xFor(p.month)) / 2;
              const nextX = i === series.length - 1 ? W - PAD_R : (xFor(p.month) + xFor(series[i + 1].month)) / 2;
              return (
                <rect
                  key={p.month}
                  x={prevX}
                  y={PAD_T}
                  width={Math.max(8, nextX - prevX)}
                  height={baseLineY - PAD_T + 20}
                  fill="transparent"
                  style={{ cursor: 'crosshair' }}
                  onMouseEnter={() => setHoverIdx(i)}
                  onClick={() => setHoverIdx(i)}
                />
              );
            })}
          </svg>

          {activePt && (
            <div
              className="chart-tooltip chart-tooltip-wide"
              style={{
                left: `clamp(16px, ${tipPct}%, calc(100% - 16px))`,
                transform: tipPct > 72 ? 'translateX(-100%)' : tipPct < 28 ? 'translateX(0)' : 'translateX(-50%)',
              }}
            >
              <div className="chart-tooltip-title">
                {activePt.month} {t.calc.months} ({(activePt.month / 12).toFixed(1)} {t.calc.years})
              </div>
              <div className="chart-tooltip-row">
                <span>{t.calc.horizonInvested}</span>
                <span className="mono-num">{formatINR(activePt.invested)}</span>
              </div>
              <div className="chart-tooltip-row">
                <span>{t.calc.horizonNetValue}</span>
                <span className="chart-tooltip-val">{formatINR(activePt.netValue)}</span>
              </div>
              <div className="chart-tooltip-row">
                <span>{t.calc.horizonGain}</span>
                <span className="mono-num" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                  +{formatINR(Math.max(0, activePt.netValue - activePt.invested))}
                </span>
              </div>
            </div>
          )}
        </div>
        <div className="chart-hint">{t.calc.horizonHoverHint}</div>
      </div>
    </div>
  );
}

export default function CalculatorView({ t, preset }) {
  const [mode, setMode] = useState('fd');
  const [amount, setAmount] = useState(500000);
  const [monthly, setMonthly] = useState(10000);
  const [rate, setRate] = useState(preset?.rate ?? 7.5);
  const [months, setMonths] = useState(preset?.months ?? 36);
  const [payout, setPayout] = useState('cumulative');
  const [taxSlab, setTaxSlab] = useState(20);

  const [lastPresetKey, setLastPresetKey] = useState('');
  const presetKey = preset ? `${preset.label}-${preset.rate}-${preset.months}` : '';
  if (preset && presetKey !== lastPresetKey) {
    setLastPresetKey(presetKey);
    if (preset.rate) setRate(preset.rate);
    if (preset.months) setMonths(preset.months);
  }

  const res = useMemo(() => {
    if (mode === 'rd') {
      return calculateRD({
        monthlyDeposit: monthly,
        annualRate: rate,
        tenureMonths: months,
        taxSlab,
      });
    }
    return calculateFD({
      principal: amount,
      annualRate: rate,
      tenureMonths: months,
      payout,
      taxSlab,
    });
  }, [mode, amount, monthly, rate, months, payout, taxSlab]);

  const baseInvested = mode === 'rd' ? res.totalDeposited : res.principal;
  const totalPool = Math.max(1, res.maturityAmount);
  const pPct = (baseInvested / totalPool) * 100;
  const netIntPct = (res.netInterest / totalPool) * 100;
  const taxPct = (res.taxAmount / totalPool) * 100;

  return (
    <section aria-labelledby="calc-heading">
      <div className="section-header">
        <div>
          <h2 id="calc-heading" className="section-title">{t.calc.title}</h2>
          <p className="section-sub">
            {t.calc.sub}
            {preset?.label ? ` ${t.calc.preloaded} ${preset.label}.` : ''}
          </p>
        </div>

        <div className="segmented" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="tablist" aria-label={t.calc.title}>
          <button
            id="calc-mode-fd"
            type="button"
            className={`segmented-btn ${mode === 'fd' ? 'active' : ''}`}
            onClick={() => setMode('fd')}
          >
            {t.calc.modeFd}
          </button>
          <button
            id="calc-mode-rd"
            type="button"
            className={`segmented-btn ${mode === 'rd' ? 'active' : ''}`}
            onClick={() => setMode('rd')}
          >
            {t.calc.modeRd}
          </button>
        </div>
      </div>

      <div className="calc-layout">
        <div className="panel">
          {mode === 'fd' ? (
            <div className="field-group">
              <div className="field-header">
                <label htmlFor="calc-principal" className="field-label">{t.calc.principal}</label>
                <span className="field-val">{formatINR(amount)}</span>
              </div>
              <input
                id="calc-principal"
                type="range"
                className="range-input"
                min={10000}
                max={5000000}
                step={10000}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
          ) : (
            <div className="field-group">
              <div className="field-header">
                <label htmlFor="calc-monthly" className="field-label">{t.calc.monthly}</label>
                <span className="field-val">{formatINR(monthly)}</span>
              </div>
              <input
                id="calc-monthly"
                type="range"
                className="range-input"
                min={1000}
                max={200000}
                step={1000}
                value={monthly}
                onChange={(e) => setMonthly(Number(e.target.value))}
              />
            </div>
          )}

          <div className="field-group">
            <div className="field-header">
              <label htmlFor="calc-rate" className="field-label">{t.calc.annualRate}</label>
              <span className="field-val">{formatRate(rate)}</span>
            </div>
            <input
              id="calc-rate"
              type="range"
              className="range-input"
              min={2.5}
              max={10}
              step={0.05}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
            />
          </div>

          <div className="field-group">
            <div className="field-header">
              <label htmlFor="calc-tenure" className="field-label">{t.calc.tenure}</label>
              <span className="field-val">
                {months} {t.calc.months} ({(months / 12).toFixed(1)} {t.calc.years})
              </span>
            </div>
            <input
              id="calc-tenure"
              type="range"
              className="range-input"
              min={6}
              max={120}
              step={1}
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
            />
          </div>

          {mode === 'fd' && (
            <div className="field-group">
              <label htmlFor="calc-payout" className="field-label">{t.calc.payout}</label>
              <select
                id="calc-payout"
                className="full-select"
                value={payout}
                onChange={(e) => setPayout(e.target.value)}
              >
                <option value="cumulative">{t.calc.payoutCumulative}</option>
                <option value="monthly">{t.calc.payoutMonthly}</option>
                <option value="quarterly">{t.calc.payoutQuarterly}</option>
                <option value="yearly">{t.calc.payoutYearly}</option>
              </select>
            </div>
          )}

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label">{t.calc.taxSlab}</label>
            <div className="chip-group">
              {[0, 5, 10, 15, 20, 30].map((slab) => (
                <button
                  key={slab}
                  id={`tax-slab-${slab}`}
                  type="button"
                  className={`tenure-pill ${taxSlab === slab ? 'active' : ''}`}
                  onClick={() => setTaxSlab(slab)}
                >
                  {slab === 0 ? t.calc.exempt : `${slab}%`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="result-hero">
            <span className="tier-label">
              {taxSlab > 0 ? t.calc.netMaturity : t.calc.grossMaturity}
            </span>
            <div className="result-big">{formatINR(res.netMaturity)}</div>
            {mode === 'fd' && payout !== 'cumulative' && (
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-secondary)', marginTop: '8px' }}>
                {t.calc.estPayout}:{' '}
                <strong className="mono-num" style={{ color: 'var(--ink-primary)' }}>
                  {formatINR(res.periodicPayout)}
                </strong>
              </p>
            )}
          </div>

          <div className="stacked-bar" aria-hidden="true">
            <div className="stacked-seg-principal" style={{ width: `${pPct}%` }} />
            <div className="stacked-seg-interest" style={{ width: `${netIntPct}%` }} />
            {taxSlab > 0 && <div className="stacked-seg-tax" style={{ width: `${taxPct}%` }} />}
          </div>

          <div className="result-rows">
            <div className="result-row">
              <span className="lbl">
                <span className="swatch" style={{ background: 'var(--ink-primary)' }} />
                {mode === 'rd' ? t.calc.totalDeposited : t.calc.principalInvested}
              </span>
              <span className="mono-num" style={{ fontWeight: 600 }}>{formatINR(baseInvested)}</span>
            </div>
            <div className="result-row">
              <span className="lbl">
                <span className="swatch" style={{ background: 'var(--accent)' }} />
                {t.calc.netInterest}
              </span>
              <span className="mono-num" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                +{formatINR(res.netInterest)}
              </span>
            </div>
            {taxSlab > 0 && (
              <div className="result-row">
                <span className="lbl">
                  <span className="swatch" style={{ background: 'var(--special)' }} />
                  {t.calc.estTax} ({taxSlab}%)
                </span>
                <span className="mono-num" style={{ fontWeight: 600, color: 'var(--special)' }}>
                  −{formatINR(res.taxAmount)}
                </span>
              </div>
            )}
            <div className="result-row" style={{ paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <span className="lbl">{t.calc.grossInterest}</span>
              <span className="mono-num">{formatINR(res.grossInterest)}</span>
            </div>
            {mode === 'fd' && (
              <div className="result-row">
                <span className="lbl">{t.calc.effectiveYield}</span>
                <span className="mono-num" style={{ fontWeight: 600 }}>
                  {formatRate(res.effectivePostTaxYield)}
                </span>
              </div>
            )}
          </div>

          <div className="calc-note">
            <strong>{t.calc.taxNoteTitle}</strong> {t.calc.taxNoteBody}
          </div>
        </div>
      </div>

      <HorizonGrowthChart
        t={t}
        mode={mode}
        amount={amount}
        monthly={monthly}
        rate={rate}
        months={months}
        payout={payout}
        taxSlab={taxSlab}
      />
    </section>
  );
}
