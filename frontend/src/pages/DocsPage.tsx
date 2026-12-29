import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';
import { DEFAULT_DOCS_CMS, fetchDocsCmsConfig } from '@/services/stage3';
import type { DocsCmsConfigDocument } from '@/types/auth';

interface DocSectionMeta {
  id: string;
  title: string;
  navLabel: string;
  searchText: string;
}

const DOC_SECTION_META: DocSectionMeta[] = [
  {
    id: 'doc-introduction',
    title: 'Welcome to NYRVEN',
    navLabel: 'Introduction',
    searchText:
      '01 Getting Started Welcome to NYRVEN independent digital space software projects mini projects creative experiments useful browser-based tools What you can explore Software Projects Mini Projects Useful Tools Documentation and Updates Developer Support',
  },
  {
    id: 'doc-projects',
    title: 'Explore Projects',
    navLabel: 'Projects',
    searchText:
      '02 Explore NYRVEN Explore Projects internal detail page purpose requirements scope external domain Visitor flow Visit Project Project identity status version category platform overview features how it works preview gallery technical information limitations updates destination',
  },
  {
    id: 'doc-mini-projects',
    title: 'Discover Mini Projects',
    navLabel: 'Mini Projects',
    searchText:
      '03 Explore NYRVEN Discover Mini Projects smaller standalone creations internal inspection Visitor flow Open Mini Project Visit Mini Project ENDED status active monitoring maintenance offline URL',
  },
  {
    id: 'doc-useful-tools',
    title: 'Useful Tools',
    navLabel: 'Useful Tools',
    searchText:
      '04 Explore NYRVEN Useful Tools searchable collection browser-based utilities Image Tools Image Converter Image Compressor Image Resizer Image Cropper Color Palette Extractor Document PDF Tools PDF Merger PDF Splitter PDF Compressor Markdown to PDF Video Audio Tools Video Converter Video Trimmer Audio Converter GIF Optimizer Developer Text Tools JSON Formatter Base64 Encoder Decoder UUID Generator Text Diff Checker Regex Tester AVAILABLE COMING SOON',
  },
  {
    id: 'doc-status-labels',
    title: 'Understanding Status Labels',
    navLabel: 'Status Labels',
    searchText:
      '05 Reference Understanding Status Labels standardized status labels ACTIVE ENDED AVAILABLE COMING SOON active monitoring maintenance implementation tested',
  },
  {
    id: 'doc-privacy-processing',
    title: 'Privacy and File Processing',
    navLabel: 'Privacy & File Processing',
    searchText:
      '06 Reference Privacy and File Processing uploaded files Browser-local processing server-side processing retention information supported formats file-size limits Privacy Policy Terms of Service License',
  },
  {
    id: 'doc-support',
    title: 'Support NYRVEN',
    navLabel: 'Support',
    searchText:
      '07 More Support NYRVEN ongoing independent development QRIS Sociabuzz PayPal Developer Support Report a Bug',
  },
  {
    id: 'doc-changelog',
    title: 'Changelog',
    navLabel: 'Changelog',
    searchText:
      '08 More Changelog published releases documented updates Release entry structure Version release label Release date Summary Added Changed Fixed Optional release tag View Changelog',
  },
];

interface SearchMatch {
  id: string;
  title: string;
  navLabel: string;
  snippet: string;
}

function HighlightedMatch({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={`${idx}-${part}`}
            className="rounded-sm bg-accent-cyan/20 px-0.5 text-accent-cyan"
          >
            {part}
          </mark>
        ) : (
          <span key={`${idx}-${part}`}>{part}</span>
        ),
      )}
    </>
  );
}

