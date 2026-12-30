import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { useToast } from '@/app/ToastProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';

const TERMS_TOC_ITEMS = [
  { id: 'section-1', label: '1. Introduction' },
  { id: 'section-2', label: '2. Definitions' },
  { id: 'section-3', label: '3. Eligibility and Accounts' },
  { id: 'section-4', label: '4. Use of Projects and Mini Projects' },
  { id: 'section-5', label: '5. Useful Tools and Processing' },
  { id: 'section-6', label: '6. Credits and Payments' },
  { id: 'section-7', label: '7. Acceptable Use' },
  { id: 'section-8', label: '8. Intellectual Property' },
  { id: 'section-9', label: '9. Privacy and File Processing' },
  { id: 'section-10', label: '10. Third-Party Services & Links' },
  { id: 'section-11', label: '11. Availability & Changes' },
  { id: 'section-12', label: '12. Disclaimers and Limitations' },
  { id: 'section-13', label: '13. Suspension and Termination' },
  { id: 'section-14', label: '14. Changes to These Terms' },
  { id: 'section-15', label: '15. Contact' },
];

const DEFINITIONS_LIST = [
  {
    term: 'NYRVEN',
    desc: 'The personal software studio, digital workspace, and platform developed by M S RADITYA presenting projects, experiments, and utilities.',
  },
  {
    term: 'Website',
    desc: 'The web pages, detail views, tool workspaces, and supporting interfaces operated under NYRVEN.',
  },
  {
    term: 'Visitor',
    desc: 'Any person who browses or accesses NYRVEN without signing in to a registered account.',
  },
  {
    term: 'User',
    desc: 'Any Visitor or registered Account holder accessing NYRVEN Services.',
  },
  {
    term: 'Account',
    desc: 'A registered profile on NYRVEN that manages identity, credit balances, and eligible tool access.',
  },
  {
    term: 'Project',
    desc: 'A primary software release or application showcased on NYRVEN with its own dedicated detail page.',
  },
  {
    term: 'Mini Project',
    desc: 'A focused experiment, prototype, or lightweight creation documented on NYRVEN.',
  },
  {
    term: 'Useful Tools',
    desc: 'Browser-based utility workspaces and functional tools made available through NYRVEN.',
  },
  {
    term: 'Credits',
    desc: 'Usage units allocated to guest or registered balances for eligible operations across NYRVEN.',
  },
  {
    term: 'Daily Credits',
    desc: 'Tier-based recurring credit allowances for registered Accounts that refill up to their configured daily cap rather than accumulating indefinitely.',
  },
  {
    term: 'Purchased Credits',
    desc: 'Additional credits acquired through supported payment transactions, maintained as a separate balance from Daily Credits.',
  },
  {
    term: 'Services',
    desc: 'Collectively, the Website, documentation, Useful Tools, credit system, and related features provided by NYRVEN.',
  },
];

async function copyTextSafe(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    }
  } catch {
    // Clipboard access may be blocked in restricted contexts
  }
}

