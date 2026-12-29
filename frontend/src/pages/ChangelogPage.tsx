import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';
import { CHANGELOG_ENTRIES } from '@/data/changelog';
import type { ChangelogEntry } from '@/data/types';
import { fetchPublicChangelog } from '@/services/stage3';

type ChangeTypeFilter = 'all' | 'added' | 'changed' | 'fixed';

const PAGE_SIZE = 3;

const RELATED_DOCS = [
  {
    icon: 'gavel',
    title: 'Terms of Service',
    subtitle: 'Usage rules & terms',
    to: '/terms',
    current: false,
  },
  {
    icon: 'badge',
    title: 'License',
    subtitle: 'EULA & Open Source',
    to: '/license',
    current: false,
  },
  {
    icon: 'privacy_tip',
    title: 'Privacy Policy',
    subtitle: 'Data & privacy clarity',
    to: '/privacy',
    current: false,
  },
  {
    icon: 'history',
    title: 'Changelog',
    subtitle: 'Current page',
    to: '/changelog',
    current: true,
  },
  {
    icon: 'menu_book',
    title: 'Documents',
    subtitle: 'Guides & studio index',
    to: '/docs',
    current: false,
  },
] as const;

function getEntrySections(entry: ChangelogEntry) {
  const added = entry.added ?? [];
  const changed = entry.changed ?? [];
  const fixed = entry.fixed ?? [];
  return { added, changed, fixed };
}

