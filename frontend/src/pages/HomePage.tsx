import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { useToast } from '@/app/ToastProvider';
import {
  BrandLogo,
  HeroPixelCanvas,
  HeroRotatingWord,
  LanyardCard,
} from '@/components/shared';
import { MINI_PROJECTS, PROJECTS, TOOLS } from '@/data';
import type { ToolCategory, WorkStatus } from '@/data';
import { PublicShell } from '@/layouts';
import {
  DEFAULT_TOOL_CATALOG,
  fetchPublicMiniProjects,
  fetchPublicProjects,
  fetchToolCatalogConfig,
} from '@/services/stage3';
import type { ToolCatalogEntry } from '@/types/auth';
import { resolveToolGridCreditLabel } from '@/utils/toolBadges';

/* ── 1. README TERMINAL DOCS (exact ref lines, safe React JSX) ───────────── */
type ReadmeTabKey = 'readme' | 'ecosystem' | 'philosophy';

interface ReadmeDoc {
  label: string;
  meta: string;
  plain: string;
  lines: ReactNode[];
}

const README_DOCS: Record<ReadmeTabKey, ReadmeDoc> = {
  readme: {
    label: 'README.md',
    meta: 'Markdown · UTF-8 · 22 lines',
    plain: [
      '# Welcome to NYRVEN',
      '**Production For Everything.** — `v2.4.0`',
      '',
      '> A personal software studio focused on building ideas into reality.',
      '',
      '## What is NYRVEN?',
      'NYRVEN is an independent creative software studio combining',
      'engineering, systems logic, and useful digital utilities.',
      '',
      '## Areas of Work',
      '- **Software Engineering** — web, desktop & mobile systems',
      '- **Creative Experiments** — 3D motion, shaders & prototypes',
      '- **Development Tools** — 120+ browser-based daily utilities',
      '',
      '## Technology',
      '```bash',
      'platforms: Web · Windows · Android',
      'stack: TypeScript · Next.js · Python · Flutter',
      '```',
      '',
      '## Connect',
      'Studio & Inquiries: [nyrven.project@gmail.com](mailto:nyrven.project@gmail.com)',
    ].join('\n'),
    lines: [
      <span key="1" className="font-semibold text-[#7DD3FC]"># Welcome to NYRVEN</span>,
      <span key="2">
        <span className="font-semibold text-[#FFFFFF]">**Production For Everything.**</span> —{' '}
        <span className="text-[#A7F3D0]">`v2.4.0`</span>
      </span>,
      '\u00A0',
      <span key="4" className="italic text-[#A78BFA]">
        &gt; A personal software studio focused on building ideas into reality.
      </span>,
      '\u00A0',
      <span key="6" className="font-semibold text-[#7DD3FC]">## What is NYRVEN?</span>,
      'NYRVEN is an independent creative software studio combining',
      'engineering, systems logic, and useful digital utilities.',
      '\u00A0',
      <span key="10" className="font-semibold text-[#7DD3FC]">## Areas of Work</span>,
      <span key="11">
        <span className="text-[#F9A8D4]">-</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Software Engineering**</span> — web, desktop &amp; mobile systems
      </span>,
      <span key="12">
        <span className="text-[#F9A8D4]">-</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Creative Experiments**</span> — 3D motion, shaders &amp; prototypes
      </span>,
      <span key="13">
        <span className="text-[#F9A8D4]">-</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Development Tools**</span> — 120+ browser-based daily utilities
      </span>,
      '\u00A0',
      <span key="15" className="font-semibold text-[#7DD3FC]">## Technology</span>,
      <span key="16" className="text-[#C4B5FD]">```bash</span>,
      <span key="17" className="text-[#A7F3D0]">platforms: Web · Windows · Android</span>,
      <span key="18" className="text-[#A7F3D0]">stack: TypeScript · Next.js · Python · Flutter</span>,
      <span key="19" className="text-[#C4B5FD]">```</span>,
      '\u00A0',
      <span key="21" className="font-semibold text-[#7DD3FC]">## Connect</span>,
      <span key="22">
        Studio &amp; Inquiries:{' '}
        <a href="mailto:nyrven.project@gmail.com" className="text-[#60A5FA] underline">
          [nyrven.project@gmail.com](mailto:nyrven.project@gmail.com)
        </a>
      </span>,
    ],
  },
  ecosystem: {
    label: 'ECOSYSTEM.md',
    meta: 'Markdown · UTF-8 · 16 lines',
    plain: [
      '# NYRVEN Ecosystem',
      '> Connected products, utilities, and runtime surfaces.',
      '',
      '## Core Surfaces',
      '- **Studio Web** — Flagship showcase, tools & interactive labs',
      '- **Windows Desktop** — Native automation & WinShell utilities',
      '- **Android Mobile** — Portable companion apps & quick diagnostics',
      '',
      '## Credit & Access Model',
      '```json',
      '"guestAllowance": 500,',
      '"dailyRefill": "automatic",',
      '"purchasedCredits": "never-expire"',
      '```',
      '',
      'Explore live utilities directly in [#tools](#tools).',
    ].join('\n'),
    lines: [
      <span key="1" className="font-semibold text-[#7DD3FC]"># NYRVEN Ecosystem</span>,
      <span key="2" className="italic text-[#A78BFA]">
        &gt; Connected products, utilities, and runtime surfaces.
      </span>,
      '\u00A0',
      <span key="4" className="font-semibold text-[#7DD3FC]">## Core Surfaces</span>,
      <span key="5">
        <span className="text-[#F9A8D4]">-</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Studio Web**</span> — Flagship showcase, tools &amp; interactive labs
      </span>,
      <span key="6">
        <span className="text-[#F9A8D4]">-</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Windows Desktop**</span> — Native automation &amp; WinShell utilities
      </span>,
      <span key="7">
        <span className="text-[#F9A8D4]">-</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Android Mobile**</span> — Portable companion apps &amp; quick diagnostics
      </span>,
      '\u00A0',
      <span key="9" className="font-semibold text-[#7DD3FC]">## Credit &amp; Access Model</span>,
      <span key="10" className="text-[#C4B5FD]">```json</span>,
      <span key="11" className="text-[#A7F3D0]">&quot;guestAllowance&quot;: 500,</span>,
      <span key="12" className="text-[#A7F3D0]">&quot;dailyRefill&quot;: &quot;automatic&quot;,</span>,
      <span key="13" className="text-[#A7F3D0]">&quot;purchasedCredits&quot;: &quot;never-expire&quot;</span>,
      <span key="14" className="text-[#C4B5FD]">```</span>,
      '\u00A0',
      <span key="16">
        Explore live utilities directly in{' '}
        <a href="#tools" className="text-[#60A5FA] underline">
          [#tools](#tools)
        </a>
        .
      </span>,
    ],
  },
  philosophy: {
    label: 'PHILOSOPHY.md',
    meta: 'Markdown · UTF-8 · 15 lines',
    plain: [
      '# Studio Philosophy',
      '> Built from curiosity. Shaped by logic.',
      '',
      '## Principles',
      '1. **Clarity First** — Interfaces should explain themselves.',
      '2. **Tactile Craft** — Motion should feel physical and earned.',
      '3. **Zero Bloat** — Fast, local-first utilities over heavy wrappers.',
      '4. **Restrained Color** — Monochrome structure with spectral intent.',
      '',
      '## Engineering Standard',
      '```txt',
      'design_token_parity: strict',
      'reduced_motion_support: first-class',
      '```',
      '',
    ].join('\n'),
    lines: [
      <span key="1" className="font-semibold text-[#7DD3FC]"># Studio Philosophy</span>,
      <span key="2" className="italic text-[#A78BFA]">
        &gt; Built from curiosity. Shaped by logic.
      </span>,
      '\u00A0',
      <span key="4" className="font-semibold text-[#7DD3FC]">## Principles</span>,
      <span key="5">
        <span className="text-[#F9A8D4]">1.</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Clarity First**</span> — Interfaces should explain themselves.
      </span>,
      <span key="6">
        <span className="text-[#F9A8D4]">2.</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Tactile Craft**</span> — Motion should feel physical and earned.
      </span>,
      <span key="7">
        <span className="text-[#F9A8D4]">3.</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Zero Bloat**</span> — Fast, local-first utilities over heavy wrappers.
      </span>,
      <span key="8">
        <span className="text-[#F9A8D4]">4.</span>{' '}
        <span className="font-semibold text-[#FFFFFF]">**Restrained Color**</span> — Monochrome structure with spectral intent.
      </span>,
      '\u00A0',
      <span key="10" className="font-semibold text-[#7DD3FC]">## Engineering Standard</span>,
      <span key="11" className="text-[#C4B5FD]">```txt</span>,
      <span key="12" className="text-[#A7F3D0]">design_token_parity: strict</span>,
      <span key="13" className="text-[#A7F3D0]">reduced_motion_support: first-class</span>,
      <span key="14" className="text-[#C4B5FD]">```</span>,
      '\u00A0',
    ],
  },
};

/* ── 2. POWERED BY MARQUEE ITEMS (10 exact items) ────────────────────────── */
const POWERED_BY_ITEMS: Array<{ name: string; icon: ReactNode }> = [
  {
    name: 'Vercel',
    icon: (
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2L2 20h20L12 2z" />
      </svg>
    ),
  },
  {
    name: 'Globant',
    icon: (
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
      </svg>
    ),
  },
  {
    name: 'NYRVEN',
    icon: <BrandLogo className="h-3.5 w-auto object-contain shrink-0" alt="" />,
  },
  {
    name: 'ChatGPT',
    icon: <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">smart_toy</span>,
  },
  {
    name: 'Gemini',
    icon: <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">auto_awesome</span>,
  },
  {
    name: 'Claude',
    icon: <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">neurology</span>,
  },
  {
    name: 'OpenCode',
    icon: <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">terminal</span>,
  },
  {
    name: 'NVIDIA NIM',
    icon: <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">memory</span>,
  },
  {
    name: 'Cloudflare',
    icon: <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">cloud</span>,
  },
  {
    name: 'Firebase',
    icon: <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">local_fire_department</span>,
  },
];

/* ── 3. ABOUT HIGHLIGHTS (4 exact cards) ─────────────────────────────────── */
const ABOUT_HIGHLIGHTS = [
  { icon: 'psychology', text: 'Problem solving and logical thinking.' },
  { icon: 'build', text: 'Building useful software from an idea.' },
  { icon: 'devices', text: 'Exploring Windows, Android, and web experiences.' },
  { icon: 'palette', text: 'Combining engineering with visual and creative work.' },
];

/* ── 4. SKILLS / CAPABILITIES (7 exact expandable cards) ─────────────────── */
interface SkillCardData {
  id: string;
  icon: string;
  badge: string;
  badgeClass: string;
  title: string;
  summary: string;
  stack: string;
  detail: string;
  related: string;
}

const SKILLS_DATA: SkillCardData[] = [
  {
    id: 'software-engineer',
    icon: 'code',
    badge: 'ENGINEERING',
    badgeClass: 'bg-accent-cyan/10 text-accent-cyan',
    title: 'Software Engineer',
    summary: 'Designing and building reliable software experiences across web and native platforms.',
    stack: 'TypeScript · Next.js · React · Flutter',
    detail: 'Full-stack architecture, modular UI systems, and cross-platform performance tuning.',
    related: 'Related: Nyrven Studio Core, DroidDock',
  },
  {
    id: 'logicflow-consultant',
    icon: 'schema',
    badge: 'SYSTEMS',
    badgeClass: 'bg-spectral-purple/20 text-[#C4B5FD]',
    title: 'LogicFlow Consultant',
    summary: 'Helping structure workflows, processes, and logical systems clearly.',
    stack: 'State Machines · Process Mapping · API Flows',
    detail: 'Translating complex product requirements into deterministic, maintainable logic graphs.',
    related: 'Related: LogicFlow Engine',
  },
  {
    id: 'video-editing',
    icon: 'movie',
    badge: 'MOTION',
    badgeClass: 'bg-spectral-magenta/15 text-spectral-magenta',
    title: 'Video Editing',
    summary: 'Editing, pacing, and assembling clean video content and product showcases.',
    stack: 'Premiere · After Effects · Cut-Sheets',
    detail: 'Rhythm-driven product demos, kinetic typography, and crisp timeline assembly.',
    related: 'Related: Cutline Timeline',
  },
  {
    id: '3d-animation',
    icon: 'deployed_code',
    badge: '3D',
    badgeClass: 'bg-spectral-blue/15 text-spectral-blue',
    title: '3D Animation',
    summary: 'Creating 3D scenes, geometric motion, and visual sequences.',
    stack: 'Blender · Shaders · WebGL',
    detail: 'Hard-surface modeling, studio lighting rigs, and real-time geometric motion studies.',
    related: 'Related: VoxelRender Lab',
  },
  {
    id: 'photo-editing',
    icon: 'photo_filter',
    badge: 'IMAGING',
    badgeClass: 'bg-spectral-green/15 text-spectral-green',
    title: 'Photo Editing',
    summary: 'Editing, retouching, and refining visual assets with precision.',
    stack: 'Color Grading · Compositing · Retouch',
    detail: 'Clean tonal balancing, background isolation, and high-DPI product asset preparation.',
    related: 'Related: Image Suite (10 Tools)',
  },
  {
    id: 'modification-apps',
    icon: 'tune',
    badge: 'MODDING',
    badgeClass: 'bg-spectral-orange/15 text-spectral-orange',
    title: 'Modification Apps',
    summary: 'Modifying and customizing application experiences for tailored workflows.',
    stack: 'Win32 · Android APK · Shell Tweaks',
    detail: 'Safe preset tooling, custom launcher modules, and streamlined desktop ergonomics.',
    related: 'Related: WinShell Tweaker, DroidDock',
  },
  {
    id: 'graphic-designer',
    icon: 'draw',
    badge: 'DESIGN',
    badgeClass: 'bg-spectral-yellow/15 text-spectral-yellow',
    title: 'Graphic Designer',
    summary: 'Creating cohesive visual communication, brand systems, and digital design assets.',
    stack: 'Figma · Illustrator · Brand Systems · Design Tokens',
    detail: 'Editorial typography, monochromatic identity systems, and pixel-accurate UI components.',
    related: 'Related: NYRVEN Identity, Design System',
  },
];

/* ── 5. PLATFORM SHOWCASE TABS (exact ref copy) ──────────────────────────── */
type WinTabKey = 'core' | 'winshell' | 'auto';
type DroidTabKey = 'dock' | 'launcher' | 'diag';

const WIN_TABS: Record<
  WinTabKey,
  {
    labelBtn: string;
    title: string;
    sidebarLabel: string;
    item1: string;
    item2: string;
    heading: string;
    badge: string;
    desc: string;
  }
> = {
  core: {
    labelBtn: 'Studio Core',
    title: 'Nyrven.Desktop.exe — Studio Core',
    sidebarLabel: 'MODULES',
    item1: 'Workspace',
    item2: 'Pipelines',
    heading: 'Modular Workspace Engine',
    badge: 'v2.4.0',
    desc: 'Low-overhead desktop runtime with local-first asset indexing and keyboard-first commands.',
  },
  winshell: {
    labelBtn: 'WinShell',
    title: 'WinShell.Tweaker.exe — Presets',
    sidebarLabel: 'PRESETS',
    item1: 'Taskbar',
    item2: 'Registry Safe',
    heading: 'WinShell Tweaker',
    badge: 'v1.0.2',
    desc: 'Reversible Windows shell presets, context menu cleanup, and clean taskbar alignment.',
  },
  auto: {
    labelBtn: 'Automation',
    title: 'Nyrven.Flow.exe — Automation',
    sidebarLabel: 'WORKFLOWS',
    item1: 'Watchers',
    item2: 'Batch Export',
    heading: 'Local Task Automation',
    badge: 'ACTIVE',
    desc: 'Automated folder watchers, batch media conversion, and scheduled workspace backups.',
  },
};

const DROID_TABS: Record<
  DroidTabKey,
  { labelBtn: string; title: string; desc: string; stat1: string; stat2: string }
> = {
  dock: {
    labelBtn: 'Dock',
    title: 'DroidDock Bridge',
    desc: 'Fast LAN file drop & clipboard sync.',
    stat1: 'SYNC',
    stat2: 'APK',
  },
  launcher: {
    labelBtn: 'Launcher',
    title: 'Minimal Launcher',
    desc: 'Gesture-driven app drawer & focus mode.',
    stat1: 'CLEAN',
    stat2: '60 FPS',
  },
  diag: {
    labelBtn: 'Diag',
    title: 'Device Diagnostics',
    desc: 'Battery health, thermal & storage monitor.',
    stat1: 'TEMP',
    stat2: '34°C',
  },
};

/* ── 6. STACK MATRIX (9 filters, 3 columns, 18 exact items) ──────────────── */
type StackCat =
  | 'all'
  | 'languages'
  | 'frontend'
  | 'backend'
  | 'mobile'
  | 'desktop'
  | 'database'
  | 'devtools'
  | 'creative';

const STACK_CATS: Array<{ id: StackCat; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'languages', label: 'Languages' },
  { id: 'frontend', label: 'Frontend' },
  { id: 'backend', label: 'Backend' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'database', label: 'Database' },
  { id: 'devtools', label: 'Dev Tools' },
  { id: 'creative', label: 'Creative' },
];

