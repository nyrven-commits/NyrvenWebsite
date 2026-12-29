import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { useToast } from '@/app/ToastProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';

type SystemNodeKey = 'input' | 'model' | 'output';
type StageKey = 'understand' | 'design' | 'build' | 'test' | 'refine';

const SYSTEM_NODE_LABELS: Record<SystemNodeKey, string> = {
  input: 'INPUT · Curiosity & Concept',
  model: 'MODEL · Structure & Logic',
  output: 'OUTPUT · Working Software',
};

interface StageConfig {
  key: StageKey;
  index: number;
  number: string;
  label: string;
  icon: string;
  summary: string;
  eyebrow: string;
  title: string;
  desc: string;
  focus: string;
  progressWidth: string;
}

const PHILOSOPHY_STAGES: StageConfig[] = [
  {
    key: 'understand',
    index: 0,
    number: '01',
    label: 'Understand',
    icon: 'search_insights',
    summary: 'Identify the problem, goals, and actual requirements.',
    eyebrow: 'STAGE 01 · UNDERSTAND',
    title: 'Identify the problem, goals, and actual requirements.',
    desc: 'Every project begins by clarifying who the tool is for, what friction exists today, and which constraints actually matter before writing a single line of code.',
    focus: 'Scope & Clarity',
    progressWidth: '12%',
  },
  {
    key: 'design',
    index: 1,
    number: '02',
    label: 'Design',
    icon: 'architecture',
    summary: 'Structure the idea, user flow, and solution.',
    eyebrow: 'STAGE 02 · DESIGN',
    title: 'Structure the idea, user flow, and solution.',
    desc: 'Map out the information hierarchy, component boundaries, and interaction states so the interface feels calm, deliberate, and easy to navigate.',
    focus: 'Structure & Flow',
    progressWidth: '34%',
  },
  {
    key: 'build',
    index: 2,
    number: '03',
    label: 'Build',
    icon: 'build',
    summary: 'Turn the planned solution into something functional.',
    eyebrow: 'STAGE 03 · BUILD',
    title: 'Turn the planned solution into something functional.',
    desc: 'Translate the design into clean, modular software with predictable state handling and responsive behavior across its target platforms.',
    focus: 'Implementation',
    progressWidth: '56%',
  },
  {
    key: 'test',
    index: 3,
    number: '04',
    label: 'Test',
    icon: 'fact_check',
    summary: 'Check behavior, identify issues, and validate results.',
    eyebrow: 'STAGE 04 · TEST',
    title: 'Check behavior, identify issues, and validate results.',
    desc: 'Verify edge cases, contrast, keyboard navigation, and real-world usability to catch friction early before shipping.',
    focus: 'Validation',
    progressWidth: '78%',
  },
  {
    key: 'refine',
    index: 4,
    number: '05',
    label: 'Refine',
    icon: 'tune',
    summary: 'Improve details, usability, reliability, and overall quality.',
    eyebrow: 'STAGE 05 · REFINE',
    title: 'Improve details, usability, reliability, and overall quality.',
    desc: 'Tighten spacing, polish micro-interactions, and remove unnecessary complexity until the whole experience feels cohesive.',
    focus: 'Craft & Polish',
    progressWidth: '100%',
  },
];

