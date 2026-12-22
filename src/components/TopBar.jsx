import React from 'react';
import {
  LayoutList,
  Sparkles,
  Calculator,
  Activity,
  Search,
  Sun,
  Moon,
} from 'lucide-react';

export default function TopBar({
  t,
  lang,
  onToggleLang,
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  onOpenCommand,
  liveCount,
  totalCount,
}) {
  const navItems = [
    { id: 'rates', label: t.nav.rates, icon: LayoutList },
    { id: 'special', label: t.nav.special, icon: Sparkles },
    { id: 'calculator', label: t.nav.calculator, icon: Calculator },
    { id: 'audit', label: t.nav.audit, icon: Activity },
  ];

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <button
          id="brand-home-btn"
          type="button"
          className="brand"
          onClick={() => onTabChange('rates')}
          aria-label="RupeeYield home"
        >
          <span className="brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M2.5 11.5L6.2 7.8L8.9 10.5L13.5 4.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M10.4 4.5H13.5V7.6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>RupeeYield</span>
          <span className="brand-sub">{t.brandSub}</span>
        </button>

        <nav className="nav-tabs" aria-label="Primary navigation">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={`nav-${id}`}
              type="button"
              className={`nav-tab ${activeTab === id ? 'active' : ''}`}
              onClick={() => onTabChange(id)}
            >
              <Icon size={16} strokeWidth={2} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <button
            id="cmd-palette-trigger"
            type="button"
            className="cmd-trigger"
            onClick={onOpenCommand}
            aria-label={t.topbar.searchPlaceholder}
          >
            <Search size={14} />
            <span className="cmd-label">{t.topbar.searchPlaceholder}</span>
            <kbd className="kbd">⌘K</kbd>
          </button>

          <button
            id="live-status-chip"
            type="button"
            className="freshness-chip"
            onClick={() => onTabChange('audit')}
          >
            <span className="status-dot" aria-hidden="true" />
            <span>{liveCount} {t.topbar.liveSuffix}</span>
            <span className="freshness-extra">/ {totalCount}</span>
          </button>

          <button
            id="lang-toggle-btn"
            type="button"
            className="lang-btn"
            onClick={onToggleLang}
            aria-label={t.topbar.langAria}
            title={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
          >
            {t.topbar.langSwitch}
          </button>

          <button
            id="theme-toggle-btn"
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.topbar.toggleThemeLight : t.topbar.toggleThemeDark}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </div>
    </header>
  );
}