interface StackTech {
  name: string;
  cats: Exclude<StackCat, 'all'>[];
  role: string;
  related: string[];
}

const STACK_COLUMNS: Array<{ heading: string; items: StackTech[] }> = [
  {
    heading: 'Languages',
    items: [
      { name: 'TypeScript', cats: ['languages', 'frontend', 'backend', 'desktop'], role: 'Primary typed language for web & desktop apps', related: ['Next.js', 'React', 'Tailwind CSS', 'Electron'] },
      { name: 'JavaScript', cats: ['languages', 'frontend', 'backend'], role: 'Browser scripting & lightweight tool runtimes', related: ['React', 'Next.js', 'HTML / CSS'] },
      { name: 'Python', cats: ['languages', 'backend', 'devtools'], role: 'Automation scripts, media processing & utilities', related: ['SQL', 'Git'] },
      { name: 'Dart', cats: ['languages', 'mobile'], role: 'Cross-platform mobile & companion app logic', related: ['Flutter', 'Firebase'] },
      { name: 'HTML / CSS', cats: ['languages', 'frontend', 'creative'], role: 'Semantic markup, CSS animations & design tokens', related: ['Tailwind CSS', 'JavaScript'] },
      { name: 'SQL', cats: ['languages', 'database', 'backend'], role: 'Relational schemas, credit ledgers & queries', related: ['Laravel', 'Firebase', 'Python'] },
    ],
  },
  {
    heading: 'Frameworks',
    items: [
      { name: 'Next.js', cats: ['frontend', 'backend'], role: 'Full-stack React framework for NYRVEN platform', related: ['TypeScript', 'React', 'Tailwind CSS', 'Vercel'] },
      { name: 'React', cats: ['frontend', 'desktop'], role: 'Component architecture & interactive UI state', related: ['TypeScript', 'Next.js', 'Tailwind CSS'] },
      { name: 'Flutter', cats: ['mobile', 'desktop'], role: 'Native-compiled Android & Windows companion UI', related: ['Dart', 'Firebase'] },
      { name: 'Tailwind CSS', cats: ['frontend', 'creative'], role: 'Token-driven styling & dark/light theming', related: ['HTML / CSS', 'Next.js', 'React'] },
      { name: 'Laravel', cats: ['backend', 'database'], role: 'Structured REST APIs, auth & backend services', related: ['SQL', 'Cloudflare'] },
      { name: 'Electron', cats: ['desktop'], role: 'Windows desktop shell & local file integration', related: ['TypeScript', 'React'] },
    ],
  },
  {
    heading: 'Platforms & Creative',
    items: [
      { name: 'Git', cats: ['devtools'], role: 'Version control & release workflows', related: ['Vercel', 'Python'] },
      { name: 'Vercel', cats: ['devtools', 'backend'], role: 'Edge hosting & continuous deployment', related: ['Next.js', 'Git', 'Cloudflare'] },
      { name: 'Cloudflare', cats: ['devtools', 'backend'], role: 'DNS, edge caching & asset delivery', related: ['Vercel', 'Laravel'] },
      { name: 'Firebase', cats: ['database', 'backend', 'mobile'], role: 'Realtime sync, auth & cloud storage', related: ['Flutter', 'Dart', 'SQL'] },
      { name: 'Figma', cats: ['creative', 'frontend'], role: 'Design systems, wireframes & UI prototyping', related: ['Tailwind CSS', 'Blender'] },
      { name: 'Blender', cats: ['creative'], role: '3D modeling, geometric motion & shaders', related: ['Figma'] },
    ],
  },
];