export function TermsPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const { reduceMotion } = useMotion();
  const { pushToast } = useToast();

  usePageMotion(pageRef);

  const [activeTocId, setActiveTocId] = useState<string>('section-1');
  const [tocCollapsed, setTocCollapsed] = useState<boolean>(false);

  const scrollToTarget = useCallback(
    (id: string) => {
      const target = document.getElementById(id);
      if (target) {
        setActiveTocId(id);
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    },
    [reduceMotion],
  );

  // Scroll-spy across all 15 sections
  useEffect(() => {
    let ticking = false;
    const updateActive = () => {
      let currentId = TERMS_TOC_ITEMS[0].id;
      for (const item of TERMS_TOC_ITEMS) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 140) {
          currentId = item.id;
        }
      }
      setActiveTocId(currentId);
      ticking = false;
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateActive);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleCopyPageUrl = async () => {
    await copyTextSafe(window.location.href);
    pushToast({ title: 'Terms of Service page URL copied', variant: 'info', durationMs: 2400 });
  };

  const handleCopySection = async (sectionId: string) => {
    const base = window.location.href.split('#')[0];
    await copyTextSafe(`${base}#${sectionId}`);
    pushToast({ title: `Section link copied (#${sectionId})`, variant: 'info', durationMs: 2200 });
  };

  const CopyBtn = ({ id, label }: { id: string; label: string }) => (
    <button
      type="button"
      onClick={() => handleCopySection(id)}
      title="Copy section link"
      aria-label={`Copy link to ${label}`}
      className="nyrven-btn inline-flex h-8 items-center gap-xs rounded border border-light-border bg-light-surface px-sm font-mono text-label-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted"
    >
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">link</span>
      <span>Copy</span>
    </button>
  );

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div ref={pageRef} id="top">
        {/* 2. DOCUMENT HEADER */}
        <section className="relative overflow-hidden border-b border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 mx-auto max-w-[1240px] px-lg sm:px-2xl">
            <div className="absolute right-8 top-12 grid grid-cols-6 gap-2 opacity-25">
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-cyan pixel-twinkle" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-purple pixel-twinkle pixel-twinkle-delay-1" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-magenta pixel-twinkle pixel-twinkle-delay-2" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-blue pixel-twinkle pixel-twinkle-delay-3" />
              <span className="h-2.5 w-2.5 rounded-sm bg-dark-border" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-green pixel-twinkle pixel-twinkle-delay-1" />
              <span className="h-2.5 w-2.5 rounded-sm bg-transparent" />
              <span className="h-2.5 w-2.5 rounded-sm bg-spectral-yellow pixel-twinkle pixel-twinkle-delay-2" />
            </div>
          </div>

          <div className="relative mx-auto flex max-w-[1240px] flex-col gap-2xl px-lg pb-4xl pt-3xl sm:px-2xl">
            <div className="hero-enter-1 flex flex-wrap items-center justify-between gap-lg">
              <nav aria-label="Breadcrumb" className="flex items-center gap-sm font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                <Link to="/" className="transition-colors hover:text-light-on-surface dark:hover:text-dark-on-surface">Home</Link>
                <span aria-hidden="true">/</span>
                <span className="text-light-on-surface dark:text-dark-on-surface">Terms of Service</span>
              </nav>

              <div className="flex items-center gap-sm">
                <button type="button" onClick={handleCopyPageUrl} className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border bg-light-surface px-md py-xs font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary">
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">link</span>
                  <span>Copy Page URL</span>
                </button>
                <Link to="/" className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border bg-light-surface px-md py-xs font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary">
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_back</span>
                  <span>Back to Home</span>
                </Link>
              </div>
            </div>

            <div className="flex max-w-4xl flex-col gap-md">
              <div className="hero-enter-2 flex flex-col gap-sm">
                <div className="flex flex-wrap items-center gap-sm">
                  <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">Legal &amp; Governance</span>
                  <span className="rounded-sm border border-light-border bg-light-surface px-sm py-0.5 font-mono text-label-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary">v1.0.0 · Owner-Confirmed Metadata</span>
                </div>
                <h1 className="font-headline text-display-xl-mobile tracking-tight text-balance text-light-on-background dark:text-dark-primary md:text-display-xl">
                  Terms of Service
                </h1>
              </div>
              <p className="hero-enter-3 max-w-prose font-body text-body-lg text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                The terms and conditions governing access to and use of NYRVEN.
              </p>
            </div>

            <div className="hero-enter-3 grid grid-cols-2 gap-lg border-t border-light-border pt-lg dark:border-dark-border sm:grid-cols-3 lg:grid-cols-5">
              <div className="flex flex-col gap-xs lg:border-r lg:border-light-border lg:pr-lg lg:dark:border-dark-border">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Developer</span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">M S RADITYA</span>
              </div>
              <div className="flex flex-col gap-xs lg:border-r lg:border-light-border lg:pr-lg lg:dark:border-dark-border">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Studio</span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">NYRVEN</span>
              </div>
              <div className="flex flex-col gap-xs lg:border-r lg:border-light-border lg:pr-lg lg:dark:border-dark-border">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Effective Date</span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">December 27, 2026</span>
              </div>
              <div className="flex flex-col gap-xs lg:border-r lg:border-light-border lg:pr-lg lg:dark:border-dark-border">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Last Updated</span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">December 27, 2026</span>
              </div>
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Version</span>
                <span className="font-mono text-mono-sm text-accent-cyan">1.0.0</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3. DOCUMENT BODY: STAGE A (SECTIONS 1–2) & STAGE B (SECTIONS 3–15 FULL-WIDTH) */}
        <section className="border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated">
          {/* STAGE A */}
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-3xl px-lg pb-3xl pt-5xl sm:px-2xl lg:grid-cols-12">
            {/* Stage A Main Column (8 cols) */}
            <article className="hero-enter-4 flex flex-col gap-3xl lg:col-span-8">
              {/* 1. Introduction */}
              <section id="section-1" className="tos-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
                <div className="flex items-center justify-between gap-md">
                  <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">1. Introduction</h2>
                  <CopyBtn id="section-1" label="Section 1. Introduction" />
                </div>
                <div className="flex flex-col gap-md">
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    These Terms of Service govern your access to and use of <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">NYRVEN</strong>, an independent software studio and digital workspace developed by <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">M S RADITYA</strong>, including its website, software showcase pages, mini projects, browser-based Useful Tools, and related services.
                  </p>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    By accessing or using NYRVEN on or after the effective date of <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">December 27, 2026</strong>, you agree to be bound by the remaining provisions set forth in these Terms of Service. If you have questions regarding these terms, you may reach the developer at{' '}
                    <a href="mailto:nyrven.project@gmail.com" className="font-mono text-mono-sm text-accent-cyan hover:underline">
                      nyrven.project@gmail.com
                    </a>.
                  </p>
                  <div className="grid grid-cols-1 gap-sm rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <div className="flex items-center justify-between gap-md">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Studio</span>
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">NYRVEN</span>
                    </div>
                    <div className="flex items-center justify-between gap-md border-t border-light-border pt-xs dark:border-dark-border">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Developer</span>
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">M S RADITYA</span>
                    </div>
                    <div className="flex items-center justify-between gap-md border-t border-light-border pt-xs dark:border-dark-border">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Contact Email</span>
                      <a href="mailto:nyrven.project@gmail.com" className="font-mono text-mono-sm text-accent-cyan hover:underline">nyrven.project@gmail.com</a>
                    </div>
                    <div className="flex items-center justify-between gap-md border-t border-light-border pt-xs dark:border-dark-border">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Effective Date</span>
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">December 27, 2026</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. Definitions */}
              <section id="section-2" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md">
                <div className="flex items-center justify-between gap-md">
                  <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">2. Definitions</h2>
                  <CopyBtn id="section-2" label="Section 2. Definitions" />
                </div>
                <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                  For clarity throughout these Terms of Service, the following terms carry the meanings described below:
                </p>
                <dl className="divide-y divide-light-border rounded-md border border-light-border bg-light-surface dark:divide-dark-border dark:border-dark-border dark:bg-dark-surface">
                  {DEFINITIONS_LIST.map((def) => (
                    <div key={def.term} className="grid grid-cols-1 gap-md p-lg sm:grid-cols-12">
                      <dt className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface sm:col-span-4">{def.term}</dt>
                      <dd className="font-body text-body-sm text-pretty text-light-text-secondary dark:text-dark-text-secondary sm:col-span-8">{def.desc}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </article>

            {/* Stage A Sidebar */}
            <aside className="hero-enter-4 flex flex-col gap-xl lg:sticky lg:top-24 lg:col-span-4">
              <div className="flex flex-col gap-md rounded-lg border border-light-border-strong bg-light-surface p-xl dark:border-dark-border-strong dark:bg-dark-surface">
                <div className="flex items-center justify-between gap-sm border-b border-light-border pb-sm dark:border-dark-border">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">Contents</span>
                    <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">On This Page</h2>
                  </div>
                  <button
                    type="button"
                    aria-expanded={!tocCollapsed}
                    aria-controls="terms-toc-list-wrap"
                    onClick={() => setTocCollapsed((prev) => !prev)}
                    className="nyrven-btn inline-flex h-8 items-center gap-xs rounded border border-light-border bg-light-surface-raised px-sm font-mono text-label-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-secondary"
                  >
                    <span>{tocCollapsed ? 'Expand' : 'Collapse'}</span>
                    <span
                      className="material-symbols-outlined text-body-md transition-transform duration-200"
                      style={{ transform: tocCollapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}
                      aria-hidden="true"
                    >
                      expand_less
                    </span>
                  </button>
                </div>

                <div id="terms-toc-list-wrap" className="toc-list-wrap" data-collapsed={tocCollapsed ? 'true' : 'false'}>
                  <nav aria-label="Contents" className="toc-list-inner flex flex-col gap-xs">
                    {TERMS_TOC_ITEMS.map((item) => {
                      const active = activeTocId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => scrollToTarget(item.id)}
                          className={`toc-link rounded border px-sm py-1.5 text-left font-body text-body-sm ${
                            active
                              ? 'border-accent-cyan/40 bg-light-surface-raised text-accent-cyan dark:bg-dark-surface-raised'
                              : 'border-transparent text-light-text-secondary hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:text-dark-on-surface'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </nav>
                </div>
              </div>

              <div className="flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Related Documents</span>
                <div className="flex flex-col gap-xs">
                  <Link to="/terms" aria-current="page" className="nyrven-btn flex items-center justify-between rounded border border-accent-cyan/40 bg-light-surface-raised px-md py-sm text-body-sm text-accent-cyan dark:bg-dark-surface-raised">
                    <span>Terms of Service</span>
                    <span className="font-mono text-label-sm text-accent-cyan">Current</span>
                  </Link>
                  <Link to="/license" className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface-raised px-md py-sm text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                    <span>License</span>
                    <span className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">arrow_forward</span>
                  </Link>
                  <Link to="/privacy" className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface-raised px-md py-sm text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                    <span>Privacy Policy</span>
                    <span className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">arrow_forward</span>
                  </Link>
                  <Link to="/changelog" className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface-raised px-md py-sm text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                    <span>Changelog</span>
                    <span className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">arrow_forward</span>
                  </Link>
                  <Link to="/docs" className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface-raised px-md py-sm text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                    <span>Documents</span>
                    <span className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">arrow_forward</span>
                  </Link>
                </div>
              </div>
            </aside>
          </div>

          {/* STAGE B */}
          <div className="mx-auto flex max-w-[1240px] flex-col gap-3xl px-lg pb-5xl sm:px-2xl">
            <div className="flex flex-wrap items-center justify-between gap-md border-t border-light-border-strong pt-2xl dark:border-dark-border-strong">
              <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">Full-Width Legal Provisions · Sections 3–15</span>
              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">NYRVEN Terms of Service v1.0.0</span>
            </div>

            {/* 3. Eligibility and Accounts */}
            <section id="section-3" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-lg border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">3. Eligibility and Accounts</h2>
                <CopyBtn id="section-3" label="Section 3. Eligibility and Accounts" />
              </div>
              <div className="grid grid-cols-1 gap-x-3xl gap-y-xl md:grid-cols-2">
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">3.1 Accessing NYRVEN as a Guest</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    Visitors may browse NYRVEN pages, project documentation, and eligible public Useful Tools as a guest without registering an account.
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">3.2 Creating and Managing an Account</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder: Describe account registration steps, supported sign-in methods, and profile management controls confirmed by the developer.]
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">3.3 Account Information Responsibilities</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    Users are responsible for providing accurate contact details where requested and keeping their account information up to date.
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">3.4 Account Security</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    Users are responsible for maintaining the confidentiality of their sign-in credentials and for activity occurring under their Account. [Editable Placeholder: Add studio-specific security notices.]
                  </p>
                </div>
                <div className="flex flex-col gap-xs border-t border-light-border pt-md dark:border-dark-border md:col-span-2">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">3.5 Account Restrictions or Termination</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder: Outline conditions under which an account may be restricted, suspended, or terminated upon review by the developer.]
                  </p>
                </div>
              </div>
            </section>

            {/* 4. Use of Projects and Mini Projects */}
            <section id="section-4" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">4. Use of Projects and Mini Projects</h2>
                <CopyBtn id="section-4" label="Section 4. Use of Projects and Mini Projects" />
              </div>
              <div className="flex flex-col gap-md">
                <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                  NYRVEN presents both primary <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">Project pages</strong> (full software releases and applications) and <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">Mini Project pages</strong> (focused experiments and lightweight prototypes). Each entry includes an internal NYRVEN detail page describing its scope, technical notes, and configured destination.
                </p>
                <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                  External project destinations may be hosted on separate domains or repositories and may carry their own usage terms.
                </p>
                <div className="grid grid-cols-1 gap-lg pt-xs md:grid-cols-2">
                  <div className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <span className="shrink-0 rounded-sm border border-spectral-green/30 bg-spectral-green/10 px-sm py-0.5 font-mono text-label-sm text-spectral-green">ACTIVE</span>
                    <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">Indicates the project is currently maintained or monitored by the developer.</span>
                  </div>
                  <div className="nyrven-interactive-card flex items-start gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <span className="shrink-0 rounded-sm border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-label-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">ENDED</span>
                    <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">Indicates active maintenance or monitoring has stopped. It does not automatically mean that the project is offline or unavailable.</span>
                  </div>
                </div>
                <p className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                  [Editable Placeholder: Project-specific terms and release conditions are configured per project detail page.]
                </p>
              </div>
            </section>

            {/* 5. Useful Tools and Processing */}
            <section id="section-5" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-lg border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">5. Useful Tools and Processing</h2>
                <CopyBtn id="section-5" label="Section 5. Useful Tools and Processing" />
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                NYRVEN provides browser-based utilities and other supported tools. Individual tools operate according to their own workspace specifications and do not share identical input formats, output formats, or processing methods.
              </p>
              <ul className="grid grid-cols-1 gap-x-3xl gap-y-md md:grid-cols-2">
                <li className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">Tool Availability:</strong> [Editable Placeholder — availability of individual tools may change or require maintenance.]
                </li>
                <li className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">Supported Inputs &amp; Output Formats:</strong> [Editable Placeholder — each tool workspace specifies its accepted input types and generated outputs.]
                </li>
                <li className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">Usage Limitations:</strong> [Editable Placeholder — file size, rate, or session limits are defined per tool.]
                </li>
                <li className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">Processing Failures:</strong> [Editable Placeholder — malformed inputs or browser constraints may cause operations to fail.]
                </li>
                <li className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">Tool-Specific Requirements:</strong> [Editable Placeholder — certain utilities may require specific browser capabilities or credit balances.]
                </li>
                <li className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                  <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">Coming Soon Tools:</strong> [Editable Placeholder — tools labeled Coming Soon are previews and are not yet active.]
                </li>
              </ul>
            </section>

            {/* 6. Credits and Payments */}
            <section id="section-6" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-lg border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">6. Credits and Payments</h2>
                <CopyBtn id="section-6" label="Section 6. Credits and Payments" />
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                Certain NYRVEN tools or operations use Credits. Daily Credits and Purchased Credits are maintained as separate balances under the rules below.
              </p>

              <div className="grid grid-cols-1 gap-lg md:grid-cols-3">
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">6.1 Guest Starter Credits</span>
                  <p className="font-body text-body-sm text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    Guest visitors receive a one-time 500-credit starter allowance for eligible operations without registering an account.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">6.2 Registered Daily Credits</span>
                  <p className="font-body text-body-sm text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    Registered Accounts receive tier-based daily credit allowances using refill-to-cap behavior rather than accumulating indefinitely.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-spectral-purple">6.3 Purchased Credits</span>
                  <p className="font-body text-body-sm text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    Purchased Credits are separate from Daily Credits and remain permanently available, subject to legitimate transaction adjustments.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-x-3xl gap-y-lg pt-xs md:grid-cols-2">
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">6.4 Tool Usage Costs</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    Applicable tool credit costs are displayed visibly before an operation begins so Users can review the requirement prior to execution.
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">6.5 Credit Purchase Transactions</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder: Credit purchase packages and supported payment methods are presented at checkout through configured payment providers.]
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">6.6 Payment Confirmation &amp; Transaction Records</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder: Payment confirmation and transaction records are generated upon completed payment processing and maintained per studio records.]
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">6.7 Refunds and Adjustments</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder: Policies governing failed operations, legitimate transaction adjustments, and refund requests remain subject to owner review.]
                  </p>
                </div>
              </div>
            </section>

            {/* 7. Acceptable Use */}
            <section id="section-7" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">7. Acceptable Use</h2>
                <CopyBtn id="section-7" label="Section 7. Acceptable Use" />
              </div>
              <div className="flex flex-col gap-md">
                <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                  Visitors and Users are expected to use NYRVEN responsibly and in a manner that respects the platform, its infrastructure, and other people. You agree not to misuse tools, attempt unauthorized access, disrupt service availability, or automate abusive requests.
                </p>
                <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                  [Editable Placeholder: Detailed enforcement provisions and escalation thresholds remain subject to final owner review.]
                </p>
              </div>
            </section>

            {/* 8. Intellectual Property */}
            <section id="section-8" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-lg border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">8. Intellectual Property</h2>
                <CopyBtn id="section-8" label="Section 8. Intellectual Property" />
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                Not all projects, tools, and assets on NYRVEN share the same licensing terms. Different releases may carry distinct open-source or proprietary licenses. Refer to the{' '}
                <Link to="/license" className="text-accent-cyan hover:underline">License page</Link>{' '}
                for specific licensing details where applicable.
              </p>
              <div className="grid grid-cols-1 gap-x-3xl gap-y-lg md:grid-cols-2">
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">8.1 NYRVEN Branding &amp; Identity</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder — NYRVEN logos, wordmarks, and studio identity assets.]
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">8.2 Website Design &amp; Original Content</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder — interface layout, copy, and original editorial material.]
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">8.3 Project-Specific Assets</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder — governed by each individual project&apos;s stated license.]
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">8.4 Third-Party Software &amp; Services</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder — subject to their respective owners and third-party licenses.]
                  </p>
                </div>
                <div className="flex flex-col gap-xs border-t border-light-border pt-md dark:border-dark-border md:col-span-2">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">8.5 User-Submitted Content</h3>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    [Editable Placeholder — where applicable, such as bug reports, feedback, or tool inputs submitted by Users.]
                  </p>
                </div>
              </div>
            </section>

            {/* 9. Privacy and File Processing */}
            <section id="section-9" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">9. Privacy and File Processing</h2>
                <CopyBtn id="section-9" label="Section 9. Privacy and File Processing" />
              </div>
              <div className="flex flex-col gap-md">
                <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                  Privacy practices and file-processing details are governed by the applicable{' '}
                  <Link to="/privacy" className="text-accent-cyan hover:underline">Privacy Policy</Link>{' '}
                  and tool-specific notices inside each workspace. Processing methods depend on the specific tool being used.
                </p>
                <p className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                  [Editable Placeholder: Specific retention, deletion, and processing disclosures are confirmed per tool notice and the Privacy Policy.]
                </p>
              </div>
            </section>

            {/* 10. Third-Party Services and External Links */}
            <section id="section-10" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">10. Third-Party Services and External Links</h2>
                <CopyBtn id="section-10" label="Section 10. Third-Party Services and External Links" />
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                NYRVEN may link to or integrate with third-party platforms, independent project domains, payment providers, and external services. NYRVEN does not control and is not responsible for services operated by third parties. [Editable Placeholder: Add third-party link notices as needed.]
              </p>
            </section>

            {/* 11. Availability and Changes to Services */}
            <section id="section-11" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">11. Availability and Changes to Services</h2>
                <CopyBtn id="section-11" label="Section 11. Availability and Changes to Services" />
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                NYRVEN Services may undergo scheduled or unscheduled maintenance, temporary unavailability, tool availability changes, project status updates (such as transitioning from ACTIVE to ENDED), or feature updates over time without guaranteed uptime commitments.
              </p>
            </section>

            {/* 12. Disclaimers and Limitations */}
            <section id="section-12" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">12. Disclaimers and Limitations</h2>
                <CopyBtn id="section-12" label="Section 12. Disclaimers and Limitations" />
              </div>
              <div className="flex flex-col gap-xs rounded-md border border-warning/30 bg-light-surface p-lg dark:bg-dark-surface">
                <span className="font-mono text-label-sm uppercase tracking-wider text-warning">Owner Review Required</span>
                <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                  [Editable Legal Placeholder: Insert appropriate disclaimers and limitation-of-liability provisions reviewed for the applicable jurisdiction prior to publication.]
                </p>
              </div>
            </section>

            {/* 13. Suspension and Termination */}
            <section id="section-13" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">13. Suspension and Termination</h2>
                <CopyBtn id="section-13" label="Section 13. Suspension and Termination" />
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                [Editable Placeholder: Describe provisions governing account suspension, account termination, access restrictions, and relevant consequences. Implementation-specific enforcement and appeal provisions remain editable until confirmed by the developer.]
              </p>
            </section>

            {/* 14. Changes to These Terms */}
            <section id="section-14" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">14. Changes to These Terms</h2>
                <CopyBtn id="section-14" label="Section 14. Changes to These Terms" />
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                These Terms of Service may be updated from time to time. Revised versions will be published on this page with an updated Version number and Last Updated date. [Editable Placeholder: Specify how material changes will be communicated to Users.]
              </p>
            </section>

            {/* 15. Contact */}
            <section id="section-15" className="tos-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">15. Contact</h2>
                <CopyBtn id="section-15" label="Section 15. Contact" />
              </div>
              <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                Questions regarding these Terms of Service can be directed to the developer using the confirmed contact details below:
              </p>
              <div className="grid grid-cols-1 gap-lg rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface md:grid-cols-3">
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Developer</span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">M S RADITYA</span>
                </div>
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Studio</span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">NYRVEN</span>
                </div>
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Email</span>
                  <a href="mailto:nyrven.project@gmail.com" className="font-mono text-mono-sm text-accent-cyan hover:underline">nyrven.project@gmail.com</a>
                </div>
              </div>
            </section>

            {/* Closing Document Notice */}
            <div className="flex flex-wrap items-center justify-between gap-xl rounded-lg border border-light-border-strong bg-light-surface p-2xl dark:border-dark-border-strong dark:bg-dark-surface">
              <div className="flex flex-col gap-xs">
                <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Please review these terms carefully before using NYRVEN.
                </p>
                <div className="flex flex-wrap items-center gap-lg">
                  <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Effective Date: December 27, 2026</span>
                  <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Last Updated: December 27, 2026</span>
                  <span className="font-mono text-label-sm text-accent-cyan">Version: 1.0.0</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })}
                className="nyrven-btn inline-flex h-10 shrink-0 items-center gap-xs rounded border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_upward</span>
                <span>Back to top</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
