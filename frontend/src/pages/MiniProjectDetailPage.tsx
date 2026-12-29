import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';
import { MINI_PROJECTS } from '@/data/miniProjects';
import type { MiniProjectItem } from '@/data/types';
import { fetchPublicMiniProjects } from '@/services/stage3';
import { NotFoundPage } from './NotFoundPage';

const SPECTRAL_HUES = ['#36D7E8', '#4F8CFF', '#9B6BFF', '#F05AD5', '#45D483'];

const VIEWER_PRESETS = [
  { name: 'Sparse Cluster (12% Spectral)', threshold: 0.72, mono: false },
  { name: 'Dense Spectral Matrix', threshold: 0.5, mono: false },
  { name: 'Monochrome Editorial Header', threshold: 0.65, mono: true },
] as const;

interface MainFunctionItem {
  icon: string;
  title: string;
  summary: string;
  detail: string;
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSlug(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildMainFunctions(mini: MiniProjectItem): MainFunctionItem[] {
  if (mini.slug === 'pixel-grid-snippets') {
    return [
      {
        icon: 'grid_on',
        title: 'Seeded Geometry Grid',
        summary: 'Generates deterministic pixel placements with zero overlapping clusters.',
        detail: 'Uses Mulberry32 PRNG seed so any cluster can be reproduced identically across reloads.',
      },
      {
        icon: 'palette',
        title: 'Spectral Hue Restraint',
        summary: 'Caps colored pixels to 12% density so typography remains legible.',
        detail: 'Applies NYRVEN 8-hue spectral tokens only to sparse accent cells while keeping 88% monochrome.',
      },
      {
        icon: 'code',
        title: 'One-Click SVG Export',
        summary: 'Copies minified, viewBox-ready SVG snippets to your clipboard.',
        detail: 'Outputs clean <svg> with inline opacity attributes and zero external CSS dependencies.',
      },
    ];
  }

  return [
    {
      icon: mini.icon,
      title: 'Deterministic Execution',
      summary: mini.summary,
      detail: `Operates entirely client-side inside NYRVEN Studio with zero telemetry or hidden state.`,
    },
    {
      icon: 'tune',
      title: 'Tokenized Surface Contrast',
      summary: 'Adapts cleanly between NYRVEN Dark and Light editorial themes.',
      detail: `Validated against ${mini.stack.join(' · ')} boundaries for predictable rendering.`,
    },
    {
      icon: 'content_copy',
      title: 'Portable Usage Recipe',
      summary: 'Ready-to-paste configuration snippet and clear step-by-step instructions.',
      detail: mini.howToUse[0] ?? 'Follow the three-step lab workflow below to reproduce locally.',
    },
  ];
}

function MiniProjectDetailView({
  mini,
  allMinis,
}: {
  mini: MiniProjectItem;
  allMinis: MiniProjectItem[];
}) {
  const pageRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { pushToast } = useToast();

  usePageMotion(pageRef);

  const [density, setDensity] = useState<'low' | 'high'>('low');
  const [seed, setSeed] = useState(() => hashSlug(mini.slug) + 4096);
  const [openFnIdx, setOpenFnIdx] = useState<number | null>(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [presetIdx, setPresetIdx] = useState(0);

  const mainFunctions = buildMainFunctions(mini);
  const quickSwitchMinis = allMinis.slice(0, 4);
  const moreMinis = allMinis.filter((m) => m.slug !== mini.slug).slice(0, 3);
  const isActive = mini.status === 'ACTIVE';

  const snippetLines = useMemo(() => {
    if (mini.slug === 'pixel-grid-snippets') {
      return [
        `<!-- NYRVEN Seeded Pixel Cluster (seed: ${seed}) -->`,
        `<svg viewBox="0 0 120 40" class="w-full opacity-80" aria-hidden="true">`,
        `  <rect x="12" y="8" width="8" height="8" rx="1" fill="#36D7E8" />`,
        `</svg>`,
      ];
    }
    return [
      `<!-- NYRVEN Mini Experiment: ${mini.name} (${mini.tag}) -->`,
      `<section data-nyrven-lab="${mini.slug}" data-seed="${seed}">`,
      `  <!-- Stack: ${mini.stack.join(' · ')} -->`,
      `</section>`,
    ];
  }, [mini.name, mini.slug, mini.stack, mini.tag, seed]);

  const stageCells = useMemo(() => {
    const rand = mulberry32(seed);
    const threshold = density === 'high' ? 0.55 : 0.72;
    return Array.from({ length: 60 }, (_, idx) => {
      const r = rand();
      const colored = rand() > 0.75;
      const hue = SPECTRAL_HUES[Math.floor(rand() * SPECTRAL_HUES.length)];
      return {
        id: idx,
        active: r > threshold,
        bg: colored ? hue : '#F4F5F7',
        opacity: colored ? 0.9 : 0.25,
      };
    });
  }, [density, seed]);

  const viewerCells = useMemo(() => {
    const preset = VIEWER_PRESETS[presetIdx];
    const rand = mulberry32(seed + presetIdx * 97);
    return Array.from({ length: 72 }, (_, idx) => {
      const r = rand();
      const colored = !preset.mono && rand() > 0.72;
      const hue = SPECTRAL_HUES[Math.floor(rand() * SPECTRAL_HUES.length)];
      return {
        id: idx,
        active: r > preset.threshold,
        bg: colored ? hue : '#F4F5F7',
        opacity: colored ? 0.92 : 0.26,
      };
    });
  }, [presetIdx, seed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewerOpen(false);
      }
      if (viewerOpen) {
        if (e.key === 'ArrowLeft') {
          setPresetIdx((prev) => (prev - 1 + VIEWER_PRESETS.length) % VIEWER_PRESETS.length);
        } else if (e.key === 'ArrowRight') {
          setPresetIdx((prev) => (prev + 1) % VIEWER_PRESETS.length);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerOpen]);

  const handleOpenMiniProject = () => {
    if (mini.externalUrl && /^https?:\/\//i.test(mini.externalUrl)) {
      window.open(mini.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    pushToast({
      title: 'Interactive lab preview active below',
      description: `${mini.name} runs locally in-browser with zero credit cost.`,
      variant: 'info',
    });
  };

  const handleCopySnippet = () => {
    const text = snippetLines.join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
    pushToast({ title: 'Snippet copied to clipboard', variant: 'success' });
  };

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div ref={pageRef} className="nyrven-page-enter relative">

      {/* 1. MINI PROJECT HEADER */}
      <section className="border-b border-light-border dark:border-dark-border bg-light-background dark:bg-dark-background">
        <div className="nyrven-container pt-3xl pb-3xl flex flex-col gap-xl">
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
              <Link
                to="/#mini-projects"
                className="hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
              >
                Mini Projects
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-light-on-surface dark:text-dark-on-surface">{mini.name}</span>
            </nav>

            <div className="flex flex-wrap items-center gap-sm">
              <div
                className="flex flex-wrap items-center gap-xs p-1 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border"
                role="tablist"
                aria-label="Switch mini project"
              >
                {quickSwitchMinis.map((item) => {
                  const selected = item.slug === mini.slug;
                  const shortLabel = item.name.replace(/\s+(Snippets|Styler|Lab)$/i, '');
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        if (!selected) {
                          navigate(`/mini-projects/${item.slug}`);
                          pushToast({ title: `Loaded ${item.name}`, variant: 'info' });
                        }
                      }}
                      className={
                        selected
                          ? 'px-md py-xs rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm'
                          : 'px-md py-xs rounded-sm text-light-text-muted dark:text-dark-text-muted hover:text-light-on-surface dark:hover:text-dark-on-surface font-mono text-mono-sm transition-colors'
                      }
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>

              <Link
                to="/#mini-projects"
                className="nyrven-btn inline-flex items-center gap-xs h-9 px-md rounded bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-md"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to Mini Projects</span>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3xl items-end">
            <div className="lg:col-span-8 flex flex-col gap-md">
              <div className="hero-enter-2 flex items-center gap-sm flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-sm py-0.5 rounded-full font-mono text-mono-sm ${
                    isActive
                      ? 'bg-success/10 text-success'
                      : 'bg-light-surface-raised dark:bg-dark-surface-raised text-light-text-muted dark:text-dark-text-muted'
                  }`}
                >
                  {isActive ? (
                    <span className="relative flex h-2 w-2" aria-hidden="true">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-success" />
                    </span>
                  ) : (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-light-text-muted dark:bg-dark-text-muted"
                      aria-hidden="true"
                    />
                  )}
                  <span>{mini.status}</span>
                </span>
                <span className="font-mono text-mono-sm px-sm py-0.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary tabular-nums">
                  {mini.stack[0] ?? 'Web'}
                </span>
                <span className="font-mono text-mono-sm px-sm py-0.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary">
                  {mini.tag}
                </span>
                <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted tabular-nums">
                  Updated {mini.updatedAt}
                </span>
              </div>

              <h1 className="hero-enter-2 font-headline text-display-md sm:text-display-lg text-light-on-background dark:text-dark-primary tracking-tight">
                {mini.name}
              </h1>

              <p className="hero-enter-3 font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary max-w-prose text-pretty">
                {mini.summary}
              </p>
            </div>

            <div className="hero-enter-4 lg:col-span-4 flex flex-col items-end gap-sm">
              <button
                type="button"
                onClick={handleOpenMiniProject}
                className="nyrven-primary-btn w-full inline-flex items-center justify-center gap-sm px-xl py-lg rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-dark-surface-raised hover:text-dark-on-surface font-label text-label-lg"
              >
                <span>{mini.externalUrl ? 'OPEN MINI PROJECT' : 'LAUNCH LAB PREVIEW'}</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {mini.externalUrl ? 'open_in_new' : 'science'}
                </span>
              </button>
              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                {isActive
                  ? 'Actively maintained · Runs locally in browser'
                  : 'Active maintenance ended · Experiment remains inspectable'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. SCREENSHOT & INTERACTIVE LAB PREVIEW */}
      <section className="hero-enter-4 border-b border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated">
        <div className="nyrven-container py-4xl">
          <div className="rounded-lg border border-light-border-strong dark:border-dark-border-strong bg-dark-background-elevated overflow-hidden">
            <div className="px-xl py-sm border-b border-dark-border bg-dark-surface flex flex-wrap items-center justify-between gap-md">
              <div className="flex items-center gap-md">
                <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                  science
                </span>
                <span className="font-mono text-mono-sm text-dark-text-secondary">
                  Interactive Lab Preview · {mini.name}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-xs">
                <button
                  type="button"
                  onClick={() => setDensity('low')}
                  className={
                    density === 'low'
                      ? 'px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border-strong text-dark-primary font-mono text-mono-sm'
                      : 'px-md py-xs rounded-sm border border-transparent text-dark-text-muted hover:text-dark-primary font-mono text-mono-sm transition-colors'
                  }
                >
                  Sparse
                </button>
                <button
                  type="button"
                  onClick={() => setDensity('high')}
                  className={
                    density === 'high'
                      ? 'px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border-strong text-dark-primary font-mono text-mono-sm'
                      : 'px-md py-xs rounded-sm border border-transparent text-dark-text-muted hover:text-dark-primary font-mono text-mono-sm transition-colors'
                  }
                >
                  Dense
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSeed((s) => (s + 137) % 99999);
                    pushToast({ title: 'Generated new pixel seed', variant: 'info' });
                  }}
                  className="nyrven-btn px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border text-accent-cyan font-mono text-mono-sm"
                >
                  Shuffle Seed
                </button>
                <button
                  type="button"
                  onClick={() => setViewerOpen(true)}
                  className="nyrven-btn px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border text-dark-on-surface font-mono text-mono-sm inline-flex items-center gap-xs"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    open_in_full
                  </span>
                  <span>Expand</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl p-2xl bg-dark-background items-center">
              <div className="lg:col-span-8 h-64 rounded-md bg-dark-surface border border-dark-border p-lg flex items-center justify-center relative overflow-hidden">
                <div className="grid grid-cols-12 gap-2 w-full max-w-lg">
                  {stageCells.map((cell) =>
                    cell.active ? (
                      <div
                        key={cell.id}
                        className="h-5 rounded-sm transition-all duration-200"
                        style={{ backgroundColor: cell.bg, opacity: cell.opacity }}
                      />
                    ) : (
                      <div key={cell.id} className="h-5 rounded-sm border border-dark-border/40" />
                    )
                  )}
                </div>
              </div>
              <div className="lg:col-span-4 flex flex-col gap-md">
                <div className="p-lg rounded-md bg-dark-surface border border-dark-border flex flex-col gap-xs">
                  <span className="font-mono text-label-sm text-dark-text-muted">OUTPUT FORMAT</span>
                  <span className="font-mono text-mono-md text-dark-primary">
                    {mini.slug === 'pixel-grid-snippets' ? 'Inline SVG · 1.4 KB' : `${mini.stack[0] ?? 'Web'} · Local`}
                  </span>
                </div>
                <div className="p-lg rounded-md bg-dark-surface border border-dark-border flex flex-col gap-xs">
                  <span className="font-mono text-label-sm text-dark-text-muted">PALETTE MODE</span>
                  <span className="font-mono text-mono-md text-accent-cyan">NYRVEN Spectral (8-Hue)</span>
                </div>
                <div className="p-lg rounded-md bg-dark-surface border border-dark-border flex flex-col gap-xs">
                  <span className="font-mono text-label-sm text-dark-text-muted">INTERACTION</span>
                  <span className="font-mono text-mono-md text-dark-on-surface">
                    Seed #{seed} · Click &ldquo;Shuffle Seed&rdquo;
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. PURPOSE & BACKGROUND + MAIN FUNCTIONS */}
      <section className="reveal-section nyrven-container py-5xl grid grid-cols-1 lg:grid-cols-12 gap-3xl items-start">
        <div className="lg:col-span-7 flex flex-col gap-lg">
          <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
            Purpose &amp; Background
          </span>
          <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
            Why This Experiment Exists
          </h2>
          <div className="flex flex-col gap-md font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
            <p>{mini.whyItExists}</p>
            <p>
              Built to stay fast, readable, and completely self-contained in the browser: adjust parameters,
              verify contrast in both Dark and Light themes, and carry patterns straight into your project.
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col gap-md">
          <div className="flex items-center justify-between">
            <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
              Main Functions
            </span>
            <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
              Click to expand
            </span>
          </div>
          <div className="flex flex-col divide-y divide-light-border dark:divide-dark-border">
            {mainFunctions.map((fn, idx) => {
              const isOpen = openFnIdx === idx;
              return (
                <div key={fn.title} data-open={isOpen} className="py-sm first:pt-0 last:pb-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFnIdx((cur) => (cur === idx ? null : idx))}
                    className="w-full flex items-start justify-between gap-md text-left"
                  >
                    <div className="flex items-start gap-md">
                      <span
                        className="material-symbols-outlined text-title-md text-accent-cyan shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        {fn.icon}
                      </span>
                      <div>
                        <div className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {fn.title}
                        </div>
                        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          {fn.summary}
                        </p>
                      </div>
                    </div>
                    <span
                      className="nyrven-accordion-chevron material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted shrink-0"
                      aria-hidden="true"
                    >
                      expand_more
                    </span>
                  </button>
                  <div className="nyrven-accordion-wrap">
                    <div className="nyrven-accordion-inner">
                      <div className="mt-sm pl-8 font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        {fn.detail}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. HOW TO USE + USAGE CODE + TECHNOLOGY & REQUIREMENTS */}
      <section className="reveal-section border-y border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated">
        <div className="nyrven-container py-5xl flex flex-col gap-3xl">
          <div className="flex flex-col gap-xs">
            <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
              Workflow
            </span>
            <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
              How to Use
            </h2>
          </div>

          <div className="reveal-stagger grid grid-cols-1 md:grid-cols-3 gap-xl items-stretch">
            {mini.howToUse.map((step, idx) => (
              <div
                key={step}
                className="nyrven-interactive-card h-full p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong flex flex-col gap-sm"
              >
                <span className="font-mono text-mono-sm text-accent-cyan">STEP 0{idx + 1}</span>
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {idx === 0 ? 'Configure & Select' : idx === 1 ? 'Inspect Output' : 'Apply Cleanly'}
                </h3>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  {step}
                </p>
              </div>
            ))}
          </div>

          {/* Copyable Usage Code Block */}
          <div className="rounded-lg border border-dark-border-strong bg-dark-background-elevated overflow-hidden">
            <div className="px-xl py-sm border-b border-dark-border bg-dark-surface flex items-center justify-between gap-md">
              <span className="font-mono text-mono-sm text-dark-text-secondary">
                {mini.slug}-embed.html
              </span>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="nyrven-btn inline-flex items-center gap-xs px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border text-dark-on-surface font-mono text-mono-sm"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  {copiedCode ? 'check' : 'content_copy'}
                </span>
                <span>{copiedCode ? 'Copied!' : 'Copy Snippet'}</span>
              </button>
            </div>
            <div className="p-xl font-mono text-mono-md text-dark-text-secondary flex flex-col gap-1 leading-relaxed overflow-x-auto">
              {snippetLines.map((line, idx) => (
                <div key={line} className="flex gap-xl min-w-max">
                  <span className="w-5 text-right text-dark-text-muted select-none">{idx + 1}</span>
                  <span
                    className={
                      idx === 0
                        ? 'text-dark-text-muted'
                        : idx === 1 || idx === snippetLines.length - 1
                        ? 'text-accent-cyan'
                        : 'text-dark-on-surface'
                    }
                  >
                    {line}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Technology & Requirements + Development Info & Changelog */}
          <div className="reveal-stagger grid grid-cols-1 lg:grid-cols-12 gap-xl items-stretch">
            <div className="lg:col-span-6 p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col gap-md">
              <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Technology &amp; Requirements
              </h3>
              <div className="flex flex-wrap gap-sm">
                {mini.stack.map((tech) => (
                  <span
                    key={tech}
                    className="px-md py-xs rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    {tech}
                  </span>
                ))}
              </div>
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                Runs in any modern desktop browser (Chrome, Edge, Firefox, Safari). No backend or account required.
              </p>
            </div>

            <div className="lg:col-span-6 p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Development Info &amp; Changelog
                </h3>
                <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                  M S RADITYA
                </span>
              </div>
              <div className="flex flex-col gap-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                <div className="flex items-center justify-between">
                  <span>
                    <strong className="font-mono text-light-on-surface dark:text-dark-on-surface">
                      {mini.updatedAt}
                    </strong>{' '}
                    — Aligned {mini.name} presets and Reduced Motion support
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>
                    <strong className="font-mono text-light-on-surface dark:text-dark-on-surface">
                      Initial
                    </strong>{' '}
                    — Published studio experiment under NYRVEN Lab
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. MORE MINI PROJECTS (Matches Home 1-Column List Pattern) */}
      <section className="reveal-section nyrven-container py-5xl flex flex-col gap-xl">
        <div className="flex flex-wrap items-end justify-between gap-md">
          <div>
            <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
              More Mini Projects
            </h2>
            <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary mt-xs">
              Quick experiments and focused builds from the NYRVEN lab.
            </p>
          </div>
          <Link
            to="/projects/nyrven-studio-core"
            className="nyrven-btn px-lg py-sm rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
          >
            View Full Projects
          </Link>
        </div>

        <div className="flex flex-col divide-y divide-light-border dark:divide-dark-border rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface overflow-hidden">
          {moreMinis.map((item) => (
            <Link
              key={item.slug}
              to={`/mini-projects/${item.slug}`}
              className="group p-xl text-left hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised flex items-center justify-between gap-lg transition-colors"
            >
              <div className="flex flex-col gap-xs min-w-0">
                <div className="flex items-center gap-sm flex-wrap">
                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {item.name}
                  </span>
                  <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                    {item.tag}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  {item.summary}
                </p>
              </div>
              <div className="flex items-center gap-lg shrink-0">
                <span
                  className={`px-sm py-0.5 rounded-full font-mono text-mono-sm ${
                    item.status === 'ACTIVE'
                      ? 'bg-success/10 text-success'
                      : 'bg-light-surface-raised dark:bg-dark-surface-raised text-light-text-muted dark:text-dark-text-muted'
                  }`}
                >
                  {item.status}
                </span>
                <span
                  className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* FULL-SIZE LAB VIEWER MODAL */}
      {viewerOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewerOpen(false);
          }}
          className="fixed inset-0 z-50 bg-dark-background/90 backdrop-blur-md flex items-center justify-center p-lg sm:p-2xl"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Full-Size Lab Preview"
            className="nyrven-modal-panel w-full max-w-4xl rounded-lg bg-dark-surface border border-dark-border-strong shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-xl py-md border-b border-dark-border flex items-center justify-between gap-md">
              <div className="flex items-center gap-md">
                <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                  science
                </span>
                <span className="font-mono text-mono-sm text-dark-primary">
                  Full-Size Preview · {VIEWER_PRESETS[presetIdx].name}
                </span>
              </div>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  aria-label="Previous preset"
                  onClick={() =>
                    setPresetIdx((prev) => (prev - 1 + VIEWER_PRESETS.length) % VIEWER_PRESETS.length)
                  }
                  className="nyrven-btn w-8 h-8 rounded bg-dark-surface-raised border border-dark-border text-dark-on-surface inline-flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Next preset"
                  onClick={() => setPresetIdx((prev) => (prev + 1) % VIEWER_PRESETS.length)}
                  className="nyrven-btn w-8 h-8 rounded bg-dark-surface-raised border border-dark-border text-dark-on-surface inline-flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewerOpen(false)}
                  className="nyrven-btn h-8 px-md rounded bg-dark-surface-raised border border-dark-border text-dark-text-secondary font-mono text-mono-sm inline-flex items-center gap-xs"
                >
                  <span>ESC</span>
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>
            <div className="p-3xl bg-dark-background flex flex-col items-center justify-center gap-lg min-h-[360px]">
              <div className="grid grid-cols-12 gap-2.5 w-full max-w-2xl">
                {viewerCells.map((cell) =>
                  cell.active ? (
                    <div
                      key={cell.id}
                      className="h-6 rounded-sm"
                      style={{ backgroundColor: cell.bg, opacity: cell.opacity }}
                    />
                  ) : (
                    <div key={cell.id} className="h-6 rounded-sm border border-dark-border/35" />
                  )
                )}
              </div>
              <p className="font-mono text-mono-sm text-dark-text-muted">
                Preset {presetIdx + 1} of {VIEWER_PRESETS.length} · Use Arrow Left / Right to switch presets
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
    </PublicShell>
  );
}

export function MiniProjectDetailPage() {
  const { slug } = useParams();
  const [minis, setMinis] = useState<MiniProjectItem[]>(MINI_PROJECTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchPublicMiniProjects()
      .then((list) => {
        if (active) setMinis(list);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const mini = slug ? minis.find((m) => m.slug === slug) : undefined;

  if (!mini && !loaded) {
    return (
      <PublicShell>
        <div className="nyrven-container py-4xl font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted">
          Loading mini project...
        </div>
      </PublicShell>
    );
  }

  if (!mini) {
    return <NotFoundPage />;
  }

  return <MiniProjectDetailView key={mini.slug} mini={mini} allMinis={minis} />;
}

export default MiniProjectDetailPage;
