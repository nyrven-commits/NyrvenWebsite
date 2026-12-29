import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';
import { MINI_PROJECTS } from '@/data/miniProjects';
import { PROJECTS } from '@/data/projects';
import type { MiniProjectItem, ProjectItem } from '@/data/types';
import { fetchPublicMiniProjects, fetchPublicProjects } from '@/services/stage3';
import { NotFoundPage } from './NotFoundPage';

interface PreviewTabData {
  key: 'workspace' | 'pipeline' | 'inspector';
  label: string;
  eyebrow: string;
  title: string;
  desc: string;
  stat1Label: string;
  stat1Value: string;
  stat1Sub: string;
  stat2Label: string;
  stat2Value: string;
  stat2Sub: string;
  stat3Label: string;
  stat3Value: string;
  stat3Sub: string;
}

interface FeatureDetail {
  key: string;
  icon: string;
  title: string;
  summary: string;
  desc: string;
  spec: string;
}

interface TechDetail {
  key: string;
  layer: 'core' | 'runtime';
  icon: string;
  accentClass: string;
  badge: string;
  title: string;
  shortDesc: string;
  layerHeading: string;
  desc: string;
}

interface InstallTab {
  key: 'web' | 'windows' | 'cli';
  label: string;
  lines: { text: string; highlight?: boolean }[];
}

interface ProjectRelease {
  version: string;
  date: string;
  isLatest?: boolean;
  newFeatures: string;
  improvements: string;
  bugFixes: string;
}

const FEATURE_META: Record<
  string,
  { icon: string; title: string; spec: string }[]
> = {
  'nyrven-studio-core': [
    { icon: 'bolt', title: 'Instant Command Palette', spec: 'AVG LATENCY: 14 ms · INDEXED KEYS: 1,284 · SHORTCUT: ⌘K / Ctrl+K' },
    { icon: 'folder_data', title: 'Local-First Asset Indexing', spec: 'STORAGE: SQLite + IndexedDB · LOCK-IN: None · SYNC: On-Demand' },
    { icon: 'layers', title: 'Isolated Sandbox Profiles', spec: 'SNAPSHOTS: Copy-on-Write · ROLLBACK: Instant · ISOLATION: Per-Profile' },
    { icon: 'sync_alt', title: 'Cross-Platform Sync Bridge', spec: 'TARGETS: Win64 + Web · FORMAT: Portable JSON · VERIFICATION: SHA-256' },
  ],
};

function buildPreviewTabs(project: ProjectItem): PreviewTabData[] {
  if (project.slug === 'nyrven-studio-core') {
    return [
      {
        key: 'workspace',
        label: 'Workspace Canvas',
        eyebrow: 'WORKSPACE CANVAS · ACTIVE NODE',
        title: 'Modular Workspace & Command Routing',
        desc: 'Zero-latency project switching with keyboard-driven command execution, isolated workspace state, and deterministic build pipelines.',
        stat1Label: 'INDEXED ASSETS',
        stat1Value: '1,284',
        stat1Sub: 'Local SQLite + Cache',
        stat2Label: 'COMMAND LATENCY',
        stat2Value: '14 ms',
        stat2Sub: 'Keyboard First',
        stat3Label: 'TARGET PLATFORMS',
        stat3Value: project.platforms.join(' + '),
        stat3Sub: 'Unified Runtime',
      },
      {
        key: 'pipeline',
        label: 'Asset Pipeline',
        eyebrow: 'ASSET PIPELINE · LOCAL INDEX',
        title: 'Deterministic Asset & Preset Indexing',
        desc: 'Tracks icons, tokens, and build artifacts locally with instant checksum diffing and zero cloud dependency.',
        stat1Label: 'REGISTERED TOKENS',
        stat1Value: '412',
        stat1Sub: 'Dual-Theme Validated',
        stat2Label: 'DIFF RESOLUTION',
        stat2Value: '4.8 ms',
        stat2Sub: 'Zero Layout Shift',
        stat3Label: 'CACHE ENGINE',
        stat3Value: 'SQLite',
        stat3Sub: 'Local-First Index',
      },
      {
        key: 'inspector',
        label: 'Command Inspector',
        eyebrow: 'COMMAND INSPECTOR · RUNTIME',
        title: 'Keyboard-First Action Graph',
        desc: 'Bind custom studio macros, script runners, and project launch targets to a single fuzzy command bar.',
        stat1Label: 'BOUND ACTIONS',
        stat1Value: '68',
        stat1Sub: 'Deterministic Routes',
        stat2Label: 'SEARCH RESPONSE',
        stat2Value: '2.1 ms',
        stat2Sub: 'Debounced Filter',
        stat3Label: 'PRIMARY SHORTCUT',
        stat3Value: 'Ctrl + K',
        stat3Sub: 'Global Access',
      },
    ];
  }

  return [
    {
      key: 'workspace',
      label: 'Workspace Canvas',
      eyebrow: `${project.category.toUpperCase()} · ACTIVE MODULE`,
      title: project.name,
      desc: project.summary,
      stat1Label: 'BUILD VERSION',
      stat1Value: project.version,
      stat1Sub: project.updatedAt,
      stat2Label: 'STATUS',
      stat2Value: project.status,
      stat2Sub: project.status === 'ACTIVE' ? 'Actively Maintained' : 'Archived Reference',
      stat3Label: 'PLATFORMS',
      stat3Value: project.platforms.join(' · '),
      stat3Sub: 'Target Environments',
    },
    {
      key: 'pipeline',
      label: 'Core Capabilities',
      eyebrow: 'ARCHITECTURE · PIPELINE',
      title: 'Designed Capabilities & Reliability',
      desc: project.overview,
      stat1Label: 'CAPABILITIES',
      stat1Value: `0${project.features.length}`,
      stat1Sub: 'Verified Modules',
      stat2Label: 'STACK LAYERS',
      stat2Value: `0${project.stack.length}`,
      stat2Sub: 'Primary Technologies',
      stat3Label: 'WORKFLOW STEPS',
      stat3Value: `0${project.usageSteps.length}`,
      stat3Sub: 'Setup Checklist',
    },
    {
      key: 'inspector',
      label: 'Runtime Notes',
      eyebrow: 'RUNTIME · INSPECTION',
      title: 'Execution & Setup Boundaries',
      desc: project.problems[0] ?? project.summary,
      stat1Label: 'CATEGORY',
      stat1Value: project.category.split(' ')[0] || 'Studio',
      stat1Sub: project.category,
      stat2Label: 'UPDATED',
      stat2Value: project.updatedAt,
      stat2Sub: 'Archive Timestamp',
      stat3Label: 'MAINTAINER',
      stat3Value: 'NYRVEN',
      stat3Sub: 'M S RADITYA',
    },
  ];
}

