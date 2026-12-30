import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { useToast } from '@/app/ToastProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';

interface LicenseRecord {
  id: string;
  item: string;
  category:
    | 'Website'
    | 'Branding'
    | 'Content'
    | 'Project'
    | 'Mini Project'
    | 'Useful Tool'
    | 'Third Party';
  license: string;
  version: string;
  owner: string;
  copyright: string;
  status: 'Specified' | 'Third-Party';
  reference: string;
  conditions: string;
  docHref: string;
  docLabel: string;
}

const LICENSE_RECORDS: LicenseRecord[] = [
  {
    id: 'web-source-code',
    item: 'NYRVEN Website & Source Code',
    category: 'Website',
    license: 'EULA',
    version: '1.0.0',
    owner: 'M S RADITYA',
    copyright: 'All Rights Reserved',
    status: 'Specified',
    reference: 'NYRVEN EULA v1.0.0',
    conditions:
      '© 2026 M S RADITYA. All Rights Reserved. Public browsing and interactive evaluation on NYRVEN are permitted under the EULA. Copying, mirroring, redistributing, or commercial reuse of source code or layout architecture requires prior written permission from M S RADITYA.',
    docHref: '#eula-document',
    docLabel: 'View Full EULA',
  },
  {
    id: 'brand-identity',
    item: 'NYRVEN Brand & Visual Assets',
    category: 'Branding',
    license: 'EULA',
    version: '1.0.0',
    owner: 'M S RADITYA',
    copyright: 'All Rights Reserved',
    status: 'Specified',
    reference: 'NYRVEN EULA v1.0.0',
    conditions:
      '© 2026 M S RADITYA. All Rights Reserved. The NYRVEN name, logomark, and visual identity may be referenced editorially with accurate attribution to M S RADITYA / NYRVEN. Commercial use, endorsement implication, or modified logo redistribution is prohibited without written approval.',
    docHref: '#eula-document',
    docLabel: 'View Full EULA',
  },
  {
    id: 'editorial-content',
    item: 'NYRVEN Content & Media',
    category: 'Content',
    license: 'EULA',
    version: '1.0.0',
    owner: 'M S RADITYA',
    copyright: 'All Rights Reserved',
    status: 'Specified',
    reference: 'NYRVEN EULA v1.0.0',
    conditions:
      '© 2026 M S RADITYA. All Rights Reserved. Studio documentation, showcase media, and editorial copy are licensed for personal reading and reference on NYRVEN. Republishing or commercial distribution requires written authorization.',
    docHref: '#eula-document',
    docLabel: 'View Full EULA',
  },
  {
    id: 'proj-flagship',
    item: 'NYRVEN Projects (Flagship Releases)',
    category: 'Project',
    license: 'EULA',
    version: '1.0.0',
    owner: 'M S RADITYA',
    copyright: 'All Rights Reserved',
    status: 'Specified',
    reference: 'NYRVEN EULA v1.0.0',
    conditions:
      '© 2026 M S RADITYA. All Rights Reserved. Flagship NYRVEN projects are governed by the NYRVEN EULA. Evaluation and preview are permitted; redistribution, sublicensing, or derivative commercial deployment is restricted unless separately licensed.',
    docHref: '#eula-document',
    docLabel: 'View Full EULA',
  },
  {
    id: 'mini-projects',
    item: 'NYRVEN Mini Projects',
    category: 'Mini Project',
    license: 'EULA',
    version: '1.0.0',
    owner: 'M S RADITYA',
    copyright: 'All Rights Reserved',
    status: 'Specified',
    reference: 'NYRVEN EULA v1.0.0',
    conditions:
      '© 2026 M S RADITYA. All Rights Reserved. Compact interactive experiments and mini projects are covered by the NYRVEN EULA for personal and evaluation use without redistribution rights.',
    docHref: '#eula-document',
    docLabel: 'View Full EULA',
  },
  {
    id: 'useful-tools',
    item: 'NYRVEN Useful Tools',
    category: 'Useful Tool',
    license: 'EULA',
    version: '1.0.0',
    owner: 'M S RADITYA',
    copyright: 'All Rights Reserved',
    status: 'Specified',
    reference: 'NYRVEN EULA v1.0.0',
    conditions:
      '© 2026 M S RADITYA. All Rights Reserved. Original NYRVEN Useful Tools and workspace implementations are licensed under the NYRVEN EULA for direct in-browser use. Any connected external APIs remain subject to their respective provider terms.',
    docHref: '#eula-document',
    docLabel: 'View Full EULA',
  },
  {
    id: 'third-party-tailwind',
    item: 'Tailwind CSS',
    category: 'Third Party',
    license: 'MIT License',
    version: '3.x',
    owner: 'Tailwind Labs Inc.',
    copyright: 'Copyright (c) Tailwind Labs, Inc.',
    status: 'Third-Party',
    reference: 'https://github.com/tailwindlabs/tailwindcss/blob/master/LICENSE',
    conditions:
      'Permissive MIT License. Used for utility-first styling across NYRVEN screens. Upstream copyright notice and MIT permission notice are preserved.',
    docHref: 'https://github.com/tailwindlabs/tailwindcss/blob/master/LICENSE',
    docLabel: 'View Upstream License',
  },
  {
    id: 'third-party-space-grotesk',
    item: 'Space Grotesk',
    category: 'Third Party',
    license: 'SIL OFL 1.1',
    version: '2.0',
    owner: 'Florian Karsten',
    copyright: 'Copyright 2018 The Space Grotesk Project Authors',
    status: 'Third-Party',
    reference: 'https://scripts.sil.org/OFL',
    conditions:
      'SIL Open Font License 1.1. Used for NYRVEN display and headline typography via Google Fonts. Font files may not be sold standalone.',
    docHref: 'https://scripts.sil.org/OFL',
    docLabel: 'View Upstream License',
  },
  {
    id: 'third-party-inter',
    item: 'Inter',
    category: 'Third Party',
    license: 'SIL OFL 1.1',
    version: '4.x',
    owner: 'Rasmus Andersson',
    copyright: 'Copyright 2020 The Inter Project Authors',
    status: 'Third-Party',
    reference: 'https://scripts.sil.org/OFL',
    conditions:
      'SIL Open Font License 1.1. Used for NYRVEN body, title, and UI label typography via Google Fonts.',
    docHref: 'https://scripts.sil.org/OFL',
    docLabel: 'View Upstream License',
  },
  {
    id: 'third-party-jetbrains-mono',
    item: 'JetBrains Mono',
    category: 'Third Party',
    license: 'SIL OFL 1.1',
    version: '2.3',
    owner: 'JetBrains s.r.o.',
    copyright: 'Copyright 2020 JetBrains s.r.o.',
    status: 'Third-Party',
    reference: 'https://scripts.sil.org/OFL',
    conditions:
      'SIL Open Font License 1.1. Used for NYRVEN monospace technical labels, version tags, and metadata.',
    docHref: 'https://scripts.sil.org/OFL',
    docLabel: 'View Upstream License',
  },
  {
    id: 'third-party-material-symbols',
    item: 'Material Symbols Outlined',
    category: 'Third Party',
    license: 'Apache 2.0',
    version: 'Latest',
    owner: 'Google LLC',
    copyright: 'Copyright Google LLC',
    status: 'Third-Party',
    reference: 'https://www.apache.org/licenses/LICENSE-2.0',
    conditions:
      'Apache License 2.0. Used for UI iconography across NYRVEN navigation, controls, and status indicators.',
    docHref: 'https://www.apache.org/licenses/LICENSE-2.0',
    docLabel: 'View Upstream License',
  },
];

