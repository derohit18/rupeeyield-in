import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ArrowRight, Calculator, Activity, Sparkles } from 'lucide-react';
import { formatRate } from '../utils/finance';
import BankLogo from './BankLogo';

export default function CommandPalette({ t, open, institutions, onClose, onSelectInstitution, onNavigate }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return institutions
      .filter((i) => {
        if (!q) return true;
        return (
          i.name.toLowerCase().includes(q) ||
          i.shortName.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q) ||
          (i.specialOfferings || []).some((s) => s.name.toLowerCase().includes(q))
        );
      })
      .slice(0, 8);
  }, [institutions, query]);

  if (!open) return null;

  return (
    <div className="overlay center" onClick={onClose} role="dialog" aria-modal="true" aria-label={t.cmd.placeholder}>
      <div className="cmd-card" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-wrap">
          <Search size={17} color="var(--ink-tertiary)" />
          <input
            ref={inputRef}
            id="cmd-palette-input"
            type="text"
            className="cmd-input"
            placeholder={t.cmd.placeholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd className="kbd">ESC</kbd>
        </div>

        <div className="cmd-list">
          {!query && (
            <div style={{ padding: '4px 10px 8px', borderBottom: '1px solid var(--border-subtle)', marginBottom: '6px' }}>
              <div style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-tertiary)', marginBottom: '6px', padding: '0 4px' }}>
                {t.cmd.quickActions}
              </div>
              <button type="button" className="cmd-item" onClick={() => { onNavigate('special'); onClose(); }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-sm)' }}>
                  <Sparkles size={14} color="var(--special)" /> {t.cmd.browseSpecial}
                </span>
                <ArrowRight size={13} color="var(--ink-tertiary)" />
              </button>
              <button type="button" className="cmd-item" onClick={() => { onNavigate('calculator'); onClose(); }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-sm)' }}>
                  <Calculator size={14} color="var(--accent)" /> {t.cmd.openCalc}
                </span>
                <ArrowRight size={13} color="var(--ink-tertiary)" />
              </button>
              <button type="button" className="cmd-item" onClick={() => { onNavigate('audit'); onClose(); }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-sm)' }}>
                  <Activity size={14} color="var(--accent)" /> {t.cmd.openAudit}
                </span>
                <ArrowRight size={13} color="var(--ink-tertiary)" />
              </button>
            </div>
          )}

          <div style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-tertiary)', marginBottom: '4px', padding: '0 14px' }}>
            {t.cmd.institutions}
          </div>
          {matches.map((inst) => {
            const peak = Math.max(...(inst.fdSlabs || []).map((s) => s.generalRate ?? -1));
            return (
              <button
                key={inst.id}
                type="button"
                className="cmd-item"
                onClick={() => {
                  onSelectInstitution(inst);
                  onClose();
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <BankLogo id={inst.id} name={inst.name} size={28} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{inst.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-tertiary)' }}>
                      {t.categories[inst.category]} ·{' '}
                      {inst.scrapeMeta?.status === 'live'
                        ? t.table.live
                        : inst.scrapeMeta?.status === 'live-secondary'
                          ? `${t.table.liveAlt} (${inst.scrapeMeta.sourceLabel})`
                          : t.table.snapshot}
                    </div>
                  </div>
                </div>
                <span className="mono-num" style={{ color: 'var(--accent)', fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  {peak > 0 ? `${t.cmd.upTo} ${formatRate(peak)}` : '—'}
                </span>
              </button>
            );
          })}
          {matches.length === 0 && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--ink-tertiary)', fontSize: 'var(--text-sm)' }}>
              {t.cmd.noMatch}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
