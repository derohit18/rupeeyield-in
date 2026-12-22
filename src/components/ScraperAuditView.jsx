import React from 'react';
import { RefreshCw, ExternalLink, Download, Cpu, CheckCircle2, AlertCircle } from 'lucide-react';
import { formatRelativeTime, downloadRatesCsv } from '../utils/finance';
import BankLogo from './BankLogo';

export default function ScraperAuditView({
  t,
  statusData,
  allInstitutions = [],
  isScraping,
  isStatic = false,
  scrapingTargetId,
  onRunScrape,
}) {
  const institutions = statusData?.institutions || [];
  const summary = statusData?.summary || {};
  const history = statusData?.history || [];

  return (
    <section aria-labelledby="audit-heading">
      <div className="section-header">
        <div>
          <h2 id="audit-heading" className="section-title">{t.audit.title}</h2>
          <p className="section-sub">{t.audit.sub}</p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => downloadRatesCsv(allInstitutions)}
          >
            <Download size={14} />
            <span>{t.audit.downloadCsv}</span>
          </button>
          {!isStatic && (
            <button
              id="run-full-scrape-btn"
              type="button"
              className="btn-primary"
              disabled={isScraping}
              onClick={() => onRunScrape(null)}
            >
              <RefreshCw size={14} className={isScraping && !scrapingTargetId ? 'animate-spin' : ''} />
              <span>{isScraping && !scrapingTargetId ? t.audit.refreshingAll : t.audit.refreshAll}</span>
            </button>
          )}
        </div>
      </div>

      <div className="audit-kpi-grid">
        <div className="audit-kpi">
          <div className="audit-kpi-lbl">{t.audit.kpiLive}</div>
          <div className="audit-kpi-val" style={{ color: 'var(--accent)' }}>
            {summary.liveCount ?? 0}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)', marginTop: '4px' }}>
            {t.audit.kpiLiveSub}
          </div>
        </div>
        <div className="audit-kpi">
          <div className="audit-kpi-lbl">{t.audit.kpiFallback}</div>
          <div className="audit-kpi-val">{summary.fallbackCount ?? 0}</div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)', marginTop: '4px' }}>
            {t.audit.kpiFallbackSub}
          </div>
        </div>
        <div className="audit-kpi">
          <div className="audit-kpi-lbl">{t.audit.kpiSlabs}</div>
          <div className="audit-kpi-val mono-num">{summary.totalSlabs ?? 0}</div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)', marginTop: '4px' }}>
            {t.audit.kpiSlabsSub}
          </div>
        </div>
        <div className="audit-kpi">
          <div className="audit-kpi-lbl">{t.audit.kpiAi}</div>
          <div className="audit-kpi-val mono-num" style={{ color: 'var(--accent)' }}>0</div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)', marginTop: '4px' }}>
            {t.audit.kpiAiSub}
          </div>
        </div>
      </div>

      <div className="zero-ai-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Cpu size={18} color="var(--accent)" />
          <div style={{ fontSize: 'var(--text-sm)' }}>{t.audit.pipelineText}</div>
        </div>
        <span className="mono-num" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)' }}>
          {t.audit.lastRun} {formatRelativeTime(statusData?.lastUpdatedAt, t.brandSub === 'বাংলা')} ({statusData?.lastRunDurationMs ?? 0}ms)
        </span>
      </div>

      <div className="table-shell" style={{ marginBottom: '24px' }}>
        <div className="table-scroll">
          <table className="rate-table">
            <thead>
              <tr>
                <th>{t.audit.colInst}</th>
                <th>{t.audit.colStatus}</th>
                <th>{t.audit.colHttp}</th>
                <th>{t.audit.colParser}</th>
                <th className="num">{t.audit.colSlabs}</th>
                <th className="num">{t.audit.colLatency}</th>
                <th>{t.audit.colHash}</th>
                <th>{t.audit.colNote}</th>
                {!isStatic && <th>{t.audit.colAction}</th>}
              </tr>
            </thead>
            <tbody>
              {institutions.map((i) => {
                const runningThis = isScraping && scrapingTargetId === i.id;
                return (
                  <tr key={i.id} style={{ cursor: 'default' }}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <BankLogo id={i.id} name={i.name} size={28} />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{i.name}</div>
                          <a
                            href={i.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', color: 'var(--ink-tertiary)' }}
                          >
                            {i.officialUrl.replace(/^https?:\/\//, '').slice(0, 32)}…
                            <ExternalLink size={10} />
                          </a>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          i.status === 'live'
                            ? 'badge-live'
                            : i.status === 'live-secondary'
                              ? 'badge-alt'
                              : i.status === 'blocked'
                                ? 'badge-blocked'
                                : 'badge-snapshot'
                        }`}
                      >
                        {i.status === 'live' || i.status === 'live-secondary' ? (
                          <CheckCircle2 size={10} />
                        ) : (
                          <AlertCircle size={10} />
                        )}
                        {i.status === 'live'
                          ? t.table.live
                          : i.status === 'live-secondary'
                            ? `${t.table.liveAlt} (${i.sourceLabel || 'ALT'})`
                            : i.status === 'blocked'
                              ? t.table.blocked
                              : t.table.snapshot}
                      </span>
                    </td>
                    <td className="mono-num" style={{ fontSize: 'var(--text-xs)' }}>
                      {i.sourceHttpStatus ?? '—'}
                    </td>
                    <td className="mono-num" style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', whiteSpace: 'nowrap' }}>
                      {i.method}
                    </td>
                    <td className="num mono-num" style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                      {i.rowsParsed ?? 0}
                    </td>
                    <td className="num mono-num" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-tertiary)' }}>
                      {i.durationMs ? `${i.durationMs}ms` : '—'}
                    </td>
                    <td className="mono-num" style={{ fontSize: '0.72rem', color: 'var(--ink-tertiary)' }}>
                      {i.sha256 || '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-secondary)', maxWidth: '280px' }}>
                      {i.note}
                    </td>
                    {!isStatic && (
                      <td>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                          disabled={isScraping}
                          onClick={() => onRunScrape(i.id)}
                        >
                          <RefreshCw size={11} className={runningThis ? 'animate-spin' : ''} />
                          <span>{runningThis ? t.audit.running : t.audit.retry}</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {history.length > 0 && (
        <div className="panel">
          <h3 className="drawer-section-title">{t.audit.historyTitle}</h3>
          <div className="table-scroll">
            <table className="ladder-table">
              <thead>
                <tr>
                  <th>{t.audit.histTime}</th>
                  <th>{t.audit.histScope}</th>
                  <th className="num">{t.table.live}</th>
                  <th className="num">{t.table.snapshot}</th>
                  <th className="num">{t.audit.colSlabs}</th>
                  <th className="num">{t.audit.histChanges}</th>
                  <th className="num">{t.audit.colLatency}</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 8).map((h) => (
                  <tr key={h.runId}>
                    <td className="mono-num" style={{ fontSize: 'var(--text-xs)' }}>
                      {new Date(h.completedAt).toLocaleString('en-IN')}
                    </td>
                    <td className="mono-num" style={{ fontSize: 'var(--text-xs)' }}>{h.scope}</td>
                    <td className="num mono-num" style={{ color: 'var(--accent)', fontWeight: 600 }}>{h.liveCount}</td>
                    <td className="num mono-num">{h.fallbackCount}</td>
                    <td className="num mono-num">{h.totalSlabs}</td>
                    <td className="num mono-num">{h.changesDetected}</td>
                    <td className="num mono-num" style={{ color: 'var(--ink-tertiary)' }}>{h.durationMs}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
