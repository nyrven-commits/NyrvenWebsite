import type { DocSection } from './types';

export const DOC_SECTIONS: DocSection[] = [
  {
    id: 'section-welcome',
    eyebrow: '01 · Getting Started',
    title: '1. Welcome to NYRVEN',
    summary:
      'NYRVEN — Production For Everything. Personal software studio, project archive, mini-project experiments, and useful browser-based tools.',
    paragraphs: [
      'A personal space for building software, exploring ideas, and turning useful tools into working digital products.',
    ],
  },
  {
    id: 'section-projects',
    eyebrow: '02 · Showcase',
    title: '2. Explore Projects',
    summary:
      'Primary software releases, purpose, features, technical notes, status, and internal detail workflow.',
    paragraphs: [
      'Flagship software projects with internal NYRVEN detail pages before visiting external live destinations.',
    ],
  },
  {
    id: 'section-mini-projects',
    eyebrow: '03 · Experiments',
    title: '3. Discover Mini Projects',
    summary:
      'Focused tools, experiments, and lightweight ideas including ACTIVE and ENDED entries.',
    paragraphs: [
      'Compact builds that do not need full flagship cards on Home, each linking to an internal detail page.',
    ],
  },
  {
    id: 'section-tools',
    eyebrow: '04 · Utilities',
    title: '4. Useful Tools',
    summary:
      'Browser-based utility workspaces organized across Image, Document & PDF, Video & Audio, and Developer & Text.',
    paragraphs: [
      'Dedicated workspaces per task with transparent free or credit requirements displayed before execution.',
    ],
  },
  {
    id: 'section-status',
    eyebrow: '05 · Reference',
    title: '5. Understanding Status Labels',
    summary:
      'Shared meaning of ACTIVE, ENDED, AVAILABLE, and COMING SOON across Projects, Mini Projects, and Tools.',
    paragraphs: [
      'ACTIVE means maintained/monitored; ENDED means active monitoring stopped (not automatically offline); AVAILABLE means ready; COMING SOON means preview placeholder.',
    ],
  },
  {
    id: 'section-privacy',
    eyebrow: '06 · Trust',
    title: '6. Privacy and File Processing',
    summary:
      'Browser-local execution vs server processing disclosures, and links to Privacy Policy, Terms of Service, and License.',
    paragraphs: [
      'Each tool workspace discloses whether processing runs locally in the browser or requires server processing.',
    ],
  },
  {
    id: 'section-support',
    eyebrow: '07 · More',
    title: '7. Support NYRVEN',
    summary:
      'Support independent development via QRIS, SociaBuzz, or PayPal inside the Developer Support section.',
    paragraphs: [
      'Verified payment channels live inside the Home Developer Support section.',
    ],
  },
  {
    id: 'section-changelog',
    eyebrow: '08 · More',
    title: '8. Changelog',
    summary:
      'Versioned update feed documenting releases, improvements, fixes, and experiments chronologically.',
    paragraphs: [
      'Each changelog entry records version, date, title, category, and concise bulleted change summary.',
    ],
  },
];
