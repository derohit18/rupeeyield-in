import React, { useMemo } from 'react';
import {
  Search,
  ShieldCheck,
  Check,
  ArrowUpDown,
  ExternalLink,
  Download,
} from 'lucide-react';
import {
  CATEGORIES,
  TENURE_BUCKETS,
  getMatchedFdSlab,
  getRateForTier,
  formatRate,
  downloadRatesCsv,
} from '../utils/finance';
import BankLogo from './BankLogo';

const CATEGORY_DOTS = {
  PSU: 'var(--cat-psu)',
  Private: 'var(--cat-private)',
  SFB: 'var(--cat-sfb)',
  NBFC: 'var(--cat-nbfc)',
  Govt: 'var(--cat-govt)',
};

function getMonogram(shortName) {
  const words = shortName.replace(/&/g, '').trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function RateTable({
  t,
  institutions,
  category,
  onCategoryChange,
  productMode,
  onProductModeChange,
  tenureBucket,
  onTenureBucketChange,
  tier,
  searchQuery,
  onSearchChange,
  dicgcOnly,
  onDicgcOnlyChange,
  sortBy,
  onSortChange,
  selectedCompareIds,
  onToggleCompare,
  onInspectInstitution,
}) {
  const categoryCounts = useMemo(() => {
    const map = { ALL: institutions.length };
    for (const c of CATEGORIES) {
      if (c.id !== 'ALL') map[c.id] = institutions.filter((i) => i.category === c.id).length;
    }
    return map;
  }, [institutions]);

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = institutions
      .filter((inst) => (category === 'ALL' ? true : inst.category === category))
      .filter((inst) => (dicgcOnly ? inst.dicgcInsured : true))
      .filter((inst) => {
        if (!q) return true;
        return (
          inst.name.toLowerCase().includes(q) ||
          inst.shortName.toLowerCase().includes(q) ||
          inst.category.toLowerCase().includes(q) ||
          (inst.specialOfferings || []).some((s) => s.name.toLowerCase().includes(q))
        );
      })
      .map((inst) => {
        const matchedSlab = getMatchedFdSlab(inst, tenureBucket, tier);
        const primaryRate =
          productMode === 'savings'
            ? inst.savingsRate?.maxRate ?? null
            : getRateForTier(matchedSlab, tier);
        const generalRate = matchedSlab?.generalRate ?? null;
        const seniorRate = matchedSlab?.seniorRate ?? null;
        return {
          inst,
          matchedSlab,
          primaryRate,
          generalRate,
          seniorRate,
        };
      });

    list.sort((a, b) => {
      if (sortBy === 'rate-desc') return (b.primaryRate ?? -1) - (a.primaryRate ?? -1);
      if (sortBy === 'rate-asc') return (a.primaryRate ?? 99) - (b.primaryRate ?? 99);
      if (sortBy === 'name') return a.inst.name.localeCompare(b.inst.name);
      if (sortBy === 'safety') {
        const score = (i) => (i.category === 'Govt' ? 3 : i.dicgcInsured ? 2 : 1);
        return score(b.inst) - score(a.inst) || (b.primaryRate ?? -1) - (a.primaryRate ?? -1);
      }
      return 0;
    });

    return list;
  }, [institutions, category, dicgcOnly, searchQuery, tenureBucket, tier, productMode, sortBy]);

  const maxYield = useMemo(() => Math.max(1, ...rows.map((r) => r.primaryRate ?? 0)), [rows]);
  const minYield = useMemo(() => {
    const vals = rows.map((r) => r.primaryRate).filter((v) => typeof v === 'number' && v > 0);
    return vals.length ? Math.min(...vals) : 0;
  }, [rows]);

  const calcBarPct = (val) => {
    if (typeof val !== 'number' || val <= 0) return 0;
    const floor = Math.max(0, minYield - 1.2);
    return Math.max(12, Math.min(100, ((val - floor) / Math.max(0.5, maxYield - floor)) * 100));
  };

  const getStatusLabel = (status) =>
    status === 'live'
      ? t.table.live
      : status === 'live-secondary'
        ? t.table.liveAlt
        : status === 'blocked'
          ? t.table.blocked
          : t.table.snapshot;

  const getStatusBadgeClass = (status) =>
    status === 'live'
      ? 'badge-live'
      : status === 'live-secondary'
        ? 'badge-alt'
        : status === 'blocked'
          ? 'badge-blocked'
          : 'badge-snapshot';

  return (
    <section aria-label={t.nav.rates}>
      <div className="filter-dock">
        <div className="filter-row">
          <div className="chip-group" role="group" aria-label={t.hero.tierLabel}>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                id={`cat-${c.id.toLowerCase()}`}
                type="button"
                className={`cat-pill ${category === c.id ? 'active' : ''}`}
                onClick={() => onCategoryChange(c.id)}
              >
                {c.id !== 'ALL' && (
                  <span
                    className="cat-dot"
                    style={{
                      background: category === c.id ? 'currentColor' : CATEGORY_DOTS[c.id],
                    }}
                  />
                )}
                <span>{t.categories[c.id]}</span>
                <span className="cat-count">{categoryCounts[c.id] || 0}</span>
              </button>
            ))}
          </div>

          <div className="product-tabs" role="tablist" aria-label="Deposit product type">
            {['fd', 'rd', 'savings'].map((p) => (
              <button
                key={p}
                id={`product-${p}`}
                type="button"
                role="tab"
                aria-selected={productMode === p}
                className={`product-tab ${productMode === p ? 'active' : ''}`}
                onClick={() => onProductModeChange(p)}
              >
                {t.products[p]}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-row">
          {productMode !== 'savings' ? (
            <div className="tenure-strip" role="group" aria-label="Tenure filter">
              {TENURE_BUCKETS.map((b) => (
                <button
                  key={b.id}
                  id={`tenure-${b.id}`}
                  type="button"
                  className={`tenure-pill ${tenureBucket === b.id ? 'active' : ''}`}
                  onClick={() => onTenureBucketChange(b.id)}
                >
                  {t.tenures[b.id]}
                </button>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)' }}>
              {t.table.savingsHint}
            </div>
          )}

          <div className="filter-controls-right">
            <div className="search-box">
              <Search size={14} />
              <input
                id="rate-search-input"
                type="search"
                className="search-input"
                placeholder={t.table.filterPlaceholder}
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                aria-label={t.table.filterPlaceholder}
              />
            </div>

            <button
              id="dicgc-filter-btn"
              type="button"
              className={`toggle-pill ${dicgcOnly ? 'active' : ''}`}
              onClick={() => onDicgcOnlyChange(!dicgcOnly)}
            >
              <ShieldCheck size={14} />
              <span>{t.table.dicgcOnly}</span>
            </button>

            <select
              id="rate-sort-select"
              className="select-pill"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              aria-label="Sort"
            >
              <option value="rate-desc">{t.table.sortRateDesc}</option>
              <option value="rate-asc">{t.table.sortRateAsc}</option>
              <option value="safety">{t.table.sortSafety}</option>
              <option value="name">{t.table.sortName}</option>
            </select>
          </div>
        </div>
      </div>

      <div className="table-shell">
        <div className="table-meta-bar">
          <span>
            {t.table.showingPrefix}{' '}
            <strong style={{ color: 'var(--ink-primary)' }}>{rows.length}</strong>{' '}
            {t.table.showingSuffix}
          </span>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '5px 11px', fontSize: '0.74rem' }}
            onClick={() => downloadRatesCsv(institutions)}
          >
            <Download size={13} />
            <span>{t.table.exportCsv}</span>
          </button>
        </div>

        {/* Desktop Table */}
        <div className="table-scroll rates-desktop-table">
          <table className="rate-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }} aria-label="Compare" />
                <th style={{ width: '36px' }}>#</th>
                <th
                  className="sortable"
                  onClick={() => onSortChange(sortBy === 'name' ? 'rate-desc' : 'name')}
                >
                  {t.table.colInstitution}{' '}
                  <ArrowUpDown size={11} style={{ verticalAlign: 'middle', opacity: 0.5 }} />
                </th>
                <th>{productMode === 'savings' ? t.table.colSavingsTerms : t.table.colTenure}</th>
                <th
                  className="num sortable"
                  onClick={() => onSortChange(sortBy === 'rate-desc' ? 'rate-asc' : 'rate-desc')}
                >
                  {productMode === 'savings'
                    ? t.table.colPeakRate
                    : tier === 'superSenior'
                      ? t.table.colSuperSrRate
                      : tier === 'senior'
                        ? t.table.colSrRate
                        : t.table.colGenRate}{' '}
                  <ArrowUpDown size={11} style={{ verticalAlign: 'middle', opacity: 0.5 }} />
                </th>
                {productMode !== 'savings' && <th className="num">{t.table.colAltTier}</th>}
                <th>{t.table.colSafety}</th>
                <th>{t.table.colSource}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '44px 16px', color: 'var(--ink-tertiary)' }}>
                    {t.table.empty}
                  </td>
                </tr>
              ) : (
                rows.map(({ inst, matchedSlab, primaryRate, generalRate, seniorRate }, idx) => {
                  const checked = selectedCompareIds.includes(inst.id);
                  const status = inst.scrapeMeta?.status || 'snapshot';
                  const isTop = idx === 0 && sortBy === 'rate-desc' && primaryRate !== null;
                  const altRate = tier === 'general' ? seniorRate : generalRate;

                  return (
                    <tr
                      key={inst.id}
                      id={`row-${inst.id}`}
                      className={checked ? 'is-selected' : ''}
                      onClick={() => onInspectInstitution(inst)}
                    >
                      <td onClick={(e) => e.stopPropagation()}>
                        <button
                          id={`compare-toggle-${inst.id}`}
                          type="button"
                          className={`check-btn ${checked ? 'checked' : ''}`}
                          onClick={() => onToggleCompare(inst.id)}
                          aria-label={`Select ${inst.name}`}
                          aria-pressed={checked}
                        >
                          {checked && <Check size={12} strokeWidth={3} />}
                        </button>
                      </td>
                      <td className="rank-num">{idx + 1}</td>
                      <td>
                        <div className="bank-cell">
                          <BankLogo id={inst.id} name={inst.name} size={36} />
                          <div className="bank-name-stack">
                            <span className="bank-name">{inst.name}</span>
                            <span className="bank-sub">
                              {t.categories[inst.category]}
                              {inst.minFdAmount ? ` · ${t.table.minLabel} ${inst.minFdAmount}` : ''}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        {productMode === 'savings' ? (
                          <div className="tenure-cell-text">
                            {inst.savingsRate ? formatRate(inst.savingsRate.baseRate) : '—'}
                            <span className="tenure-cell-sub" style={{ color: 'var(--ink-tertiary)' }}>
                              {inst.savingsRate?.notes || t.drawer.noSavings}
                            </span>
                          </div>
                        ) : (
                          <div className="tenure-cell-text">
                            {matchedSlab ? matchedSlab.tenureLabel : '—'}
                            {matchedSlab?.isSpecial && (
                              <span className="tenure-cell-sub">{t.table.specialFlag}</span>
                            )}
                            {productMode === 'rd' && (
                              <span className="tenure-cell-sub" style={{ color: 'var(--ink-tertiary)' }}>
                                {inst.category === 'NBFC' ? t.table.rdSubNbfc : t.table.rdSubBank}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="num">
                        <div className="rate-bar-cell">
                          <span className={`rate-value ${isTop ? 'top-yield' : ''}`}>
                            {formatRate(primaryRate)}
                          </span>
                          {primaryRate !== null && (
                            <div className="yield-track" aria-hidden="true">
                              <div
                                className={`yield-fill ${matchedSlab?.isSpecial ? 'special' : ''}`}
                                style={{ width: `${calcBarPct(primaryRate)}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </td>

                      {productMode !== 'savings' && (
                        <td className="num mono-num" style={{ color: 'var(--ink-secondary)', fontSize: 'var(--text-sm)' }}>
                          {formatRate(altRate)}
                          <div style={{ fontSize: '0.65rem', color: 'var(--ink-tertiary)' }}>
                            {tier === 'general' ? t.table.seniorLabel : t.table.generalLabel}
                          </div>
                        </td>
                      )}

                      <td>
                        <span className={`badge ${inst.category === 'Govt' ? 'badge-sovereign' : 'badge-dicgc'}`}>
                          {inst.category === 'Govt'
                            ? t.table.sovereign
                            : inst.dicgcInsured
                              ? t.table.dicgc
                              : inst.creditRating.split('/')[0].trim()}
                        </span>
                      </td>

                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            className={`badge ${getStatusBadgeClass(status)}`}
                            title={inst.scrapeMeta?.note || ''}
                          >
                            {getStatusLabel(status)}
                          </span>
                          <a
                            href={inst.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={inst.name}
                            style={{ color: 'var(--ink-tertiary)', display: 'grid', placeItems: 'center' }}
                          >
                            <ExternalLink size={13} />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View (renders cleanly on phones <= 780px) */}
        <div className="mobile-card-list">
          {rows.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 12px', color: 'var(--ink-tertiary)', fontSize: 'var(--text-sm)' }}>
              {t.table.empty}
            </div>
          ) : (
            rows.map(({ inst, matchedSlab, primaryRate, generalRate, seniorRate }, idx) => {
              const checked = selectedCompareIds.includes(inst.id);
              const status = inst.scrapeMeta?.status || 'snapshot';
              const isTop = idx === 0 && sortBy === 'rate-desc' && primaryRate !== null;
              const altRate = tier === 'general' ? seniorRate : generalRate;

              return (
                <article
                  key={inst.id}
                  id={`mcard-${inst.id}`}
                  className={`mobile-rate-card ${checked ? 'is-selected' : ''}`}
                  onClick={() => onInspectInstitution(inst)}
                >
                  <div className="mobile-card-top">
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', minWidth: 0 }}>
                      <button
                        type="button"
                        className={`check-btn ${checked ? 'checked' : ''}`}
                        style={{ marginTop: '6px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleCompare(inst.id);
                        }}
                        aria-label={`Select ${inst.name}`}
                      >
                        {checked && <Check size={12} strokeWidth={3} />}
                      </button>
                      <BankLogo id={inst.id} name={inst.name} size={34} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.96rem', lineHeight: 1.25 }}>
                          {inst.name}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--ink-tertiary)', marginTop: '2px' }}>
                          {t.categories[inst.category]}
                          {matchedSlab && productMode !== 'savings' ? ` · ${matchedSlab.tenureLabel}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="mobile-card-rate">
                      <div className={`rate-big ${isTop ? 'top-yield' : ''}`}>
                        {formatRate(primaryRate)}
                      </div>
                      {productMode !== 'savings' && altRate !== null && (
                        <div style={{ fontSize: '0.68rem', color: 'var(--ink-tertiary)', fontFamily: 'var(--font-mono)' }}>
                          {tier === 'general' ? t.table.seniorLabel : t.table.generalLabel}: {formatRate(altRate)}
                        </div>
                      )}
                    </div>
                  </div>

                  {primaryRate !== null && (
                    <div className="yield-track" style={{ width: '100%', height: '4px' }} aria-hidden="true">
                      <div
                        className={`yield-fill ${matchedSlab?.isSpecial ? 'special' : ''}`}
                        style={{ width: `${calcBarPct(primaryRate)}%` }}
                      />
                    </div>
                  )}

                  <div className="mobile-card-meta">
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <span
                        className={`badge ${getStatusBadgeClass(status)}`}
                      >
                        {getStatusLabel(status)}
                      </span>
                      <span className={`badge ${inst.category === 'Govt' ? 'badge-sovereign' : 'badge-dicgc'}`}>
                        {inst.category === 'Govt'
                          ? t.table.sovereign
                          : inst.dicgcInsured
                            ? t.table.dicgc
                            : inst.creditRating.split('/')[0].trim()}
                      </span>
                      {matchedSlab?.isSpecial && (
                        <span className="badge badge-special">{t.table.specialFlag}</span>
                      )}
                    </div>
                    <a
                      href={inst.officialUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      style={{ color: 'var(--ink-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <ExternalLink size={13} />
                    </a>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
