import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { ScrollProgressBar } from '@/components/shared';
import { FAQ_ITEMS } from '@/data';
import { PublicShell } from '@/layouts';

type FaqCategoryKey = 'all' | 'general' | 'projects' | 'tools' | 'credits' | 'privacy' | 'support';

interface CategoryTab {
  key: FaqCategoryKey;
  label: string;
}

const CATEGORY_TABS: CategoryTab[] = [
  { key: 'all', label: 'All (16)' },
  { key: 'general', label: 'General (2)' },
  { key: 'projects', label: 'Projects (3)' },
  { key: 'tools', label: 'Useful Tools (3)' },
  { key: 'credits', label: 'Accounts & Credits (4)' },
  { key: 'privacy', label: 'Privacy & Processing (2)' },
  { key: 'support', label: 'Support (2)' },
];

interface GroupMeta {
  key: Exclude<FaqCategoryKey, 'all'>;
  dataGroup: 'General' | 'Projects' | 'Useful Tools' | 'Accounts & Credits' | 'Privacy & Processing' | 'Support';
  eyebrow: string;
  title: string;
  description: string;
}

const GROUP_SECTIONS: GroupMeta[] = [
  {
    key: 'general',
    dataGroup: 'General',
    eyebrow: '01 · Overview',
    title: 'General',
    description: 'Studio purpose, structure, and what visitors can explore on NYRVEN.',
  },
  {
    key: 'projects',
    dataGroup: 'Projects',
    eyebrow: '02 · Software',
    title: 'Projects',
    description: 'Project availability, status labels, and dedicated detail pages.',
  },
  {
    key: 'tools',
    dataGroup: 'Useful Tools',
    eyebrow: '03 · Utilities',
    title: 'Useful Tools',
    description: 'Browser-based utility workspaces, pricing rules, and tool suggestions.',
  },
  {
    key: 'credits',
    dataGroup: 'Accounts & Credits',
    eyebrow: '04 · Wallet & Tiers',
    title: 'Accounts & Credits',
    description: 'Guest starter allowances, Daily Credits refill-to-cap behavior, and Purchased Credits.',
  },
  {
    key: 'privacy',
    dataGroup: 'Privacy & Processing',
    eyebrow: '05 · Data Handling',
    title: 'Privacy & Processing',
    description: 'Where tool operations run and how file retention disclosures are handled.',
  },
  {
    key: 'support',
    dataGroup: 'Support',
    eyebrow: '06 · Assistance',
    title: 'Support',
    description: 'Reporting bugs and supporting independent development on NYRVEN.',
  },
];

function renderFaqAnswerBody(id: string, fallback: string) {
  switch (id) {
    case 'faq-item-4':
      return (
        <div className="flex flex-col gap-sm">
          <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
            <span className="font-mono text-mono-sm text-spectral-green">ACTIVE</span> means the
            project is still maintained or monitored by the developer.
          </p>
          <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
            <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
              ENDED
            </span>{' '}
            means active monitoring or maintenance has stopped. It does not automatically mean the
            application is offline.
          </p>
        </div>
      );
    case 'faq-item-6':
      return (
        <div className="flex flex-col gap-sm">
          <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
            {fallback}
          </p>
          <span className="inline-flex w-fit rounded-sm border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-label-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">
            Editable policy · Final per-tool credit rules are configured per workspace
          </span>
        </div>
      );
    case 'faq-item-11':
      return (
        <div className="flex flex-col gap-sm">
          <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Daily Credits
            </span>{' '}
            are subject to the account&apos;s tier allowance and scheduled refill-to-cap behavior.
          </p>
          <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Purchased Credits
            </span>{' '}
            are stored separately and remain available permanently, subject to the platform&apos;s
            actual transaction and adjustment rules.
          </p>
        </div>
      );
    case 'faq-item-12':
      return (
        <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
          Daily Credits refill only up to the account&apos;s tier cap on the scheduled reset using{' '}
          <span className="font-mono text-mono-sm text-accent-cyan">WIB</span> (Western Indonesian
          Time), rather than stacking or adding the full cap on top of unused credits.
        </p>
      );
    case 'faq-item-14':
      return (
        <div className="flex flex-col gap-sm">
          <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
            {fallback}
          </p>
          <span className="inline-flex w-fit rounded-sm border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-label-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">
            Editable policy · Placeholder until retention behavior is confirmed
          </span>
        </div>
      );
    default:
      return (
        <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
          {fallback}
        </p>
      );
  }
}

