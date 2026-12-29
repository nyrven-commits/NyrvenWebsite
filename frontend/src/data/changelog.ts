// Placeholder local dataset — will be replaced by Cloudflare Worker + Firestore data in later phases.
import type { ChangelogCategory, ChangelogEntry } from './types';

export const CHANGELOG_CATEGORIES: Array<'All' | ChangelogCategory> = [
  'All',
  'Release',
  'Improvement',
  'Fix',
  'Design',
  'Infrastructure',
];

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    id: 'v0-2-1',
    version: 'v0.2.1',
    date: 'December 27, 2026',
    title: 'Public Documentation, Legal & Support Parity Release',
    category: 'Design',
    tag: 'Latest Release',
    highlight: true,
    summary:
      'Completed 1:1 Stitch-reference parity for public project dossiers, mini-project lab pages, changelog timeline, bug report workflow, documentation, legal pages, and FAQ.',
    changes: [
      'Ported Project Detail and Mini Project Detail with interactive inspection modals, live lab previews, and multi-tab setup blocks.',
      'Expanded Changelog with search, category tabs, timeline rail accordions, pagination, and deep-link copying.',
      'Implemented accessible Report Bug workflow with validation, screenshot dropzone, and UI-only confirmation summary.',
      'Aligned smooth page transitions, scroll progress bars, and interactive card spotlights across every public view.',
    ],
    added: [
      'Interactive Project Preview stage, Feature & Tech Inspection modals, and Gallery Lightbox on Project Detail.',
      'Deterministic seeded Pixel Cluster preview stage and Full-Size Lab Viewer on Mini Project Detail.',
      'Structured Added / Changed / Fixed release breakdown, Search (/ shortcut), and Expand/Collapse All controls on Changelog.',
      'Accessible Affected Page dropdown, consent-gated environment summary, and screenshot drag-and-drop preview on Report Bug.',
    ],
    changed: [
      'Unified route-level entrance animations, scroll reveals, and Reduce Motion overrides across all public pages.',
      'Synchronized developer support QR destinations and internal navigation links across header drawer and footer.',
    ],
    fixed: [
      'Fixed smooth scrolling when navigating to home section hash targets such as /#support or /#projects.',
      'Resolved render-phase state update warning inside the initial SplashScreen mount lifecycle.',
    ],
    relatedLinks: [
      { label: 'Read Documentation', to: '/docs', type: 'internal' },
      { label: 'Project Detail', to: '/projects/nyrven-studio-core', type: 'internal' },
      { label: 'Report a Bug', to: '/report-bug', type: 'internal' },
    ],
    notes:
      'Phase 2 builds strictly validate client-side interactions before Phase 3 Cloudflare Workers & Firestore wiring.',
  },
  {
    id: 'v0-2-0',
    version: 'v0.2.0',
    date: 'December 26, 2026',
    title: 'Phase 2: Public Website Shell, Routing & Content Pages',
    category: 'Release',
    tag: 'Public Site',
    summary:
      'Implemented the complete route-split public website inside frontend/ with Splash Screen, Global Search, Hero rotating word transition, 3D Lanyard card, and content pages.',
    changes: [
      'Added react-router-dom with React.lazy route splitting and Vite manualChunks.',
      'Replaced CSS logo inversion with dual-theme <BrandLogo /> component.',
      'Built locked 3000ms Hero rotating word animation with rainbow gradient and restrained glitch.',
      'Added internal-first /projects/:slug, /mini-projects/:slug, /about, /faq, /docs, /changelog, /terms, /privacy, /license, and /report-bug pages.',
    ],
    added: [
      'Initial Splash Screen entrance transitioning smoothly into the Home workspace.',
      'Global Command Search overlay (Ctrl+K / Cmd+K) indexing projects, mini projects, tools, docs, and changelog entries.',
      'Interactive 3D Lanyard identity card and Powered By continuous infinite marquee.',
    ],
    changed: [
      'Replaced static HTML placeholders with dual-theme <BrandLogo /> SVG geometry.',
    ],
    fixed: [
      'Restored clean solid-white typography during the 2000ms stable Hero rotating-word display phase.',
    ],
    relatedLinks: [
      { label: 'About NYRVEN', to: '/about', type: 'internal' },
      { label: 'Browse FAQ', to: '/faq', type: 'internal' },
    ],
  },
  {
    id: 'v0-1-3',
    version: 'v0.1.3',
    date: 'December 24, 2026',
    title: 'Reticle Cursor Orbit & Full-Bounds Frame Locking',
    category: 'Fix',
    tag: 'Interaction Polish',
    summary:
      'Updated the custom reticle cursor to replace the native pointer on desktop, orbit 360° every 6000ms when idle, and wrap full interactive element bounds.',
    changes: [
      'Removed arbitrary 420px × 160px clamping so large cards lock cleanly edge to edge.',
      'Separated center dot from rotating 4-corner frame wrapper.',
      'Restores native cursor automatically on touch devices or when Reduce Motion is enabled.',
    ],
    added: [
      'Continuous 6000ms idle bracket rotation around the independent center reticle dot.',
    ],
    changed: [
      'Expanded interactive bounding-box lock-on to support full-width cards without size distortion.',
    ],
    fixed: [
      'Eliminated lanyard grab interference between cursor reticle locking and pointer drag events.',
      'Restored standard system cursor immediately on touch screens and Reduce Motion mode.',
    ],
    relatedLinks: [
      { label: 'Mini Project: Reticle Lab', to: '/mini-projects/reticle-cursor-lab', type: 'internal' },
    ],
  },
  {
    id: 'v0-1-2',
    version: 'v0.1.2',
    date: 'December 21, 2026',
    title: 'Lightweight GPU Theme Transition & Legal Clarity',
    category: 'Improvement',
    tag: 'Visual System',
    summary:
      'Replaced heavy per-element transitions with compositor-only View Transitions API crossfading and published unified Terms, Privacy, and License policies.',
    changes: [
      'Eliminated frame drops when toggling Dark and Light mode.',
      'Preserved instant theme switching under Reduce Motion.',
      'Added full NYRVEN Terms of Service, Privacy Policy, and EULA pages.',
    ],
    added: [
      'Dedicated Terms of Service, Privacy Policy, and Open & Proprietary License registry views.',
    ],
    changed: [
      'Migrated Dark/Light mode switching to GPU-composited View Transitions crossfades.',
    ],
    fixed: [
      'Fixed contrast edge cases on secondary surface borders under Light Mode.',
    ],
    relatedLinks: [
      { label: 'Terms of Service', to: '/terms', type: 'internal' },
      { label: 'Privacy Policy', to: '/privacy', type: 'internal' },
      { label: 'License & Registry', to: '/license', type: 'internal' },
    ],
  },
  {
    id: 'v0-1-0',
    version: 'v0.1.0',
    date: 'December 18, 2026',
    title: 'Phase 1: Foundation, Design System & Worker Scaffold',
    category: 'Infrastructure',
    tag: 'Foundation',
    summary:
      'Established NYRVEN design tokens, accessible UI primitives, layout shells, and the Cloudflare Workers API scaffold with strict CORS and health endpoint.',
    changes: [
      'Configured Tailwind tokens, typography, and motion/toast/theme providers.',
      'Scaffolded workers/api/ with GET /api/health and empty env placeholders.',
      'Added GitHub Actions CI checkpoint workflow for frontend and Worker checks.',
    ],
    added: [
      'Shared NYRVEN Tailwind design token system across Dark and Light themes.',
      'Cloudflare Workers API scaffold with health verification and strict origin boundaries.',
    ],
    changed: [
      'Structured monorepo cleanly into isolated frontend/ SPA and workers/api/ packages.',
    ],
    notes:
      'Initial architectural baseline for NYRVEN Production For Everything.',
  },
];