/* ── 7. SUPPORT METHODS (3 cards wired to real QR assets) ───────────────── */
interface SupportMethod {
  name: string;
  icon: string;
  iconClass: string;
  summary: string;
  qrImage: string;
  qrAlt: string;
  qrDarkSurface?: boolean;
  downloadFilename: string;
  merchantNote: string;
  buttonLabel: string;
  region: string;
  desc: string;
}

const SUPPORT_METHODS: SupportMethod[] = [
  {
    name: 'QRIS',
    icon: 'qr_code_scanner',
    iconClass: 'text-accent-cyan',
    summary: 'Instant Indonesian QR payment across e-wallets and mobile banking.',
    qrImage: '/assets/support/qris-nyrven.png',
    qrAlt: 'QRIS QR code for NYRVEN (FAWNID)',
    qrDarkSurface: false,
    downloadFilename: 'NYRVEN-QRIS.png',
    merchantNote: 'NYRVEN · FAWNID · Scan via e-wallet / m-banking',
    buttonLabel: 'Open QRIS Details',
    region: 'Indonesia · Instant QR',
    desc: 'Scan the QRIS code with GoPay, OVO, DANA, ShopeePay, or any Indonesian mobile banking app.',
  },
  {
    name: 'SociaBuzz',
    icon: 'volunteer_activism',
    iconClass: 'text-spectral-green',
    summary: 'Direct creator support with optional message and local payment options.',
    qrImage: '/assets/support/qr-sociabuzz.png',
    qrAlt: 'SociaBuzz QR code for NYRVEN',
    qrDarkSurface: true,
    downloadFilename: 'NYRVEN-SociaBuzz-QR.png',
    merchantNote: 'SociaBuzz TRIBE · Scan to open creator page',
    buttonLabel: 'Open SociaBuzz',
    region: 'Creator Page · Local & Global',
    desc: 'Scan the QR code to leave a supporter note and contribute directly through SociaBuzz TRIBE.',
  },
  {
    name: 'PayPal',
    icon: 'payments',
    iconClass: 'text-spectral-blue',
    summary: 'International support for visitors outside Indonesia.',
    qrImage: '/assets/support/qr-paypal.png',
    qrAlt: 'PayPal QR code for NYRVEN',
    qrDarkSurface: false,
    downloadFilename: 'NYRVEN-PayPal-QR.png',
    merchantNote: 'PayPal QR · Scan for international support',
    buttonLabel: 'Open PayPal',
    region: 'International · USD / Multi-Currency',
    desc: 'Scan this PayPal QR code to send one-time international support.',
  },
];

