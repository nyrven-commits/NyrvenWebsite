// Placeholder local dataset — will be replaced by Cloudflare Worker + Firestore data in later phases.
import type { MiniProjectItem } from './types';

export const MINI_PROJECTS: MiniProjectItem[] = [
  {
    slug: 'pixel-grid-snippets',
    name: 'Pixel Grid Snippets',
    tag: 'Experiment',
    status: 'ACTIVE',
    summary: 'Lightweight SVG pixel geometry generator for editorial headers and splash screens.',
    whyItExists:
      'Good technical backgrounds add spatial depth without distracting from content. Pixel Grid Snippets collects lightweight CSS patterns that stay razor-sharp with zero image downloads.',
    howToUse: [
      'Pick a grid pattern matching your surface contrast.',
      'Toggle dark or light preview tokens to verify subtle opacity.',
      'Paste the clean utility rule into your Tailwind or CSS stylesheet.',
    ],
    stack: ['CSS', 'Tailwind CSS', 'Design Tokens'],
    externalUrl: null,
    icon: 'grid_on',
    updatedAt: 'Dec 2026',
  },
  {
    slug: 'keybind-palette',
    name: 'Keybind Palette',
    tag: 'UI Prototype',
    status: 'ACTIVE',
    summary: 'Zero-dependency command palette prototype with fuzzy matching and keyboard navigation.',
    whyItExists:
      'Keyboard-first discovery makes content-heavy studios feel instant. This experiment distilled the exact shortcut, focus-trap, and result-ranking flow used across NYRVEN.',
    howToUse: [
      'Press Cmd/Ctrl + K to launch the overlay from any screen.',
      'Type a keyword to filter across categories immediately.',
      'Navigate using Arrow keys and press Enter to open or Escape to dismiss.',
    ],
    stack: ['React', 'TypeScript', 'ARIA'],
    externalUrl: null,
    icon: 'keyboard_command_key',
    updatedAt: 'Nov 2026',
  },
  {
    slug: 'qr-matrix-styler',
    name: 'QR Matrix Styler',
    tag: 'Utility',
    status: 'ACTIVE',
    summary: 'Minimalist rounded-dot QR renderer with contrast-safe dark and light presets.',
    whyItExists:
      'Transparent or inverted QR assets often fail silently on matching card backgrounds. QR Matrix Styler verifies quiet-zone padding and contrast before publishing.',
    howToUse: [
      'Inspect dark-module and white-module variants side by side.',
      'Keep generous quiet-zone padding around every corner finder.',
      'Test scanning with two different phone camera apps before shipping.',
    ],
    stack: ['SVG', 'TypeScript', 'Accessibility'],
    externalUrl: null,
    icon: 'qr_code_2',
    updatedAt: 'Nov 2026',
  },
  {
    slug: 'reticle-cursor-lab',
    name: 'Reticle Cursor Lab',
    tag: 'Interaction',
    status: 'ENDED',
    summary: 'Camera-focus bracket cursor experiment with bounding-box lock-on and reduced-motion fallback.',
    whyItExists:
      'Many custom cursors lag behind the OS pointer and feel sluggish. Reticle Cursor Lab pairs instant tracking when idle with smooth bounding-box locking over interactive targets.',
    howToUse: [
      'Move across the canvas to feel the crisp 1:1 pointer alignment.',
      'Hover over any button or card to watch the frame snap and pause rotation.',
      'Toggle Reduce Motion in the topbar to instantly restore the standard system cursor.',
    ],
    stack: ['CSS Animations', 'Pointer Events', 'React'],
    externalUrl: null,
    icon: 'center_focus_strong',
    updatedAt: 'Dec 2026',
  },
  {
    slug: 'wib-cohort-clock',
    name: 'WIB Cohort Clock',
    tag: 'Tooling',
    status: 'ACTIVE',
    summary: 'Asia/Jakarta 07:00 WIB staggered reset cohort visualizer for scheduled job testing.',
    whyItExists:
      'Edge cron triggers always run in UTC, while local studio operations run in WIB. A quick visual converter prevents off-by-seven-hour scheduling mistakes.',
    howToUse: [
      'Select a target UTC cron interval.',
      'Verify the equivalent Asia/Jakarta (WIB) wall-clock window.',
      'Confirm day rollover boundaries before enabling scheduled tasks.',
    ],
    stack: ['Intl API', 'TypeScript', 'Cloudflare Workers'],
    externalUrl: null,
    icon: 'timer',
    updatedAt: 'Oct 2026',
  },
];

export function getMiniProjectBySlug(slug: string): MiniProjectItem | undefined {
  return MINI_PROJECTS.find((m) => m.slug === slug);
}