export function ChangelogPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { reduceMotion } = useMotion();
  const { pushToast } = useToast();

  usePageMotion(pageRef);

  const [entries, setEntries] = useState<ChangelogEntry[]>(CHANGELOG_ENTRIES);
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ChangeTypeFilter>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [openIds, setOpenIds] = useState<Set<string>>(() => {
    const firstId = CHANGELOG_ENTRIES[0]?.id;
    return firstId ? new Set([firstId]) : new Set();
  });

  useEffect(() => {
    let active = true;
    void fetchPublicChangelog().then((list) => {
      if (!active || list.length === 0) return;
      setEntries(list);
      setOpenIds((prev) => (prev.size === 0 && list[0] ? new Set([list[0].id]) : prev));
    });
    return () => {
      active = false;
    };
  }, []);

  const latestRelease = entries[0];

  // Keyboard "/" shortcut to focus changelog search input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      const { added, changed, fixed } = getEntrySections(entry);
      if (activeFilter !== 'all') {
        const list = entry[activeFilter] ?? [];
        if (list.length === 0) return false;
      }
      if (!q) return true;
      const haystack = [
        entry.version,
        entry.date,
        entry.tag ?? '',
        entry.category,
        entry.title,
        entry.summary,
        entry.notes ?? '',
        ...entry.changes,
        ...added,
        ...changed,
        ...fixed,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeFilter, entries, query]);

  const visibleEntries = useMemo(
    () => filteredEntries.slice(0, visibleCount),
    [filteredEntries, visibleCount]
  );

  const allVisibleExpanded =
    visibleEntries.length > 0 && visibleEntries.every((entry) => openIds.has(entry.id));

  const toggleRelease = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExpandCollapseAll = () => {
    if (visibleEntries.length === 0) return;
    if (allVisibleExpanded) {
      setOpenIds(new Set());
      pushToast({ title: 'Collapsed all release notes', variant: 'info' });
    } else {
      setOpenIds(new Set(visibleEntries.map((e) => e.id)));
      pushToast({ title: 'Expanded all visible releases', variant: 'info' });
    }
  };

  const handleExploreLatest = () => {
    if (!latestRelease) return;
    setOpenIds((prev) => new Set(prev).add(latestRelease.id));
    const el = document.getElementById(latestRelease.id);
    if (el) {
      el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const handleResetFilters = () => {
    setQuery('');
    setActiveFilter('all');
    setVisibleCount(PAGE_SIZE);
    searchInputRef.current?.focus();
    pushToast({ title: 'Filters cleared', variant: 'info' });
  };

  const handleCopyReleaseLink = (entry: ChangelogEntry) => {
    const url = `${window.location.origin}/changelog#${entry.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    pushToast({ title: `Release link ${entry.version} copied`, variant: 'success' });
  };

  const latestSections = latestRelease ? getEntrySections(latestRelease) : null;

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div ref={pageRef} className="nyrven-page-enter relative">

      {/* 1. PAGE HEADER */}
      <section className="relative overflow-hidden border-b border-light-border dark:border-dark-border bg-light-background dark:bg-dark-background">
        {/* Ambient Spectral Pixel Cluster Backdrop */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 nyrven-container">
          <div className="absolute right-8 top-12 grid grid-cols-6 gap-2 opacity-25">
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-cyan pixel-twinkle" />
            <span className="w-2.5 h-2.5 rounded-sm bg-dark-border" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-purple pixel-twinkle pixel-twinkle-delay-1" />
            <span className="w-2.5 h-2.5 rounded-sm bg-transparent" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-magenta pixel-twinkle pixel-twinkle-delay-2" />
            <span className="w-2.5 h-2.5 rounded-sm bg-dark-border" />
            <span className="w-2.5 h-2.5 rounded-sm bg-transparent" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-blue pixel-twinkle pixel-twinkle-delay-3" />
            <span className="w-2.5 h-2.5 rounded-sm bg-dark-border" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-green pixel-twinkle pixel-twinkle-delay-1" />
            <span className="w-2.5 h-2.5 rounded-sm bg-transparent" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-yellow pixel-twinkle pixel-twinkle-delay-2" />
          </div>
        </div>

        <div className="relative nyrven-container pt-3xl pb-4xl flex flex-col gap-2xl">
          {/* Breadcrumb + Back Link */}
          <div className="hero-enter-1 flex flex-wrap items-center justify-between gap-lg">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-sm font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted"
            >
              <Link
                to="/"
                className="hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
              >
                Home
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-light-on-surface dark:text-dark-on-surface">Changelog</span>
            </nav>

            <Link
              to="/"
              className="nyrven-btn inline-flex items-center gap-xs px-md py-xs rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary font-mono text-mono-sm"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                arrow_back
              </span>
              <span>Back to Home</span>
            </Link>
          </div>

          {/* Title & Supporting Copy */}
          <div className="flex flex-col gap-md max-w-4xl">
            <div className="hero-enter-2 flex flex-col gap-sm">
              <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                Release History
              </span>
              <h1 className="font-headline text-display-md sm:text-display-xl text-light-on-background dark:text-dark-primary tracking-tight text-balance">
                What&rsquo;s Changing
              </h1>
              <p className="font-headline text-headline-md sm:text-headline-lg text-light-text-secondary dark:text-dark-text-secondary text-balance">
                Every update moves NYRVEN forward.
              </p>
            </div>

            <p className="hero-enter-3 font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary max-w-prose text-pretty">
              Track improvements, new tools, fixes, and ongoing changes across the NYRVEN platform.
            </p>
          </div>

          {/* Compact Metadata Strip */}
          {latestRelease && (
            <div className="hero-enter-3 flex flex-wrap items-center gap-x-2xl gap-y-md pt-xl border-t border-light-border dark:border-dark-border">
              <div className="flex items-center gap-sm">
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                  Product
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  NYRVEN
                </span>
              </div>
              <div className="hidden sm:block h-4 w-px bg-light-border dark:bg-dark-border" aria-hidden="true" />
              <div className="flex items-center gap-sm">
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                  Scope
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  Release History
                </span>
              </div>
              <div className="hidden sm:block h-4 w-px bg-light-border dark:bg-dark-border" aria-hidden="true" />
              <div className="flex items-center gap-sm">
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                  Latest Version
                </span>
                <span className="font-mono text-mono-sm text-accent-cyan tabular-nums">
                  {latestRelease.version}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. LATEST RELEASE HIGHLIGHT CARD */}
      {latestRelease && latestSections && (
        <section className="border-b border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated">
          <div className="nyrven-container pt-3xl pb-2xl">
            <div className="hero-enter-4 nyrven-interactive-card rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong p-2xl md:p-3xl flex flex-col lg:flex-row lg:items-center justify-between gap-2xl">
              <div className="flex flex-col gap-md max-w-3xl">
                <div className="flex items-center gap-sm flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-sm py-0.5 rounded-sm bg-spectral-green/10 border border-spectral-green/30 font-mono text-label-sm text-spectral-green uppercase tracking-wider">
                    <span className="relative flex h-2 w-2" aria-hidden="true">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-spectral-green opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-spectral-green" />
                    </span>
                    Latest Release
                  </span>
                  <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted tabular-nums">
                    {latestRelease.version} · {latestRelease.date}
                  </span>
                </div>

                <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tracking-tight">
                  {latestRelease.title}
                </h2>

                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary text-pretty">
                  {latestRelease.summary}
                </p>

                <div className="flex flex-wrap items-center gap-sm pt-xs">
                  {latestSections.added.length > 0 && (
                    <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-sm bg-spectral-green/10 border border-spectral-green/25 font-mono text-label-sm text-spectral-green">
                      <span>{latestSections.added.length}</span> Added
                    </span>
                  )}
                  {latestSections.changed.length > 0 && (
                    <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-sm bg-accent-cyan/10 border border-accent-cyan/25 font-mono text-label-sm text-accent-cyan">
                      <span>{latestSections.changed.length}</span> Changed
                    </span>
                  )}
                  {latestSections.fixed.length > 0 && (
                    <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-sm bg-spectral-orange/10 border border-spectral-orange/25 font-mono text-label-sm text-spectral-orange">
                      <span>{latestSections.fixed.length}</span> Fixed
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-sm shrink-0">
                <button
                  type="button"
                  onClick={handleExploreLatest}
                  className="nyrven-primary-btn inline-flex items-center justify-center gap-xs h-11 px-xl rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                >
                  <span>Explore Changes</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_downward
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. FILTER TOOLBAR & TIMELINE STREAM */}
      <section className="border-b border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated">
        <div className="nyrven-container py-4xl flex flex-col gap-3xl">
          {/* Toolbar: Search + Change-Type Filter + Expand/Collapse */}
          {entries.length > 0 && (
            <div className="reveal-section flex flex-col gap-lg">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-lg">
                {/* Search Input */}
                <div className="relative flex-1 max-w-xl">
                  <span
                    className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setVisibleCount(PAGE_SIZE);
                    }}
                    placeholder="Search updates by version, keyword, or feature..."
                    aria-label="Search changelog releases"
                    className="w-full h-11 pl-10 pr-10 rounded bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/20 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-text-muted dark:placeholder:text-dark-text-muted transition-colors"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setQuery('');
                        setVisibleCount(PAGE_SIZE);
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-sm hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised text-light-text-muted dark:text-dark-text-muted flex items-center justify-center transition-colors"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        close
                      </span>
                    </button>
                  )}
                </div>

                {/* Result Counter + Keyboard Tip */}
                <div className="flex items-center gap-md">
                  <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                    {query.trim() || activeFilter !== 'all'
                      ? `${filteredEntries.length} matching ${filteredEntries.length === 1 ? 'release' : 'releases'}`
                      : `${entries.length} releases`}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 px-sm py-0.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                    <kbd>/</kbd> Search
                  </span>
                </div>
              </div>

              {/* Filter Tabs + Expand/Collapse Control */}
              <div className="flex items-center justify-between gap-md flex-wrap">
                <div
                  className="flex flex-wrap items-center gap-xs"
                  role="tablist"
                  aria-label="Filter updates by type"
                >
                  {(
                    [
                      { key: 'all', label: 'All Updates' },
                      { key: 'added', label: 'Added' },
                      { key: 'changed', label: 'Changed' },
                      { key: 'fixed', label: 'Fixed' },
                    ] as const
                  ).map((tab) => {
                    const active = activeFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setActiveFilter(tab.key);
                          setVisibleCount(PAGE_SIZE);
                        }}
                        className={
                          active
                            ? 'px-md py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md whitespace-nowrap transition-colors'
                            : 'px-md py-1.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:border-light-border-strong dark:hover:border-dark-border-strong font-label text-label-md whitespace-nowrap transition-colors'
                        }
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {visibleEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExpandCollapseAll}
                    className="nyrven-btn inline-flex items-center gap-xs px-md py-1.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      {allVisibleExpanded ? 'unfold_less' : 'unfold_more'}
                    </span>
                    <span>{allVisibleExpanded ? 'Collapse All' : 'Expand All'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TIMELINE LIST */}
          {visibleEntries.length > 0 && (
            <div className="relative flex flex-col gap-xl pl-8 sm:pl-10">
              {/* Vertical Timeline Rail */}
              <div
                aria-hidden="true"
                className="absolute left-3 sm:left-4 top-2 bottom-2 w-px bg-light-border-strong dark:bg-dark-border-strong"
              />

              {visibleEntries.map((entry, idx) => {
                const isLatest = idx === 0 && !query.trim() && activeFilter === 'all';
                const isOpen = openIds.has(entry.id);
                const { added, changed, fixed } = getEntrySections(entry);
                const showAdded = added.length > 0 && (activeFilter === 'all' || activeFilter === 'added');
                const showChanged = changed.length > 0 && (activeFilter === 'all' || activeFilter === 'changed');
                const showFixed = fixed.length > 0 && (activeFilter === 'all' || activeFilter === 'fixed');

                return (
                  <article
                    key={entry.id}
                    id={entry.id}
                    data-open={isOpen}
                    className="release-card relative rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong hover:border-light-on-surface/30 dark:hover:border-dark-on-surface/30 scroll-mt-24"
                  >
                    {/* Timeline Marker Node */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-8 sm:-left-10 top-6 w-6 h-6 rounded-full flex items-center justify-center border ${
                        isLatest
                          ? 'bg-accent-cyan/15 border-accent-cyan text-accent-cyan'
                          : 'bg-light-surface dark:bg-dark-surface border-light-border-strong dark:border-dark-border-strong text-light-text-muted dark:text-dark-text-muted'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isLatest ? 'bg-accent-cyan' : 'bg-light-text-muted dark:bg-dark-text-muted'
                        }`}
                      />
                    </span>

                    {/* Summary Header Button */}
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`${entry.id}-body`}
                      onClick={() => toggleRelease(entry.id)}
                      className="w-full p-2xl text-left flex flex-col gap-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan rounded-lg"
                    >
                      <div className="flex items-start justify-between gap-lg">
                        <div className="flex flex-wrap items-center gap-sm">
                          <span className="font-mono text-mono-sm px-sm py-0.5 rounded-sm bg-accent-cyan/10 border border-accent-cyan/30 text-accent-cyan tabular-nums">
                            {entry.version}
                          </span>
                          <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted tabular-nums">
                            {entry.date}
                          </span>
                          {entry.tag && (
                            <span className="font-mono text-label-sm px-sm py-0.5 rounded-sm bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary">
                              {entry.tag}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-md shrink-0">
                          <span className="hidden sm:inline-flex items-center gap-sm font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                            {added.length > 0 && <span className="text-spectral-green">+{added.length} Added</span>}
                            {changed.length > 0 && <span className="text-accent-cyan">~{changed.length} Changed</span>}
                            {fixed.length > 0 && <span className="text-spectral-orange">!{fixed.length} Fixed</span>}
                          </span>
                          <span
                            className="release-chevron material-symbols-outlined text-title-lg text-light-text-muted dark:text-dark-text-muted"
                            aria-hidden="true"
                          >
                            expand_more
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-xs max-w-4xl">
                        <h3 className="font-headline text-title-lg sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
                          {entry.title}
                        </h3>
                        <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary text-pretty">
                          {entry.summary}
                        </p>
                      </div>
                    </button>

                    {/* Expandable Details */}
                    <div id={`${entry.id}-body`} className="release-details-wrap">
                      <div className="release-details-inner">
                        <div className="px-2xl pb-2xl pt-lg border-t border-light-border dark:border-dark-border flex flex-col gap-xl">
                          {showAdded && (
                            <div className="flex flex-col gap-sm">
                              <span className="inline-flex items-center gap-xs font-mono text-label-sm text-spectral-green uppercase tracking-wider">
                                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                  add_circle
                                </span>
                                Added
                              </span>
                              <ul className="flex flex-col gap-xs pl-5 list-disc marker:text-spectral-green font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                                {added.map((item) => (
                                  <li key={item}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {showChanged && (
                            <div className="flex flex-col gap-sm">
                              <span className="inline-flex items-center gap-xs font-mono text-label-sm text-accent-cyan uppercase tracking-wider">
                                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                  tune
                                </span>
                                Changed
                              </span>
                              <ul className="flex flex-col gap-xs pl-5 list-disc marker:text-accent-cyan font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                                {changed.map((item) => (
                                  <li key={item}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {showFixed && (
                            <div className="flex flex-col gap-sm">
                              <span className="inline-flex items-center gap-xs font-mono text-label-sm text-spectral-orange uppercase tracking-wider">
                                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                  build_circle
                                </span>
                                Fixed
                              </span>
                              <ul className="flex flex-col gap-xs pl-5 list-disc marker:text-spectral-orange font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                                {fixed.map((item) => (
                                  <li key={item}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Related Links & Copy Action */}
                          <div className="pt-md border-t border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-md">
                            {entry.relatedLinks && entry.relatedLinks.length > 0 ? (
                              <div className="flex items-center gap-sm flex-wrap">
                                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                                  Related:
                                </span>
                                {entry.relatedLinks.map((rl) => (
                                  <Link
                                    key={rl.to + rl.label}
                                    to={rl.to}
                                    className="nyrven-btn inline-flex items-center gap-xs px-md py-1 rounded-sm bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-accent-cyan/50"
                                  >
                                    <span>{rl.label}</span>
                                    <span
                                      className="material-symbols-outlined text-body-sm text-accent-cyan"
                                      aria-hidden="true"
                                    >
                                      arrow_forward
                                    </span>
                                  </Link>
                                ))}
                              </div>
                            ) : (
                              <span />
                            )}

                            <button
                              type="button"
                              onClick={() => handleCopyReleaseLink(entry)}
                              className="nyrven-btn inline-flex items-center gap-xs px-md py-1 rounded-sm bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
                            >
                              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                                link
                              </span>
                              <span>Copy Release Link</span>
                            </button>
                          </div>

                          {entry.notes && (
                            <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted italic bg-light-background-elevated dark:bg-dark-background-elevated px-md py-sm rounded border border-light-border dark:border-dark-border">
                              {entry.notes}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* PAGINATION / LOAD MORE */}
          {filteredEntries.length > visibleEntries.length && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-md pt-md pl-8 sm:pl-10">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="nyrven-btn inline-flex items-center justify-center gap-xs h-11 px-xl rounded bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                  expand_circle_down
                </span>
                <span>Load More Updates ({filteredEntries.length - visibleEntries.length} remaining)</span>
              </button>
              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                Showing {visibleEntries.length} of {filteredEntries.length} releases
              </span>
            </div>
          )}

          {/* NO SEARCH RESULTS STATE */}
          {entries.length > 0 && filteredEntries.length === 0 && (
            <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-4xl flex flex-col items-center text-center gap-md">
              <span className="w-12 h-12 rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center text-light-text-muted dark:text-dark-text-muted">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  search_off
                </span>
              </span>
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                No matching updates found
              </h3>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary max-w-md">
                Try another version number, keyword, or switch back to All Updates.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="nyrven-btn h-10 px-xl rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Clear search &amp; filters
              </button>
            </div>
          )}

          {/* CLEAN EMPTY STATE (WHEN NO ENTRIES EXIST) */}
          {entries.length === 0 && (
            <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong p-5xl flex flex-col items-center text-center gap-lg">
              <span className="w-14 h-14 rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center text-accent-cyan">
                <span className="material-symbols-outlined text-display-md" aria-hidden="true">
                  history
                </span>
              </span>
              <div className="flex flex-col gap-xs max-w-lg">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  No updates published yet
                </h2>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary text-pretty">
                  Release notes and platform changes will appear here as NYRVEN evolves.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-md pt-sm">
                <Link
                  to="/"
                  className="nyrven-primary-btn inline-flex items-center gap-xs h-10 px-xl rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                >
                  <span>Back to Home</span>
                </Link>
                <Link
                  to="/#tools"
                  className="nyrven-btn inline-flex items-center gap-xs h-10 px-xl rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                >
                  <span>Explore Useful Tools</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. RELATED DOCUMENTS & BOTTOM CTA */}
      <section className="reveal-section border-b border-light-border dark:border-dark-border bg-light-background dark:bg-dark-background">
        <div className="nyrven-container py-5xl flex flex-col gap-3xl">
          <div className="flex flex-col gap-xs">
            <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
              Related Documents
            </span>
            <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">
              Policies &amp; Studio Documentation
            </h2>
          </div>

          <div className="reveal-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-md">
            {RELATED_DOCS.map((doc) =>
              doc.current ? (
                <div
                  key={doc.title}
                  className="p-xl rounded-md bg-light-surface-raised dark:bg-dark-surface-raised border border-accent-cyan/50 flex flex-col gap-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                      {doc.icon}
                    </span>
                    <span className="font-mono text-label-sm px-xs py-0.5 rounded-sm bg-accent-cyan/10 text-accent-cyan">
                      Current
                    </span>
                  </div>
                  <span className="font-title text-title-md text-accent-cyan mt-xs">{doc.title}</span>
                  <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    {doc.subtitle}
                  </span>
                </div>
              ) : (
                <Link
                  key={doc.title}
                  to={doc.to}
                  className="nyrven-interactive-card p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong flex flex-col gap-xs"
                >
                  <span
                    className="card-icon-anim material-symbols-outlined text-title-md text-accent-cyan"
                    aria-hidden="true"
                  >
                    {doc.icon}
                  </span>
                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface mt-xs">
                    {doc.title}
                  </span>
                  <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                    {doc.subtitle}
                  </span>
                </Link>
              )
            )}
          </div>

          {/* Subtle Bottom Call-to-Action */}
          <div className="nyrven-interactive-card rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong p-3xl flex flex-col md:flex-row md:items-center justify-between gap-2xl">
            <div className="flex flex-col gap-xs max-w-xl">
              <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                Feedback &amp; Quality
              </span>
              <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Spotted something unexpected?
              </h3>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Share a bug report if you notice a regression, visual glitch, or broken tool behavior after an update.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-md shrink-0">
              <Link
                to="/report-bug"
                className="nyrven-primary-btn inline-flex items-center justify-center gap-xs h-11 px-xl rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  bug_report
                </span>
                <span>Report a Bug</span>
              </Link>
              <Link
                to="/"
                className="nyrven-btn inline-flex items-center justify-center gap-xs h-11 px-xl rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                <span>Explore NYRVEN</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
    </PublicShell>
  );
}

export default ChangelogPage;
