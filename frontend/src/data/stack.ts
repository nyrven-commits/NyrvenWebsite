// Placeholder local dataset — will be replaced by Cloudflare Worker + Firestore data in later phases.
import type { CapabilityItem, StackItem } from './types';

export const POWERED_BY_ITEMS = [
  'React',
  'TypeScript',
  'Vite',
  'Tailwind CSS',
  'Cloudflare Workers',
  'Firebase Auth',
  'Cloud Firestore',
  'ImageKit',
  'Space Grotesk',
  'JetBrains Mono',
];

export const CAPABILITIES: CapabilityItem[] = [
  {
    id: 'software-engineer',
    title: 'Software Engineer',
    icon: 'terminal',
    accent: 'text-accent-cyan',
    summary: 'Full-stack web applications, modular UI architectures, and edge APIs.',
    details: [
      'Type-safe React + TypeScript frontends with code splitting.',
      'Edge-first backend APIs designed for low latency and strict auth checks.',
      'Accessible component libraries built without heavy runtime overhead.',
    ],
  },
  {
    id: 'logicflow-consultant',
    title: 'LogicFlow Consultant',
    icon: 'schema',
    accent: 'text-spectral-purple',
    summary: 'Mapping clear workflows, state transitions, and deterministic system rules.',
    details: [
      'Breaking ambiguous ideas into auditable state machines and data flows.',
      'Designing idempotent webhook and transaction pipelines.',
    ],
  },
  {
    id: 'video-editing',
    title: 'Video Editing',
    icon: 'movie',
    accent: 'text-spectral-orange',
    summary: 'Tight pacing, rhythmic transitions, and clean visual storytelling.',
    details: [
      'Structured rough-cuts and motion-matched timing sheets.',
      'Subtle HUD overlays and kinetic typography treatments.',
    ],
  },
  {
    id: '3d-animation',
    title: '3D Animation',
    icon: 'deployed_code',
    accent: 'text-spectral-blue',
    summary: 'Stylized spatial scenes, lighting studies, and interactive web motion.',
    details: [
      'Camera-rigged showcase scenes and lightweight procedural shaders.',
      'Perspective-driven UI mockups and tactile physical card motion.',
    ],
  },
  {
    id: 'photo-editing',
    title: 'Photo Editing',
    icon: 'photo_filter',
    accent: 'text-spectral-magenta',
    summary: 'Color balance, clean compositing, and crisp web-ready asset prep.',
    details: [
      'Consistent contrast grading for dark and light interface surfaces.',
      'Asset optimization for fast rendering across desktop and mobile.',
    ],
  },
  {
    id: 'modification-apps',
    title: 'Modification Apps',
    icon: 'extension',
    accent: 'text-spectral-green',
    summary: 'Customizing Android and Windows workflows for cleaner ergonomics.',
    details: [
      'Minimal workspace tweaks with reversible configuration steps.',
      'Cross-device companion helpers bridging desktop and mobile.',
    ],
  },
  {
    id: 'graphic-designer',
    title: 'Graphic Designer',
    icon: 'draw',
    accent: 'text-spectral-yellow',
    summary: 'Identity systems, monochrome UI layouts, and crisp typographic hierarchy.',
    details: [
      'High-contrast design tokens grounded in monochrome craft.',
      'Restrained spectral accents reserved for focus states and motion.',
    ],
  },
];

export const STACK_GROUPS: Array<'All' | StackItem['group']> = [
  'All',
  'Frontend',
  'Backend & Edge',
  'Data & Auth',
  'Creative & Tools',
];

export const STACK_ITEMS: StackItem[] = [
  { name: 'React 19', group: 'Frontend', role: 'Component UI & Suspense route rendering', related: ['TypeScript', 'Vite', 'Tailwind CSS'] },
  { name: 'TypeScript', group: 'Frontend', role: 'Strict type safety across frontend & Worker API', related: ['React 19', 'Vite', 'Cloudflare Workers'] },
  { name: 'Vite', group: 'Frontend', role: 'Fast dev server and chunk-split production builds', related: ['React 19', 'TypeScript', 'Tailwind CSS'] },
  { name: 'Tailwind CSS', group: 'Frontend', role: 'Token-driven monochrome dark/light styling', related: ['React 19', 'Space Grotesk'] },
  { name: 'Space Grotesk', group: 'Frontend', role: 'Display & headline typography', related: ['Tailwind CSS', 'JetBrains Mono'] },
  { name: 'JetBrains Mono', group: 'Frontend', role: 'Code, metadata, badges, and HUD micro-labels', related: ['Space Grotesk'] },
  { name: 'Cloudflare Workers', group: 'Backend & Edge', role: 'Trusted production API, CORS, webhooks & cron triggers', related: ['TypeScript', 'Firebase Auth', 'Cloud Firestore'] },
  { name: 'REST + Web Crypto', group: 'Backend & Edge', role: 'Edge-compatible auth verification without Node SDKs', related: ['Cloudflare Workers', 'Firebase Auth'] },
  { name: 'Firebase Auth', group: 'Data & Auth', role: 'Email/Password and Google Sign-In identity (Phase 3)', related: ['Cloudflare Workers', 'Cloud Firestore'] },
  { name: 'Cloud Firestore', group: 'Data & Auth', role: 'Authoritative structured data & immutable ledger (planned)', related: ['Cloudflare Workers', 'Firebase RTDB'] },
  { name: 'Firebase RTDB', group: 'Data & Auth', role: 'Low-latency live operation progress state (planned)', related: ['Cloud Firestore', 'Cloudflare Workers'] },
  { name: 'ImageKit', group: 'Data & Auth', role: 'Isolated /avatar and private /reportbug media storage (planned)', related: ['Cloudflare Workers'] },
  { name: 'Three.js / WebGL', group: 'Creative & Tools', role: '3D experiments and procedural scene studies', related: ['TypeScript', 'Motion / CSS'] },
  { name: 'Motion / CSS', group: 'Creative & Tools', role: 'GPU-composited transitions with Reduce Motion guards', related: ['React 19', 'Tailwind CSS'] },
  { name: 'Android / Kotlin', group: 'Creative & Tools', role: 'Mobile companion utilities & ergonomics', related: ['Windows Tooling'] },
  { name: 'Windows Tooling', group: 'Creative & Tools', role: 'Desktop workflow utilities and automation studies', related: ['Android / Kotlin'] },
];
