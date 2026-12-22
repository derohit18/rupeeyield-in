import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, ArrowRight, Info } from 'lucide-react';
import { TRANSLATIONS } from './utils/i18n';
import TopBar from './components/TopBar';
import HeroOverview from './components/HeroOverview';
import RateTable from './components/RateTable';
import SpecialOfferings from './components/SpecialOfferings';
import DetailDrawer from './components/DetailDrawer';
import CompareModal from './components/CompareModal';
import CalculatorView from './components/CalculatorView';
import ScraperAuditView from './components/ScraperAuditView';
import CommandPalette from './components/CommandPalette';

const IS_STATIC = import.meta.env.VITE_STATIC_MODE === 'true';

export default function App() {
  const [activeTab, setActiveTab] = useState('rates');
  const [theme, setTheme] = useState(() => localStorage.getItem('ry-theme') || 'light');
  // Bengali ('bn') is the default language; persisted once toggled
  const [lang, setLang] = useState(() => localStorage.getItem('ry-lang') || 'bn');
  const t = TRANSLATIONS[lang] || TRANSLATIONS.bn;

  const [dataset, setDataset] = useState(null);
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [tier, setTier] = useState('general');
  const [category, setCategory] = useState('PSU');
  const [productMode, setProductMode] = useState('fd');
  const [tenureBucket, setTenureBucket] = useState('best');
  const [searchQuery, setSearchQuery] = useState('');
  const [dicgcOnly, setDicgcOnly] = useState(false);
  const [sortBy, setSortBy] = useState('rate-desc');

  const [selectedCompareIds, setSelectedCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [inspectedInstitution, setInspectedInstitution] = useState(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [calcPreset, setCalcPreset] = useState(null);

  const [isScraping, setIsScraping] = useState(false);
  const [scrapingTargetId, setScrapingTargetId] = useState(null);
  const [toast, setToast] = useState(null);
  const didAutoRefreshRef = useRef(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3600);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ry-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
    localStorage.setItem('ry-lang', lang);
  }, [lang]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      setError(null);
      const cacheBust = `?t=${Math.floor(Date.now() / 60000)}`;
      const ratesUrl = IS_STATIC ? `${import.meta.env.BASE_URL}data/rates.json${cacheBust}` : '/api/rates';
      const statusUrl = IS_STATIC
        ? `${import.meta.env.BASE_URL}data/scraper-status.json${cacheBust}`
        : '/api/scraper/status';
      const [ratesRes, statusRes] = await Promise.all([
        fetch(ratesUrl),
        fetch(statusUrl),
      ]);
      if (!ratesRes.ok) throw new Error(`API error (${ratesRes.status})`);
      const [ratesJson, statusJson] = await Promise.all([
        ratesRes.json(),
        statusRes.ok ? statusRes.json() : Promise.resolve(null),
      ]);
      setDataset(ratesJson);
      setStatusData(statusJson);
    } catch (err) {
      setError(err.message || 'Unable to load deposit rates');
    } finally {
      setLoading(false);
    }
  }, []);

  const institutions = dataset?.institutions || [];
  const liveCount = dataset?.summary?.liveCount ?? 0;

  const selectedCompareInsts = useMemo(
    () =>
      selectedCompareIds
        .map((id) => institutions.find((i) => i.id === id))
        .filter(Boolean),
    [selectedCompareIds, institutions]
  );

  const handleToggleCompare = useCallback(
    (id) => {
      setSelectedCompareIds((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id);
        if (prev.length >= 4) {
          showToast(t.toasts.maxCompare);
          return prev;
        }
        return [...prev, id];
      });
    },
    [showToast, t]
  );

  const handleOpenCalculator = useCallback((preset) => {
    setCalcPreset(preset);
    setActiveTab('calculator');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleTabChange = useCallback((nextTab) => {
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleRunScrape = useCallback(
    async (targetId = null, { silent = false } = {}) => {
      if (IS_STATIC) return;
      setIsScraping(true);
      setScrapingTargetId(targetId);
      try {
        const res = await fetch('/api/scraper/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(targetId ? { id: targetId } : {}),
        });
        const json = await res.json();
        if (!res.ok) {
          // If another scrape is already running on the server, skip quietly on auto-open
          if (silent && res.status === 409) return;
          throw new Error(json.error || 'Scrape failed');
        }
        await fetchAll();
        if (!silent) {
          showToast(
            targetId
              ? `${targetId.toUpperCase()} — ${t.toasts.refreshSuccess} (${json.lastRunDurationMs}ms)`
              : `${t.toasts.refreshSuccess} (${(json.lastRunDurationMs / 1000).toFixed(1)}s) · ${json.summary.liveCount} ${t.toasts.refreshLive}`
          );
        }
      } catch (err) {
        if (!silent) {
          showToast(`${t.toasts.refreshError} ${err.message}`);
        }
      } finally {
        setIsScraping(false);
        setScrapingTargetId(null);
      }
    },
    [fetchAll, showToast, t]
  );

  // Instant load from cached dataset; when running with Express backend, auto-refresh once per page open
  useEffect(() => {
    if (didAutoRefreshRef.current) return;
    didAutoRefreshRef.current = true;
    (async () => {
      await fetchAll();
      if (!IS_STATIC) {
        handleRunScrape(null, { silent: true });
      }
    })();
  }, [fetchAll, handleRunScrape]);

  return (
    <>
      <TopBar
        t={t}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'bn' ? 'en' : 'bn'))}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        theme={theme}
        onToggleTheme={() => setTheme((cur) => (cur === 'dark' ? 'light' : 'dark'))}
        onOpenCommand={() => setCmdOpen(true)}
        liveCount={liveCount}
        totalCount={institutions.length || 32}
      />

      <main className="container main-content">
        {loading ? (
          <div style={{ padding: '120px 0', textAlign: 'center', color: 'var(--ink-secondary)' }}>
            {lang === 'bn' ? 'সর্বশেষ সুদের হার লোড হচ্ছে…' : 'Loading official Indian deposit rates…'}
          </div>
        ) : error ? (
          <div className="panel" style={{ maxWidth: '520px', margin: '64px auto', textAlign: 'center' }}>
            <h2 style={{ marginBottom: '8px' }}>
              {lang === 'bn' ? 'সার্ভারের সঙ্গে সংযোগ হয়নি' : 'Could not reach backend API'}
            </h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: 'var(--text-sm)', marginBottom: '16px' }}>
              {error}
            </p>
            <button type="button" className="btn-primary" onClick={fetchAll}>
              {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry Connection'}
            </button>
          </div>
        ) : activeTab === 'rates' ? (
          <>
            <HeroOverview
              t={t}
              institutions={institutions}
              tier={tier}
              onTierChange={setTier}
              tenureBucket={tenureBucket}
              lastUpdatedAt={dataset?.lastUpdatedAt}
              liveCount={liveCount}
              isScraping={isScraping}
              isStatic={IS_STATIC}
              onSelectCategory={setCategory}
              onInspectInstitution={setInspectedInstitution}
            />
            <RateTable
              t={t}
              institutions={institutions}
              category={category}
              onCategoryChange={setCategory}
              productMode={productMode}
              onProductModeChange={setProductMode}
              tenureBucket={tenureBucket}
              onTenureBucketChange={setTenureBucket}
              tier={tier}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              dicgcOnly={dicgcOnly}
              onDicgcOnlyChange={setDicgcOnly}
              sortBy={sortBy}
              onSortChange={setSortBy}
              selectedCompareIds={selectedCompareIds}
              onToggleCompare={handleToggleCompare}
              onInspectInstitution={setInspectedInstitution}
            />
          </>
        ) : activeTab === 'special' ? (
          <SpecialOfferings
            t={t}
            institutions={institutions}
            tier={tier}
            onOpenCalculator={handleOpenCalculator}
            onInspectInstitution={setInspectedInstitution}
          />
        ) : activeTab === 'calculator' ? (
          <CalculatorView t={t} preset={calcPreset} />
        ) : (
          <ScraperAuditView
            t={t}
            statusData={statusData}
            allInstitutions={institutions}
            isScraping={isScraping}
            isStatic={IS_STATIC}
            scrapingTargetId={scrapingTargetId}
            onRunScrape={handleRunScrape}
          />
        )}

        <aside className="disclaimer-banner" role="note" aria-label={t.disclaimer.title}>
          <Info size={16} className="disclaimer-icon" aria-hidden="true" />
          <p>
            <strong>{t.disclaimer.title}</strong>
            {t.disclaimer.body}
          </p>
        </aside>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>{t.footer.left}</div>
          <div style={{ maxWidth: '520px', textAlign: 'right' }}>{t.footer.right}</div>
        </div>
      </footer>

      {selectedCompareInsts.length > 0 && activeTab === 'rates' && (
        <div className="compare-tray" role="region" aria-label={t.compare.title}>
          <div className="tray-chips">
            {selectedCompareInsts.map((inst) => (
              <span key={inst.id} className="tray-chip">
                <span>{inst.shortName}</span>
                <button
                  type="button"
                  aria-label={`Remove ${inst.shortName}`}
                  onClick={() => handleToggleCompare(inst.id)}
                  style={{ display: 'grid', placeItems: 'center', opacity: 0.8 }}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setSelectedCompareIds([])}
            style={{
              fontSize: 'var(--text-xs)',
              color: 'inherit',
              opacity: 0.72,
              padding: '4px 6px',
            }}
          >
            {t.table.clearBtn}
          </button>
          <button
            id="open-compare-modal-btn"
            type="button"
            className="btn-primary"
            style={{ padding: '7px 14px', fontSize: 'var(--text-xs)' }}
            onClick={() => setCompareOpen(true)}
          >
            <span>{t.table.compareBtn} ({selectedCompareInsts.length})</span>
            <ArrowRight size={13} />
          </button>
        </div>
      )}

      <DetailDrawer
        t={t}
        institution={inspectedInstitution}
        tier={tier}
        onClose={() => setInspectedInstitution(null)}
        onOpenCalculator={handleOpenCalculator}
      />

      <CompareModal
        t={t}
        open={compareOpen}
        institutions={selectedCompareInsts}
        tier={tier}
        theme={theme}
        onClose={() => setCompareOpen(false)}
      />

      <CommandPalette
        t={t}
        open={cmdOpen}
        institutions={institutions}
        onClose={() => setCmdOpen(false)}
        onSelectInstitution={setInspectedInstitution}
        onNavigate={handleTabChange}
      />

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