async function copyTextSafe(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    }
  } catch {
    // Clipboard access may be restricted in non-HTTPS contexts
  }
}

export function LicensePage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const { reduceMotion } = useMotion();
  const { pushToast } = useToast();

  usePageMotion(pageRef);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('default');
  const [showAllRows, setShowAllRows] = useState(false);
  const [activeRecord, setActiveRecord] = useState<LicenseRecord | null>(null);

  const scrollToTarget = useCallback(
    (id: string) => {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    },
    [reduceMotion],
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = LICENSE_RECORDS.filter((rec) => {
      const matchesQ =
        !q ||
        rec.item.toLowerCase().includes(q) ||
        rec.owner.toLowerCase().includes(q) ||
        rec.license.toLowerCase().includes(q) ||
        rec.category.toLowerCase().includes(q) ||
        rec.copyright.toLowerCase().includes(q);
      const matchesCat = categoryFilter === 'all' || rec.category === categoryFilter;
      const matchesSt = statusFilter === 'all' || rec.status === statusFilter;
      return matchesQ && matchesCat && matchesSt;
    });

    if (sortOrder === 'name-asc') list.sort((a, b) => a.item.localeCompare(b.item));
    if (sortOrder === 'category-asc') list.sort((a, b) => a.category.localeCompare(b.category));
    if (sortOrder === 'status-asc') list.sort((a, b) => a.status.localeCompare(b.status));
    return list;
  }, [searchQuery, categoryFilter, statusFilter, sortOrder]);

  const limit = showAllRows ? filteredRecords.length : 8;
  const visibleRows = filteredRecords.slice(0, limit);

  const clearAllFilters = useCallback(() => {
    setSearchQuery('');
    setCategoryFilter('all');
    setStatusFilter('all');
    setSortOrder('default');
    setShowAllRows(false);
  }, []);

  useEffect(() => {
    if (!activeRecord) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveRecord(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRecord]);

  const handleCopyPageUrl = async () => {
    await copyTextSafe(window.location.href);
    pushToast({ title: 'License page URL copied', variant: 'info', durationMs: 2400 });
  };

  const handleCopyReference = async () => {
    if (!activeRecord) return;
    const refText = `${activeRecord.item} | Category: ${activeRecord.category} | License: ${activeRecord.license} (v${activeRecord.version}) | Copyright Holder: ${activeRecord.owner} | Copyright: ${activeRecord.copyright} | Reference: ${activeRecord.reference}`;
    await copyTextSafe(refText);
    pushToast({ title: 'License reference copied', variant: 'success', durationMs: 2400 });
  };

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div ref={pageRef} id="top">
        {/* 2. PAGE HEADER */}
        <section className="relative overflow-hidden border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background">
          {/* Restrained Spectral Pixel Cluster Backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mx-auto max-w-[1240px] px-lg sm:px-2xl"
          >
            <div className="absolute right-8 top-12 grid grid-cols-6 gap-2 opacity-25">
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-cyan pixel-twinkle" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-purple pixel-twinkle pixel-twinkle-delay-1" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-magenta pixel-twinkle pixel-twinkle-delay-2" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-blue pixel-twinkle pixel-twinkle-delay-3" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-green pixel-twinkle pixel-twinkle-delay-1" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-yellow pixel-twinkle pixel-twinkle-delay-2" />
            </div>
          </div>

          <div className="relative mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg pb-4xl pt-3xl sm:px-2xl">
            {/* Breadcrumb + Actions */}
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
                <span className="text-light-on-surface dark:text-dark-on-surface">License</span>
              </nav>

              <div className="flex items-center gap-sm">
                <button
                  type="button"
                  onClick={handleCopyPageUrl}
                  className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border bg-light-surface px-md py-xs font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    link
                  </span>
                  <span>Copy Page URL</span>
                </button>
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
            </div>

            {/* Title & Supporting Copy */}
            <div className="flex max-w-4xl flex-col gap-md">
              <div className="hero-enter-2 flex flex-col gap-sm">
                <div className="flex flex-wrap items-center gap-sm">
                  <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                    Licensing &amp; Usage Rights
                  </span>
                  <span className="rounded-sm border border-success/30 bg-success/10 px-sm py-0.5 font-mono text-label-sm text-success">
                    End User License Agreement (EULA) · v1.0.0
                  </span>
                </div>
                <h1 className="font-headline text-display-xl-mobile tracking-tight text-balance text-light-on-background dark:text-dark-primary md:text-display-xl">
                  Licensing &amp; Usage Rights
                </h1>
              </div>

              <p className="hero-enter-2 font-headline text-title-lg text-pretty text-light-on-surface dark:text-dark-on-surface">
                End User License Agreement (EULA) &amp; All Rights Reserved Policy.
              </p>

              <p className="hero-enter-3 max-w-prose font-body text-body-lg text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                All original NYRVEN-owned website materials, projects, mini projects, tools, and
                creative assets are governed by the NYRVEN EULA v1.0.0. Third-party components
                remain under their respective original licenses.
              </p>
            </div>

            {/* Confirmed License Policy Metadata Row */}
            <div className="hero-enter-3 grid grid-cols-2 gap-lg border-t border-light-border pt-lg dark:border-dark-border sm:grid-cols-3 lg:grid-cols-5">
              <div className="flex flex-col gap-xs lg:border-r lg:border-light-border lg:pr-lg lg:dark:border-dark-border">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  License Name
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  EULA (v1.0.0)
                </span>
              </div>
              <div className="flex flex-col gap-xs lg:border-r lg:border-light-border lg:pr-lg lg:dark:border-dark-border">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Copyright Holder
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  M S RADITYA
                </span>
              </div>
              <div className="flex flex-col gap-xs lg:border-r lg:border-light-border lg:pr-lg lg:dark:border-dark-border">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Copyright Notice
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  All Rights Reserved
                </span>
              </div>
              <div className="flex flex-col gap-xs lg:border-r lg:border-light-border lg:pr-lg lg:dark:border-dark-border">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Studio / Developer
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  NYRVEN
                </span>
              </div>
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  License Status
                </span>
                <span className="font-mono text-mono-sm text-success">Specified</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3. LICENSE OVERVIEW & QUICK NAVIGATION */}
        <section className="border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated">
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-3xl px-lg py-4xl sm:px-2xl lg:grid-cols-12">
            <div className="hero-enter-4 flex flex-col gap-lg lg:col-span-7">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  00 · Official License Policy
                </span>
                <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                  NYRVEN EULA &amp; Copyright Protection
                </h2>
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                All original NYRVEN-owned website materials, branding, documentation, media,
                Projects, Mini Projects, and Useful Tools are protected under the{' '}
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  NYRVEN End User License Agreement (EULA) v1.0.0
                </span>{' '}
                with{' '}
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  All Rights Reserved
                </span>{' '}
                copyright protection held by{' '}
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  M S RADITYA
                </span>
                .
              </p>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                Third-party libraries, fonts, icons, frameworks, and external APIs used across
                NYRVEN are not owned by M S RADITYA or NYRVEN and remain governed by their original
                upstream licenses.
              </p>

              {/* Official Copyright Notice Callout */}
              <div className="flex items-start gap-md rounded-md border border-accent-cyan/30 bg-light-surface p-lg dark:bg-dark-surface">
                <span
                  className="material-symbols-outlined mt-0.5 shrink-0 text-title-lg text-accent-cyan"
                  aria-hidden="true"
                >
                  verified_user
                </span>
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                    Official Copyright Notice
                  </span>
                  <p className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    © 2026 M S RADITYA. All Rights Reserved.
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Category Jump Panel */}
            <aside className="hero-enter-4 flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface lg:col-span-5">
              <div className="flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Jump to Section
                </span>
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                  A–G · Registry · EULA
                </span>
              </div>
              <nav aria-label="License categories navigation" className="grid grid-cols-1 gap-xs">
                {[
                  {
                    id: 'cat-a',
                    code: 'A.',
                    label: 'NYRVEN Website & Source Code',
                    badge: 'EULA · Specified',
                    badgeClass: 'text-success',
                  },
                  {
                    id: 'cat-b',
                    code: 'B.',
                    label: 'Branding & Visual Identity',
                    badge: 'EULA · Specified',
                    badgeClass: 'text-success',
                  },
                  {
                    id: 'cat-c',
                    code: 'C.',
                    label: 'Original Content & Media',
                    badge: 'EULA · Specified',
                    badgeClass: 'text-success',
                  },
                  {
                    id: 'cat-d',
                    code: 'D.',
                    label: 'Projects',
                    badge: 'EULA · Specified',
                    badgeClass: 'text-success',
                  },
                  {
                    id: 'cat-e',
                    code: 'E.',
                    label: 'Mini Projects',
                    badge: 'EULA · Specified',
                    badgeClass: 'text-success',
                  },
                  {
                    id: 'cat-f',
                    code: 'F.',
                    label: 'Useful Tools',
                    badge: 'EULA · Specified',
                    badgeClass: 'text-success',
                  },
                  {
                    id: 'cat-g',
                    code: 'G.',
                    label: 'Third-Party Components',
                    badge: 'Third-Party',
                    badgeClass: 'text-accent-cyan',
                  },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollToTarget(item.id)}
                    className="flex w-full items-center justify-between rounded border border-transparent px-sm py-1.5 text-left font-body text-body-sm text-light-text-secondary transition-colors hover:border-light-border hover:bg-light-surface-raised hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:border-dark-border dark:hover:bg-dark-surface-raised dark:hover:text-dark-on-surface"
                  >
                    <span>
                      <span className="mr-sm font-mono text-accent-cyan">{item.code}</span>
                      {item.label}
                    </span>
                    <span className={`font-mono text-label-sm ${item.badgeClass}`}>
                      {item.badge}
                    </span>
                  </button>
                ))}
                <div className="mt-xs grid grid-cols-2 gap-xs border-t border-light-border pt-xs dark:border-dark-border">
                  <button
                    type="button"
                    onClick={() => scrollToTarget('license-registry')}
                    className="nyrven-btn inline-flex h-9 items-center justify-center gap-xs rounded border border-light-border bg-light-surface-raised px-md font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      table_rows
                    </span>
                    <span>License Registry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToTarget('eula-document')}
                    className="nyrven-btn inline-flex h-9 items-center justify-center gap-xs rounded border border-light-border bg-light-surface-raised px-md font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    <span
                      className="material-symbols-outlined text-body-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      article
                    </span>
                    <span>Read Full EULA</span>
                  </button>
                </div>
              </nav>
            </aside>
          </div>
        </section>

        {/* 4. SEVEN LICENSE CATEGORIES (A–G) */}
        <section className="border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-3xl px-lg py-5xl sm:px-2xl">
            <div className="flex flex-wrap items-end justify-between gap-xl border-b border-light-border pb-xl dark:border-dark-border">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  01 · Asset &amp; Code Categories
                </span>
                <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                  Licensing by NYRVEN Category
                </h2>
              </div>
              <p className="max-w-md font-body text-body-sm text-light-text-muted dark:text-dark-text-muted lg:text-right">
                Categories A–F are governed by NYRVEN EULA v1.0.0. Category G remains governed by
                each third-party owner.
              </p>
            </div>

            {/* Category A: NYRVEN Website & Source Code */}
            <article
              id="cat-a"
              className="reveal-section nyrven-interactive-card flex scroll-mt-24 flex-col gap-xl rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface sm:p-2xl"
            >
              <div className="flex flex-wrap items-start justify-between gap-lg border-b border-light-border pb-lg dark:border-dark-border">
                <div className="flex items-start gap-md">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                    <span className="font-mono text-title-md text-accent-cyan">A</span>
                  </div>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      NYRVEN Website &amp; Source Code
                    </h3>
                    <p className="max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                      Covers the NYRVEN web platform interface, layout architecture, frontend
                      templates, and site-level codebase.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-sm border border-success/30 bg-success/10 px-md py-1 font-mono text-label-sm text-success">
                  EULA · Specified
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-lg md:grid-cols-3">
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    License Name
                  </dt>
                  <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    End User License Agreement (EULA)
                  </dd>
                </div>
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Copyright Holder
                  </dt>
                  <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    M S RADITYA
                  </dd>
                </div>
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Copyright &amp; Reference
                  </dt>
                  <dd className="font-mono text-mono-sm text-accent-cyan">
                    All Rights Reserved · NYRVEN EULA v1.0.0
                  </dd>
                </div>
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Copyright Notice
                  </dt>
                  <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    © 2026 M S RADITYA. All Rights Reserved.
                  </dd>
                </div>
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated md:col-span-2">
                  <dt className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Permissions &amp; Restrictions
                  </dt>
                  <dd className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Limited, non-exclusive, non-transferable permission to access and browse NYRVEN.
                    Reproducing, modifying, or commercially redistributing protected code without
                    written authorization is prohibited.
                  </dd>
                </div>
              </dl>
            </article>

            {/* Category B: Branding & Visual Identity */}
            <article
              id="cat-b"
              className="reveal-section nyrven-interactive-card flex scroll-mt-24 flex-col gap-xl rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface sm:p-2xl"
            >
              <div className="flex flex-wrap items-start justify-between gap-lg border-b border-light-border pb-lg dark:border-dark-border">
                <div className="flex items-start gap-md">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                    <span className="font-mono text-title-md text-accent-cyan">B</span>
                  </div>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Branding &amp; Visual Identity
                    </h3>
                    <p className="max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                      Covers the NYRVEN name, logo and variations, brand marks, visual identity
                      system, design elements, and studio brand graphics.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-sm border border-success/30 bg-success/10 px-md py-1 font-mono text-label-sm text-success">
                  EULA · Specified
                </span>
              </div>

              <div className="grid grid-cols-1 items-start gap-lg lg:grid-cols-12">
                <div className="flex flex-col gap-sm lg:col-span-7">
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    Protected under NYRVEN EULA v1.0.0 and All Rights Reserved copyright held by M S
                    RADITYA. Accessing the website does not grant permission to reproduce, modify,
                    or commercially exploit NYRVEN branding or imply official affiliation or
                    endorsement.
                  </p>
                </div>
                <dl className="grid grid-cols-1 gap-sm lg:col-span-5">
                  <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                    <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                      Copyright Holder
                    </dt>
                    <dd className="text-right font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                      M S RADITYA
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                    <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                      Copyright &amp; Reference
                    </dt>
                    <dd className="text-right font-mono text-mono-sm text-accent-cyan">
                      All Rights Reserved · NYRVEN EULA v1.0.0
                    </dd>
                  </div>
                </dl>
              </div>
            </article>

            {/* Category C: Original Content & Media */}
            <article
              id="cat-c"
              className="reveal-section nyrven-interactive-card flex scroll-mt-24 flex-col gap-xl rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface sm:p-2xl"
            >
              <div className="flex flex-wrap items-start justify-between gap-lg border-b border-light-border pb-lg dark:border-dark-border">
                <div className="flex items-start gap-md">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                    <span className="font-mono text-title-md text-accent-cyan">C</span>
                  </div>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Original Content &amp; Media
                    </h3>
                    <p className="max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                      Covers written project descriptions, technical documentation, illustrations,
                      graphics, interface screenshots, and showcase videos.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-sm border border-success/30 bg-success/10 px-md py-1 font-mono text-label-sm text-success">
                  EULA · Specified
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-5">
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    Copyright Holder
                  </dt>
                  <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    M S RADITYA
                  </dd>
                </div>
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    License
                  </dt>
                  <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    EULA (v1.0.0)
                  </dd>
                </div>
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    Copyright
                  </dt>
                  <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    All Rights Reserved
                  </dd>
                </div>
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    Reference
                  </dt>
                  <dd className="font-mono text-mono-sm text-accent-cyan">NYRVEN EULA v1.0.0</dd>
                </div>
                <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    Restrictions
                  </dt>
                  <dd className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    No unauthorized reproduction
                  </dd>
                </div>
              </dl>
            </article>

            {/* Category D & E: Projects and Mini Projects (Side-by-Side 2-Column) */}
            <div className="grid grid-cols-1 gap-xl lg:grid-cols-2">
              {/* Category D: Projects */}
              <article
                id="cat-d"
                className="reveal-section nyrven-interactive-card flex scroll-mt-24 flex-col justify-between gap-xl rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface sm:p-2xl"
              >
                <div className="flex flex-col gap-lg">
                  <div className="flex items-start justify-between gap-md border-b border-light-border pb-lg dark:border-dark-border">
                    <div className="flex items-center gap-md">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                        <span className="font-mono text-title-md text-accent-cyan">D</span>
                      </div>
                      <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        Projects
                      </h3>
                    </div>
                    <span className="rounded-sm border border-success/30 bg-success/10 px-sm py-1 font-mono text-label-sm text-success">
                      EULA · Specified
                    </span>
                  </div>
                  <p className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                    Each flagship NYRVEN project is covered by NYRVEN EULA v1.0.0 with All Rights
                    Reserved unless a specific project explicitly identifies a separate license.
                    Third-party dependencies inside a project remain under their original licenses.
                  </p>
                  <dl className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        License
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        EULA (v1.0.0)
                      </dd>
                    </div>
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Copyright Holder
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        M S RADITYA
                      </dd>
                    </div>
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Copyright
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        All Rights Reserved
                      </dd>
                    </div>
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Status
                      </dt>
                      <dd className="font-mono text-mono-sm text-success">Specified</dd>
                    </div>
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated sm:col-span-2">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Reference / Details
                      </dt>
                      <dd className="font-mono text-mono-sm text-accent-cyan">
                        NYRVEN EULA v1.0.0; individual project details apply
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="flex items-center justify-between border-t border-light-border pt-md dark:border-dark-border">
                  <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                    See internal Project Detail
                  </span>
                  <Link
                    to="/projects/nyrven-studio-core"
                    className="nyrven-btn inline-flex h-9 items-center gap-xs rounded border border-light-border bg-light-surface-raised px-md font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    <span>Project Detail</span>
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </article>

              {/* Category E: Mini Projects */}
              <article
                id="cat-e"
                className="reveal-section nyrven-interactive-card flex scroll-mt-24 flex-col justify-between gap-xl rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface sm:p-2xl"
              >
                <div className="flex flex-col gap-lg">
                  <div className="flex items-start justify-between gap-md border-b border-light-border pb-lg dark:border-dark-border">
                    <div className="flex items-center gap-md">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                        <span className="font-mono text-title-md text-accent-cyan">E</span>
                      </div>
                      <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        Mini Projects
                      </h3>
                    </div>
                    <span className="rounded-sm border border-success/30 bg-success/10 px-sm py-1 font-mono text-label-sm text-success">
                      EULA · Specified
                    </span>
                  </div>
                  <p className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                    Compact experiments and prototypes under Mini Projects follow NYRVEN EULA v1.0.0
                    with All Rights Reserved held by M S RADITYA unless a specific release states
                    otherwise.
                  </p>
                  <dl className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        License
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        EULA (v1.0.0)
                      </dd>
                    </div>
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Copyright Holder
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        M S RADITYA
                      </dd>
                    </div>
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Copyright
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        All Rights Reserved
                      </dd>
                    </div>
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Status
                      </dt>
                      <dd className="font-mono text-mono-sm text-success">Specified</dd>
                    </div>
                    <div className="rounded border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated sm:col-span-2">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Reference / Details
                      </dt>
                      <dd className="font-mono text-mono-sm text-accent-cyan">
                        NYRVEN EULA v1.0.0; individual mini-project details apply
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="flex items-center justify-between border-t border-light-border pt-md dark:border-dark-border">
                  <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                    See internal Mini Project Detail
                  </span>
                  <Link
                    to="/mini-projects/pixel-grid-snippets"
                    className="nyrven-btn inline-flex h-9 items-center gap-xs rounded border border-light-border bg-light-surface-raised px-md font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    <span>Mini Project Detail</span>
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </article>
            </div>

            {/* Category F: Useful Tools */}
            <article
              id="cat-f"
              className="reveal-section nyrven-interactive-card flex scroll-mt-24 flex-col gap-xl rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface sm:p-2xl"
            >
              <div className="flex flex-wrap items-start justify-between gap-lg border-b border-light-border pb-lg dark:border-dark-border">
                <div className="flex items-start gap-md">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                    <span className="font-mono text-title-md text-accent-cyan">F</span>
                  </div>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Useful Tools
                    </h3>
                    <p className="max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                      Users may operate Useful Tools for their intended functionality. NYRVEN&apos;s
                      original implementation is protected under NYRVEN EULA v1.0.0 (All Rights
                      Reserved by M S RADITYA); third-party dependencies remain excluded and
                      governed by their original licenses.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-sm border border-success/30 bg-success/10 px-md py-1 font-mono text-label-sm text-success">
                  EULA · Specified
                </span>
              </div>

              <div className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                  <span className="font-mono text-label-sm uppercase text-accent-cyan">
                    01 · Original Code
                  </span>
                  <h4 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    NYRVEN Implementation
                  </h4>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Tool UI, source code, and proprietary processing logic remain owned by M S
                    RADITYA under EULA v1.0.0.
                  </p>
                </div>
                <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                  <span className="font-mono text-label-sm uppercase text-accent-cyan">
                    02 · Libraries
                  </span>
                  <h4 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Third-Party Dependencies
                  </h4>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Excluded from NYRVEN EULA; governed by their respective upstream open-source or
                    commercial licenses.
                  </p>
                </div>
                <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                  <span className="font-mono text-label-sm uppercase text-accent-cyan">
                    03 · External APIs
                  </span>
                  <h4 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Processing Services
                  </h4>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    External compute or API endpoints remain subject to their respective
                    provider&apos;s terms and conditions.
                  </p>
                </div>
                <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                  <span className="font-mono text-label-sm uppercase text-accent-cyan">
                    04 · Assets
                  </span>
                  <h4 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Visual &amp; Design Assets
                  </h4>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Original tool interface designs and visual assets are protected under All Rights
                    Reserved copyright.
                  </p>
                </div>
              </div>
            </article>

            {/* Category G: Third-Party Components */}
            <article
              id="cat-g"
              className="reveal-section nyrven-interactive-card flex scroll-mt-24 flex-col gap-xl rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface sm:p-2xl"
            >
              <div className="flex flex-wrap items-start justify-between gap-lg border-b border-light-border pb-lg dark:border-dark-border">
                <div className="flex items-start gap-md">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                    <span className="font-mono text-title-md text-accent-cyan">G</span>
                  </div>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Third-Party Components
                    </h3>
                    <p className="max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                      Third-party frameworks, fonts, and icon libraries used by NYRVEN are not owned
                      by M S RADITYA or NYRVEN. The NYRVEN EULA does not override third-party
                      licenses; each component remains governed by its original license and
                      copyright holder.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-md py-1 font-mono text-label-sm text-accent-cyan">
                  Third-Party Governed
                </span>
              </div>

              <div className="grid grid-cols-1 gap-md md:grid-cols-3">
                <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Tailwind CSS
                  </span>
                  <span className="font-mono text-label-sm text-accent-cyan">
                    MIT · Tailwind Labs
                  </span>
                </div>
                <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Space Grotesk · Inter · JetBrains Mono
                  </span>
                  <span className="font-mono text-label-sm text-accent-cyan">SIL OFL 1.1</span>
                </div>
                <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Material Symbols Outlined
                  </span>
                  <span className="font-mono text-label-sm text-accent-cyan">
                    Apache 2.0 · Google
                  </span>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* 5. LICENSE INFORMATION REGISTRY */}
        <section
          id="license-registry"
          className="scroll-mt-24 border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated"
        >
          <div className="mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg py-5xl sm:px-2xl">
            <div className="flex flex-wrap items-end justify-between gap-xl">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  02 · Interactive Registry
                </span>
                <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                  License Information Registry
                </h2>
                <p className="max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Search, filter, and inspect individual license records across NYRVEN assets. Click
                  any row to open its full License Detail drawer.
                </p>
              </div>
              <span className="shrink-0 font-mono text-mono-sm tabular-nums text-light-text-muted dark:text-dark-text-muted">
                Showing {visibleRows.length} of {filteredRecords.length} records
              </span>
            </div>

            {/* Search, Filters & Sort Toolbar */}
            <div className="grid grid-cols-1 items-center gap-md rounded-lg border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface md:grid-cols-12">
              <div className="relative md:col-span-5">
                <span
                  className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-title-md text-light-text-muted dark:text-dark-text-muted"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item, owner, or license status..."
                  aria-label="Search license registry"
                  className="h-10 w-full rounded border border-light-border bg-light-background-elevated pl-10 pr-md text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus:ring-1 focus:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filter by category"
                  className="h-10 w-full rounded border border-light-border bg-light-background-elevated px-md text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus:ring-1 focus:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                >
                  <option value="all">All Categories</option>
                  <option value="Website">Website</option>
                  <option value="Branding">Branding</option>
                  <option value="Content">Content</option>
                  <option value="Project">Project</option>
                  <option value="Mini Project">Mini Project</option>
                  <option value="Useful Tool">Useful Tool</option>
                  <option value="Third Party">Third Party</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="h-10 w-full rounded border border-light-border bg-light-background-elevated px-md text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus:ring-1 focus:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                >
                  <option value="all">All Statuses</option>
                  <option value="Specified">Specified</option>
                  <option value="Third-Party">Third-Party</option>
                </select>
              </div>

              <div className="flex items-center gap-xs md:col-span-2">
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  aria-label="Sort records"
                  className="h-10 w-full rounded border border-light-border bg-light-background-elevated px-sm text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus:ring-1 focus:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                >
                  <option value="default">Sort: Default</option>
                  <option value="name-asc">Item (A–Z)</option>
                  <option value="category-asc">Category</option>
                  <option value="status-asc">Status</option>
                </select>
              </div>
            </div>

            {/* Registry Table */}
            <div className="overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
              {filteredRecords.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated">
                        <th className="px-md py-md font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          Item / Asset
                        </th>
                        <th className="px-md py-md font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          Category
                        </th>
                        <th className="px-md py-md font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          License
                        </th>
                        <th className="px-md py-md font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          Copyright Holder
                        </th>
                        <th className="px-md py-md font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          Copyright
                        </th>
                        <th className="px-md py-md font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          Status
                        </th>
                        <th className="px-md py-md text-right font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          Reference / Details
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-border dark:divide-dark-border">
                      {visibleRows.map((rec) => {
                        const statusClasses =
                          rec.status === 'Specified'
                            ? 'bg-success/10 border-success/30 text-success'
                            : 'bg-accent-cyan/10 border-accent-cyan/30 text-accent-cyan';
                        return (
                          <tr
                            key={rec.id}
                            tabIndex={0}
                            role="button"
                            onClick={() => setActiveRecord(rec)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setActiveRecord(rec);
                              }
                            }}
                            className="registry-row cursor-pointer hover:bg-light-surface-raised focus-visible:bg-light-surface-raised focus-visible:outline-none dark:hover:bg-dark-surface-raised dark:focus-visible:bg-dark-surface-raised"
                          >
                            <td className="px-md py-md font-title text-body-md text-light-on-surface dark:text-dark-on-surface">
                              {rec.item}
                            </td>
                            <td className="px-md py-md">
                              <span className="inline-block whitespace-nowrap rounded-sm border border-light-border bg-light-background-elevated px-sm py-0.5 font-mono text-label-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary">
                                {rec.category}
                              </span>
                            </td>
                            <td className="px-md py-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                              {rec.license}
                            </td>
                            <td className="px-md py-md font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                              {rec.owner}
                            </td>
                            <td className="px-md py-md font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                              {rec.copyright}
                            </td>
                            <td className="px-md py-md">
                              <span
                                className={`inline-block whitespace-nowrap rounded-sm border px-sm py-0.5 font-mono text-label-sm ${statusClasses}`}
                              >
                                {rec.status}
                              </span>
                            </td>
                            <td className="px-md py-md text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveRecord(rec);
                                }}
                                className="nyrven-btn inline-flex h-8 items-center gap-xs rounded border border-light-border bg-light-background-elevated px-sm font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                              >
                                <span>Details</span>
                                <span
                                  className="material-symbols-outlined text-body-md"
                                  aria-hidden="true"
                                >
                                  chevron_right
                                </span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-md p-4xl text-center">
                  <span
                    className="material-symbols-outlined text-display-lg text-light-text-muted dark:text-dark-text-muted"
                    aria-hidden="true"
                  >
                    filter_alt_off
                  </span>
                  <div className="flex flex-col gap-xs">
                    <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                      No matching license records
                    </p>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Try adjusting your search query or clearing the active category and status
                      filters.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="nyrven-btn inline-flex h-9 items-center gap-xs rounded border border-light-border-strong bg-light-surface-raised px-md font-mono text-label-sm text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    <span>Clear Filters</span>
                  </button>
                </div>
              )}
            </div>

            {/* Pagination / Load More */}
            <div className="flex flex-wrap items-center justify-between gap-md">
              <button
                type="button"
                onClick={clearAllFilters}
                className="font-mono text-label-sm text-light-text-muted transition-colors hover:text-accent-cyan dark:text-dark-text-muted"
              >
                Reset all filters
              </button>
              {filteredRecords.length > limit && (
                <button
                  type="button"
                  onClick={() => setShowAllRows(true)}
                  className="nyrven-btn inline-flex h-10 items-center gap-xs rounded border border-light-border bg-light-surface px-lg font-mono text-mono-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface"
                >
                  <span>Load Remaining Records</span>
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    expand_more
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 5B. DEDICATED END USER LICENSE AGREEMENT (EULA) DOCUMENT */}
        <section
          id="eula-document"
          className="scroll-mt-24 border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background"
        >
          <div className="mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg py-5xl sm:px-2xl">
            <div className="flex flex-col gap-md">
              <div className="flex flex-wrap items-center justify-between gap-md">
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                    03 · Official License Text
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile tracking-tight text-light-on-background dark:text-dark-primary md:text-headline-lg">
                    END USER LICENSE AGREEMENT
                  </h2>
                </div>
                <span className="inline-flex items-center gap-xs rounded-sm border border-success/30 bg-success/10 px-md py-xs font-mono text-label-sm text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  <span>NYRVEN EULA · v1.0.0</span>
                </span>
              </div>

              {/* EULA Metadata Strip */}
              <div className="grid grid-cols-2 gap-md rounded-lg border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface sm:grid-cols-3 lg:grid-cols-5">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    License Version
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    1.0.0
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    Effective Date
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    December 27, 2026
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    Copyright Holder
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    M S RADITYA
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    Copyright
                  </span>
                  <span className="font-mono text-mono-sm text-accent-cyan">
                    All Rights Reserved
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                    Studio
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                    NYRVEN
                  </span>
                </div>
              </div>

              {/* Draft Legal Notice */}
              <div className="flex items-center gap-sm rounded-md border border-light-border-strong bg-light-background-elevated p-md dark:border-dark-border-strong dark:bg-dark-background-elevated">
                <span
                  className="material-symbols-outlined shrink-0 text-title-md text-warning"
                  aria-hidden="true"
                >
                  edit_document
                </span>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">
                    Draft Notice:
                  </strong>{' '}
                  This End User License Agreement reflects the confirmed NYRVEN licensing policy (
                  <code className="font-mono text-mono-sm text-accent-cyan">
                    EULA · All Rights Reserved
                  </code>
                  ) and is structured as editable legal draft copy pending owner review before
                  publication.
                </p>
              </div>
            </div>

            {/* 10 Numbered EULA Clauses */}
            <div className="reveal-section grid grid-cols-1 gap-lg md:grid-cols-2">
              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 01
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  1. Ownership and Copyright
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  © 2026 M S RADITYA. All Rights Reserved. All original NYRVEN website architecture,
                  source code, projects, mini projects, useful tools, visual assets, and
                  documentation remain the exclusive intellectual property of M S RADITYA and
                  NYRVEN.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 02
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  2. License Grant
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  Subject to compliance with this EULA, NYRVEN grants end users a limited,
                  revocable, non-exclusive, non-transferable license to access, view, and interact
                  with published NYRVEN web experiences and tools for personal or internal
                  evaluation use.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 03
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  3. Restrictions
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  You may not copy, redistribute, sublicense, sell, mirror, reverse-engineer, or
                  create derivative commercial products from NYRVEN-owned materials without prior
                  written authorization from M S RADITYA.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 04
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  4. Projects and Mini Projects
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  All flagship Projects and compact Mini Projects published under NYRVEN are governed
                  by this EULA with All Rights Reserved protection unless explicitly accompanied by
                  a separate written agreement from the copyright holder.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 05
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  5. Useful Tools
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  Original NYRVEN Useful Tools, interfaces, and workflows are licensed for direct
                  in-browser or studio-provided execution under this EULA. Underlying external APIs
                  or third-party processing layers remain governed by their respective providers.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 06
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  6. Branding and Original Content
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  The NYRVEN name, logomark, visual identity, editorial copy, and showcase media are
                  protected under All Rights Reserved. Editorial citation is permitted only when
                  accurately attributing NYRVEN and M S RADITYA without implying endorsement.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 07
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  7. Third-Party Components
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  External libraries, fonts, and icon sets (including Tailwind CSS under MIT, Google
                  Fonts under SIL OFL 1.1, and Material Symbols under Apache 2.0) retain their
                  original upstream licenses and copyright holders, listed separately in the
                  Registry.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 08
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  8. Termination of Permission
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  This license terminates automatically if you breach any restriction or condition of
                  this EULA. Upon termination, you must immediately cease all access, copying, or
                  use of NYRVEN-owned materials.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 09
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  9. Disclaimer
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  All NYRVEN materials and tools are provided &quot;as is&quot; and &quot;as
                  available&quot; without warranties of any kind, express or implied, including
                  merchantability, fitness for a particular purpose, or non-infringement.
                </p>
              </article>

              <article className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                  Section 10
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  10. Contact and Copyright Holder
                </h3>
                <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  For licensing permissions, commercial inquiries, or copyright notices, contact
                  Copyright Holder{' '}
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">
                    M S RADITYA
                  </strong>{' '}
                  (Studio:{' '}
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">
                    NYRVEN
                  </strong>
                  ) at{' '}
                  <a
                    href="mailto:nyrven.project@gmail.com"
                    className="font-mono text-mono-sm text-accent-cyan hover:underline"
                  >
                    nyrven.project@gmail.com
                  </a>
                  .
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* 6. USAGE & ATTRIBUTION GUIDANCE + CONTACT + RELATED DOCUMENTS */}
        <section
          id="usage-guidance"
          className="scroll-mt-24 bg-light-background dark:bg-dark-background"
        >
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-3xl px-lg py-5xl sm:px-2xl lg:grid-cols-12">
            {/* Before Using or Redistributing (7 cols) */}
            <div className="reveal-section flex flex-col gap-xl lg:col-span-7">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  03 · Usage &amp; Attribution Guidance
                </span>
                <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                  Before Using or Redistributing
                </h2>
              </div>

              <ol className="flex flex-col gap-md">
                <li className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-light-border bg-light-surface-raised font-mono text-mono-sm text-accent-cyan dark:border-dark-border dark:bg-dark-surface-raised">
                    01
                  </span>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                      Check the specific project or asset license first
                    </h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Verify the individual license record on this page or the relevant Project
                      Detail page before copying or integrating anything.
                    </p>
                  </div>
                </li>
                <li className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-light-border bg-light-surface-raised font-mono text-mono-sm text-accent-cyan dark:border-dark-border dark:bg-dark-surface-raised">
                    02
                  </span>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                      Confirm whether a license is specified or pending
                    </h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Items marked To Be Specified do not grant implied redistribution rights until
                      an explicit license is published.
                    </p>
                  </div>
                </li>
                <li className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-light-border bg-light-surface-raised font-mono text-mono-sm text-accent-cyan dark:border-dark-border dark:bg-dark-surface-raised">
                    03
                  </span>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                      Respect NYRVEN branding and identity marks separately
                    </h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Code or tool permissions do not transfer rights to use the NYRVEN name, logo,
                      or visual identity.
                    </p>
                  </div>
                </li>
                <li className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-light-border bg-light-surface-raised font-mono text-mono-sm text-accent-cyan dark:border-dark-border dark:bg-dark-surface-raised">
                    04
                  </span>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                      Review third-party component terms independently
                    </h3>
                    <p className="font-body text-body-sm text-balance text-light-text-secondary dark:text-dark-text-secondary">
                      External libraries, APIs, fonts, and icon sets remain governed by their own
                      owners and license texts.
                    </p>
                  </div>
                </li>
                <li className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-light-border bg-light-surface-raised font-mono text-mono-sm text-accent-cyan dark:border-dark-border dark:bg-dark-surface-raised">
                    05
                  </span>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                      Contact NYRVEN when clarification is needed
                    </h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      If a release status is unclear or you need written permission for a specific
                      use case, reach out directly.
                    </p>
                  </div>
                </li>
              </ol>
            </div>

            {/* License Contact & Related Documents (5 cols) */}
            <aside className="reveal-section flex flex-col gap-xl lg:col-span-5">
              {/* Questions About Licensing? */}
              <div className="flex flex-col gap-lg rounded-lg border border-light-border-strong bg-light-surface p-2xl dark:border-dark-border-strong dark:bg-dark-surface">
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                    04 · License Contact
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Questions About Licensing?
                  </h2>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Reach out to the studio for licensing clarification, attribution inquiries, or
                    permission requests.
                  </p>
                </div>

                <dl className="flex flex-col gap-sm border-t border-light-border pt-md dark:border-dark-border">
                  <div className="flex items-center justify-between gap-md">
                    <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                      Developer
                    </dt>
                    <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                      M S RADITYA
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-md">
                    <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                      Studio
                    </dt>
                    <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                      NYRVEN
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-md">
                    <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                      Email
                    </dt>
                    <dd>
                      <a
                        href="mailto:nyrven.project@gmail.com"
                        className="font-mono text-mono-sm text-accent-cyan hover:underline"
                      >
                        nyrven.project@gmail.com
                      </a>
                    </dd>
                  </div>
                </dl>

                <a
                  href="mailto:nyrven.project@gmail.com"
                  className="nyrven-primary-btn inline-flex h-10 items-center justify-center gap-xs rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    mail
                  </span>
                  <span>Contact NYRVEN</span>
                </a>
              </div>

              {/* Related Documents */}
              <div className="flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Related Documents
                </span>
                <div className="flex flex-col gap-xs">
                  <Link
                    to="/terms"
                    className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-background-elevated p-md transition-colors hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-background-elevated"
                  >
                    <span className="font-title text-body-md text-light-on-surface dark:text-dark-on-surface">
                      Terms of Service
                    </span>
                    <span
                      className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/license"
                    aria-current="page"
                    className="nyrven-btn flex items-center justify-between rounded border border-accent-cyan/40 bg-light-background-elevated p-md transition-colors dark:bg-dark-background-elevated"
                  >
                    <span className="font-title text-body-md text-accent-cyan">License</span>
                    <span className="font-mono text-label-sm text-accent-cyan">Current</span>
                  </Link>
                  <Link
                    to="/privacy"
                    className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-background-elevated p-md transition-colors hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-background-elevated"
                  >
                    <span className="font-title text-body-md text-light-on-surface dark:text-dark-on-surface">
                      Privacy Policy
                    </span>
                    <span
                      className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/changelog"
                    className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-background-elevated p-md transition-colors hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-background-elevated"
                  >
                    <span className="font-title text-body-md text-light-on-surface dark:text-dark-on-surface">
                      Changelog
                    </span>
                    <span
                      className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                  <Link
                    to="/docs"
                    className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-background-elevated p-md transition-colors hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-background-elevated"
                  >
                    <span className="font-title text-body-md text-light-on-surface dark:text-dark-on-surface">
                      Documents
                    </span>
                    <span
                      className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* INDIVIDUAL LICENSE DETAIL DRAWER */}
        {activeRecord && (
          <div
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveRecord(null);
            }}
            className="fixed inset-0 z-50 flex justify-end bg-dark-background/80 backdrop-blur-md"
          >
            <aside
              role="dialog"
              aria-modal="true"
              aria-labelledby="detail-item-title"
              className="drawer-panel flex h-full w-full max-w-lg flex-col justify-between overflow-y-auto border-l border-light-border-strong bg-light-surface shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
            >
              <div>
                <div
                  aria-hidden="true"
                  className="h-0.5 w-full bg-gradient-to-r from-spectral-cyan via-spectral-purple to-spectral-magenta"
                />
                <div className="flex items-center justify-between gap-md border-b border-light-border px-2xl py-xl dark:border-dark-border">
                  <div className="flex flex-col">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                      {activeRecord.category}
                    </span>
                    <h3
                      id="detail-item-title"
                      className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
                    >
                      {activeRecord.item}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveRecord(null)}
                    aria-label="Close license detail"
                    className="nyrven-btn flex h-9 items-center gap-xs rounded border border-light-border bg-light-surface-raised px-md font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-secondary"
                  >
                    <span>ESC</span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>

                <div className="flex flex-col gap-xl p-2xl">
                  <dl className="flex flex-col gap-md">
                    <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                        License
                      </dt>
                      <dd className="text-right font-mono text-mono-sm text-accent-cyan">
                        {activeRecord.license}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                        License Version
                      </dt>
                      <dd className="text-right font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {activeRecord.version || '1.0.0'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                        Copyright Holder
                      </dt>
                      <dd className="text-right font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {activeRecord.owner}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                        Copyright
                      </dt>
                      <dd className="text-right font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {activeRecord.copyright}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-md rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                        License Status
                      </dt>
                      <dd
                        className={`text-right font-mono text-mono-sm ${
                          activeRecord.status === 'Specified' ? 'text-success' : 'text-accent-cyan'
                        }`}
                      >
                        {activeRecord.status}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                        Reference
                      </dt>
                      <dd className="break-all font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {activeRecord.reference}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <dt className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                        Applicable Usage Conditions
                      </dt>
                      <dd className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                        {activeRecord.conditions}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-sm border-t border-light-border bg-light-background-elevated px-2xl py-lg dark:border-dark-border dark:bg-dark-background-elevated">
                <button
                  type="button"
                  onClick={handleCopyReference}
                  className="nyrven-btn inline-flex h-10 items-center gap-xs rounded border border-light-border bg-light-surface px-md font-mono text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    content_copy
                  </span>
                  <span>Copy License Reference</span>
                </button>
                {activeRecord.docHref.startsWith('http') ? (
                  <a
                    href={activeRecord.docHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="nyrven-primary-btn inline-flex h-10 items-center gap-xs rounded bg-light-primary px-md font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span>{activeRecord.docLabel}</span>
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      open_in_new
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = activeRecord.docHref.replace('#', '');
                      setActiveRecord(null);
                      scrollToTarget(targetId);
                    }}
                    className="nyrven-primary-btn inline-flex h-10 items-center gap-xs rounded bg-light-primary px-md font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span>{activeRecord.docLabel || 'View Full EULA'}</span>
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      arrow_downward
                    </span>
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