export function AboutPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const { pushToast } = useToast();
  const { reduceMotion } = useMotion();

  usePageMotion(pageRef);

  const [activeNode, setActiveNode] = useState<SystemNodeKey | null>('model');
  const [selectedNodePath, setSelectedNodePath] = useState<string>('nyrven://system-model');
  const [activeStageKey, setActiveStageKey] = useState<StageKey>('understand');
  const [panelSwapTick, setPanelSwapTick] = useState<number>(0);
  const [activeWinIdx, setActiveWinIdx] = useState<number>(0);
  const [activeDroidIdx, setActiveDroidIdx] = useState<number>(0);

  const activeStage =
    PHILOSOPHY_STAGES.find((stage) => stage.key === activeStageKey) ?? PHILOSOPHY_STAGES[0];

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    },
    [reduceMotion],
  );

  const handleSelectNode = (node: SystemNodeKey) => {
    setActiveNode(node);
    setSelectedNodePath(`nyrven://system-model/${node}`);
    pushToast({ title: SYSTEM_NODE_LABELS[node], variant: 'info', durationMs: 2200 });
  };

  const handleSelectStage = (stage: StageConfig) => {
    setActiveStageKey(stage.key);
    if (!reduceMotion) {
      setPanelSwapTick((prev) => prev + 1);
    }
  };

  return (
    <PublicShell>
      <ScrollProgressBar />

      <div ref={pageRef}>
        {/* 2. EDITORIAL PAGE INTRODUCTION */}
        <section className="relative overflow-hidden border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background">
          {/* Restrained Spectral Pixel Cluster Backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mx-auto max-w-[1240px] px-xl sm:px-2xl"
          >
            <div className="absolute right-8 top-12 grid grid-cols-6 gap-2 opacity-25">
              <span className="pixel-twinkle h-2.5 w-2.5 rounded-sm bg-spectral-cyan" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="pixel-twinkle pixel-twinkle-delay-1 h-2.5 w-2.5 rounded-sm bg-spectral-purple" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="pixel-twinkle pixel-twinkle-delay-2 h-2.5 w-2.5 rounded-sm bg-spectral-magenta" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="pixel-twinkle pixel-twinkle-delay-3 h-2.5 w-2.5 rounded-sm bg-spectral-blue" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="pixel-twinkle pixel-twinkle-delay-1 h-2.5 w-2.5 rounded-sm bg-spectral-green" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="pixel-twinkle pixel-twinkle-delay-2 h-2.5 w-2.5 rounded-sm bg-spectral-yellow" />
            </div>
          </div>

          <div className="relative mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg pb-5xl pt-3xl sm:px-2xl">
            {/* Breadcrumb + Back Link */}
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
                <span className="text-light-on-surface dark:text-dark-on-surface">About</span>
              </nav>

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

            {/* Title & Supporting Headline */}
            <div className="flex max-w-4xl flex-col gap-md">
              <div className="hero-enter-2 flex flex-col gap-sm">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  Independent Software Studio
                </span>
                <h1 className="font-headline text-display-xl-mobile tracking-tight text-balance text-light-on-background dark:text-dark-primary md:text-display-xl">
                  About NYRVEN
                </h1>
                <p className="font-headline text-headline-lg-mobile text-balance text-light-text-secondary dark:text-dark-text-secondary md:text-headline-lg">
                  Built from curiosity. Shaped by logic.
                </p>
              </div>

              <p className="hero-enter-3 max-w-prose text-pretty font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary">
                NYRVEN is a personal software studio focused on building software, exploring ideas,
                and creating useful digital experiences. It brings together technical problem-solving,
                creative production, and experimentation across different platforms.
              </p>
            </div>

            {/* Quiet Anchor Strip */}
            <div className="hero-enter-4 flex flex-wrap items-center gap-sm pt-sm">
              {[
                { id: 'studio-identity', label: 'Studio Identity' },
                { id: 'areas-of-interest', label: 'Areas of Interest' },
                { id: 'working-philosophy', label: 'Working Philosophy' },
                { id: 'platforms-focus', label: 'Windows & Android' },
                { id: 'explore-nyrven', label: 'Explore NYRVEN' },
              ].map((anchor) => (
                <a
                  key={anchor.id}
                  href={`#${anchor.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(anchor.id);
                  }}
                  className="nyrven-btn rounded border border-light-border bg-light-surface px-md py-xs font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
                >
                  {anchor.label}
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* 3. STUDIO IDENTITY (Editorial Text + Modest Technical Visual) */}
        <section
          id="studio-identity"
          className="scroll-mt-20 border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated"
        >
          <div className="reveal-section mx-auto grid max-w-[1240px] grid-cols-1 items-center gap-2xl px-lg py-5xl sm:px-2xl lg:grid-cols-12 lg:gap-3xl">
            {/* Left 7 Columns: Editorial Narrative */}
            <div className="flex flex-col gap-lg lg:col-span-7">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  Studio Identity
                </span>
                <h2 className="font-headline text-headline-lg-mobile text-balance text-light-on-background dark:text-dark-primary md:text-headline-lg">
                  Turning Ideas Into Working Systems
                </h2>
              </div>

              <p className="max-w-prose text-pretty font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary">
                I enjoy turning ideas into working software, exploring how systems fit together,
                and building tools that make everyday tasks simpler. My interests move between
                software engineering, cross-platform development, automation, and creative
                production.
              </p>

              <div className="reveal-stagger grid grid-cols-1 gap-md pt-sm sm:grid-cols-2">
                <div className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                  <span
                    className="card-icon-anim material-symbols-outlined mt-0.5 shrink-0 text-title-md text-accent-cyan"
                    aria-hidden="true"
                  >
                    psychology
                  </span>
                  <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Problem solving and logical thinking
                  </span>
                </div>
                <div className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                  <span
                    className="card-icon-anim material-symbols-outlined mt-0.5 shrink-0 text-title-md text-accent-cyan"
                    aria-hidden="true"
                  >
                    construction
                  </span>
                  <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Building useful software from an idea
                  </span>
                </div>
                <div className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                  <span
                    className="card-icon-anim material-symbols-outlined mt-0.5 shrink-0 text-title-md text-accent-cyan"
                    aria-hidden="true"
                  >
                    devices
                  </span>
                  <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Exploring Windows, Android, and web experiences
                  </span>
                </div>
                <div className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                  <span
                    className="card-icon-anim material-symbols-outlined mt-0.5 shrink-0 text-title-md text-accent-cyan"
                    aria-hidden="true"
                  >
                    auto_awesome
                  </span>
                  <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Combining engineering with visual and creative work
                  </span>
                </div>
              </div>
            </div>

            {/* Right 5 Columns: Modest Technical Visual (Ideas Becoming Working Systems) */}
            <div className="lg:col-span-5">
              <div className="device-mockup overflow-hidden rounded-lg border border-light-border-strong bg-light-surface dark:border-dark-border-strong dark:bg-dark-surface">
                <div className="flex items-center justify-between border-b border-light-border bg-light-surface-raised px-lg py-sm dark:border-dark-border dark:bg-dark-surface-raised">
                  <div className="flex items-center gap-sm" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-spectral-red" />
                    <span className="h-2.5 w-2.5 rounded-full bg-spectral-yellow" />
                    <span className="h-2.5 w-2.5 rounded-full bg-spectral-green" />
                  </div>
                  <span
                    id="system-model-uri"
                    className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted"
                  >
                    {selectedNodePath}
                  </span>
                </div>

                <div className="flex flex-col gap-lg p-xl">
                  {/* Node 1 */}
                  <button
                    type="button"
                    onClick={() => handleSelectNode('input')}
                    className={`system-node-btn nyrven-interactive-card flex w-full items-center justify-between gap-md rounded border bg-light-background-elevated p-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:bg-dark-background-elevated ${
                      activeNode === 'input'
                        ? 'border-accent-cyan/40'
                        : 'border-light-border hover:border-light-border-strong dark:border-dark-border dark:hover:border-dark-border-strong'
                    }`}
                  >
                    <div className="flex items-center gap-md">
                      <span className="card-icon-anim flex h-8 w-8 items-center justify-center rounded border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
                        <span
                          className="material-symbols-outlined text-title-md text-accent-cyan"
                          aria-hidden="true"
                        >
                          lightbulb
                        </span>
                      </span>
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          Curiosity &amp; Concept
                        </span>
                        <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                          Observation · Practical Need
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                      INPUT
                    </span>
                  </button>

                  {/* Connector */}
                  <div
                    aria-hidden="true"
                    className="relative flex h-5 items-center justify-center"
                  >
                    <div className="h-full w-px bg-light-border-strong dark:bg-dark-border-strong" />
                    <span className="signal-dot absolute h-1.5 w-1.5 rounded-full bg-accent-cyan" />
                  </div>

                  {/* Node 2 */}
                  <button
                    type="button"
                    onClick={() => handleSelectNode('model')}
                    className={`system-node-btn nyrven-interactive-card flex w-full items-center justify-between gap-md rounded border bg-light-background-elevated p-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:bg-dark-background-elevated ${
                      activeNode === 'model'
                        ? 'border-accent-cyan/40'
                        : 'border-light-border hover:border-light-border-strong dark:border-dark-border dark:hover:border-dark-border-strong'
                    }`}
                  >
                    <div className="flex items-center gap-md">
                      <span className="card-icon-anim flex h-8 w-8 items-center justify-center rounded border border-accent-cyan/40 bg-light-surface dark:bg-dark-surface">
                        <span
                          className="material-symbols-outlined text-title-md text-accent-cyan"
                          aria-hidden="true"
                        >
                          account_tree
                        </span>
                      </span>
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          Structure &amp; Logic
                        </span>
                        <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                          Architecture · Flow · Systems
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-label-sm text-accent-cyan">MODEL</span>
                  </button>

                  {/* Connector */}
                  <div
                    aria-hidden="true"
                    className="relative flex h-5 items-center justify-center"
                  >
                    <div className="h-full w-px bg-light-border-strong dark:bg-dark-border-strong" />
                    <span className="signal-dot signal-dot-delayed absolute h-1.5 w-1.5 rounded-full bg-spectral-green" />
                  </div>

                  {/* Node 3 */}
                  <button
                    type="button"
                    onClick={() => handleSelectNode('output')}
                    className={`system-node-btn nyrven-interactive-card flex w-full items-center justify-between gap-md rounded border bg-light-background-elevated p-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:bg-dark-background-elevated ${
                      activeNode === 'output'
                        ? 'border-accent-cyan/40'
                        : 'border-light-border hover:border-light-border-strong dark:border-dark-border dark:hover:border-dark-border-strong'
                    }`}
                  >
                    <div className="flex items-center gap-md">
                      <span className="card-icon-anim flex h-8 w-8 items-center justify-center rounded border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
                        <span
                          className="material-symbols-outlined text-title-md text-spectral-green"
                          aria-hidden="true"
                        >
                          deployed_code
                        </span>
                      </span>
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          Working Software
                        </span>
                        <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                          Apps · Experiments · Utilities
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-label-sm text-spectral-green">OUTPUT</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. AREAS OF INTEREST (Four Balanced Editorial Cards) */}
        <section
          id="areas-of-interest"
          className="scroll-mt-20 border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background"
        >
          <div className="reveal-section mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg py-5xl sm:px-2xl">
            <div className="flex items-end justify-between gap-lg">
              <div className="flex max-w-2xl flex-col gap-xs">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  Focus &amp; Craft
                </span>
                <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                  Areas of Interest
                </h2>
                <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Four interconnected disciplines that shape how NYRVEN approaches software,
                  systems, and visual production.
                </p>
              </div>
            </div>

            <div className="reveal-stagger grid grid-cols-1 items-stretch gap-xl md:grid-cols-2">
              {/* Card 1: Software Engineering */}
              <article className="nyrven-interactive-card flex h-full flex-col justify-between gap-lg rounded-md border border-light-border bg-light-surface p-2xl hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                <div className="flex flex-col gap-md">
                  <div className="flex items-center justify-between gap-md">
                    <span className="flex h-11 w-11 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                      <span
                        className="card-icon-anim material-symbols-outlined text-title-lg text-accent-cyan"
                        aria-hidden="true"
                      >
                        code
                      </span>
                    </span>
                    <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      01 · ENGINEERING
                    </span>
                  </div>
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Software Engineering
                  </h3>
                  <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Designing and building software experiences, from initial concepts to usable
                    applications.
                  </p>
                </div>
                <div className="border-t border-light-border pt-md font-mono text-mono-sm text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                  Architecture · Interfaces · Maintainable Code
                </div>
              </article>

              {/* Card 2: Logic & Workflow Design */}
              <article className="nyrven-interactive-card flex h-full flex-col justify-between gap-lg rounded-md border border-light-border bg-light-surface p-2xl hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                <div className="flex flex-col gap-md">
                  <div className="flex items-center justify-between gap-md">
                    <span className="flex h-11 w-11 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                      <span
                        className="card-icon-anim material-symbols-outlined text-title-lg text-spectral-blue"
                        aria-hidden="true"
                      >
                        schema
                      </span>
                    </span>
                    <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      02 · SYSTEMS
                    </span>
                  </div>
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Logic &amp; Workflow Design
                  </h3>
                  <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Exploring logical structures, processes, systems, and ways to make workflows
                    more effective.
                  </p>
                </div>
                <div className="border-t border-light-border pt-md font-mono text-mono-sm text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                  Automation · State Flow · Decision Structure
                </div>
              </article>

              {/* Card 3: Creative Production */}
              <article className="nyrven-interactive-card flex h-full flex-col justify-between gap-lg rounded-md border border-light-border bg-light-surface p-2xl hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                <div className="flex flex-col gap-md">
                  <div className="flex items-center justify-between gap-md">
                    <span className="flex h-11 w-11 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                      <span
                        className="card-icon-anim material-symbols-outlined text-title-lg text-spectral-magenta"
                        aria-hidden="true"
                      >
                        palette
                      </span>
                    </span>
                    <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      03 · PRODUCTION
                    </span>
                  </div>
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Creative Production
                  </h3>
                  <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Combining technical work with visual creativity, including graphic design, video
                    editing, photo editing, and 3D animation.
                  </p>
                </div>
                <div className="border-t border-light-border pt-md font-mono text-mono-sm text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                  Graphic Design · Video · Photo · 3D Animation
                </div>
              </article>

              {/* Card 4: Cross-Platform Development */}
              <article className="nyrven-interactive-card flex h-full flex-col justify-between gap-lg rounded-md border border-light-border bg-light-surface p-2xl hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                <div className="flex flex-col gap-md">
                  <div className="flex items-center justify-between gap-md">
                    <span className="flex h-11 w-11 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                      <span
                        className="card-icon-anim material-symbols-outlined text-title-lg text-spectral-purple"
                        aria-hidden="true"
                      >
                        devices
                      </span>
                    </span>
                    <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      04 · PLATFORMS
                    </span>
                  </div>
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Cross-Platform Development
                  </h3>
                  <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Exploring software experiences across web, Windows, and Android.
                  </p>
                </div>
                <div className="border-t border-light-border pt-md font-mono text-mono-sm text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                  Web Browsers · Windows Desktop · Android Mobile
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 5. WORKING PHILOSOPHY (Five-Stage Horizontal Workflow) */}
        <section
          id="working-philosophy"
          className="scroll-mt-20 border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated"
        >
          <div className="reveal-section mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg py-5xl sm:px-2xl">
            <div className="flex flex-wrap items-end justify-between gap-lg">
              <div className="flex max-w-2xl flex-col gap-xs">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                  Working Philosophy
                </span>
                <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                  How Ideas Become Reality
                </h2>
                <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Good work starts with understanding the problem. From there, the process moves
                  through structure, implementation, testing, and refinement.
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                Select any stage to inspect
              </span>
            </div>

            {/* Five Connected Stages */}
            <div className="relative">
              {/* Connecting progression line behind stage nodes (desktop) */}
              <div
                aria-hidden="true"
                className="absolute left-12 right-12 top-7 z-0 hidden h-px overflow-hidden bg-light-border-strong dark:bg-dark-border-strong lg:block"
              >
                <div
                  id="philosophy-progress-line"
                  className="h-full bg-accent-cyan transition-all duration-300 ease-out"
                  style={{ width: activeStage.progressWidth }}
                />
              </div>

              <div
                className="reveal-stagger relative z-10 grid grid-cols-1 items-stretch gap-md sm:grid-cols-2 lg:grid-cols-5"
                role="tablist"
                aria-label="Five-stage working philosophy"
              >
                {PHILOSOPHY_STAGES.map((stage) => {
                  const active = stage.key === activeStage.key;
                  return (
                    <button
                      key={stage.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectStage(stage)}
                      className={`philosophy-stage-btn nyrven-interactive-card flex h-full flex-col gap-md rounded-md border bg-light-surface p-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:bg-dark-surface ${
                        active
                          ? 'border-accent-cyan'
                          : 'border-light-border hover:border-light-border-strong dark:border-dark-border dark:hover:border-dark-border-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-sm">
                        <span
                          className={`stage-badge flex h-8 w-8 items-center justify-center rounded-full font-mono text-mono-sm tabular-nums transition-colors duration-200 ${
                            active
                              ? 'bg-accent-cyan text-dark-on-primary'
                              : 'border border-light-border-strong bg-light-surface-raised text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface'
                          }`}
                        >
                          {stage.number}
                        </span>
                        <span
                          className={`card-icon-anim material-symbols-outlined text-title-md ${
                            active
                              ? 'text-accent-cyan'
                              : 'text-light-text-muted dark:text-dark-text-muted'
                          }`}
                          aria-hidden="true"
                        >
                          {stage.icon}
                        </span>
                      </div>
                      <div className="flex flex-col gap-xs">
                        <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {stage.label}
                        </span>
                        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          {stage.summary}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Stage Explanation Panel */}
            <div
              key={`${activeStage.key}-${panelSwapTick}`}
              id="stage-detail-panel"
              role="tabpanel"
              aria-live="polite"
              className={`nyrven-interactive-card flex flex-col items-start justify-between gap-xl rounded-md border border-light-border-strong bg-light-surface p-xl dark:border-dark-border-strong dark:bg-dark-surface md:flex-row md:items-center md:gap-2xl ${
                panelSwapTick > 0 && !reduceMotion ? 'panel-swap-anim' : ''
              }`}
            >
              <div className="flex max-w-prose flex-col gap-xs">
                <span
                  id="stage-detail-eyebrow"
                  className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan"
                >
                  {activeStage.eyebrow}
                </span>
                <h3
                  id="stage-detail-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  {activeStage.title}
                </h3>
                <p
                  id="stage-detail-desc"
                  className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary"
                >
                  {activeStage.desc}
                </p>
              </div>
              <div className="flex w-full shrink-0 flex-col gap-xs rounded border border-light-border bg-light-background-elevated px-lg py-md dark:border-dark-border dark:bg-dark-background-elevated md:w-auto md:min-w-[240px]">
                <span className="font-mono text-mono-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                  Stage Focus
                </span>
                <span
                  id="stage-detail-focus"
                  className="font-mono text-title-md text-light-on-surface dark:text-dark-on-surface"
                >
                  {activeStage.focus}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 6. WINDOWS & ANDROID FOCUS */}
        <section
          id="platforms-focus"
          className="scroll-mt-20 border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background"
        >
          <div className="reveal-section mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg py-5xl sm:px-2xl">
            <div className="flex max-w-2xl flex-col gap-xs">
              <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                Platform Focus
              </span>
              <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                Across Windows &amp; Android
              </h2>
              <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                From desktop workflows to mobile experiences, I enjoy building software that fits
                the devices people use every day.
              </p>
            </div>

            <div className="reveal-stagger grid grid-cols-1 items-center gap-xl lg:grid-cols-12">
              {/* Left 6 Columns: Windows Desktop Mockup */}
              <div className="flex flex-col gap-md lg:col-span-6">
                <div className="flex items-center justify-between">
                  <span className="rounded-sm border border-light-border bg-light-surface px-md py-xs font-mono text-mono-sm text-light-on-surface transition-colors hover:border-accent-cyan/60 dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface">
                    WINDOWS
                  </span>
                  <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                    Desktop Workflows
                  </span>
                </div>

                <div className="device-mockup overflow-hidden rounded-lg border border-light-border-strong bg-light-surface dark:border-dark-border-strong dark:bg-dark-surface">
                  {/* Window Titlebar */}
                  <div className="flex items-center justify-between border-b border-light-border bg-light-surface-raised px-lg py-sm dark:border-dark-border dark:bg-dark-surface-raised">
                    <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      studio-utility.exe
                    </span>
                    <div
                      className="flex items-center gap-sm text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-body-md">minimize</span>
                      <span className="material-symbols-outlined text-body-md">crop_square</span>
                      <span className="material-symbols-outlined text-body-md">close</span>
                    </div>
                  </div>
                  {/* Generic Desktop Interface Placeholder */}
                  <div className="grid min-h-[240px] grid-cols-12 gap-md p-xl">
                    <div className="col-span-4 flex flex-col gap-sm rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <span className="h-2.5 w-16 rounded-sm bg-light-border-strong dark:bg-dark-border-strong" />
                      {[0, 1, 2].map((idx) => (
                        <button
                          key={idx}
                          type="button"
                          aria-label={`Windows module ${idx + 1}`}
                          onClick={() => setActiveWinIdx(idx)}
                          className={`win-mock-item h-7 w-full rounded border bg-light-surface transition-colors dark:bg-dark-surface ${
                            activeWinIdx === idx
                              ? 'border-accent-cyan/60'
                              : 'border-light-border hover:border-light-border-strong dark:border-dark-border dark:hover:border-dark-border-strong'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="col-span-8 flex flex-col justify-between gap-md rounded border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                      <div className="flex flex-col gap-sm">
                        <span className="h-3 w-32 rounded-sm bg-light-border-strong dark:bg-dark-border-strong" />
                        <span className="h-2.5 w-full rounded-sm bg-light-border dark:bg-dark-border" />
                        <span className="h-2.5 w-4/5 rounded-sm bg-light-border dark:bg-dark-border" />
                      </div>
                      <div className="grid grid-cols-2 gap-sm">
                        <div className="h-14 rounded border border-light-border bg-light-surface transition-colors dark:border-dark-border dark:bg-dark-surface" />
                        <div className="h-14 rounded border border-light-border bg-light-surface transition-colors dark:border-dark-border dark:bg-dark-surface" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Center 2 Columns: Subtle Connecting Visual System */}
              <div
                className="flex flex-col items-center justify-center gap-sm lg:col-span-2"
                aria-hidden="true"
              >
                <div className="flex w-full items-center gap-xs">
                  <span className="h-px flex-1 bg-light-border-strong dark:bg-dark-border-strong" />
                  <span className="pixel-twinkle h-2.5 w-2.5 rounded-full border border-accent-cyan bg-light-background dark:bg-dark-background" />
                  <span className="h-px flex-1 bg-light-border-strong dark:bg-dark-border-strong" />
                </div>
                <span className="text-center font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Shared Craft
                </span>
              </div>

              {/* Right 4 Columns: Android Phone Mockup */}
              <div className="flex flex-col items-center gap-md lg:col-span-4">
                <div className="flex w-full max-w-[260px] items-center justify-between">
                  <span className="rounded-sm border border-light-border bg-light-surface px-md py-xs font-mono text-mono-sm text-light-on-surface transition-colors hover:border-accent-cyan/60 dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface">
                    ANDROID
                  </span>
                  <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                    Mobile Utilities
                  </span>
                </div>

                <div className="device-mockup flex w-full max-w-[260px] flex-col gap-md rounded-xl border border-light-border-strong bg-light-surface p-md dark:border-dark-border-strong dark:bg-dark-surface">
                  {/* Phone Status Strip */}
                  <div className="flex items-center justify-between px-xs">
                    <span className="font-mono text-label-sm tabular-nums text-light-text-muted dark:text-dark-text-muted">
                      14:00
                    </span>
                    <span
                      className="h-1.5 w-12 rounded-full bg-light-border-strong dark:bg-dark-border-strong"
                      aria-hidden="true"
                    />
                    <span
                      className="material-symbols-outlined text-body-sm text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      battery_full
                    </span>
                  </div>

                  {/* Generic Mobile Interface Placeholder */}
                  <div className="flex min-h-[210px] flex-col justify-between gap-md rounded-md border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                    <div className="flex flex-col gap-sm">
                      <span className="h-3 w-24 rounded-sm bg-light-border-strong dark:bg-dark-border-strong" />
                      <span className="h-2.5 w-full rounded-sm bg-light-border dark:bg-dark-border" />
                    </div>
                    <div className="flex flex-col gap-sm">
                      {[0, 1, 2].map((idx) => (
                        <button
                          key={idx}
                          type="button"
                          aria-label={`Android card ${idx + 1}`}
                          onClick={() => setActiveDroidIdx(idx)}
                          className={`droid-mock-item h-10 w-full rounded border bg-light-surface transition-colors dark:bg-dark-surface ${
                            activeDroidIdx === idx
                              ? 'border-accent-cyan/60'
                              : 'border-light-border hover:border-light-border-strong dark:border-dark-border dark:hover:border-dark-border-strong'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. EXPLORE NYRVEN (Closing Navigation Section) */}
        <section
          id="explore-nyrven"
          className="scroll-mt-20 bg-light-background-elevated dark:bg-dark-background-elevated"
        >
          <div className="reveal-section mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg py-5xl sm:px-2xl">
            <div className="flex max-w-2xl flex-col gap-xs">
              <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">
                Continue Exploring
              </span>
              <h2 className="font-headline text-headline-lg-mobile text-light-on-background dark:text-dark-primary md:text-headline-lg">
                Explore NYRVEN
              </h2>
              <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Browse the projects, experiment with browser utilities, or reach out directly.
              </p>
            </div>

            <div className="reveal-stagger grid grid-cols-1 items-stretch gap-xl md:grid-cols-3">
              {/* Projects */}
              <div className="nyrven-interactive-card flex h-full flex-col justify-between gap-xl rounded-md border border-light-border bg-light-surface p-2xl hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                <div className="flex flex-col gap-md">
                  <span className="flex h-10 w-10 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                    <span
                      className="card-icon-anim material-symbols-outlined text-title-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      layers
                    </span>
                  </span>
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Projects
                  </h3>
                  <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Explore software projects and their individual details.
                  </p>
                </div>
                <Link
                  to="/projects/nyrven-studio-core"
                  className="nyrven-btn inline-flex items-center justify-between gap-sm rounded border border-light-border bg-light-surface-raised px-lg py-md font-label text-label-lg text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                >
                  <span>Explore Projects</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </div>

              {/* Useful Tools */}
              <div className="nyrven-interactive-card flex h-full flex-col justify-between gap-xl rounded-md border border-light-border bg-light-surface p-2xl hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                <div className="flex flex-col gap-md">
                  <span className="flex h-10 w-10 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                    <span
                      className="card-icon-anim material-symbols-outlined text-title-md text-accent-cyan"
                      aria-hidden="true"
                    >
                      handyman
                    </span>
                  </span>
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Useful Tools
                  </h3>
                  <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Discover utilities for everyday digital work.
                  </p>
                </div>
                <Link
                  to="/#tools"
                  className="nyrven-btn inline-flex items-center justify-between gap-sm rounded border border-light-border bg-light-surface-raised px-lg py-md font-label text-label-lg text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                >
                  <span>Explore Tools</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </div>

              {/* Contact */}
              <div className="nyrven-interactive-card flex h-full flex-col justify-between gap-xl rounded-md border border-light-border bg-light-surface p-2xl hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong">
                <div className="flex flex-col gap-md">
                  <span className="flex h-10 w-10 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised">
                    <span
                      className="card-icon-anim material-symbols-outlined text-title-md text-spectral-green"
                      aria-hidden="true"
                    >
                      mail
                    </span>
                  </span>
                  <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Contact
                  </h3>
                  <p className="text-pretty font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Reach the developer directly through configured studio contact links.
                  </p>
                </div>
                <a
                  href="mailto:nyrven.project@gmail.com"
                  id="about-contact-btn"
                  className="nyrven-primary-btn inline-flex items-center justify-between gap-sm rounded bg-light-primary px-lg py-md font-label text-label-lg text-light-on-primary hover:bg-dark-surface-raised hover:text-dark-on-surface dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  <span>Get in Touch</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    north_east
                  </span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
