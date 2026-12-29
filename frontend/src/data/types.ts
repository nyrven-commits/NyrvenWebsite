/**
 * Placeholder data types for Phase 2 Public Website.
 * Replaced by Cloudflare Worker API + Cloud Firestore in later phases.
 */

export type WorkStatus = 'ACTIVE' | 'BETA' | 'ARCHIVED' | 'CONCEPT' | 'ENDED';

export interface ProjectItem {
  slug: string;
  name: string;
  version: string;
  status: WorkStatus;
  category: string;
  summary: string;
  overview: string;
  problems: string[];
  features: string[];
  stack: string[];
  usageSteps: { title: string; command?: string; note: string }[];
  externalUrl: string | null;
  icon: string;
  accent: 'cyan' | 'purple' | 'green' | 'blue' | 'orange' | 'magenta';
  updatedAt: string;
  platforms: string[];
}

export interface MiniProjectItem {
  slug: string;
  name: string;
  tag: string;
  status: WorkStatus;
  summary: string;
  whyItExists: string;
  howToUse: string[];
  stack: string[];
  externalUrl: string | null;
  icon: string;
  updatedAt: string;
}

export type ToolCategory = 'image' | 'document' | 'media' | 'developer';

export interface ToolItem {
  slug: string;
  name: string;
  category: ToolCategory;
  icon: string;
  description: string;
  processingNote: string;
}

export type FaqGroup =
  | 'General'
  | 'Projects'
  | 'Useful Tools'
  | 'Accounts & Credits'
  | 'Privacy & Processing'
  | 'Support';

export interface FaqItem {
  id: string;
  group: FaqGroup;
  question: string;
  answer: string;
  policyNote?: string;
}

export interface DocSection {
  id: string;
  title: string;
  eyebrow: string;
  summary: string;
  paragraphs: string[];
  bullets?: string[];
  codeBlock?: { label: string; content: string };
}

export type ChangelogCategory = 'Release' | 'Improvement' | 'Fix' | 'Design' | 'Infrastructure';

export interface ChangelogRelatedLink {
  label: string;
  to: string;
  type?: string;
}

export interface ChangelogEntry {
  id: string;
  version: string;
  date: string;
  title: string;
  category: ChangelogCategory;
  tag?: string;
  highlight?: boolean;
  summary: string;
  changes: string[];
  added?: string[];
  changed?: string[];
  fixed?: string[];
  relatedLinks?: ChangelogRelatedLink[];
  notes?: string;
}

export interface CapabilityItem {
  id: string;
  title: string;
  icon: string;
  accent: string;
  summary: string;
  details: string[];
}

export interface StackItem {
  name: string;
  group: 'Frontend' | 'Backend & Edge' | 'Data & Auth' | 'Creative & Tools';
  role: string;
  related: string[];
}