function buildFeatureDetails(project: ProjectItem): FeatureDetail[] {
  const presets = FEATURE_META[project.slug];
  const fallbackIcons = ['bolt', 'folder_data', 'layers', 'sync_alt'];

  return project.features.map((feat, idx) => {
    const preset = presets?.[idx];
    return {
      key: `feat-${idx}`,
      icon: preset?.icon ?? fallbackIcons[idx % fallbackIcons.length],
      title: preset?.title ?? `Capability 0${idx + 1}`,
      summary: feat,
      desc: `${feat} Built directly into ${project.name} (${project.version}) with strict adherence to NYRVEN reliability and visual standards.`,
      spec:
        preset?.spec ??
        `MODULE: ${project.slug.toUpperCase()} · VERSION: ${project.version} · TARGET: ${project.platforms.join(' + ')}`,
    };
  });
}

function buildTechDetails(project: ProjectItem): TechDetail[] {
  const coreIcons = ['code', 'web', 'palette'];
  const runtimeIcons = ['desktop_windows', 'database', 'animation'];
  const runtimeAccents = ['text-spectral-purple', 'text-spectral-green', 'text-accent-magenta'];

  return project.stack.map((tech, idx) => {
    const isCore = idx < Math.ceil(project.stack.length / 2);
    return {
      key: `tech-${idx}`,
      layer: isCore ? 'core' : 'runtime',
      icon: isCore ? coreIcons[idx % coreIcons.length] : runtimeIcons[idx % runtimeIcons.length],
      accentClass: isCore ? 'text-accent-cyan' : runtimeAccents[idx % runtimeAccents.length],
      badge: isCore ? 'CORE' : 'RUNTIME',
      title: tech,
      shortDesc: isCore
        ? `Core ${tech} module for ${project.name}`
        : `Runtime & platform integration via ${tech}`,
      layerHeading: `${isCore ? 'CORE & INTERFACE' : 'RUNTIME, STORAGE & MOTION'} · ${project.version}`,
      desc: `${tech} powers key architecture responsibilities inside ${project.name}, ensuring consistent ${project.platforms.join(' & ')} execution and maintainable long-term structure.`,
    };
  });
}

function buildInstallTabs(project: ProjectItem): InstallTab[] {
  if (project.slug === 'nyrven-studio-core') {
    return [
      {
        key: 'web',
        label: 'Web Workspace',
        lines: [
          { text: '# Install locked dependencies inside frontend/' },
          { text: 'npm --prefix frontend install', highlight: true },
          { text: '# Launch local workspace server on port 3000' },
        ],
      },
      {
        key: 'windows',
        label: 'Windows Desktop',
        lines: [
          { text: '# Verify production TypeScript types & split Vite bundle' },
          { text: 'npm --prefix frontend run build', highlight: true },
          { text: '# Launch preview shell with deterministic token runtime' },
        ],
      },
      {
        key: 'cli',
        label: 'CLI Runner',
        lines: [
          { text: '# Run workspace typecheck and production diagnostics' },
          { text: 'npm --prefix frontend run typecheck && npm --prefix frontend run lint', highlight: true },
          { text: '# Validates strict TypeScript & ESLint boundaries cleanly' },
        ],
      },
    ];
  }

  return [
    {
      key: 'web',
      label: 'Web Workspace',
      lines: [
        { text: `# Overview workflow for ${project.name}` },
        { text: project.usageSteps[0]?.command ?? `# Navigate directly via NYRVEN Studio (/projects/${project.slug})`, highlight: true },
        { text: `# ${project.usageSteps[0]?.note ?? project.summary}` },
      ],
    },
    {
      key: 'windows',
      label: 'Desktop Setup',
      lines: [
        { text: `# Target platforms: ${project.platforms.join(', ')}` },
        { text: project.usageSteps[1]?.command ?? `# Verify ${project.version} release compatibility`, highlight: true },
        { text: `# ${project.usageSteps[1]?.note ?? 'Runs cleanly with minimal system overhead.'}` },
      ],
    },
    {
      key: 'cli',
      label: 'Notes & Audit',
      lines: [
        { text: `# Package status: ${project.status} (${project.updatedAt})` },
        { text: project.usageSteps[2]?.command ?? `nyrven inspect --project ${project.slug}`, highlight: true },
        { text: `# ${project.usageSteps[2]?.note ?? 'Maintained by M S RADITYA under NYRVEN Studio.'}` },
      ],
    },
  ];
}

function buildProjectReleases(project: ProjectItem): ProjectRelease[] {
  return [
    {
      version: project.version,
      date: project.updatedAt,
      isLatest: true,
      newFeatures: project.features[0] ?? 'Modular NYRVEN studio architecture alignment.',
      improvements: project.features[1] ?? 'Refined layout hierarchy and theme contrast across surfaces.',
      bugFixes: 'Cleaned up edge-case focus states and viewport responsiveness.',
    },
    {
      version: 'v1.2.0',
      date: 'Oct 2026',
      newFeatures: 'Unified tokenized dark/light UI system and companion documentation.',
      improvements: 'Faster keyboard focus cycling across split modules and cards.',
      bugFixes: 'Resolved stale workspace state edge cases on route navigation.',
    },
    {
      version: 'v1.0.0',
      date: 'Jul 2026',
      newFeatures: `Initial public studio architecture for ${project.name}.`,
      improvements: 'Established baseline typography scale and platform targets.',
      bugFixes: 'Eliminated initial layout shift during asset hydration.',
    },
  ];
}