export function DocsPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { reduceMotion } = useMotion();
  const location = useLocation();

  usePageMotion(pageRef);

  const [activeId, setActiveId] = useState<string>('doc-introduction');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [docsCms, setDocsCms] = useState<DocsCmsConfigDocument>(DEFAULT_DOCS_CMS);

  useEffect(() => {
    let active = true;
    void fetchDocsCmsConfig().then((cfg) => {
      if (active) setDocsCms(cfg);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeIndex = useMemo(
    () => Math.max(0, DOC_SECTION_META.findIndex((s) => s.id === activeId)),
    [activeId],
  );
  const prevSection = DOC_SECTION_META[activeIndex - 1] ?? null;
  const nextSection = DOC_SECTION_META[activeIndex + 1] ?? null;

  const searchMatches = useMemo<SearchMatch[]>(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    const qLower = q.toLowerCase();
    const matches: SearchMatch[] = [];

    DOC_SECTION_META.forEach((sec) => {
      const domEl = pageRef.current?.querySelector<HTMLElement>(`#${sec.id}`);
      const bodyText = (domEl?.textContent || sec.searchText).replace(/\s+/g, ' ').trim();
      const titleIdx = sec.title.toLowerCase().indexOf(qLower);
      const bodyIdx = bodyText.toLowerCase().indexOf(qLower);

      if (titleIdx !== -1 || bodyIdx !== -1) {
        let snippet = '';
        if (bodyIdx !== -1) {
          const start = Math.max(0, bodyIdx - 35);
          const end = Math.min(bodyText.length, bodyIdx + q.length + 75);
          snippet =
            (start > 0 ? '...' : '') +
            bodyText.slice(start, end) +
            (end < bodyText.length ? '...' : '');
        } else {
          snippet = bodyText.slice(0, 110);
        }
        matches.push({
          id: sec.id,
          title: sec.title,
          navLabel: sec.navLabel,
          snippet,
        });
      }
    });

    return matches;
  }, [searchQuery]);

  const navigateToSection = useCallback(
    (id: string) => {
      setActiveId(id);
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    },
    [reduceMotion],
  );

  // Hash deep link handling
  useEffect(() => {
    const hashId = location.hash.replace(/^#/, '');
    if (!hashId) return;
    if (DOC_SECTION_META.some((s) => s.id === hashId)) {
      const timer = window.setTimeout(() => {
        navigateToSection(hashId);
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [location.hash, navigateToSection]);

  // Scroll-spy for Documentation sidebar & Prev/Next footer
  useEffect(() => {
    let ticking = false;
    const updateActiveFromScroll = () => {
      let current = DOC_SECTION_META[0].id;
      for (const sec of DOC_SECTION_META) {
        const el = document.getElementById(sec.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= 180) {
          current = sec.id;
        }
      }
      setActiveId(current);
      ticking = false;
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateActiveFromScroll);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // '/' shortcut and click-outside to close docs search dropdown
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    };

    const onClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        e.target instanceof Node &&
        !searchContainerRef.current.contains(e.target)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onClickOutside);
    };
  }, []);

  const navLinkClass = (id: string) =>
    activeId === id
      ? 'docs-nav-link py-xs pl-sm border-l-2 border-accent-cyan font-body text-body-sm text-accent-cyan font-medium transition-colors'
      : 'docs-nav-link py-xs pl-sm border-l-2 border-transparent font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors';

  return (
    <PublicShell>
      <ScrollProgressBar />

      <div ref={pageRef}>
        {/* 2. COMPACT DOCUMENTATION PAGE HEADER */}
        <section className="relative border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background">
          {/* Restrained Spectral Pixel Cluster Backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mx-auto max-w-[1240px] overflow-hidden px-xl sm:px-2xl"
          >
            <div className="absolute right-8 top-10 grid grid-cols-6 gap-2 opacity-25">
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

          <div className="relative mx-auto flex max-w-[1240px] flex-col gap-xl px-lg pb-3xl pt-3xl sm:px-2xl">
            {/* Breadcrumb + Back Link */}
            <div className="hero-enter-1 flex flex-wrap items-center justify-between gap-lg">
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-sm font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted"
              >
                <Link
                  to="/"
                  className="transition-colors hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  Home
                </Link>
                <span aria-hidden="true">/</span>
                <span className="text-light-on-surface dark:text-dark-on-surface">
                  Documentation
                </span>
              </nav>

              <Link
                to="/"
                className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border bg-light-surface px-md py-xs font-mono text-label-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to Home</span>
              </Link>
            </div>

            {/* Compact Heading & Scoped Documentation Search */}
            <div className="flex flex-wrap items-end justify-between gap-2xl">
              <div className="flex max-w-2xl flex-col gap-sm">
                <span className="hero-enter-2 font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  NYRVEN DOCUMENTATION
                </span>
                <h1 className="hero-enter-2 font-headline text-display-lg-mobile tracking-tight text-balance text-light-on-background dark:text-dark-primary md:text-display-lg">
                  Documentation
                </h1>
                <p className="hero-enter-3 max-w-prose text-pretty font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary">
                  Everything you need to understand NYRVEN, explore its projects, and make use of
                  its tools.
                </p>
              </div>

              {/* Dedicated Documentation Search Field (Scoped to Docs Content) */}
              <div ref={searchContainerRef} className="hero-enter-4 relative z-30 w-full max-w-md">
                <div className="relative">
                  <span
                    className="material-symbols-outlined pointer-events-none absolute left-lg top-1/2 -translate-y-1/2 text-title-md text-light-text-muted dark:text-dark-text-muted"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    ref={searchInputRef}
                    id="docs-search-input"
                    type="search"
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSearchQuery(next);
                      setSelectedIdx(0);
                      setDropdownOpen(next.trim().length > 0);
                    }}
                    onFocus={() => {
                      if (searchQuery.trim().length > 0) setDropdownOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setDropdownOpen(false);
                        return;
                      }
                      if (!searchMatches.length) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setSelectedIdx((prev) => (prev + 1) % searchMatches.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setSelectedIdx(
                          (prev) => (prev - 1 + searchMatches.length) % searchMatches.length,
                        );
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        const chosen = searchMatches[selectedIdx] ?? searchMatches[0];
                        if (chosen) {
                          setDropdownOpen(false);
                          navigateToSection(chosen.id);
                        }
                      }
                    }}
                    placeholder="Search documentation..."
                    aria-label="Search documentation"
                    aria-expanded={dropdownOpen}
                    aria-controls="docs-search-results"
                    className="h-12 w-full rounded-md border border-light-border-strong bg-light-surface pl-12 pr-24 font-body text-body-md text-light-on-surface placeholder:text-light-text-muted transition-colors focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/25 dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-text-muted"
                  />
                  <div className="absolute right-md top-1/2 flex -translate-y-1/2 items-center gap-xs">
                    {searchQuery.trim().length > 0 ? (
                      <button
                        type="button"
                        id="docs-search-clear"
                        aria-label="Clear documentation search"
                        onClick={() => {
                          setSearchQuery('');
                          setDropdownOpen(false);
                          setSelectedIdx(0);
                          searchInputRef.current?.focus();
                        }}
                        className="nyrven-btn inline-flex h-7 w-7 items-center justify-center rounded-sm border border-light-border bg-light-surface-raised text-light-text-secondary dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-secondary"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          close
                        </span>
                      </button>
                    ) : null}
                    <kbd className="rounded-sm border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-label-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">
                      /
                    </kbd>
                  </div>
                </div>

                {/* Live Documentation Search Suggestions Dropdown */}
                {dropdownOpen ? (
                  <div
                    id="docs-search-results"
                    role="listbox"
                    aria-label="Documentation search results"
                    className="absolute left-0 right-0 mt-2 max-h-96 overflow-y-auto overflow-hidden rounded-md border border-light-border-strong bg-light-surface shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
                  >
                    {searchMatches.length === 0 ? (
                      <div className="flex flex-col items-center gap-xs p-lg text-center">
                        <span
                          className="material-symbols-outlined text-title-lg text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          search_off
                        </span>
                        <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          No documentation results found.
                        </span>
                      </div>
                    ) : (
                      searchMatches.map((m, idx) => {
                        const selected = idx === selectedIdx;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setDropdownOpen(false);
                              navigateToSection(m.id);
                            }}
                            className={`flex w-full flex-col gap-0.5 border-b border-light-border p-md text-left transition-colors last:border-b-0 dark:border-dark-border ${
                              selected
                                ? 'bg-light-surface-raised dark:bg-dark-surface-raised'
                                : 'hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-sm">
                              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                                <HighlightedMatch text={m.title} query={searchQuery} />
                              </span>
                              <span className="shrink-0 font-mono text-label-sm text-accent-cyan">
                                {m.navLabel}
                              </span>
                            </div>
                            <span className="line-clamp-2 font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                              <HighlightedMatch text={m.snippet} query={searchQuery} />
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {/* 3. TWO-COLUMN DOCUMENTATION WORKSPACE (Sidebar 240px + Article) */}
        <section className="border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background">
          <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-2xl px-lg py-4xl sm:px-2xl lg:flex-row lg:gap-3xl">
            {/* LEFT COLUMN: Sticky Documentation Sidebar (240px on desktop) */}
            <aside
              aria-label="Documentation Navigation"
              className="hero-enter-3 flex w-full shrink-0 flex-col gap-xl border-b border-light-border pb-xl dark:border-dark-border lg:sticky lg:top-24 lg:w-[240px] lg:border-b-0 lg:border-r lg:pb-0 lg:pr-xl"
            >
              {/* Group 1: Getting Started */}
              <div className="flex flex-col gap-xs">
                <span className="px-sm font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Getting Started
                </span>
                <a
                  href="#doc-introduction"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToSection('doc-introduction');
                  }}
                  className={navLinkClass('doc-introduction')}
                >
                  1. Introduction
                </a>
              </div>

              {/* Group 2: Explore NYRVEN */}
              <div className="flex flex-col gap-xs">
                <span className="px-sm font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Explore NYRVEN
                </span>
                <a
                  href="#doc-projects"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToSection('doc-projects');
                  }}
                  className={navLinkClass('doc-projects')}
                >
                  2. Projects
                </a>
                <a
                  href="#doc-mini-projects"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToSection('doc-mini-projects');
                  }}
                  className={navLinkClass('doc-mini-projects')}
                >
                  3. Mini Projects
                </a>
                <a
                  href="#doc-useful-tools"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToSection('doc-useful-tools');
                  }}
                  className={navLinkClass('doc-useful-tools')}
                >
                  4. Useful Tools
                </a>
              </div>

              {/* Group 3: Reference */}
              <div className="flex flex-col gap-xs">
                <span className="px-sm font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Reference
                </span>
                <a
                  href="#doc-status-labels"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToSection('doc-status-labels');
                  }}
                  className={navLinkClass('doc-status-labels')}
                >
                  5. Status Labels
                </a>
                <a
                  href="#doc-privacy-processing"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToSection('doc-privacy-processing');
                  }}
                  className={navLinkClass('doc-privacy-processing')}
                >
                  6. Privacy &amp; File Processing
                </a>
              </div>

              {/* Group 4: More */}
              <div className="flex flex-col gap-xs">
                <span className="px-sm font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  More
                </span>
                <a
                  href="#doc-support"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToSection('doc-support');
                  }}
                  className={navLinkClass('doc-support')}
                >
                  7. Support
                </a>
                <a
                  href="#doc-changelog"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToSection('doc-changelog');
                  }}
                  className={navLinkClass('doc-changelog')}
                >
                  8. Changelog
                </a>
              </div>

              {/* Related Documents */}
              <div className="flex flex-col gap-sm border-t border-light-border pt-lg dark:border-dark-border">
                <span className="px-sm font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Related Documents
                </span>
                <div className="flex flex-col gap-xs">
                  <Link
                    to="/terms"
                    className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface px-sm py-xs text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Terms of Service</span>
                    <span
                      className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/license"
                    className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface px-sm py-xs text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>License</span>
                    <span
                      className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/privacy"
                    className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface px-sm py-xs text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Privacy Policy</span>
                    <span
                      className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/changelog"
                    className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface px-sm py-xs text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Changelog</span>
                    <span
                      className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/docs"
                    aria-current="page"
                    className="nyrven-btn flex items-center justify-between rounded border border-accent-cyan/40 bg-light-surface px-sm py-xs text-body-sm text-accent-cyan dark:bg-dark-surface"
                  >
                    <span>Documents</span>
                    <span className="font-mono text-label-sm text-accent-cyan">Current</span>
                  </Link>
                </div>
              </div>
            </aside>

            {/* RIGHT COLUMN: Main Documentation Article */}
            <article className="hero-enter-4 flex min-w-0 max-w-3xl flex-1 flex-col gap-4xl">
              {/* SECTION 01: INTRODUCTION */}
              <section id="doc-introduction" className="scroll-mt-24 flex flex-col gap-lg">
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    01 · Getting Started
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    Welcome to NYRVEN
                  </h2>
                </div>

                <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  NYRVEN is an independent digital space for software projects, mini projects,
                  creative experiments, and useful browser-based tools. Everything on the platform
                  is organized so visitors can inspect what each creation does before using it.
                </p>

                {docsCms.introBannerNote && (
                  <div className="rounded-md border border-accent-cyan/30 bg-accent-cyan/5 px-lg py-md font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <span className="mr-xs font-mono text-[11px] uppercase text-accent-cyan">
                      Studio Note (v{docsCms.version}):
                    </span>
                    {docsCms.introBannerNote}
                  </div>
                )}

                {/* Compact Static Terminal Identity Accent */}
                <div className="flex items-center justify-between gap-md rounded-md border border-light-border bg-light-surface px-lg py-md dark:border-dark-border dark:bg-dark-surface">
                  <div className="flex items-center gap-sm font-mono text-label-sm">
                    <span className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="h-2 w-2 rounded-full bg-spectral-red/80" />
                      <span className="h-2 w-2 rounded-full bg-spectral-yellow/80" />
                      <span className="h-2 w-2 rounded-full bg-spectral-green/80" />
                    </span>
                    <span className="ml-xs text-light-text-muted dark:text-dark-text-muted">
                      ~/
                    </span>
                    <span className="text-light-on-surface dark:text-dark-on-surface">
                      nyrven / documentation
                    </span>
                  </div>
                  <span className="font-mono text-label-sm text-accent-cyan">READABLE GUIDE</span>
                </div>

                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    What you can explore
                  </h3>
                  <ul className="flex list-disc flex-col gap-xs pl-lg font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    <li>
                      <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                        Software Projects
                      </span>{' '}
                      — Full-scale applications with dedicated detail pages and external
                      destinations.
                    </li>
                    <li>
                      <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                        Mini Projects
                      </span>{' '}
                      — Smaller standalone creations and focused experiments.
                    </li>
                    <li>
                      <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                        Useful Tools
                      </span>{' '}
                      — A searchable collection of browser-based utilities for everyday digital
                      work.
                    </li>
                    <li>
                      <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                        Documentation and Updates
                      </span>{' '}
                      — Reference guides and published release history.
                    </li>
                    <li>
                      <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                        Developer Support
                      </span>{' '}
                      — Direct channels to report issues or support independent development.
                    </li>
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-sm pt-xs">
                  <Link
                    to="/#projects"
                    className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border-strong bg-light-surface px-md py-xs font-mono text-label-sm text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Projects</span>
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/#mini-projects"
                    className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border-strong bg-light-surface px-md py-xs font-mono text-label-sm text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Mini Projects</span>
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/#tools"
                    className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border-strong bg-light-surface px-md py-xs font-mono text-label-sm text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Useful Tools</span>
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </section>

              {/* SECTION 02: PROJECTS */}
              <section
                id="doc-projects"
                className="reveal-section flex scroll-mt-24 flex-col gap-lg border-t border-light-border pt-4xl dark:border-dark-border"
              >
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    02 · Explore NYRVEN
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    Explore Projects
                  </h2>
                </div>

                <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  Each major software project on NYRVEN has an internal detail page so visitors can
                  understand its purpose, requirements, and scope before opening its external
                  domain.
                </p>

                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Visitor flow
                  </h3>
                  <ol className="flex list-decimal flex-col gap-xs pl-lg font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    <li>Browse available projects from the NYRVEN Home catalogue.</li>
                    <li>Open a project card to view its internal detail page.</li>
                    <li>
                      Read the project&apos;s overview, purpose, features, and available technical
                      information.
                    </li>
                    <li>
                      Open the external project destination using its{' '}
                      <span className="rounded-sm border border-light-border bg-light-surface-raised px-xs py-0.5 font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                        Visit Project
                      </span>{' '}
                      action when a valid destination is provided.
                    </li>
                  </ol>
                </div>

                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    What a Project detail page may contain
                  </h3>
                  <ul className="grid list-disc grid-cols-1 gap-x-xl gap-y-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2">
                    <li>Project identity and summary</li>
                    <li>Status, version, category, and platform</li>
                    <li>Overview and purpose</li>
                    <li>Functions and features</li>
                    <li>How it works</li>
                    <li>Preview gallery when available</li>
                    <li>Technical information and limitations when known</li>
                    <li>Updates and development notes</li>
                    <li className="sm:col-span-2">External project destination</li>
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-sm pt-xs">
                  <Link
                    to="/#projects"
                    className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border-strong bg-light-surface px-md py-xs font-mono text-label-sm text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Explore Projects</span>
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/projects/nyrven-studio-core"
                    className="px-sm font-mono text-label-sm text-light-text-secondary transition-colors hover:text-accent-cyan dark:text-dark-text-secondary"
                  >
                    View Project Detail Template →
                  </Link>
                </div>
              </section>

              {/* SECTION 03: MINI PROJECTS */}
              <section
                id="doc-mini-projects"
                className="reveal-section flex scroll-mt-24 flex-col gap-lg border-t border-light-border pt-4xl dark:border-dark-border"
              >
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    03 · Explore NYRVEN
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    Discover Mini Projects
                  </h2>
                </div>

                <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  Mini Projects are smaller standalone creations showcased independently from major
                  Projects. They follow the same principle of clear internal inspection before
                  launching an external destination.
                </p>

                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Visitor flow
                  </h3>
                  <ol className="flex list-decimal flex-col gap-xs pl-lg font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    <li>Browse Mini Projects on NYRVEN.</li>
                    <li>Open an individual detail page to inspect its scope.</li>
                    <li>
                      Read its purpose and available features, along with usage instructions,
                      preview/demo, requirements, and technical notes when those details are
                      available.
                    </li>
                    <li>
                      Follow the configured destination through{' '}
                      <span className="rounded-sm border border-light-border bg-light-surface-raised px-xs py-0.5 font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                        Open Mini Project
                      </span>{' '}
                      or{' '}
                      <span className="rounded-sm border border-light-border bg-light-surface-raised px-xs py-0.5 font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                        Visit Mini Project
                      </span>
                      .
                    </li>
                  </ol>
                </div>

                <div className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span
                    className="material-symbols-outlined mt-0.5 shrink-0 text-title-md text-light-text-muted dark:text-dark-text-muted"
                    aria-hidden="true"
                  >
                    info
                  </span>
                  <p className="text-pretty font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    For ended entries, the detail page clearly displays the{' '}
                    <span className="font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      ENDED
                    </span>{' '}
                    status. An ended status means active monitoring or maintenance has stopped—it
                    does not assume the destination is offline if the URL remains valid.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-sm pt-xs">
                  <Link
                    to="/#mini-projects"
                    className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border-strong bg-light-surface px-md py-xs font-mono text-label-sm text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Explore Mini Projects</span>
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/mini-projects/voxel-grid-bg"
                    className="px-sm font-mono text-label-sm text-light-text-secondary transition-colors hover:text-accent-cyan dark:text-dark-text-secondary"
                  >
                    View Mini Project Detail Template →
                  </Link>
                </div>
              </section>

              {/* SECTION 04: USEFUL TOOLS */}
              <section
                id="doc-useful-tools"
                className="reveal-section flex scroll-mt-24 flex-col gap-lg border-t border-light-border pt-4xl dark:border-dark-border"
              >
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    04 · Explore NYRVEN
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    Useful Tools
                  </h2>
                </div>

                <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  NYRVEN provides a searchable collection of browser-based utilities for everyday
                  digital work, organized across four core categories. The listings below are
                  catalogue examples, not claims that every tool is already operational.
                </p>

                {/* 4 Tool Categories Overview */}
                <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
                  <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                      Image Tools
                    </span>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Examples: Image Converter, Image Compressor, Image Resizer, Image Cropper, and
                      Color Palette Extractor.
                    </p>
                  </div>
                  <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                      Document &amp; PDF Tools
                    </span>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Examples: PDF Merger, PDF Splitter, PDF Compressor, and Markdown to PDF.
                    </p>
                  </div>
                  <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                      Video &amp; Audio Tools
                    </span>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Examples: Video Converter, Video Trimmer, Audio Converter, and GIF Optimizer.
                    </p>
                  </div>
                  <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                      Developer &amp; Text Tools
                    </span>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Examples: JSON Formatter, Base64 Encoder / Decoder, UUID Generator, Text Diff
                      Checker, and Regex Tester.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    General visitor flow
                  </h3>
                  <ol className="flex list-decimal flex-col gap-xs pl-lg font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    <li>Find a tool through search or category filters.</li>
                    <li>Open its dedicated workspace.</li>
                    <li>Provide the required input.</li>
                    <li>Adjust only the options supported by that tool.</li>
                    <li>Review the result and download or copy the output when supported.</li>
                  </ol>
                </div>

                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Important notes
                  </h3>
                  <ul className="flex list-disc flex-col gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <li>
                      Each tool has a workspace suited to its actual function—image, document,
                      video/audio, and developer/text tools do not all use the same interface.
                    </li>
                    <li>
                      Tools are only labeled{' '}
                      <span className="font-mono text-label-sm text-accent-cyan">AVAILABLE</span>{' '}
                      when their implementation has been completed and tested.
                    </li>
                    <li>
                      Tools that are not yet supported may display{' '}
                      <span className="font-mono text-label-sm text-spectral-orange">
                        COMING SOON
                      </span>
                      .
                    </li>
                    <li>
                      File limits, supported formats, processing method, and privacy information are
                      shown accurately per workspace.
                    </li>
                  </ul>
                </div>

                <div className="pt-xs">
                  <Link
                    to="/#tools"
                    className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border-strong bg-light-surface px-md py-xs font-mono text-label-sm text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>Explore Useful Tools</span>
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </section>

              {/* SECTION 05: STATUS LABELS */}
              <section
                id="doc-status-labels"
                className="reveal-section flex scroll-mt-24 flex-col gap-lg border-t border-light-border pt-4xl dark:border-dark-border"
              >
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    05 · Reference
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    Understanding Status Labels
                  </h2>
                </div>

                <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  NYRVEN uses four standardized status labels across Projects, Mini Projects, and
                  Useful Tools so visitors know what is maintained, available, or planned.
                </p>

                <div className="divide-y divide-light-border rounded-md border border-light-border-strong bg-light-surface dark:divide-dark-border dark:border-dark-border-strong dark:bg-dark-surface">
                  <div className="grid grid-cols-1 items-center gap-sm p-lg sm:grid-cols-12 sm:gap-lg">
                    <div className="sm:col-span-3">
                      <span className="inline-flex rounded-sm border border-spectral-green/30 bg-spectral-green/10 px-sm py-0.5 font-mono text-label-sm text-spectral-green">
                        ACTIVE
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:col-span-9">
                      The project or mini project is currently active.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 items-center gap-sm p-lg sm:grid-cols-12 sm:gap-lg">
                    <div className="sm:col-span-3">
                      <span className="inline-flex rounded-sm border border-light-border-strong bg-light-surface-raised px-sm py-0.5 font-mono text-label-sm text-light-text-muted dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-text-muted">
                        ENDED
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:col-span-9">
                      Active monitoring or development has ended. This does not automatically mean
                      the destination is offline.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 items-center gap-sm p-lg sm:grid-cols-12 sm:gap-lg">
                    <div className="sm:col-span-3">
                      <span className="inline-flex rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-sm py-0.5 font-mono text-label-sm text-accent-cyan">
                        AVAILABLE
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:col-span-9">
                      A Useful Tool has been implemented and tested and is available for use.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 items-center gap-sm p-lg sm:grid-cols-12 sm:gap-lg">
                    <div className="sm:col-span-3">
                      <span className="inline-flex rounded-sm border border-spectral-orange/30 bg-spectral-orange/10 px-sm py-0.5 font-mono text-label-sm text-spectral-orange">
                        COMING SOON
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:col-span-9">
                      A tool or feature is listed for future availability but is not yet ready for
                      normal use.
                    </p>
                  </div>
                </div>
              </section>

              {/* SECTION 06: PRIVACY & FILE PROCESSING */}
              <section
                id="doc-privacy-processing"
                className="reveal-section flex scroll-mt-24 flex-col gap-lg border-t border-light-border pt-4xl dark:border-dark-border"
              >
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    06 · Reference
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    Privacy and File Processing
                  </h2>
                </div>

                <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  Understanding how uploaded files are handled is essential when using Useful
                  Tools. Processing behavior depends on the specific tool and its technical
                  requirements.
                </p>

                <ul className="flex list-disc flex-col gap-xs pl-lg font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  <li>Processing methods may differ between tools.</li>
                  <li>
                    Browser-local processing keeps files in the browser when the specific
                    implementation supports it.
                  </li>
                  <li>Some conversions or operations may require server-side processing.</li>
                  <li>
                    Server-processed uploads must have their processing and retention information
                    explained clearly.
                  </li>
                  <li>
                    Tool workspaces disclose supported formats, file-size limits, processing
                    requirements, and relevant privacy information.
                  </li>
                  <li>
                    NYRVEN never claims that all tools process files locally, and never promises
                    automatic or permanent file deletion unless the actual implementation and policy
                    confirm it.
                  </li>
                </ul>

                {/* Related Documentation Panel */}
                <div className="flex flex-col gap-sm rounded-md border border-light-border-strong bg-light-surface p-lg dark:border-dark-border-strong dark:bg-dark-surface">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Related Legal &amp; Policy Documents
                  </span>
                  <div className="grid grid-cols-1 gap-sm sm:grid-cols-3">
                    <Link
                      to="/privacy"
                      className="nyrven-btn flex items-center justify-between gap-sm rounded border border-light-border bg-light-surface-raised p-md font-label text-label-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                    >
                      <span>Privacy Policy</span>
                      <span
                        className="material-symbols-outlined text-body-md text-accent-cyan"
                        aria-hidden="true"
                      >
                        arrow_forward
                      </span>
                    </Link>
                    <Link
                      to="/terms"
                      className="nyrven-btn flex items-center justify-between gap-sm rounded border border-light-border bg-light-surface-raised p-md font-label text-label-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                    >
                      <span>Terms of Service</span>
                      <span
                        className="material-symbols-outlined text-body-md text-accent-cyan"
                        aria-hidden="true"
                      >
                        arrow_forward
                      </span>
                    </Link>
                    <Link
                      to="/license"
                      className="nyrven-btn flex items-center justify-between gap-sm rounded border border-light-border bg-light-surface-raised p-md font-label text-label-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                    >
                      <span>License</span>
                      <span
                        className="material-symbols-outlined text-body-md text-accent-cyan"
                        aria-hidden="true"
                      >
                        arrow_forward
                      </span>
                    </Link>
                  </div>
                </div>
              </section>

              {/* SECTION 07: SUPPORT */}
              <section
                id="doc-support"
                className="reveal-section flex scroll-mt-24 flex-col gap-lg border-t border-light-border pt-4xl dark:border-dark-border"
              >
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    07 · More
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    Support NYRVEN
                  </h2>
                </div>

                <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  Visitors can support the ongoing independent development of NYRVEN through the
                  configured support channels displayed on the platform.
                </p>

                <div className="grid grid-cols-1 gap-md sm:grid-cols-3">
                  <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <div className="flex items-center gap-xs">
                      <span
                        className="material-symbols-outlined text-title-md text-accent-cyan"
                        aria-hidden="true"
                      >
                        qr_code_2
                      </span>
                      <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                        QRIS
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Available in the Developer Support section when configured.
                    </p>
                  </div>
                  <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <div className="flex items-center gap-xs">
                      <span
                        className="material-symbols-outlined text-title-md text-spectral-green"
                        aria-hidden="true"
                      >
                        volunteer_activism
                      </span>
                      <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                        Sociabuzz
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Configured creator support channel on the Home support section.
                    </p>
                  </div>
                  <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <div className="flex items-center gap-xs">
                      <span
                        className="material-symbols-outlined text-title-md text-spectral-blue"
                        aria-hidden="true"
                      >
                        payments
                      </span>
                      <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                        PayPal
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      International support option when configured on the platform.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-sm pt-xs">
                  <Link
                    to="/#support"
                    className="nyrven-primary-btn inline-flex items-center gap-xs rounded bg-light-primary px-lg py-sm font-label text-label-md text-light-on-primary hover:bg-dark-surface-raised hover:text-dark-on-surface dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span>Support NYRVEN</span>
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/report-bug"
                    className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border-strong bg-light-surface px-md py-sm font-mono text-label-sm text-light-text-secondary dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-text-secondary"
                  >
                    <span>Report a Bug</span>
                  </Link>
                </div>
              </section>

              {/* SECTION 08: CHANGELOG */}
              <section
                id="doc-changelog"
                className="reveal-section flex scroll-mt-24 flex-col gap-lg border-t border-light-border pt-4xl dark:border-dark-border"
              >
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    08 · More
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    Changelog
                  </h2>
                </div>

                <p className="text-pretty font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  The NYRVEN Changelog records published releases and documented updates as the
                  studio evolves. Published entries represent verified release information.
                </p>

                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Release entry structure
                  </h3>
                  <ul className="grid list-disc grid-cols-1 gap-x-xl gap-y-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2">
                    <li>Version or release label</li>
                    <li>Release date</li>
                    <li>Summary</li>
                    <li>Added</li>
                    <li>Changed</li>
                    <li>Fixed</li>
                    <li className="sm:col-span-2">Optional release tag</li>
                  </ul>
                </div>

                <div className="pt-xs">
                  <Link
                    to="/changelog"
                    className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border-strong bg-light-surface px-md py-xs font-mono text-label-sm text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <span>View Changelog</span>
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </section>

              {/* ARTICLE PREVIOUS / NEXT NAVIGATION FOOTER */}
              <nav
                aria-label="Documentation section pagination"
                className="grid grid-cols-1 gap-md border-t border-light-border-strong pt-3xl dark:border-dark-border-strong sm:grid-cols-2"
              >
                <button
                  type="button"
                  id="doc-prev-btn"
                  disabled={!prevSection}
                  onClick={() => {
                    if (prevSection) navigateToSection(prevSection.id);
                  }}
                  className="nyrven-btn flex items-center justify-between gap-md rounded-md border border-light-border bg-light-surface p-lg text-left disabled:pointer-events-none disabled:opacity-45 dark:border-dark-border dark:bg-dark-surface"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                      Previous
                    </span>
                    <span
                      id="doc-prev-label"
                      className="truncate font-headline text-title-md text-light-on-surface dark:text-dark-on-surface"
                    >
                      {prevSection ? prevSection.navLabel : 'Start of Guide'}
                    </span>
                  </div>
                  <span
                    className="material-symbols-outlined shrink-0 text-title-md text-light-text-muted dark:text-dark-text-muted"
                    aria-hidden="true"
                  >
                    arrow_back
                  </span>
                </button>

                <button
                  type="button"
                  id="doc-next-btn"
                  disabled={!nextSection}
                  onClick={() => {
                    if (nextSection) navigateToSection(nextSection.id);
                  }}
                  className="nyrven-btn flex items-center justify-between gap-md rounded-md border border-light-border-strong bg-light-surface p-lg text-right disabled:pointer-events-none disabled:opacity-45 dark:border-dark-border-strong dark:bg-dark-surface"
                >
                  <span
                    className="material-symbols-outlined shrink-0 text-title-md text-accent-cyan"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                  <div className="ml-auto flex min-w-0 flex-col gap-0.5">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                      Next
                    </span>
                    <span
                      id="doc-next-label"
                      className="truncate font-headline text-title-md text-light-on-surface dark:text-dark-on-surface"
                    >
                      {nextSection ? nextSection.navLabel : 'End of Guide'}
                    </span>
                  </div>
                </button>
              </nav>
            </article>
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
