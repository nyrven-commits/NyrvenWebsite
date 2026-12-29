// Placeholder local dataset — will be replaced by Cloudflare Worker + Firestore data in later phases.
import type { ProjectItem } from './types';

export const PROJECTS: ProjectItem[] = [
  {
    slug: 'nyrven-studio-core',
    name: 'Nyrven Studio Core',
    version: 'v2.4.0',
    status: 'ACTIVE',
    category: 'Web Platform',
    summary: 'Modular desktop and web workspace engine built for rapid cross-platform prototyping and asset workflows.',
    overview:
      'Nyrven Studio Core brings together the visual design system, shared UI primitives, theme/motion controls, and modular route architecture that keep every NYRVEN public experience fast and cohesive.',
    problems: [
      'Scattered prototypes with inconsistent spacing, dark/light contrast, and motion preferences.',
      'Heavy single-bundle pages causing slow initial load times on modest devices.',
      'Repeated rebuilding of navigation shells, search dialogs, and feedback states across apps.',
    ],
    features: [
      'Dual-theme dark/light tokens with compositor-friendly View Transitions switching.',
      'Accessible custom dialogs, drawers, dropdowns, and keyboard-first global search.',
      'Route-level code splitting keeping initial JavaScript payloads lean.',
      'Global Reduce Motion respect across animations, reticle cursor, and 3D interactions.',
    ],
    stack: ['React', 'TypeScript', 'Vite', 'Tailwind CSS', 'Cloudflare Workers'],
    usageSteps: [
      { title: 'Install dependencies', command: 'npm --prefix frontend install', note: 'Installs locked packages for local development.' },
      { title: 'Run typecheck & build', command: 'npm --prefix frontend run build', note: 'Verifies strict TypeScript types and produces split production chunks.' },
      { title: 'Launch local preview', command: 'npm --prefix frontend run dev', note: 'Starts the Vite development server on port 5173.' },
    ],
    externalUrl: null,
    icon: 'layers',
    accent: 'cyan',
    updatedAt: 'Dec 2026',
    platforms: ['Web', 'Windows'],
  },
  {
    slug: 'logicflow-engine',
    name: 'LogicFlow Engine',
    version: 'v1.8.2',
    status: 'ACTIVE',
    category: 'Systems & Automation',
    summary: 'Visual system architecture mapper for structuring workflows, state transitions, and decision trees.',
    overview:
      'LogicFlow Engine models complex multi-step decision pipelines as readable nodes and validated edges, helping teams verify edge cases before shipping automation code.',
    problems: [
      'Deeply nested conditionals becoming fragile and hard to audit.',
      'Lack of visual tracing when debugging state transitions across services.',
    ],
    features: [
      'Typed node schema definitions with real-time cycle detection.',
      'Deterministic step-by-step execution replay logs.',
      'Exportable JSON workflow specs for lightweight runtime execution.',
    ],
    stack: ['TypeScript', 'Node.js', 'React', 'SVG Canvas'],
    usageSteps: [
      { title: 'Define node registry', note: 'Declare inputs, outputs, and validation rules per step type.' },
      { title: 'Wire workflow graph', note: 'Connect triggers, branches, and terminal handlers visually.' },
      { title: 'Validate & export', note: 'Run dry-run checks before exporting the runtime definition.' },
    ],
    externalUrl: null,
    icon: 'account_tree',
    accent: 'purple',
    updatedAt: 'Nov 2026',
    platforms: ['Web App'],
  },
  {
    slug: 'droiddock-companion',
    name: 'DroidDock Companion',
    version: 'v1.4.0',
    status: 'ACTIVE',
    category: 'Android & Desktop',
    summary: 'Lightweight Android utility suite for device diagnostics, quick file transfer, and custom launcher tweaks.',
    overview:
      'DroidDock Companion simplifies everyday cross-device workflows between Windows and Android without heavy background suites or cluttered dashboards.',
    problems: [
      'Clunky cable transfers or third-party cloud uploads for small screenshots and snippets.',
      'Heavy companion apps consuming excessive RAM and battery in the background.',
    ],
    features: [
      'Local-network pairing with explicit session confirmation.',
      'Quick text/URL clipboard push and lightweight image preview.',
      'Minimal dark HUD status window for desktop power users.',
    ],
    stack: ['Kotlin', 'TypeScript', 'Electron', 'WebSocket'],
    usageSteps: [
      { title: 'Install desktop host', note: 'External installer link will be added once public release is ready.' },
      { title: 'Pair Android device', note: 'Confirm the one-time pairing code displayed on both screens.' },
    ],
    externalUrl: null,
    icon: 'android',
    accent: 'green',
    updatedAt: 'Nov 2026',
    platforms: ['Android', 'Windows'],
  },
  {
    slug: 'voxelrender-lab',
    name: 'VoxelRender Lab',
    version: 'v0.9.5',
    status: 'ENDED',
    category: '3D & Experiments',
    summary: 'Experimental 3D scene previewer and shader sandbox for geometric motion studies.',
    overview:
      'VoxelRender Lab explores clean, low-overhead 3D compositions directly in the browser—focused on stylized geometry, readable lighting, and fast iteration.',
    problems: [
      'Spinning up full game engines just to prototype a simple spatial idea.',
      'Large scene bundles stalling preview rendering on integrated GPUs.',
    ],
    features: [
      'Grid-snapped voxel placement and palette presets.',
      'Adjustable key/rim lighting and orthographic camera toggle.',
      'Low-memory geometry batching for responsive frame rates.',
    ],
    stack: ['TypeScript', 'WebGL', 'Three.js', 'GLSL'],
    usageSteps: [
      { title: 'Choose lighting preset', note: 'Pick studio neutral, dark rim, or soft daylight.' },
      { title: 'Inspect frame pacing', note: 'Verify smooth motion before exporting scene references.' },
    ],
    externalUrl: null,
    icon: 'view_in_ar',
    accent: 'blue',
    updatedAt: 'Oct 2026',
    platforms: ['WebGL', 'Desktop'],
  },
  {
    slug: 'cutline-timeline',
    name: 'Cutline Timeline',
    version: 'v1.1.0',
    status: 'ACTIVE',
    category: 'Creative Tools',
    summary: 'Compact browser-based video cut-sheet planner and marker exporter for editors.',
    overview:
      'Cutline Timeline helps editors map narrative pacing, audio cues, and transition markers before committing to heavy timeline assembly.',
    problems: [
      'Losing track of pacing notes and timestamps spread across separate text files.',
      'Slow scrubbing when reviewing simple beat intervals.',
    ],
    features: [
      'Single-keystroke timestamp markers with color-coded beat categories.',
      'Clean marker export formatted for editing checklists.',
      'Zero-clutter dark timeline viewport tuned for long sessions.',
    ],
    stack: ['React', 'TypeScript', 'Tailwind CSS'],
    usageSteps: [
      { title: 'Create beat sheet', note: 'Set target duration and define marker tags.' },
      { title: 'Export cue list', note: 'Copy formatted timestamps directly into project notes.' },
    ],
    externalUrl: null,
    icon: 'movie_edit',
    accent: 'orange',
    updatedAt: 'Sep 2026',
    platforms: ['Web App'],
  },
  {
    slug: 'winshell-tweaker',
    name: 'WinShell Tweaker',
    version: 'v1.0.2',
    status: 'ENDED',
    category: 'Desktop Utility',
    summary: 'Windows desktop utility for safe registry presets and taskbar customization.',
    overview:
      'Built as an internal desktop study, WinShell Tweaker documented safe, reversible preference adjustments for focused coding and design environments on Windows.',
    problems: [
      'Repetitive manual configuration steps after clean operating system installs.',
      'Risky tweak scripts with no rollback preview.',
    ],
    features: [
      'Human-readable diff preview prior to applying any preset.',
      'One-click restore snapshot for every modified setting.',
      'Clear separation between visual tweaks and system behavior.',
    ],
    stack: ['Windows', 'TypeScript', 'PowerShell'],
    usageSteps: [
      { title: 'Review checklist', note: 'Archived reference — inspect documented steps manually before applying.' },
    ],
    externalUrl: null,
    icon: 'tune',
    accent: 'magenta',
    updatedAt: 'Aug 2026',
    platforms: ['Windows'],
  },
];

export function getProjectBySlug(slug: string): ProjectItem | undefined {
  return PROJECTS.find((p) => p.slug === slug);
}