function ProjectDetailView({
  project,
  allProjects,
  allMinis,
}: {
  project: ProjectItem;
  allProjects: ProjectItem[];
  allMinis: MiniProjectItem[];
}) {
  const pageRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { reduceMotion } = useMotion();
  const { pushToast } = useToast();

  usePageMotion(pageRef);

  const previewTabs = buildPreviewTabs(project);
  const featureDetails = buildFeatureDetails(project);
  const techDetails = buildTechDetails(project);
  const installTabs = buildInstallTabs(project);
  const releases = buildProjectReleases(project);

  const coreTech = techDetails.filter((t) => t.layer === 'core');
  const runtimeTech = techDetails.filter((t) => t.layer === 'runtime');

  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [activeModuleIdx, setActiveModuleIdx] = useState(0);
  const [activeInstallTab, setActiveInstallTab] = useState<'web' | 'windows' | 'cli'>('web');
  const [copiedInstall, setCopiedInstall] = useState(false);
  const [setupGuideOpen, setSetupGuideOpen] = useState(false);
  const [openReleaseIdx, setOpenReleaseIdx] = useState<number | null>(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState<FeatureDetail | null>(null);
  const [selectedTech, setSelectedTech] = useState<TechDetail | null>(null);

  const activePreview = previewTabs[activePreviewIdx] ?? previewTabs[0];
  const currentInstall = installTabs.find((t) => t.key === activeInstallTab) ?? installTabs[0];

  const moduleNames = ['core.engine', 'asset.index', 'cmd.palette', 'sync.bridge'];
  const quickSwitchProjects = allProjects.slice(0, 4);
  const companionProjects = allProjects.filter((p) => p.slug !== project.slug).slice(0, 2);
  const featuredMini = allMinis[0] ?? MINI_PROJECTS[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGalleryOpen(false);
        setSelectedFeature(null);
        setSelectedTech(null);
      }
      if (galleryOpen) {
        if (e.key === 'ArrowLeft') {
          setActivePreviewIdx((prev) => (prev - 1 + previewTabs.length) % previewTabs.length);
        } else if (e.key === 'ArrowRight') {
          setActivePreviewIdx((prev) => (prev + 1) % previewTabs.length);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [galleryOpen, previewTabs.length]);

  const handleCopyUrl = () => {
    const targetUrl = project.externalUrl ?? window.location.href;
    navigator.clipboard?.writeText(targetUrl).catch(() => {});
    pushToast({
      title: project.externalUrl ? 'Project URL copied' : 'Project detail link copied',
      variant: 'success',
    });
  };

  const handleCopyInstall = () => {
    const text = currentInstall.lines.map((l) => l.text).join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedInstall(true);
    setTimeout(() => setCopiedInstall(false), 1600);
    pushToast({
      title: 'Setup command copied to clipboard',
      variant: 'success',
    });
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  };

  const handleVisitProject = () => {
    if (project.externalUrl && /^https?:\/\//i.test(project.externalUrl)) {
      window.open(project.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    pushToast({
      title: 'External domain not assigned yet',
      description: `${project.name} is currently documented locally inside NYRVEN Studio.`,
      variant: 'info',
    });
  };

  const isActive = project.status === 'ACTIVE';

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div ref={pageRef} className="nyrven-page-enter relative">

      {/* 1. PROJECT HEADER & METADATA */}
      <section className="border-b border-light-border dark:border-dark-border bg-light-background dark:bg-dark-background">
        <div className="nyrven-container pt-3xl pb-4xl flex flex-col gap-2xl">
          {/* Breadcrumb + Quick Switcher + Back Action */}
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
                to="/#projects"
                className="hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
              >
                Projects
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-light-on-surface dark:text-dark-on-surface">{project.name}</span>
            </nav>

            <div className="flex flex-wrap items-center gap-sm">
              <div
                className="flex flex-wrap items-center gap-xs p-1 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border"
                role="tablist"
                aria-label="Switch project preview"
              >
                {quickSwitchProjects.map((item) => {
                  const selected = item.slug === project.slug;
                  const shortLabel = item.name.replace(/^Nyrven\s+/i, '').split(' ').slice(0, 2).join(' ');
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        if (!selected) {
                          navigate(`/projects/${item.slug}`);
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
                to="/#projects"
                className="nyrven-btn inline-flex items-center gap-xs h-9 px-md rounded bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-md"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to Projects</span>
              </Link>
            </div>
          </div>

          {/* Identity & Primary CTA Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3xl items-center">
            <div className="lg:col-span-8 flex flex-col gap-lg">
              <div className="hero-enter-2 flex items-start sm:items-center gap-lg">
                <div className="nyrven-interactive-card w-16 h-16 rounded-md bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong flex items-center justify-center shrink-0">
                  <span
                    className="card-icon-anim material-symbols-outlined text-headline-lg text-accent-cyan"
                    aria-hidden="true"
                  >
                    {project.icon}
                  </span>
                </div>
                <div className="flex flex-col gap-xs min-w-0">
                  <div className="flex items-center gap-sm flex-wrap">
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
                      <span>{project.status}</span>
                    </span>
                    <span className="font-mono text-mono-sm px-sm py-0.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary tabular-nums">
                      {project.version}
                    </span>
                    <span className="font-mono text-mono-sm px-sm py-0.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-text-muted dark:text-dark-text-muted">
                      {project.category}
                    </span>
                    <span className="font-mono text-mono-sm px-sm py-0.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-text-muted dark:text-dark-text-muted tabular-nums">
                      {project.updatedAt}
                    </span>
                    <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      {project.platforms.join(' · ')}
                    </span>
                  </div>
                  <h1 className="font-headline text-display-md sm:text-display-lg text-light-on-background dark:text-dark-primary tracking-tight text-balance">
                    {project.name}
                  </h1>
                </div>
              </div>

              <p className="hero-enter-3 font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary max-w-prose text-pretty">
                {project.summary}
              </p>
            </div>

            <div className="hero-enter-4 lg:col-span-4 flex flex-col items-end gap-md">
              <div className="w-full flex items-center gap-sm">
                <button
                  type="button"
                  onClick={handleVisitProject}
                  className="nyrven-primary-btn flex-1 inline-flex items-center justify-center gap-sm px-lg py-lg rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-dark-surface-raised hover:text-dark-on-surface font-label text-label-lg"
                >
                  <span>{project.externalUrl ? 'VISIT PROJECT' : 'INTERNAL ARCHIVE'}</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {project.externalUrl ? 'open_in_new' : 'deployed_code'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('installation')}
                  title="Jump to Documentation & Setup"
                  className="nyrven-btn inline-flex items-center justify-center gap-xs px-lg py-lg rounded bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-lg"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    menu_book
                  </span>
                  <span>Docs</span>
                </button>
              </div>
              <div className="w-full flex items-center justify-between gap-sm">
                <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted truncate">
                  {project.externalUrl ?? `nyrven.studio/projects/${project.slug}`}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="nyrven-btn px-md py-xs rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-mono-sm text-light-text-secondary dark:text-dark-text-secondary shrink-0"
                >
                  Copy URL
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE PRODUCT PREVIEW STAGE */}
      <section className="hero-enter-4 border-b border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated">
        <div className="nyrven-container py-4xl">
          <div className="rounded-lg border border-light-border-strong dark:border-dark-border-strong bg-dark-background-elevated overflow-hidden shadow-2xl">
            {/* Window Chrome + Preview View Tabs */}
            <div className="px-xl py-sm border-b border-dark-border bg-dark-surface flex flex-wrap items-center justify-between gap-md">
              <div className="flex items-center gap-lg">
                <div className="flex items-center gap-sm" aria-hidden="true">
                  <span className="w-3 h-3 rounded-full bg-spectral-red" />
                  <span className="w-3 h-3 rounded-full bg-spectral-yellow" />
                  <span className="w-3 h-3 rounded-full bg-spectral-green" />
                </div>
                <span className="font-mono text-mono-sm text-dark-text-secondary truncate">
                  nyrven://{project.slug}/workspace-preview
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-sm">
                <div className="flex flex-wrap items-center gap-xs" role="tablist" aria-label="Project preview screens">
                  {previewTabs.map((tab, idx) => {
                    const selected = idx === activePreviewIdx;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActivePreviewIdx(idx)}
                        className={
                          selected
                            ? 'px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border-strong text-dark-primary font-mono text-mono-sm'
                            : 'px-md py-xs rounded-sm border border-transparent text-dark-text-muted hover:text-dark-primary font-mono text-mono-sm transition-colors'
                        }
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <div className="hidden sm:block h-4 w-px bg-dark-border" aria-hidden="true" />
                <div className="flex items-center gap-xs">
                  <button
                    type="button"
                    aria-label="Previous preview"
                    onClick={() =>
                      setActivePreviewIdx((prev) => (prev - 1 + previewTabs.length) % previewTabs.length)
                    }
                    className="nyrven-btn w-7 h-7 rounded-sm bg-dark-surface-raised border border-dark-border text-dark-text-secondary inline-flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      chevron_left
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next preview"
                    onClick={() => setActivePreviewIdx((prev) => (prev + 1) % previewTabs.length)}
                    className="nyrven-btn w-7 h-7 rounded-sm bg-dark-surface-raised border border-dark-border text-dark-text-secondary inline-flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryOpen(true)}
                    className="nyrven-btn px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border text-accent-cyan font-mono text-mono-sm inline-flex items-center gap-xs"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      open_in_full
                    </span>
                    <span>Expand</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Rendered Architectural Preview */}
            <div className="p-2xl grid grid-cols-1 lg:grid-cols-12 gap-xl bg-dark-background min-h-[340px]">
              {/* Sidebar Mock */}
              <div className="lg:col-span-3 rounded-md bg-dark-surface border border-dark-border p-lg flex flex-col justify-between gap-lg">
                <div className="flex flex-col gap-md">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-mono-sm text-accent-cyan uppercase">Modules</span>
                    <span className="font-mono text-label-sm text-dark-text-muted">04</span>
                  </div>
                  <div className="flex flex-col gap-xs font-mono text-mono-sm">
                    {moduleNames.map((modName, idx) => {
                      const active = idx === activeModuleIdx;
                      return (
                        <button
                          key={modName}
                          type="button"
                          onClick={() => setActiveModuleIdx(idx)}
                          className={
                            active
                              ? 'px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border-strong text-dark-primary flex items-center justify-between text-left'
                              : 'px-md py-xs rounded-sm border border-transparent text-dark-text-secondary hover:text-dark-primary flex items-center justify-between text-left transition-colors'
                          }
                        >
                          <span>{modName}</span>
                          <span className={active ? 'text-success' : 'text-dark-text-muted'}>
                            {active ? '●' : '○'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="pt-md border-t border-dark-border font-mono text-label-sm text-dark-text-muted">
                  RUNTIME: 14.2ms · LOCAL-FIRST
                </div>
              </div>

              {/* Main Preview Canvas */}
              <div
                key={activePreview.key}
                className="panel-swap-anim lg:col-span-9 rounded-md bg-dark-surface border border-dark-border p-xl flex flex-col justify-between gap-lg"
              >
                <div className="flex flex-wrap items-start justify-between gap-md">
                  <div>
                    <span className="font-mono text-mono-sm text-accent-cyan uppercase">
                      {activePreview.eyebrow}
                    </span>
                    <h2 className="font-headline text-headline-md text-dark-primary mt-xs">
                      {activePreview.title}
                    </h2>
                    <p className="font-body text-body-sm text-dark-text-secondary mt-xs max-w-prose">
                      {activePreview.desc}
                    </p>
                  </div>
                  <span
                    className={`px-md py-xs rounded-sm font-mono text-mono-sm shrink-0 ${
                      isActive ? 'bg-success/10 text-success' : 'bg-dark-surface-raised text-dark-text-muted'
                    }`}
                  >
                    {isActive ? 'BUILD PASSING' : 'ARCHIVED BUILD'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-md">
                  <div className="p-lg rounded bg-dark-background-elevated border border-dark-border flex flex-col gap-xs">
                    <span className="font-mono text-label-sm text-dark-text-muted">
                      {activePreview.stat1Label}
                    </span>
                    <span className="font-headline text-headline-md text-dark-primary tabular-nums">
                      {activePreview.stat1Value}
                    </span>
                    <span className="font-mono text-label-sm text-accent-cyan">
                      {activePreview.stat1Sub}
                    </span>
                  </div>
                  <div className="p-lg rounded bg-dark-background-elevated border border-dark-border flex flex-col gap-xs">
                    <span className="font-mono text-label-sm text-dark-text-muted">
                      {activePreview.stat2Label}
                    </span>
                    <span className="font-headline text-headline-md text-dark-primary tabular-nums">
                      {activePreview.stat2Value}
                    </span>
                    <span className="font-mono text-label-sm text-spectral-green">
                      {activePreview.stat2Sub}
                    </span>
                  </div>
                  <div className="p-lg rounded bg-dark-background-elevated border border-dark-border flex flex-col gap-xs">
                    <span className="font-mono text-label-sm text-dark-text-muted">
                      {activePreview.stat3Label}
                    </span>
                    <span className="font-headline text-headline-md text-dark-primary tabular-nums">
                      {activePreview.stat3Value}
                    </span>
                    <span className="font-mono text-label-sm text-spectral-purple">
                      {activePreview.stat3Sub}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. MAIN 12-COLUMN EDITORIAL CONTENT + STICKY SUMMARY */}
      <section className="nyrven-container pt-5xl pb-4xl grid grid-cols-1 lg:grid-cols-12 gap-3xl items-start">
        {/* Left 8 Columns: Overview & Objectives */}
        <div className="lg:col-span-8 flex flex-col gap-4xl">
          {/* 01 · Overview & Background */}
          <div id="overview" className="reveal-section flex flex-col gap-md scroll-mt-24">
            <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
              01 · Overview &amp; Background
            </span>
            <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
              Full Description &amp; Overview
            </h2>
            <div className="flex flex-col gap-md font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary leading-relaxed max-w-prose">
              <p>{project.overview}</p>
              <p>
                Built for independent developers, technical creators, and systems-minded builders,{' '}
                {project.name} provides structured workflows, predictable behavior, and clean separation
                between experimental sandboxes and production-ready builds.
              </p>
            </div>
            <div className="mt-sm p-lg rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex items-center justify-between gap-lg flex-wrap">
              <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                Target Users
              </span>
              <div className="flex items-center gap-sm flex-wrap">
                <span className="px-md py-xs rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  Independent Developers
                </span>
                <span className="px-md py-xs rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  Systems Architects
                </span>
                <span className="px-md py-xs rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  Technical Creators
                </span>
              </div>
            </div>
          </div>

          {/* 02 · Purpose & Objectives */}
          <div
            id="objectives"
            className="reveal-section flex flex-col gap-lg pt-2xl border-t border-light-border dark:border-dark-border scroll-mt-24"
          >
            <div className="flex flex-col gap-xs">
              <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                02 · Purpose &amp; Objectives
              </span>
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Problems Addressed
              </h2>
            </div>

            <div className="reveal-stagger grid grid-cols-1 md:grid-cols-2 gap-lg">
              <div className="nyrven-interactive-card p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong flex flex-col gap-sm">
                <div className="flex items-center gap-sm text-error font-mono text-mono-sm">
                  <span className="card-icon-anim material-symbols-outlined text-title-md" aria-hidden="true">
                    error_outline
                  </span>
                  <span>FRICTION POINT</span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Fragmented Tooling &amp; Workflow Overhead
                </h3>
                <ul className="flex flex-col gap-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  {project.problems.map((problem) => (
                    <li key={problem}>• {problem}</li>
                  ))}
                </ul>
              </div>

              <div className="nyrven-interactive-card p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong flex flex-col gap-sm">
                <div className="flex items-center gap-sm text-success font-mono text-mono-sm">
                  <span className="card-icon-anim material-symbols-outlined text-title-md" aria-hidden="true">
                    check_circle
                  </span>
                  <span>{project.name.toUpperCase()} SOLUTION</span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Deterministic Architecture &amp; Clean Recall
                </h3>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  {project.summary} Designed around predictable state transitions, readable interfaces, and zero unnecessary dependencies across {project.platforms.join(' & ')}.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Sticky Project Summary & Navigation Panel */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 flex flex-col gap-lg">
          <div className="p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong flex flex-col gap-lg">
            <div className="flex items-center justify-between pb-md border-b border-light-border dark:border-dark-border">
              <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                Project Metadata
              </span>
              <span className="font-mono text-label-sm text-accent-cyan">NYRVEN ARCHIVE</span>
            </div>

            <dl className="flex flex-col gap-md font-body text-body-sm">
              <div className="flex items-center justify-between gap-md">
                <dt className="text-light-text-muted dark:text-dark-text-muted">Status</dt>
                <dd className={`font-mono text-mono-sm ${isActive ? 'text-success' : 'text-light-text-muted dark:text-dark-text-muted'}`}>
                  {project.status}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-md">
                <dt className="text-light-text-muted dark:text-dark-text-muted">Current Version</dt>
                <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {project.version}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-md">
                <dt className="text-light-text-muted dark:text-dark-text-muted">Last Updated</dt>
                <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {project.updatedAt}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-md">
                <dt className="text-light-text-muted dark:text-dark-text-muted">Platforms</dt>
                <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  {project.platforms.join(' · ')}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-md">
                <dt className="text-light-text-muted dark:text-dark-text-muted">Developer</dt>
                <dd className="font-title text-label-md text-light-on-surface dark:text-dark-on-surface">
                  M S RADITYA
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={handleVisitProject}
              className="nyrven-primary-btn w-full inline-flex items-center justify-center gap-sm px-lg py-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-dark-surface-raised hover:text-dark-on-surface font-label text-label-lg"
            >
              <span>{project.externalUrl ? 'VISIT PROJECT' : 'COPY ARCHIVE LINK'}</span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {project.externalUrl ? 'open_in_new' : 'share'}
              </span>
            </button>
          </div>

          {/* On-Page Section Index */}
          <div className="p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col gap-xs">
            <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider mb-xs">
              On This Page
            </span>
            {[
              { id: 'overview', label: '01 · Overview' },
              { id: 'objectives', label: '02 · Problems Addressed' },
              { id: 'features', label: '03 · Features & Functionality' },
              { id: 'tech-stack', label: '04 · Technology Stack' },
              { id: 'installation', label: '05 · Installation & Usage' },
              { id: 'changelog', label: '06 · Version History' },
              { id: 'requirements', label: '07 · Requirements & Notes' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="text-left text-body-sm text-light-text-secondary dark:text-dark-text-secondary hover:text-accent-cyan py-xs transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
        </aside>
      </section>

      {/* 4. FULL-WIDTH TECHNICAL DOCUMENTATION (03 Capabilities -> 07 Specifications) */}
      <section className="nyrven-container pb-5xl flex flex-col gap-4xl">
        {/* 03 · Features & Functionality */}
        <div
          id="features"
          className="reveal-section flex flex-col gap-lg pt-2xl border-t border-light-border dark:border-dark-border scroll-mt-24"
        >
          <div className="flex flex-wrap items-end justify-between gap-md">
            <div className="flex flex-col gap-xs">
              <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                03 · Capabilities
              </span>
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Features &amp; Functionality
              </h2>
            </div>
            <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
              Click any card to inspect
            </span>
          </div>

          <div className="reveal-stagger grid grid-cols-1 md:grid-cols-2 gap-lg items-stretch">
            {featureDetails.map((feat) => (
              <button
                key={feat.key}
                type="button"
                onClick={() => setSelectedFeature(feat)}
                className="group nyrven-interactive-card h-full text-left p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong flex flex-col justify-between gap-md"
              >
                <div className="flex flex-col gap-sm">
                  <span
                    className="card-icon-anim material-symbols-outlined text-title-lg text-accent-cyan"
                    aria-hidden="true"
                  >
                    {feat.icon}
                  </span>
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {feat.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    {feat.summary}
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-accent-cyan inline-flex items-center gap-xs">
                  Inspect Capability{' '}
                  <span
                    className="material-symbols-outlined text-body-md transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* 04 · Technology Stack */}
        <div
          id="tech-stack"
          className="reveal-section flex flex-col gap-xl pt-2xl border-t border-light-border dark:border-dark-border scroll-mt-24"
        >
          <div className="flex flex-wrap items-end justify-between gap-md">
            <div className="flex flex-col gap-xs">
              <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                04 · Architecture
              </span>
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Technology Stack
              </h2>
            </div>
            <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
              Organized by layer · Click for details
            </span>
          </div>

          <div className="flex flex-col gap-lg">
            {/* Core & Interface */}
            <div className="flex flex-col gap-sm">
              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                Core &amp; Interface
              </span>
              <div className="reveal-stagger grid grid-cols-1 md:grid-cols-3 gap-md">
                {coreTech.map((tech) => (
                  <button
                    key={tech.key}
                    type="button"
                    onClick={() => setSelectedTech(tech)}
                    className="group nyrven-interactive-card text-left p-lg rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-accent-cyan/50 flex flex-col gap-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`card-icon-anim material-symbols-outlined text-title-md ${tech.accentClass}`}
                        aria-hidden="true"
                      >
                        {tech.icon}
                      </span>
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted opacity-0 group-hover:opacity-100 transition-opacity">
                        {tech.badge}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                      {tech.title}
                    </span>
                    <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                      {tech.shortDesc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Runtime, Storage & Motion */}
            {runtimeTech.length > 0 && (
              <div className="flex flex-col gap-sm">
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                  Runtime, Storage &amp; Motion
                </span>
                <div className="reveal-stagger grid grid-cols-1 md:grid-cols-3 gap-md">
                  {runtimeTech.map((tech) => (
                    <button
                      key={tech.key}
                      type="button"
                      onClick={() => setSelectedTech(tech)}
                      className="group nyrven-interactive-card text-left p-lg rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-accent-cyan/50 flex flex-col gap-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`card-icon-anim material-symbols-outlined text-title-md ${tech.accentClass}`}
                          aria-hidden="true"
                        >
                          {tech.icon}
                        </span>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted opacity-0 group-hover:opacity-100 transition-opacity">
                          {tech.badge}
                        </span>
                      </div>
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {tech.title}
                      </span>
                      <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                        {tech.shortDesc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 05 · Installation & Usage */}
        <div
          id="installation"
          className="reveal-section flex flex-col gap-lg pt-2xl border-t border-light-border dark:border-dark-border scroll-mt-24"
        >
          <div className="flex flex-col gap-xs">
            <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
              05 · Setup
            </span>
            <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
              Installation &amp; Usage
            </h2>
          </div>

          <div className="rounded-lg border border-dark-border-strong bg-dark-background-elevated overflow-hidden">
            <div className="px-xl py-sm border-b border-dark-border bg-dark-surface flex flex-wrap items-center justify-between gap-md">
              <div className="flex flex-wrap items-center gap-xs" role="tablist" aria-label="Setup environments">
                {installTabs.map((tab) => {
                  const active = tab.key === activeInstallTab;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveInstallTab(tab.key)}
                      className={
                        active
                          ? 'px-md py-xs rounded-sm bg-dark-background-elevated border border-dark-border-strong text-dark-primary font-mono text-mono-sm'
                          : 'px-md py-xs rounded-sm border border-transparent text-dark-text-muted hover:text-dark-primary font-mono text-mono-sm transition-colors'
                      }
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleCopyInstall}
                className="nyrven-btn inline-flex items-center gap-xs px-md py-xs rounded-sm bg-dark-surface-raised border border-dark-border text-dark-on-surface font-mono text-mono-sm"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  {copiedInstall ? 'check' : 'content_copy'}
                </span>
                <span>{copiedInstall ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div
              key={currentInstall.key}
              className="panel-swap-anim p-xl font-mono text-mono-md text-dark-text-secondary flex flex-col gap-1 leading-relaxed overflow-x-auto"
            >
              {currentInstall.lines.map((line, idx) => (
                <div key={line.text} className="flex gap-xl min-w-max">
                  <span className="w-5 text-right text-dark-text-muted select-none">{idx + 1}</span>
                  <span className={line.highlight ? 'text-accent-cyan' : 'text-dark-text-muted'}>
                    {line.text}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Expandable Step-by-Step Usage Walkthrough */}
          <div
            data-open={setupGuideOpen}
            className="rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface overflow-hidden"
          >
            <button
              type="button"
              aria-expanded={setupGuideOpen}
              onClick={() => setSetupGuideOpen((v) => !v)}
              className="w-full px-xl py-lg flex items-center justify-between gap-md text-left hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised transition-colors"
            >
              <div className="flex items-center gap-md">
                <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                  checklist
                </span>
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Step-by-Step Usage Walkthrough
                </span>
              </div>
              <span
                className="nyrven-accordion-chevron material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>
            <div className="nyrven-accordion-wrap">
              <div className="nyrven-accordion-inner">
                <div className="px-xl pb-xl pt-sm border-t border-light-border dark:border-dark-border grid grid-cols-1 md:grid-cols-3 gap-md">
                  {project.usageSteps.map((step, idx) => (
                    <div
                      key={step.title}
                      className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-xs"
                    >
                      <span className="font-mono text-label-sm text-accent-cyan">STEP 0{idx + 1}</span>
                      <span className="font-title text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {step.title}
                      </span>
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        {step.note}
                      </p>
                      {step.command && (
                        <code className="mt-xs px-sm py-xs rounded-sm bg-dark-background text-accent-cyan font-mono text-label-sm overflow-x-auto">
                          {step.command}
                        </code>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 06 · Version History & Changelog (Animated Vertical Timeline) */}
        <div
          id="changelog"
          className="reveal-section flex flex-col gap-lg pt-2xl border-t border-light-border dark:border-dark-border scroll-mt-24"
        >
          <div className="flex flex-wrap items-end justify-between gap-md">
            <div className="flex flex-col gap-xs">
              <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                06 · Releases
              </span>
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Version History &amp; Changelog
              </h2>
            </div>
            <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
              Click release to expand notes
            </span>
          </div>

          <div className="relative pl-xl border-l-2 border-light-border dark:border-dark-border flex flex-col gap-lg">
            {releases.map((rel, idx) => {
              const isOpen = openReleaseIdx === idx;
              return (
                <div key={rel.version} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[25px] top-6 w-3 h-3 rounded-full ring-4 ring-light-background dark:ring-dark-background ${
                      rel.isLatest
                        ? 'bg-accent-cyan'
                        : 'bg-light-border-strong dark:bg-dark-border-strong'
                    }`}
                  />
                  <div
                    data-open={isOpen}
                    className="release-card rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenReleaseIdx((cur) => (cur === idx ? null : idx))}
                      className="w-full p-xl text-left flex items-center justify-between gap-md hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised transition-colors"
                    >
                      <div className="flex items-center gap-sm">
                        <span className="font-mono text-title-md text-light-on-surface dark:text-dark-on-surface font-medium tabular-nums">
                          {rel.version}
                        </span>
                        {rel.isLatest && (
                          <span className="px-sm py-0.5 rounded-sm bg-accent-cyan/10 text-accent-cyan font-mono text-label-sm">
                            LATEST
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-md">
                        <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted tabular-nums">
                          {rel.date}
                        </span>
                        <span
                          className="release-chevron material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </div>
                    </button>
                    <div className="release-details-wrap">
                      <div className="release-details-inner">
                        <div className="px-xl pb-xl pt-sm border-t border-light-border dark:border-dark-border grid grid-cols-1 md:grid-cols-3 gap-md text-body-sm">
                          <div className="flex flex-col gap-xs">
                            <span className="font-mono text-label-sm text-success">NEW FEATURES</span>
                            <p className="text-light-text-secondary dark:text-dark-text-secondary">
                              {rel.newFeatures}
                            </p>
                          </div>
                          <div className="flex flex-col gap-xs">
                            <span className="font-mono text-label-sm text-accent-cyan">IMPROVEMENTS</span>
                            <p className="text-light-text-secondary dark:text-dark-text-secondary">
                              {rel.improvements}
                            </p>
                          </div>
                          <div className="flex flex-col gap-xs">
                            <span className="font-mono text-label-sm text-warning">BUG FIXES</span>
                            <p className="text-light-text-secondary dark:text-dark-text-secondary">
                              {rel.bugFixes}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 07 · Requirements & Limitations */}
        <div
          id="requirements"
          className="reveal-section flex flex-col gap-lg pt-2xl border-t border-light-border dark:border-dark-border scroll-mt-24"
        >
          <div className="flex flex-col gap-xs">
            <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
              07 · Specifications
            </span>
            <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
              Requirements &amp; Limitations
            </h2>
          </div>

          <div className="reveal-stagger grid grid-cols-1 md:grid-cols-2 gap-lg">
            <div className="nyrven-interactive-card p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col gap-sm">
              <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                System Requirements
              </h3>
              <ul className="flex flex-col gap-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                <li>• Windows 10 / 11 (64-bit) for Desktop binary builds</li>
                <li>• Modern Chromium, Firefox, or Safari for Web workspace</li>
                <li>• 120 MB free disk space for local asset cache</li>
              </ul>
            </div>
            <div className="nyrven-interactive-card p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col gap-sm">
              <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Known Limitations
              </h3>
              <ul className="flex flex-col gap-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                <li>• Web workspace stores local state cleanly in browser storage</li>
                <li>• Native filesystem watchers require the Windows desktop shell</li>
                <li>• Multi-user real-time collaboration is not in scope</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 5. RELATED PROJECTS */}
      <section className="reveal-section border-t border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated">
        <div className="nyrven-container py-5xl flex flex-col gap-2xl">
          <div className="flex flex-wrap items-end justify-between gap-md">
            <div>
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Related Projects
              </h2>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary mt-xs">
                Explore companion builds and focused experiments in the NYRVEN ecosystem.
              </p>
            </div>
            <Link
              to="/#projects"
              className="nyrven-btn px-lg py-sm rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              All Projects
            </Link>
          </div>

          <div className="reveal-stagger grid grid-cols-1 md:grid-cols-3 gap-xl items-stretch">
            {companionProjects.map((rel) => (
              <Link
                key={rel.slug}
                to={`/projects/${rel.slug}`}
                className="group nyrven-interactive-card h-full text-left p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong flex flex-col justify-between gap-lg"
              >
                <div className="flex flex-col gap-sm">
                  <div className="flex items-center justify-between gap-sm">
                    <div className="flex items-center gap-sm min-w-0">
                      <span
                        className="card-icon-anim material-symbols-outlined text-title-md text-accent-cyan shrink-0"
                        aria-hidden="true"
                      >
                        {rel.icon}
                      </span>
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {rel.name}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-label-sm px-sm py-0.5 rounded-full shrink-0 ${
                        rel.status === 'ACTIVE'
                          ? 'bg-success/10 text-success'
                          : 'bg-light-surface-raised dark:bg-dark-surface-raised text-light-text-muted dark:text-dark-text-muted'
                      }`}
                    >
                      {rel.status}
                    </span>
                  </div>
                  <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted tabular-nums">
                    {rel.version} · {rel.category}
                  </span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    {rel.summary}
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-accent-cyan inline-flex items-center gap-xs">
                  Inspect Project{' '}
                  <span
                    className="material-symbols-outlined text-body-md transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </span>
              </Link>
            ))}

            <Link
              to={`/mini-projects/${featuredMini.slug}`}
              className="group nyrven-interactive-card h-full p-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong flex flex-col justify-between gap-lg"
            >
              <div className="flex flex-col gap-sm">
                <div className="flex items-center justify-between gap-sm">
                  <div className="flex items-center gap-sm min-w-0">
                    <span
                      className="card-icon-anim material-symbols-outlined text-title-md text-accent-cyan shrink-0"
                      aria-hidden="true"
                    >
                      {featuredMini.icon}
                    </span>
                    <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {featuredMini.name}
                    </span>
                  </div>
                  <span className="font-mono text-label-sm px-sm py-0.5 rounded-full bg-accent-cyan/10 text-accent-cyan shrink-0">
                    MINI
                  </span>
                </div>
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted tabular-nums">
                  {featuredMini.tag} · {featuredMini.updatedAt}
                </span>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  {featuredMini.summary}
                </p>
              </div>
              <span className="font-mono text-mono-sm text-accent-cyan inline-flex items-center gap-xs">
                Open Mini Detail{' '}
                <span
                  className="material-symbols-outlined text-body-md transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* FULL-SIZE GALLERY LIGHTBOX MODAL */}
      {galleryOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setGalleryOpen(false);
          }}
          className="fixed inset-0 z-50 bg-dark-background/90 backdrop-blur-md flex items-center justify-center p-lg sm:p-2xl"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Project Preview Gallery"
            className="nyrven-modal-panel w-full max-w-4xl rounded-lg bg-dark-surface border border-dark-border-strong shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-xl py-md border-b border-dark-border flex items-center justify-between gap-md">
              <div className="flex flex-wrap items-center gap-md">
                <span className="font-mono text-mono-sm text-accent-cyan uppercase">
                  {activePreview.eyebrow.split('·')[0].trim()} · {activePreviewIdx + 1} / {previewTabs.length}
                </span>
                <span className="font-title text-title-md text-dark-primary">{activePreview.title}</span>
              </div>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() =>
                    setActivePreviewIdx((prev) => (prev - 1 + previewTabs.length) % previewTabs.length)
                  }
                  className="nyrven-btn w-8 h-8 rounded bg-dark-surface-raised border border-dark-border text-dark-on-surface inline-flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setActivePreviewIdx((prev) => (prev + 1) % previewTabs.length)}
                  className="nyrven-btn w-8 h-8 rounded bg-dark-surface-raised border border-dark-border text-dark-on-surface inline-flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setGalleryOpen(false)}
                  className="nyrven-btn h-8 px-md rounded bg-dark-surface-raised border border-dark-border text-dark-text-secondary font-mono text-mono-sm inline-flex items-center gap-xs"
                >
                  <span>ESC</span>
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>
            <div className="p-2xl bg-dark-background flex flex-col gap-xl min-h-[340px] justify-between">
              <p className="font-body text-body-md text-dark-text-secondary max-w-prose">
                {activePreview.desc}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
                <div className="p-xl rounded-md bg-dark-surface border border-dark-border flex flex-col gap-xs">
                  <span className="font-mono text-label-sm text-dark-text-muted">
                    {activePreview.stat1Label}
                  </span>
                  <span className="font-headline text-headline-lg text-dark-primary tabular-nums">
                    {activePreview.stat1Value}
                  </span>
                </div>
                <div className="p-xl rounded-md bg-dark-surface border border-dark-border flex flex-col gap-xs">
                  <span className="font-mono text-label-sm text-dark-text-muted">
                    {activePreview.stat2Label}
                  </span>
                  <span className="font-headline text-headline-lg text-accent-cyan tabular-nums">
                    {activePreview.stat2Value}
                  </span>
                </div>
                <div className="p-xl rounded-md bg-dark-surface border border-dark-border flex flex-col gap-xs">
                  <span className="font-mono text-label-sm text-dark-text-muted">
                    {activePreview.stat3Label}
                  </span>
                  <span className="font-headline text-headline-lg text-spectral-purple">
                    {activePreview.stat3Value}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FEATURE DETAIL DIALOG */}
      {selectedFeature && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedFeature(null);
          }}
          className="fixed inset-0 z-50 bg-dark-background/80 backdrop-blur-md flex items-center justify-center p-lg"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Feature Details"
            className="nyrven-modal-panel w-full max-w-lg rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl p-2xl flex flex-col gap-lg"
          >
            <div className="flex items-start justify-between gap-md">
              <div className="flex items-center gap-md">
                <span
                  className="material-symbols-outlined text-headline-md text-accent-cyan"
                  aria-hidden="true"
                >
                  {selectedFeature.icon}
                </span>
                <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {selectedFeature.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                className="nyrven-btn h-8 px-sm rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted"
              >
                ESC
              </button>
            </div>
            <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
              {selectedFeature.desc}
            </p>
            <div className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border font-mono text-mono-sm text-accent-cyan">
              {selectedFeature.spec}
            </div>
          </div>
        </div>
      )}

      {/* TECH STACK DETAIL DIALOG */}
      {selectedTech && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTech(null);
          }}
          className="fixed inset-0 z-50 bg-dark-background/80 backdrop-blur-md flex items-center justify-center p-lg"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Technology Details"
            className="nyrven-modal-panel w-full max-w-md rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl p-2xl flex flex-col gap-lg"
          >
            <div className="flex items-start justify-between gap-md">
              <div>
                <span className="font-mono text-label-sm text-accent-cyan uppercase">
                  {selectedTech.layerHeading}
                </span>
                <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-xs">
                  {selectedTech.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTech(null)}
                className="nyrven-btn h-8 px-sm rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted"
              >
                ESC
              </button>
            </div>
            <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
              {selectedTech.desc}
            </p>
          </div>
        </div>
      )}
    </div>
    </PublicShell>
  );
}

export function ProjectDetailPage() {
  const { slug } = useParams();
  const [projects, setProjects] = useState<ProjectItem[]>(PROJECTS);
  const [minis, setMinis] = useState<MiniProjectItem[]>(MINI_PROJECTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([fetchPublicProjects(), fetchPublicMiniProjects()])
      .then(([pList, mList]) => {
        if (!active) return;
        setProjects(pList);
        setMinis(mList);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const project = slug ? projects.find((p) => p.slug === slug) : undefined;

  if (!project && !loaded) {
    return (
      <PublicShell>
        <div className="nyrven-container py-4xl font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted">
          Loading studio project...
        </div>
      </PublicShell>
    );
  }

  if (!project) {
    return <NotFoundPage />;
  }

  return <ProjectDetailView key={project.slug} project={project} allProjects={projects} allMinis={minis} />;
}

export default ProjectDetailPage;