export function FaqPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { reduceMotion } = useMotion();
  const location = useLocation();

  const [activeCategory, setActiveCategory] = useState<FaqCategoryKey>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(['faq-item-1']));

  usePageMotion(pageRef, [activeCategory, searchQuery]);

  // '/' keyboard focus shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // Hash anchor handling (e.g., from Global Search modal -> /faq#faq-item-11)
  useEffect(() => {
    const hashId = location.hash.replace(/^#/, '');
    if (!hashId) return;
    const matched = FAQ_ITEMS.find((item) => item.id === hashId);
    if (!matched) return;
    setActiveCategory('all');
    setSearchQuery('');
    setOpenIds((prev) => {
      const next = new Set(prev);
      next.add(matched.id);
      return next;
    });
    const timer = window.setTimeout(() => {
      const el = document.getElementById(matched.id);
      if (el) {
        el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [location.hash, reduceMotion]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GROUP_SECTIONS.map((group) => {
      if (activeCategory !== 'all' && activeCategory !== group.key) {
        return { group, items: [] };
      }
      const items = FAQ_ITEMS.filter((item) => {
        if (item.group !== group.dataGroup) return false;
        if (!q) return true;
        return (
          item.question.toLowerCase().includes(q) ||
          item.answer.toLowerCase().includes(q) ||
          (item.policyNote ? item.policyNote.toLowerCase().includes(q) : false)
        );
      });
      return { group, items };
    }).filter((entry) => entry.items.length > 0);
  }, [activeCategory, searchQuery]);

  const visibleCount = useMemo(
    () => filteredGroups.reduce((acc, g) => acc + g.items.length, 0),
    [filteredGroups],
  );

  const isFiltered = searchQuery.trim().length > 0 || activeCategory !== 'all';

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setActiveCategory('all');
  };

  return (
    <PublicShell>
      <ScrollProgressBar />

      <div ref={pageRef}>
        {/* 2. PAGE HEADER */}
        <section className="relative overflow-hidden border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background">
          {/* Restrained Spectral Pixel Cluster Backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mx-auto max-w-[1240px] px-xl sm:px-2xl"
          >
            <div className="absolute right-8 top-12 grid grid-cols-6 gap-2 opacity-25">
              <span className="pixel-twinkle h-2.5 w-2.5 rounded-sm bg-spectral-cyan" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="pixel-twinkle pixel-twinkle-delay-1 h-2.5 w-2.5 rounded-sm bg-spectral-purple" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="pixel-twinkle pixel-twinkle-delay-2 h-2.5 w-2.5 rounded-sm bg-spectral-magenta" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="pixel-twinkle pixel-twinkle-delay-3 h-2.5 w-2.5 rounded-sm bg-spectral-blue" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="pixel-twinkle pixel-twinkle-delay-1 h-2.5 w-2.5 rounded-sm bg-spectral-green" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="pixel-twinkle pixel-twinkle-delay-2 h-2.5 w-2.5 rounded-sm bg-spectral-yellow" />
            </div>
          </div>

          <div className="relative mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg pb-4xl pt-3xl sm:px-2xl">
            {/* Breadcrumb + Back Link */}
            <div className="hero-enter-1 flex flex-wrap items-center justify-between gap-lg">
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-sm font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted"
              >
                <Link
                  to="/"
                  className="transition-colors hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  Home
                </Link>
                <span aria-hidden="true">/</span>
                <span className="text-light-on-surface dark:text-dark-on-surface">FAQ</span>
              </nav>

              <Link
                to="/"
                className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border bg-light-surface px-md py-xs font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to Home</span>
              </Link>
            </div>

            {/* Title & Supporting Copy */}
            <div className="flex max-w-4xl flex-col gap-md">
              <div className="hero-enter-2 flex flex-col gap-sm">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  Knowledge &amp; Reference
                </span>
                <h1 className="font-headline text-display-xl-mobile tracking-tight text-balance text-light-on-background dark:text-dark-primary md:text-display-xl">
                  Frequently Asked Questions
                </h1>
                <p className="font-headline text-headline-lg-mobile text-balance text-light-text-secondary dark:text-dark-text-secondary md:text-headline-lg">
                  A few things worth knowing about NYRVEN.
                </p>
              </div>

              <p className="hero-enter-3 max-w-prose text-pretty font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary">
                Find answers about the studio, projects, useful tools, and how the platform works.
              </p>
            </div>

            {/* 3. FAQ SEARCH & CATEGORY FILTERS */}
            <div className="hero-enter-4 flex flex-col gap-lg pt-sm">
              {/* Search Bar Row */}
              <div className="flex flex-wrap items-center justify-between gap-lg">
                <div className="relative min-w-[260px] max-w-2xl flex-1">
                  <span
                    className="material-symbols-outlined pointer-events-none absolute left-lg top-1/2 -translate-y-1/2 text-title-md text-light-text-muted dark:text-dark-text-muted"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    ref={searchInputRef}
                    id="faq-search-input"
                    type="search"
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search for a question..."
                    aria-label="Search for a question"
                    className="h-12 w-full rounded-md border border-light-border-strong bg-light-surface pl-12 pr-24 font-body text-body-md text-light-on-surface placeholder:text-light-text-muted transition-colors focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/25 dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-text-muted"
                  />
                  <div className="absolute right-md top-1/2 flex -translate-y-1/2 items-center gap-xs">
                    {searchQuery.trim().length > 0 ? (
                      <button
                        type="button"
                        id="faq-search-clear"
                        aria-label="Clear search"
                        onClick={() => {
                          setSearchQuery('');
                          searchInputRef.current?.focus();
                        }}
                        className="nyrven-btn inline-flex h-7 w-7 items-center justify-center rounded-sm border border-light-border bg-light-surface-raised text-light-text-secondary dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-secondary"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          close
                        </span>
                      </button>
                    ) : null}
                    <kbd className="rounded-sm border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-mono-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">
                      /
                    </kbd>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-sm">
                  <span
                    id="faq-result-count"
                    className="font-mono text-mono-sm tabular-nums text-light-text-muted dark:text-dark-text-muted"
                  >
                    {isFiltered
                      ? `${visibleCount} matching ${visibleCount === 1 ? 'question' : 'questions'}`
                      : `${visibleCount} questions`}
                  </span>
                </div>
              </div>

              {/* Compact Category Filters */}
              <div
                className="flex flex-wrap items-center gap-sm"
                role="tablist"
                aria-label="FAQ categories"
              >
                {CATEGORY_TABS.map((tab) => {
                  const active = activeCategory === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveCategory(tab.key)}
                      className={
                        active
                          ? 'faq-cat-btn nyrven-btn rounded border border-accent-cyan bg-light-surface-raised px-md py-xs font-mono text-mono-sm text-accent-cyan dark:bg-dark-surface-raised'
                          : 'faq-cat-btn nyrven-btn rounded border border-light-border bg-light-surface px-md py-xs font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
                      }
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 4. FAQ CONTENT (6 Categories · 16 Custom Accordions) */}
        <section className="border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-4xl px-lg py-5xl sm:px-2xl">
            {/* Empty Search State */}
            {visibleCount === 0 ? (
              <div
                id="faq-empty-state"
                className="flex flex-col items-center gap-md rounded-lg border border-light-border-strong bg-light-surface p-3xl text-center dark:border-dark-border-strong dark:bg-dark-surface"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                  <span
                    className="material-symbols-outlined text-headline-md text-light-text-muted dark:text-dark-text-muted"
                    aria-hidden="true"
                  >
                    search_off
                  </span>
                </span>
                <div className="flex max-w-md flex-col gap-xs">
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    No matching questions found
                  </h2>
                  <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Try a different keyword or reset the active category filter to view all 16
                    questions.
                  </p>
                </div>
                <button
                  type="button"
                  id="faq-reset-filters-btn"
                  onClick={clearAllFilters}
                  className="nyrven-btn rounded border border-light-border-strong bg-light-surface-raised px-lg py-sm font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
                >
                  Clear search &amp; filters
                </button>
              </div>
            ) : (
              filteredGroups.map(({ group, items }, idx) => (
                <div
                  key={group.key}
                  className={`faq-group reveal-section grid grid-cols-1 items-start gap-2xl lg:grid-cols-12 lg:gap-3xl ${
                    idx > 0
                      ? 'border-t border-light-border pt-3xl dark:border-dark-border'
                      : ''
                  }`}
                >
                  <div className="flex flex-col gap-xs lg:sticky lg:top-24 lg:col-span-4">
                    <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                      {group.eyebrow}
                    </span>
                    <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">
                      {group.title}
                    </h2>
                    <p className="text-pretty font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {group.description}
                    </p>
                  </div>

                  <div className="reveal-stagger flex flex-col gap-md lg:col-span-8">
                    {items.map((item) => {
                      const isOpen = openIds.has(item.id);
                      const num = item.id.replace('faq-item-', '');
                      return (
                        <article
                          key={item.id}
                          id={item.id}
                          data-open={isOpen ? 'true' : 'false'}
                          className={`faq-item nyrven-interactive-card scroll-mt-24 rounded-md border bg-light-surface dark:bg-dark-surface ${
                            isOpen
                              ? 'border-accent-cyan/50'
                              : 'border-light-border hover:border-light-border-strong dark:border-dark-border dark:hover:border-dark-border-strong'
                          }`}
                        >
                          <button
                            type="button"
                            id={`faq-btn-${num}`}
                            aria-expanded={isOpen}
                            aria-controls={`faq-ans-${num}`}
                            onClick={() => toggleItem(item.id)}
                            className="faq-trigger flex w-full items-center justify-between gap-lg rounded-md px-xl py-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
                          >
                            <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                              {item.question}
                            </span>
                            <span
                              className={`faq-chevron material-symbols-outlined shrink-0 text-title-lg ${
                                isOpen
                                  ? 'text-accent-cyan'
                                  : 'text-light-text-muted dark:text-dark-text-muted'
                              }`}
                              aria-hidden="true"
                            >
                              expand_more
                            </span>
                          </button>

                          <div
                            id={`faq-ans-${num}`}
                            role="region"
                            aria-labelledby={`faq-btn-${num}`}
                            className="faq-answer-wrap"
                          >
                            <div className="faq-answer-inner">
                              <div className="border-t border-light-border px-xl pb-xl pt-xs dark:border-dark-border">
                                {renderFaqAnswerBody(item.id, item.answer)}
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* 5. CLOSING HELP CTA */}
        <section className="bg-light-background dark:bg-dark-background">
          <div className="reveal-section mx-auto max-w-[1240px] px-lg py-5xl sm:px-2xl">
            <div className="nyrven-interactive-card flex flex-col items-start justify-between gap-xl rounded-lg border border-light-border-strong bg-light-surface p-2xl dark:border-dark-border-strong dark:bg-dark-surface md:flex-row md:items-center md:gap-2xl md:p-3xl">
              <div className="flex max-w-2xl flex-col gap-xs">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  Direct Channels
                </span>
                <h2 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface md:text-headline-lg">
                  Still need help?
                </h2>
                <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  If your question is not covered here, send us a report or get in touch through the
                  available contact channels.
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-md">
                <Link
                  to="/report-bug"
                  id="cta-report-bug-btn"
                  className="nyrven-btn inline-flex items-center gap-sm rounded border border-light-border-strong bg-light-surface-raised px-xl py-md font-label text-label-lg text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
                >
                  <span
                    className="material-symbols-outlined text-title-md text-spectral-orange"
                    aria-hidden="true"
                  >
                    bug_report
                  </span>
                  <span>Report a Bug</span>
                </Link>

                <a
                  href="mailto:nyrven.project@gmail.com"
                  id="cta-contact-btn"
                  className="nyrven-primary-btn inline-flex items-center gap-sm rounded bg-light-primary px-xl py-md font-label text-label-lg text-light-on-primary hover:bg-dark-surface-raised hover:text-dark-on-surface dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  <span>Contact</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    north_east
                  </span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