/* ── Helper Status Pill ──────────────────────────────────────────────────── */
function StatusPill({ status }: { status: WorkStatus }) {
  if (status === 'ENDED' || status === 'ARCHIVED') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-xs rounded-full border border-light-border bg-light-surface-raised px-sm py-xs font-mono text-label-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-light-text-muted dark:bg-dark-text-muted" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span
      role="status"
      className="inline-flex items-center gap-xs rounded-full bg-success/15 px-sm py-xs font-mono text-label-sm text-success"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-success" />
      <span>{status}</span>
    </span>
  );
}

const TOOL_CATEGORY_LABELS: Array<{ id: 'all' | ToolCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Image' },
  { id: 'document', label: 'Document & PDF' },
  { id: 'media', label: 'Video & Audio' },
  { id: 'developer', label: 'Developer & Text' },
];

export function HomePage() {
  const { reduceMotion } = useMotion();
  const { pushToast } = useToast();
  const pageRef = useRef<HTMLDivElement>(null);

  // README terminal
  const [readmeTab, setReadmeTab] = useState<ReadmeTabKey>('readme');
  const [readmeCopied, setReadmeCopied] = useState(false);

  // Projects & Mini Projects expansion
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [showAllMini, setShowAllMini] = useState(false);

  // Live Firestore CMS synced collections (static data serves as instant initial state)
  const [liveProjects, setLiveProjects] = useState(PROJECTS);
  const [liveMiniProjects, setLiveMiniProjects] = useState(MINI_PROJECTS);
  const [liveTools, setLiveTools] = useState<ToolCatalogEntry[]>(DEFAULT_TOOL_CATALOG);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchPublicProjects(),
      fetchPublicMiniProjects(),
      fetchToolCatalogConfig(),
    ]).then(([projs, minis, toolCfg]) => {
      if (!active) return;
      setLiveProjects(projs);
      setLiveMiniProjects(minis);
      setLiveTools(toolCfg.tools);
    });
    return () => {
      active = false;
    };
  }, []);

  // Useful Tools search/filter/pagination
  const [toolCat, setToolCat] = useState<'all' | ToolCategory>('all');
  const [toolQuery, setToolQuery] = useState('');
  const [toolVisibleCount, setToolVisibleCount] = useState(9);

  // Skills accordion
  const [expandedSkills, setExpandedSkills] = useState<Record<string, boolean>>({});

  // Platforms interactive tabs
  const [winTab, setWinTab] = useState<WinTabKey>('core');
  const [droidTab, setDroidTab] = useState<DroidTabKey>('dock');

  // Stack filter, hover & modal
  const [stackCat, setStackCat] = useState<StackCat>('all');
  const [hoveredTech, setHoveredTech] = useState<StackTech | null>(null);
  const [selectedTech, setSelectedTech] = useState<StackTech | null>(null);

  // Support modal
  const [selectedSupport, setSelectedSupport] = useState<SupportMethod | null>(null);

  // Scroll-triggered reveal observer (exact ref behavior, respects Reduce Motion)
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('.reveal-section, .reveal-stagger'));
    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-animating'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-animating');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' },
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.95) {
        el.classList.add('is-animating');
      } else {
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, [reduceMotion]);

  // Escape key closes active modal
  useEffect(() => {
    if (!selectedTech && !selectedSupport) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedTech(null);
        setSelectedSupport(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTech, selectedSupport]);

  // Derived Tool counts & list
  const toolCounts = useMemo(() => {
    const counts: Record<'all' | ToolCategory, number> = {
      all: liveTools.length,
      image: 0,
      document: 0,
      media: 0,
      developer: 0,
    };
    liveTools.forEach((t) => {
      counts[t.category] += 1;
    });
    return counts;
  }, [liveTools]);

  const filteredTools = useMemo(() => {
    const q = toolQuery.trim().toLowerCase();
    const tokens = q.split(/[\s\-_/]+/).filter(Boolean);
    return liveTools.filter((tool) => {
      if (toolCat !== 'all' && tool.category !== toolCat) return false;
      if (tokens.length === 0) return true;
      const haystack = `${tool.name} ${tool.slug} ${tool.description} ${tool.category}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [liveTools, toolCat, toolQuery]);

  const visibleTools = filteredTools.slice(0, toolVisibleCount);
  const hasMoreTools = visibleTools.length < filteredTools.length;

  const visibleProjects = showAllProjects ? liveProjects : liveProjects.slice(0, 4);
  const visibleMiniProjects = showAllMini ? liveMiniProjects : liveMiniProjects.slice(0, 4);
  const activeDoc = README_DOCS[readmeTab];
  const activeWin = WIN_TABS[winTab];
  const activeDroid = DROID_TABS[droidTab];

  const handleCopyReadme = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.plain);
    } catch {
      // Clipboard API may be blocked in restricted frames.
    }
    setReadmeCopied(true);
    pushToast({
      variant: 'success',
      title: 'Markdown snippet copied to clipboard',
      description: `${activeDoc.label} copied.`,
    });
    window.setTimeout(() => setReadmeCopied(false), 1600);
  };

  const handleCopySupportLink = async (method: SupportMethod) => {
    const assetUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${method.qrImage}` : method.qrImage;
    try {
      await navigator.clipboard.writeText(assetUrl);
    } catch {
      // Ignore clipboard failures in sandboxed frames.
    }
    pushToast({
      variant: 'success',
      title: `${method.name} QR link copied`,
      description: 'You can open or scan the QR image from any device.',
    });
  };

  const toggleSkill = (id: string) => {
    setExpandedSkills((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <PublicShell>
      <div ref={pageRef}>
        {/* 1. HERO SECTION */}
        <section
          id="hero-section"
          className="hero-grid-bg relative overflow-x-clip border-b border-light-border dark:border-dark-border"
        >
          <HeroPixelCanvas />
          <div className="nyrven-container relative z-10 grid grid-cols-1 items-center gap-3xl py-5xl lg:grid-cols-12">
            {/* Left Column */}
            <div className="relative z-10 flex flex-col gap-xl lg:col-span-7">
              <div className="flex items-center gap-sm">
                <span className="h-2 w-2 rounded-full bg-spectral-cyan" />
                <span className="font-mono text-mono-sm uppercase tracking-wider tabular-nums text-light-text-muted dark:text-dark-text-muted">
                  SUNDAY, DECEMBER 27, 2026 — INDONESIA
                </span>
              </div>

              <h1 className="font-display text-display-xl tracking-tight text-light-on-background dark:text-[#FFFFFF]">
                <span className="block">Production For</span>
                <span className="block text-light-on-background dark:text-[#FFFFFF]">
                  <HeroRotatingWord />
                </span>
              </h1>

              <p className="max-w-prose text-pretty font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary">
                A personal space for software, experiments, and useful creations — built through
                curiosity, logic, and a little bit of obsession with making things work.
              </p>

              <div className="flex flex-wrap items-center gap-md pt-xs">
                <a
                  href="#readme"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('readme')?.scrollIntoView({
                      behavior: reduceMotion ? 'auto' : 'smooth',
                      block: 'start',
                    });
                  }}
                  className="nyrven-primary-btn inline-flex items-center justify-center gap-sm rounded bg-light-primary px-xl py-md font-label text-label-lg text-light-on-primary hover:bg-dark-surface-raised hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  <span>Read Docs</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_downward
                  </span>
                </a>
                <a
                  href="#support"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('support')?.scrollIntoView({
                      behavior: reduceMotion ? 'auto' : 'smooth',
                      block: 'start',
                    });
                  }}
                  className="nyrven-btn inline-flex items-center justify-center gap-sm rounded border border-light-border bg-light-surface px-xl py-md font-label text-label-lg text-light-on-surface transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised"
                >
                  <span>Support Me</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-md pt-sm font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                <span>Independent Software Studio</span>
                <span aria-hidden="true">·</span>
                <span>Web · Desktop · Android · Creative Tools</span>
              </div>
            </div>

            {/* Right Column: Interactive 3D NYRVEN Lanyard & ID Card */}
            <div className="relative z-30 flex items-center justify-center lg:col-span-5">
              <LanyardCard />
            </div>
          </div>
        </section>

        {/* 2. POWERED BY MARQUEE */}
        <section
          data-cursor-ignore="true"
          aria-label="Powered By"
          className="border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated"
        >
          <div className="mx-auto flex max-w-[1240px] items-center gap-xl px-2xl py-lg">
            <div className="flex shrink-0 items-center gap-xl">
              <span className="font-mono text-mono-sm uppercase tracking-widest text-light-text-muted dark:text-dark-text-muted">
                POWERED BY
              </span>
              <div className="h-5 w-px bg-light-border dark:bg-dark-border" />
            </div>
            <div className="marquee-mask flex-1 overflow-hidden">
              <div className="marquee-track items-center gap-3xl">
                {[0, 1].map((dup) => (
                  <div
                    key={dup}
                    aria-hidden={dup === 1}
                    className="flex shrink-0 items-center gap-3xl text-light-on-background dark:text-dark-primary"
                  >
                    {POWERED_BY_ITEMS.map((item) => (
                      <div key={`${dup}-${item.name}`} className="flex items-center gap-sm whitespace-nowrap">
                        {item.icon}
                        <span className="font-label text-label-lg">{item.name}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. README TERMINAL WINDOW */}
        <section id="readme" className="reveal-section mx-auto max-w-[1240px] scroll-mt-[88px] px-2xl py-5xl">
          <div
            id="readme-window"
            className="overflow-hidden rounded-lg border border-dark-border bg-[#0D0F12] shadow-2xl transition-colors duration-200 hover:border-accent-cyan/45"
          >
            {/* macOS Code Editor Header */}
            <div className="flex flex-wrap items-center justify-between gap-md border-b border-dark-border bg-[#13161C] px-lg py-sm sm:px-xl">
              <div className="flex min-w-0 items-center gap-lg">
                <div className="flex shrink-0 items-center gap-sm" aria-hidden="true">
                  <span className="h-3 w-3 rounded-full bg-spectral-red" />
                  <span className="h-3 w-3 rounded-full bg-spectral-yellow" />
                  <span className="h-3 w-3 rounded-full bg-spectral-green" />
                </div>
                <div className="flex items-center gap-xs overflow-x-auto" role="tablist" aria-label="Documentation files">
                  {(Object.keys(README_DOCS) as ReadmeTabKey[]).map((key) => {
                    const active = key === readmeTab;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setReadmeTab(key)}
                        className={
                          active
                            ? 'whitespace-nowrap rounded-sm border border-dark-border-strong bg-[#0D0F12] px-md py-xs font-mono text-mono-sm text-[#FFFFFF] transition-colors'
                            : 'whitespace-nowrap rounded-sm border border-transparent bg-transparent px-md py-xs font-mono text-mono-sm text-[#A1A1AA] transition-colors hover:text-[#FFFFFF]'
                        }
                      >
                        {README_DOCS[key].label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-md">
                <span className="hidden font-mono text-mono-sm tabular-nums text-[#A1A1AA] sm:inline">
                  {activeDoc.meta}
                </span>
                <button
                  type="button"
                  onClick={handleCopyReadme}
                  className="nyrven-btn inline-flex items-center gap-xs rounded-sm border border-dark-border bg-[#171B21] px-md py-xs font-mono text-mono-sm text-[#E4E4E7] transition-colors duration-state-change hover:border-dark-border-strong"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    {readmeCopied ? 'check' : 'content_copy'}
                  </span>
                  <span>{readmeCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Code Editor Body */}
            <div className="overflow-x-auto p-lg font-mono text-mono-md text-[#A1A1AA] sm:p-2xl">
              <div className="flex min-w-[540px] flex-col gap-0.5 leading-relaxed">
                {activeDoc.lines.map((line, i) => (
                  <div key={`${readmeTab}-${i}`} className="flex gap-xl">
                    <span className="w-6 shrink-0 select-none text-right text-dark-text-muted">
                      {i + 1}
                    </span>
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 4. ABOUT / INTRODUCTION SECTION */}
        <section
          id="about"
          className="reveal-section border-y border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated"
        >
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-3xl px-2xl py-5xl lg:grid-cols-12">
            <div className="flex flex-col gap-xl lg:col-span-7">
              <h2 className="text-balance font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Built from curiosity. Shaped by logic.
              </h2>
              <p className="max-w-prose text-pretty font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary">
                I enjoy turning ideas into working software, exploring how systems fit together, and
                building tools that make everyday tasks simpler. My interests move between software
                engineering, cross-platform development, automation, and creative production.
              </p>
            </div>
            <div className="reveal-stagger grid grid-cols-1 gap-md lg:col-span-5">
              {ABOUT_HIGHLIGHTS.map((item) => (
                <div
                  key={item.icon}
                  className="nyrven-interactive-card flex items-center gap-md rounded-md border border-light-border bg-light-surface p-lg hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
                >
                  <span
                    className="card-icon-anim material-symbols-outlined text-title-lg text-accent-cyan"
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                    {item.text}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. SELECTED PROJECTS SECTION */}
        <section id="projects" className="reveal-section mx-auto max-w-[1240px] px-2xl py-5xl">
          <div className="mb-3xl flex flex-col justify-between gap-lg md:flex-row md:items-end">
            <div className="flex flex-col gap-sm">
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Selected Projects
              </h2>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                A collection of things built, developed, and brought into the world.
              </p>
            </div>
            <span className="font-mono text-mono-sm tabular-nums text-light-text-muted dark:text-dark-text-muted">
              INTERNAL DETAIL FIRST → EXTERNAL DOMAIN
            </span>
          </div>

          <div className="reveal-stagger grid grid-cols-1 items-stretch gap-xl md:grid-cols-2">
            {visibleProjects.map((project) => (
              <article
                key={project.slug}
                className="nyrven-interactive-card flex h-full flex-col justify-between gap-lg rounded-md border border-light-border bg-light-surface p-xl transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised"
              >
                <div className="flex flex-col gap-md">
                  <header className="flex items-start justify-between gap-md">
                    <div className="flex items-center gap-md">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                        <span
                          className="material-symbols-outlined text-title-lg text-light-on-surface dark:text-dark-on-surface"
                          aria-hidden="true"
                        >
                          {project.icon}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                          {project.name}
                        </h3>
                        <span className="font-mono text-mono-sm tabular-nums text-light-text-muted dark:text-dark-text-muted">
                          {project.version}
                        </span>
                      </div>
                    </div>
                    <StatusPill status={project.status} />
                  </header>
                  <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    {project.summary}
                  </p>
                </div>
                <footer className="flex items-center justify-between border-t border-light-border pt-md dark:border-dark-border">
                  <span className="font-label text-label-md text-light-text-muted dark:text-dark-text-muted">
                    {project.platforms.join(' · ')}
                  </span>
                  <Link
                    to={`/projects/${project.slug}`}
                    className="inline-flex items-center gap-xs font-label text-label-lg text-light-on-surface transition-colors duration-state-change hover:text-accent-cyan dark:text-dark-on-surface"
                  >
                    <span>View Details</span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      arrow_forward
                    </span>
                  </Link>
                </footer>
              </article>
            ))}
          </div>

          <div className="mt-2xl flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllProjects((v) => !v)}
              className="nyrven-btn inline-flex items-center gap-sm rounded border border-light-border bg-light-surface px-xl py-md font-label text-label-lg text-light-on-surface transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised"
            >
              <span>{showAllProjects ? 'Show Fewer Projects' : 'Show More Projects'}</span>
              <span
                className={`material-symbols-outlined text-title-md transition-transform ${showAllProjects ? 'rotate-180' : ''}`}
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>
          </div>
        </section>

        {/* 6. MINI PROJECTS SECTION */}
        <section
          id="mini-projects"
          className="reveal-section border-y border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated"
        >
          <div className="mx-auto max-w-[1240px] px-2xl py-5xl">
            <div className="mb-3xl flex flex-col gap-sm">
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Mini Projects
              </h2>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Small ideas, quick experiments, and focused builds.
              </p>
            </div>

            <div className="reveal-stagger divide-y divide-light-border overflow-hidden rounded-md border border-light-border bg-light-surface dark:divide-dark-border dark:border-dark-border dark:bg-dark-surface">
              {visibleMiniProjects.map((item) => (
                <Link
                  key={item.slug}
                  to={`/mini-projects/${item.slug}`}
                  className="group flex items-center justify-between gap-xl p-xl transition-colors duration-state-change hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                >
                  <div className="flex min-w-0 items-center gap-lg">
                    <span
                      className="card-icon-anim material-symbols-outlined shrink-0 text-title-lg text-light-text-muted group-hover:text-accent-cyan dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-md">
                        <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {item.name}
                        </h3>
                        <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                          {item.tag}
                        </span>
                      </div>
                      <p className="mt-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        {item.summary}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-lg">
                    <StatusPill status={item.status} />
                    <span
                      className="material-symbols-outlined text-title-md text-light-text-muted transition-transform duration-state-change group-hover:translate-x-1 dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </div>
                </Link>
              ))}
            </div>

            <div className="mt-2xl flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllMini((v) => !v)}
                className="nyrven-btn inline-flex items-center gap-sm rounded border border-light-border bg-light-surface px-xl py-md font-label text-label-lg text-light-on-surface transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised"
              >
                <span>{showAllMini ? 'Show Fewer Mini Projects' : 'Show More Mini Projects'}</span>
                <span
                  className={`material-symbols-outlined text-title-md transition-transform ${showAllMini ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* 7. USEFUL TOOLS SECTION */}
        <section id="tools" className="reveal-section mx-auto max-w-[1240px] px-2xl py-5xl">
          <div className="mb-2xl flex flex-col justify-between gap-lg md:flex-row md:items-end">
            <div className="flex flex-col gap-sm">
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Useful Tools
              </h2>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Small utilities for everyday digital work.
              </p>
            </div>
            <span
              role="status"
              className="inline-flex items-center justify-center self-start rounded-full border border-light-border bg-light-surface-raised px-md py-xs font-mono text-label-sm tabular-nums text-light-text-secondary dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-secondary md:self-auto"
            >
              <span>{liveTools.length || TOOLS.length} tools in catalogue</span>
            </span>
          </div>

          {/* Search + Category Filters */}
          <div className="mb-2xl flex flex-col justify-between gap-lg lg:flex-row lg:items-center">
            <div className="relative flex w-full items-center lg:max-w-md">
              <span
                className="material-symbols-outlined pointer-events-none absolute left-md text-title-md text-light-text-muted dark:text-dark-text-muted"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={toolQuery}
                onChange={(e) => {
                  setToolQuery(e.target.value);
                  setToolVisibleCount(9);
                }}
                placeholder="Search tools (e.g. JPG to PNG, PNG to ICO, MP4 to MP3)..."
                className="w-full rounded border border-light-border bg-light-surface py-md pl-3xl pr-2xl text-body-sm text-light-on-surface placeholder:text-light-text-muted transition-colors duration-state-change focus:border-accent-cyan focus:outline-none focus:ring-1 focus:ring-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-text-muted"
              />
              {toolQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setToolQuery('');
                    setToolVisibleCount(9);
                  }}
                  aria-label="Clear tool search"
                  className="absolute right-sm inline-flex h-7 w-7 items-center justify-center rounded text-light-text-muted transition-colors hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-sm" role="tablist" aria-label="Tool categories">
              {TOOL_CATEGORY_LABELS.map((cat) => {
                const active = toolCat === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setToolCat(cat.id);
                      setToolVisibleCount(9);
                    }}
                    className={
                      active
                        ? 'nyrven-primary-btn rounded-full bg-light-primary px-lg py-sm font-label text-label-md text-light-on-primary transition-colors duration-state-change dark:bg-dark-primary dark:text-dark-on-primary'
                        : 'nyrven-btn rounded-full border border-light-border bg-light-surface px-lg py-sm font-label text-label-md text-light-text-secondary transition-colors duration-state-change hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:border-dark-border-strong'
                    }
                  >
                    {cat.label} ({toolCounts[cat.id]})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tool Grid */}
          {visibleTools.length > 0 ? (
            <div className="grid grid-cols-1 items-stretch gap-lg md:grid-cols-2 lg:grid-cols-3">
              {visibleTools.map((tool) => (
                <Link
                  key={tool.slug}
                  to={`/tools/${tool.slug}`}
                  className="nyrven-interactive-card group flex h-full flex-col justify-between gap-md rounded-md border border-light-border bg-light-surface p-xl transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised"
                >
                  <div className="flex flex-col gap-md">
                    <div className="flex items-start justify-between gap-sm">
                      <div className="flex h-10 w-10 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                        <span
                          className="card-icon-anim material-symbols-outlined text-title-lg text-accent-cyan"
                          aria-hidden="true"
                        >
                          {tool.icon}
                        </span>
                      </div>
                      <span
                        className="material-symbols-outlined text-title-md text-light-text-muted transition-transform duration-state-change group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent-cyan dark:text-dark-text-muted"
                        aria-hidden="true"
                      >
                        arrow_outward
                      </span>
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-xs">
                        <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {tool.name}
                        </h3>
                        <span className="shrink-0 font-mono text-[10px] text-accent-cyan">
                          {resolveToolGridCreditLabel(tool.processingMode, tool.creditCost)}
                        </span>
                      </div>
                      <p className="mt-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        {tool.description}
                      </p>
                      <p className="mt-sm font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                        {tool.availability.replace('_', ' ')} · {tool.processingMode}
                      </p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-md rounded-md border border-light-border bg-light-surface p-3xl text-center dark:border-dark-border dark:bg-dark-surface">
              <span
                className="material-symbols-outlined text-display-lg text-light-text-muted dark:text-dark-text-muted"
                aria-hidden="true"
              >
                search_off
              </span>
              <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                No matching tools found
              </h3>
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                Try a conversion like JPG to PNG, PNG to ICO, PDF to PNG, MP4 to MP3, or reset the filter.
              </p>
            </div>
          )}

          {hasMoreTools ? (
            <div className="mt-2xl flex justify-center">
              <button
                type="button"
                onClick={() => setToolVisibleCount((c) => c + 12)}
                className="nyrven-btn inline-flex items-center gap-sm rounded border border-light-border bg-light-surface px-xl py-md font-label text-label-lg text-light-on-surface transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised"
              >
                <span>Load More Tools</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  expand_more
                </span>
              </button>
            </div>
          ) : null}
        </section>

        {/* 8. SKILLS / CAPABILITIES SECTION */}
        <section
          id="skills"
          className="reveal-section border-y border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated"
        >
          <div className="mx-auto max-w-[1240px] px-2xl py-5xl">
            <div className="mb-3xl flex flex-col justify-between gap-md md:flex-row md:items-end">
              <div className="flex flex-col gap-sm">
                <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                  What I Work With
                </h2>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  A mix of engineering, systems thinking, and creative production. Click any card to inspect details.
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                7 CORE CAPABILITIES
              </span>
            </div>

            <div className="reveal-stagger grid auto-rows-fr grid-cols-1 items-stretch gap-lg md:grid-cols-2 lg:grid-cols-4">
              {SKILLS_DATA.map((skill) => {
                const expanded = Boolean(expandedSkills[skill.id]);
                return (
                  <article
                    key={skill.id}
                    role="button"
                    tabIndex={0}
                    data-expanded={expanded ? 'true' : 'false'}
                    aria-expanded={expanded}
                    onClick={() => toggleSkill(skill.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleSkill(skill.id);
                      }
                    }}
                    className="skill-card nyrven-interactive-card flex h-full cursor-pointer flex-col rounded-md border border-light-border bg-light-surface p-xl hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
                  >
                    <div className="mb-md flex items-center justify-between gap-sm">
                      <div className="flex h-10 w-10 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                        <span
                          className="card-icon-anim material-symbols-outlined text-title-lg text-accent-cyan"
                          aria-hidden="true"
                        >
                          {skill.icon}
                        </span>
                      </div>
                      <div className="flex items-center gap-xs">
                        <span className={`rounded-sm px-sm py-0.5 font-mono text-label-sm ${skill.badgeClass}`}>
                          {skill.badge}
                        </span>
                        <span
                          className="skill-chevron material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </div>
                    </div>
                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                      {skill.title}
                    </h3>
                    <p className="mt-xs flex-1 font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {skill.summary}
                    </p>
                    <div className="skill-expand-body">
                      <div className="skill-expand-inner flex flex-col gap-sm border-t border-light-border pt-md dark:border-dark-border">
                        <div className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                          {skill.stack}
                        </div>
                        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          {skill.detail}
                        </p>
                        <div className="font-mono text-label-sm text-accent-cyan">{skill.related}</div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 9. ACROSS WINDOWS & ANDROID */}
        <section id="platforms" className="reveal-section mx-auto max-w-[1240px] px-2xl py-5xl">
          <div className="mx-auto mb-3xl flex max-w-2xl flex-col gap-md text-center">
            <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
              Across Windows &amp; Android
            </h2>
            <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
              From desktop workflows to mobile experiences, I enjoy building software that fits the
              devices people use every day.
            </p>
          </div>

          <div className="platform-stage grid grid-cols-1 items-stretch gap-2xl lg:grid-cols-12">
            {/* Windows Mockup */}
            <div className="platform-card flex flex-col justify-between gap-lg rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface lg:col-span-7">
              <div>
                <div className="mb-lg flex flex-wrap items-center justify-between gap-sm">
                  <div className="flex items-center gap-sm">
                    <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                      desktop_windows
                    </span>
                    <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                      WINDOWS
                    </span>
                  </div>
                  <div className="flex items-center gap-xs" role="tablist" aria-label="Windows environment tabs">
                    {(Object.keys(WIN_TABS) as WinTabKey[]).map((key) => {
                      const active = key === winTab;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setWinTab(key)}
                          className={
                            active
                              ? 'rounded-sm border border-accent-cyan/40 bg-accent-cyan/15 px-sm py-1 font-mono text-label-sm text-accent-cyan'
                              : 'rounded-sm border border-transparent px-sm py-1 font-mono text-label-sm text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface'
                          }
                        >
                          {WIN_TABS[key].labelBtn}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="platform-mockup-3d rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                  <div className="mb-lg flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
                    <span className="font-mono text-mono-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {activeWin.title}
                    </span>
                    <div className="flex items-center gap-sm text-light-text-muted dark:text-dark-text-muted">
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">minimize</span>
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">crop_square</span>
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">close</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-md">
                    <div className="col-span-1 flex h-32 flex-col justify-between rounded border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
                      <div className="flex flex-col gap-xs">
                        <div className="font-mono text-label-sm text-accent-cyan">{activeWin.sidebarLabel}</div>
                        <div className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          {activeWin.item1}
                        </div>
                        <div className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                          {activeWin.item2}
                        </div>
                      </div>
                      <span className="font-mono text-label-sm text-success">● READY</span>
                    </div>
                    <div className="col-span-2 flex h-32 flex-col justify-between rounded border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
                      <div className="flex items-center justify-between gap-sm">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {activeWin.heading}
                        </span>
                        <span className="rounded-full bg-success/15 px-sm py-0.5 font-mono text-label-sm text-success">
                          {activeWin.badge}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        {activeWin.desc}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-md border-t border-light-border pt-md dark:border-dark-border">
                <div className="flex flex-wrap gap-sm font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                  <span>• Win32 / Electron</span>
                  <span>• Local Automation</span>
                  <span>• Shell Presets</span>
                </div>
                <Link
                  to="/projects/nyrven-studio-core"
                  className="inline-flex items-center gap-xs font-label text-label-md text-light-on-surface transition-colors hover:text-accent-cyan dark:text-dark-on-surface"
                >
                  <span>Inspect Windows Suite</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </div>
            </div>

            {/* Subtle Connecting Path */}
            <div className="hidden items-center justify-center lg:col-span-1 lg:flex" aria-hidden="true">
              <div className="relative h-px w-full bg-light-border-strong dark:bg-dark-border-strong">
                <span className="absolute -top-[4px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-accent-cyan shadow-[0_0_10px_rgba(54,215,232,0.7)]" />
              </div>
            </div>

            {/* Android Mockup */}
            <div className="platform-card flex flex-col justify-between gap-lg rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface lg:col-span-4">
              <div className="flex flex-col items-center">
                <div className="mb-lg flex w-full flex-wrap items-center justify-between gap-sm">
                  <div className="flex items-center gap-sm">
                    <span className="material-symbols-outlined text-title-md text-spectral-green" aria-hidden="true">
                      android
                    </span>
                    <span className="font-mono text-mono-sm uppercase tracking-wider text-spectral-green">
                      ANDROID
                    </span>
                  </div>
                  <div className="flex items-center gap-xs" role="tablist" aria-label="Android environment tabs">
                    {(Object.keys(DROID_TABS) as DroidTabKey[]).map((key) => {
                      const active = key === droidTab;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setDroidTab(key)}
                          className={
                            active
                              ? 'rounded-sm border border-spectral-green/40 bg-spectral-green/15 px-sm py-1 font-mono text-label-sm text-spectral-green'
                              : 'rounded-sm border border-transparent px-sm py-1 font-mono text-label-sm text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface'
                          }
                        >
                          {DROID_TABS[key].labelBtn}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="platform-mockup-3d flex w-56 flex-col gap-md rounded-xl border border-light-border-strong bg-light-background-elevated p-md dark:border-dark-border-strong dark:bg-dark-background-elevated">
                  <div className="mx-auto h-1 w-12 rounded-full bg-light-border-strong dark:bg-dark-border-strong" />
                  <div className="flex flex-col gap-xs rounded border border-light-border bg-light-surface p-sm dark:border-dark-border dark:bg-dark-surface">
                    <div className="font-title text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {activeDroid.title}
                    </div>
                    <div className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {activeDroid.desc}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-sm">
                    <div className="rounded border border-light-border bg-light-surface p-sm text-center dark:border-dark-border dark:bg-dark-surface">
                      <div className="font-mono text-label-sm text-spectral-green">{activeDroid.stat1}</div>
                      <div className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                        Active
                      </div>
                    </div>
                    <div className="rounded border border-light-border bg-light-surface p-sm text-center dark:border-dark-border dark:bg-dark-surface">
                      <div className="font-mono text-label-sm text-accent-cyan">{activeDroid.stat2}</div>
                      <div className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                        v1.4.0
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-light-border pt-md dark:border-dark-border">
                <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                  Flutter · Kotlin
                </span>
                <Link
                  to="/projects/droiddock-companion"
                  className="inline-flex items-center gap-xs font-label text-label-md text-light-on-surface transition-colors hover:text-spectral-green dark:text-dark-on-surface"
                >
                  <span>Inspect APK</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 10. THE STACK BEHIND THE WORK */}
        <section
          id="stack"
          className="reveal-section border-y border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated"
        >
          <div className="mx-auto max-w-[1240px] px-2xl py-5xl">
            <div className="mb-2xl flex flex-col justify-between gap-lg lg:flex-row lg:items-end">
              <div className="flex flex-col gap-sm">
                <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                  The Stack Behind the Work
                </h2>
                <p className="max-w-prose font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Different problems call for different tools. Hover to trace relationships or click
                  any technology to inspect how it is used.
                </p>
              </div>
              <span className="min-h-[1.25rem] self-start font-mono text-mono-sm text-accent-cyan lg:self-auto">
                {hoveredTech
                  ? `${hoveredTech.name} — ${hoveredTech.role}`
                  : 'Select a category or hover a technology'}
              </span>
            </div>

            {/* Category Filter Tabs */}
            <div className="mb-2xl flex flex-wrap items-center gap-xs" role="tablist" aria-label="Technology stack categories">
              {STACK_CATS.map((cat) => {
                const active = stackCat === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStackCat(cat.id)}
                    className={
                      active
                        ? 'nyrven-primary-btn rounded-full bg-light-primary px-md py-xs font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                        : 'nyrven-btn rounded-full border border-light-border bg-light-surface px-md py-xs font-label text-label-md text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
                    }
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* 3-Column Matrix */}
            <div className="grid grid-cols-1 gap-xl md:grid-cols-3">
              {STACK_COLUMNS.map((col) => (
                <div
                  key={col.heading}
                  className="flex flex-col gap-lg rounded-md border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface"
                >
                  <span className="font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    {col.heading}
                  </span>
                  <div className="flex flex-wrap gap-sm">
                    {col.items.map((tech) => {
                      const matchesCat = stackCat === 'all' || tech.cats.includes(stackCat);
                      const isHovered = hoveredTech?.name === tech.name;
                      const isRelated =
                        hoveredTech !== null &&
                        (hoveredTech.related.includes(tech.name) || isHovered);
                      const isDimmed =
                        !matchesCat || (hoveredTech !== null && !isRelated);
                      return (
                        <button
                          key={tech.name}
                          type="button"
                          onMouseEnter={() => setHoveredTech(tech)}
                          onMouseLeave={() => setHoveredTech(null)}
                          onFocus={() => setHoveredTech(tech)}
                          onBlur={() => setHoveredTech(null)}
                          onClick={() => setSelectedTech(tech)}
                          className={`stack-item rounded border border-light-border bg-light-surface-raised px-md py-xs font-mono text-mono-sm hover:border-accent-cyan dark:border-dark-border dark:bg-dark-surface-raised ${
                            isRelated && hoveredTech ? 'is-related' : ''
                          } ${isDimmed ? 'is-dimmed' : ''}`}
                        >
                          {tech.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 11. SUPPORT INDEPENDENT DEVELOPMENT */}
        <section id="support" className="reveal-section mx-auto max-w-[1240px] px-2xl py-5xl">
          <div className="mx-auto mb-3xl flex max-w-2xl flex-col gap-md text-center">
            <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
              Support Independent Development
            </h2>
            <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
              If something here has been useful to you, your support helps keep experiments moving and
              useful tools maintained.
            </p>
          </div>

          <div className="reveal-stagger grid grid-cols-1 items-stretch gap-xl md:grid-cols-3">
            {SUPPORT_METHODS.map((method) => (
              <article
                key={method.name}
                className="nyrven-interactive-card flex h-full flex-col items-center gap-lg rounded-md border border-light-border bg-light-surface p-xl text-center hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
              >
                <div className="flex items-center gap-sm">
                  <span
                    className={`card-icon-anim material-symbols-outlined text-title-lg ${method.iconClass}`}
                    aria-hidden="true"
                  >
                    {method.icon}
                  </span>
                  <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    {method.name}
                  </h3>
                </div>
                <p className="flex min-h-[3.25rem] items-center justify-center font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  {method.summary}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedSupport(method)}
                  aria-label={`Enlarge ${method.qrAlt}`}
                  className={`group flex h-44 w-44 shrink-0 items-center justify-center overflow-hidden rounded-md border p-sm transition-transform duration-state-change hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                    method.qrDarkSurface
                      ? 'border-dark-border-strong bg-[#0B0E14]'
                      : 'border-light-border-strong bg-white shadow-sm'
                  }`}
                >
                  <img
                    src={method.qrImage}
                    alt={method.qrAlt}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="h-full w-full rounded-sm object-contain"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSupport(method)}
                  className="nyrven-btn mt-auto inline-flex w-full items-center justify-center gap-xs rounded border border-light-border bg-light-surface-raised px-lg py-sm font-label text-label-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                >
                  <span>{method.buttonLabel}</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    open_in_new
                  </span>
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* 12. CLOSING CTA */}
        <section className="reveal-section border-t border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated">
          <div className="mx-auto flex max-w-[1240px] flex-col justify-between gap-xl px-2xl py-4xl md:flex-row md:items-center">
            <div className="flex flex-col gap-sm">
              <h2 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
                Have an idea worth building?
              </h2>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Open to thoughtful collaborations, useful ideas, and interesting problems.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-md">
              <a
                href="#footer"
                className="nyrven-primary-btn inline-flex items-center justify-center gap-sm rounded bg-light-primary px-xl py-md font-label text-label-lg text-light-on-primary hover:bg-dark-surface-raised hover:text-dark-on-surface dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span>Get in Touch</span>
              </a>
              <a
                href="#projects"
                className="nyrven-btn inline-flex items-center justify-center gap-sm rounded border border-light-border bg-light-surface px-xl py-md font-label text-label-lg text-light-on-surface hover:bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-raised"
              >
                <span>Explore Projects</span>
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* TECHNOLOGY DETAILS MODAL */}
      {selectedTech ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-xl backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTech(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Technology Details"
            className="flex w-full max-w-md flex-col gap-lg rounded-lg border border-light-border-strong bg-light-surface p-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div className="flex items-start justify-between gap-md">
              <div>
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  NYRVEN STACK
                </span>
                <h3 className="mt-xs font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {selectedTech.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close technology details"
                onClick={() => setSelectedTech(null)}
                className="flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
              {selectedTech.role}
            </p>
            <div className="flex flex-col gap-xs border-t border-light-border pt-md dark:border-dark-border">
              <span className="font-mono text-mono-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                Connected Technologies
              </span>
              <div className="mt-xs flex flex-wrap gap-xs">
                {selectedTech.related.map((rel) => (
                  <span
                    key={rel}
                    className="rounded border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-mono-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    {rel}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* SUPPORT DETAILS MODAL */}
      {selectedSupport ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-xl backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedSupport(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Support Details"
            className="flex w-full max-w-md flex-col items-center gap-lg rounded-lg border border-light-border-strong bg-light-surface p-2xl text-center dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div className="flex w-full items-center justify-between">
              <span className="font-mono text-mono-sm text-accent-cyan">{selectedSupport.region}</span>
              <button
                type="button"
                aria-label="Close support details"
                onClick={() => setSelectedSupport(null)}
                className="flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {selectedSupport.name}
            </h3>
            <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              {selectedSupport.desc}
            </p>
            <div
              className={`flex h-60 w-60 items-center justify-center overflow-hidden rounded-md border p-md sm:h-64 sm:w-64 ${
                selectedSupport.qrDarkSurface
                  ? 'border-dark-border-strong bg-[#0B0E14]'
                  : 'border-light-border-strong bg-white shadow-sm'
              }`}
            >
              <img
                src={selectedSupport.qrImage}
                alt={selectedSupport.qrAlt}
                decoding="async"
                draggable={false}
                className="h-full w-full rounded-sm object-contain"
              />
            </div>
            <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
              {selectedSupport.merchantNote}
            </span>
            <div className="grid w-full grid-cols-2 gap-sm">
              <a
                href={selectedSupport.qrImage}
                download={selectedSupport.downloadFilename}
                className="nyrven-primary-btn inline-flex items-center justify-center gap-xs rounded bg-light-primary px-md py-sm font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  download
                </span>
                <span>Save QR</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopySupportLink(selectedSupport)}
                className="nyrven-btn inline-flex items-center justify-center gap-xs rounded border border-light-border bg-light-surface-raised px-md py-sm font-label text-label-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  content_copy
                </span>
                <span>Copy Link</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </PublicShell>
  );
}
