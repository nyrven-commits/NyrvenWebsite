import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CHANGELOG_ENTRIES, DOC_SECTIONS, FAQ_ITEMS, MINI_PROJECTS, PROJECTS, TOOLS } from '@/data';

interface SearchResult {
  id: string;
  group: 'Pages' | 'Projects' | 'Mini Projects' | 'Useful Tools' | 'Docs' | 'FAQ' | 'Changelog';
  title: string;
  subtitle: string;
  to: string;
  icon: string;
}

const STATIC_PAGES: SearchResult[] = [
  { id: 'page-home', group: 'Pages', title: 'Home', subtitle: 'Studio overview, hero, featured work, and catalog', to: '/', icon: 'home' },
  { id: 'page-profile', group: 'Pages', title: 'My Profile', subtitle: 'Studio identity, rank progression, activity, and security', to: '/profile', icon: 'person' },
  { id: 'page-wallet', group: 'Pages', title: 'My Wallet', subtitle: 'Daily tier allowance, purchased credits, and ledger', to: '/wallet', icon: 'account_balance_wallet' },
  { id: 'page-buy-credits', group: 'Pages', title: 'Buy Credits', subtitle: 'Permanent QRIS credit bundles and custom top-up calculator', to: '/wallet/buy', icon: 'qr_code_2' },
  { id: 'page-about', group: 'Pages', title: 'About NYRVEN', subtitle: 'Studio philosophy, craft, and approach', to: '/about', icon: 'info' },
  { id: 'page-docs', group: 'Pages', title: 'Documentation', subtitle: 'Structured guides and conventions', to: '/docs', icon: 'menu_book' },
  { id: 'page-changelog', group: 'Pages', title: 'Changelog', subtitle: 'Release history and milestone updates', to: '/changelog', icon: 'history' },
  { id: 'page-faq', group: 'Pages', title: 'FAQ', subtitle: 'Answers on tools, accounts, and privacy', to: '/faq', icon: 'help' },
  { id: 'page-report-bug', group: 'Pages', title: 'Report a Bug', subtitle: 'Submit an issue with local screenshot preview', to: '/report-bug', icon: 'bug_report' },
  { id: 'page-terms', group: 'Pages', title: 'Terms of Service', subtitle: 'Draft legal terms (placeholder)', to: '/terms', icon: 'gavel' },
  { id: 'page-privacy', group: 'Pages', title: 'Privacy Policy', subtitle: 'Draft privacy practices (placeholder)', to: '/privacy', icon: 'privacy_tip' },
  { id: 'page-license', group: 'Pages', title: 'License & EULA', subtitle: 'Draft software usage license (placeholder)', to: '/license', icon: 'policy' },
];

export interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const catalog = useMemo<SearchResult[]>(() => {
    const projectItems: SearchResult[] = PROJECTS.map((p) => ({
      id: `proj-${p.slug}`,
      group: 'Projects',
      title: p.name,
      subtitle: `${p.version} · ${p.summary}`,
      to: `/projects/${p.slug}`,
      icon: p.icon,
    }));
    const miniItems: SearchResult[] = MINI_PROJECTS.map((m) => ({
      id: `mini-${m.slug}`,
      group: 'Mini Projects',
      title: m.name,
      subtitle: `${m.tag} · ${m.summary}`,
      to: `/mini-projects/${m.slug}`,
      icon: m.icon,
    }));
    const toolItems: SearchResult[] = TOOLS.map((t) => ({
      id: `tool-${t.slug}`,
      group: 'Useful Tools',
      title: t.name,
      subtitle: `${t.category.toUpperCase()} · ${t.description}`,
      to: `/tools/${t.slug}`,
      icon: t.icon,
    }));
    const docItems: SearchResult[] = DOC_SECTIONS.map((d) => ({
      id: `doc-${d.id}`,
      group: 'Docs',
      title: d.title,
      subtitle: d.summary,
      to: `/docs#${d.id}`,
      icon: 'article',
    }));
    const faqItems: SearchResult[] = FAQ_ITEMS.map((f) => ({
      id: f.id,
      group: 'FAQ',
      title: f.question,
      subtitle: f.group,
      to: `/faq#${f.id}`,
      icon: 'quiz',
    }));
    const changelogItems: SearchResult[] = CHANGELOG_ENTRIES.map((c) => ({
      id: c.id,
      group: 'Changelog',
      title: `${c.version} — ${c.title}`,
      subtitle: `${c.date} · ${c.category}`,
      to: '/changelog',
      icon: 'new_releases',
    }));

    return [...STATIC_PAGES, ...projectItems, ...miniItems, ...toolItems, ...docItems, ...faqItems, ...changelogItems];
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...STATIC_PAGES.slice(0, 5), ...catalog.filter((i) => i.group === 'Projects').slice(0, 3), ...catalog.filter((i) => i.group === 'Useful Tools').slice(0, 4)];
    }
    const tokens = q.split(/[\s\-_/]+/).filter(Boolean);
    return catalog
      .filter((item) => {
        const haystack = `${item.title} ${item.subtitle} ${item.group}`.toLowerCase();
        return tokens.every((tok) => haystack.includes(tok));
      })
      .slice(0, 24);
  }, [catalog, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
      } else if (event.key === 'Enter' && results[activeIndex]) {
        event.preventDefault();
        navigate(results[activeIndex].to);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIndex, navigate, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-dark-background/80 px-md pt-16 backdrop-blur-sm sm:pt-24"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Search"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded-lg border border-light-border-strong bg-light-surface shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
      >
        <div className="flex items-center gap-sm border-b border-light-border px-lg py-md dark:border-dark-border">
          <span className="material-symbols-outlined text-[20px] text-light-text-muted dark:text-dark-text-muted">
            search
          </span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects, mini projects, tools, docs, FAQ, changelog..."
            className="h-9 flex-1 bg-transparent text-body-md text-light-on-surface outline-none placeholder:text-light-text-muted dark:text-dark-on-surface dark:placeholder:text-dark-text-muted"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-light-border bg-light-surface-raised px-2 py-1 font-mono text-[11px] uppercase text-light-text-muted hover:text-light-on-surface dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted dark:hover:text-dark-primary"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-sm">
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-sm py-3xl text-center">
              <span className="material-symbols-outlined text-[32px] text-light-text-muted dark:text-dark-text-muted">
                search_off
              </span>
              <p className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                No results match &ldquo;{query}&rdquo;.
              </p>
            </div>
          ) : (
            <ul role="listbox" className="space-y-1">
              {results.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li key={item.id} role="option" aria-selected={isActive}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        navigate(item.to);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-md rounded-md px-md py-sm text-left transition-colors duration-state-change ${
                        isActive
                          ? 'bg-accent-cyan/10 text-light-on-surface dark:bg-accent-cyan/15 dark:text-dark-primary'
                          : 'text-light-text-secondary hover:bg-light-surface-raised dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-md">
                        <span
                          className={`material-symbols-outlined shrink-0 text-[18px] ${
                            isActive ? 'text-accent-cyan' : 'text-light-text-muted dark:text-dark-text-muted'
                          }`}
                        >
                          {item.icon}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                            {item.title}
                          </p>
                          <p className="truncate text-body-sm text-light-text-muted dark:text-dark-text-muted">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-sm border border-light-border bg-light-background-elevated px-1.5 py-0.5 font-mono text-[10px] uppercase text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted">
                        {item.group}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-light-border bg-light-background-elevated px-lg py-xs font-mono text-[11px] text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span className="tabular-nums">{results.length} shown</span>
        </div>
      </div>
    </div>
  );
}
