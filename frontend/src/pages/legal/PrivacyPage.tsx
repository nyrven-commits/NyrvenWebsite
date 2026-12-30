import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { useToast } from '@/app/ToastProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';

const PRIVACY_TOC_ITEMS = [
  { id: 'section-1', label: '1. Introduction' },
  { id: 'section-2', label: '2. Information We Collect' },
  { id: 'section-3', label: '3. How We Use Information' },
  { id: 'section-4', label: '4. Cookies and Session Technologies' },
  { id: 'section-5', label: '5. Guest Sessions and Abuse Prevention' },
  { id: 'section-6', label: '6. File Uploads and Processing' },
  { id: 'section-7', label: '7. Payments and Financial Records' },
  { id: 'section-8', label: '8. Announcements and Email Communications' },
  { id: 'section-9', label: '9. How Information May Be Shared' },
  { id: 'section-10', label: '10. Data Retention' },
  { id: 'section-11', label: '11. Data Security' },
  { id: 'section-12', label: '12. Data Access, Correction, and Requests' },
  { id: 'section-13', label: "13. Children's Privacy" },
  { id: 'section-14', label: '14. Third-Party Websites & Services' },
  { id: 'section-15', label: '15. Changes to This Privacy Policy' },
  { id: 'section-16', label: '16. Contact' },
];

const HOW_WE_USE_ITEMS = [
  { title: 'Provide NYRVEN Services', desc: 'Operate the website, Projects, Mini Projects, and available Useful Tools.' },
  { title: 'Account Management', desc: 'Create, authenticate, verify, and manage registered accounts.' },
  { title: 'Guest Sessions', desc: 'Maintain anonymous guest sessions and their one-time 500-credit allowance.' },
  { title: 'Wallet and Credits', desc: 'Calculate balances, process tool costs, handle refills, and maintain transaction records.' },
  { title: 'Payments', desc: 'Create and reconcile credit purchases and confirm successful transactions.' },
  { title: 'Announcements', desc: 'Deliver account-related notices, credit refill updates, purchase notices, and relevant service announcements.' },
  { title: 'Ranking and Progression', desc: 'Maintain XP records, tier progression, and related account features.' },
  { title: 'Support and Bug Reports', desc: 'Investigate reported problems and respond when contact information has been provided.' },
  { title: 'Security and Abuse Prevention', desc: 'Detect suspicious activity, apply proportionate safeguards, and protect service integrity.' },
  { title: 'Service Improvement', desc: 'Diagnose errors, understand usage patterns, and improve platform reliability.' },
];

const SECURITY_CONTROLS = [
  'Server-side authorization',
  'Protected account sessions',
  'Secure auth data handling',
  'Restricted admin permissions',
  'Server-only payment credentials',
  'HMAC webhook verification',
  'Credit ledger integrity',
  'Idempotent payment & resets',
  'Rate limiting',
  'Data minimization',
  'Restricted risk-data access',
  'Error monitoring & maintenance',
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

export function PrivacyPage() {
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

  useEffect(() => {
    let ticking = false;
    const updateActive = () => {
      let currentId = PRIVACY_TOC_ITEMS[0].id;
      for (const item of PRIVACY_TOC_ITEMS) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 160) {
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
    pushToast({ title: 'Privacy Policy page URL copied', variant: 'info', durationMs: 2400 });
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
                <span className="text-light-on-surface dark:text-dark-on-surface">Privacy Policy</span>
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
                  <span className="font-mono text-mono-sm uppercase tracking-wider text-accent-cyan">Privacy &amp; Data Governance</span>
                  <span className="rounded-sm border border-light-border bg-light-surface px-sm py-0.5 font-mono text-label-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary">v1.0.0 · Owner-Confirmed Metadata</span>
                </div>
                <h1 className="font-headline text-display-xl-mobile tracking-tight text-balance text-light-on-background dark:text-dark-primary md:text-display-xl">Privacy Policy</h1>
                <p className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Your privacy matters. Here&apos;s how NYRVEN handles information.
                </p>
              </div>
              <p className="hero-enter-3 max-w-prose font-body text-body-lg text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                Learn what information may be collected, why it is used, how files are processed, and how privacy-related information is handled across NYRVEN.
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

        {/* 3. DOCUMENT BODY: STAGE A (SECTIONS 1–2) & STAGE B (OVERVIEW + SECTIONS 3–16 FULL-WIDTH) */}
        <section className="border-b border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated">
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-3xl px-lg pb-3xl pt-5xl sm:px-2xl lg:grid-cols-12">
            {/* Stage A Main Legal Document Column (8 cols) */}
            <article className="hero-enter-4 flex flex-col gap-3xl lg:col-span-8">
              <section id="section-1" className="privacy-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
                <div className="flex items-center justify-between gap-md">
                  <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">1. Introduction</h2>
                  <CopyBtn id="section-1" label="Section 1. Introduction" />
                </div>
                <div className="flex flex-col gap-md">
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    This Privacy Policy explains how <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">NYRVEN</strong> handles information when visitors access the website, use its Projects, interact with accounts and credits, submit reports, or use available digital tools.
                  </p>
                  <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                    NYRVEN is an independent software studio and digital workspace developed by <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">M S RADITYA</strong>. This policy covers intended information handling across the NYRVEN website and its available services. Certain planned features—such as full account authentication, payment checkout, or server-side tool workflows—are documented here according to their intended design and remain subject to owner review before production release.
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
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Contact</span>
                      <a href="mailto:nyrven.project@gmail.com" className="font-mono text-mono-sm text-accent-cyan hover:underline">nyrven.project@gmail.com</a>
                    </div>
                    <div className="flex items-center justify-between gap-md border-t border-light-border pt-xs dark:border-dark-border">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Effective Date &amp; Last Updated</span>
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">December 27, 2026</span>
                    </div>
                    <div className="flex items-center justify-between gap-md border-t border-light-border pt-xs dark:border-dark-border">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">Document Version</span>
                      <span className="font-mono text-mono-sm text-accent-cyan">1.0.0</span>
                    </div>
                  </div>
                </div>
              </section>

              <section id="section-2" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-xl">
                <div className="flex items-center justify-between gap-md">
                  <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">2. Information We Collect</h2>
                  <CopyBtn id="section-2" label="Section 2. Information We Collect" />
                </div>
                <p className="font-body text-body-md leading-relaxed text-pretty text-light-text-secondary dark:text-dark-text-secondary">
                  Depending on how you interact with NYRVEN, the platform may process the following categories of information:
                </p>

                <div className="flex flex-col gap-lg">
                  <div className="nyrven-interactive-card flex flex-col gap-sm rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">A. Account Information</h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">When you register or sign in to a NYRVEN account, collected fields may include:</p>
                    <ul className="grid list-disc grid-cols-1 gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2">
                      <li>Display name</li>
                      <li>Email address</li>
                      <li>Email verification status</li>
                      <li>Account identifier</li>
                      <li>Account role</li>
                      <li>Account creation &amp; last-active timestamps</li>
                      <li className="sm:col-span-2">Profile information supplied by the user</li>
                    </ul>
                  </div>

                  <div className="nyrven-interactive-card flex flex-col gap-sm rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">B. Guest Session Information</h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">Eligible visitors can use supported tools without registering. The guest system may process:</p>
                    <ul className="grid list-disc grid-cols-1 gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2">
                      <li>Server-issued anonymous guest session ID</li>
                      <li>Signed first-party session cookie</li>
                      <li>Available browser storage used as a recovery hint</li>
                      <li>Guest credit balance and usage records</li>
                      <li className="sm:col-span-2">Session activity and request limits</li>
                    </ul>
                    <p className="border-t border-light-border pt-xs font-mono text-label-sm text-accent-cyan dark:border-dark-border">
                      Note: Browser storage alone is not the authoritative source of guest credit balances; server-side records govern balances.
                    </p>
                  </div>

                  <div className="nyrven-interactive-card flex flex-col gap-sm rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">C. Wallet and Credit Information</h3>
                    <ul className="grid list-disc grid-cols-1 gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2">
                      <li>Daily Credit balance</li>
                      <li>Purchased Credit balance</li>
                      <li>Credit usage records</li>
                      <li>Credit grants and deductions</li>
                      <li>Daily refill history</li>
                      <li>Tier and XP progression</li>
                      <li className="sm:col-span-2">Credit purchase records</li>
                    </ul>
                    <p className="border-t border-light-border pt-xs font-body text-body-sm text-light-text-secondary dark:border-dark-border dark:text-dark-text-secondary">
                      Daily Credits and Purchased Credits are maintained as separate balances within the NYRVEN wallet system.
                    </p>
                  </div>

                  <div className="nyrven-interactive-card flex flex-col gap-sm rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">D. Payment Information</h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">Transaction-related information needed to process credit purchases may include:</p>
                    <ul className="grid list-disc grid-cols-1 gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2">
                      <li>NYRVEN order identifier</li>
                      <li>Provider transaction identifier</li>
                      <li>Transaction amount</li>
                      <li>Total payable amount where provided</li>
                      <li>Payment status</li>
                      <li>Payment method</li>
                      <li>Transaction timestamps</li>
                      <li>Relevant sanitized payment event metadata</li>
                    </ul>
                    <p className="border-t border-light-border pt-xs font-body text-body-sm text-light-text-secondary dark:border-dark-border dark:text-dark-text-secondary">
                      NYRVEN does not store sensitive payment credentials or full payment-account details. Data retained independently by the external payment provider is governed by that provider&apos;s own policies.
                    </p>
                  </div>

                  <div className="nyrven-interactive-card flex flex-col gap-sm rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">E. Tool Usage Information</h3>
                    <ul className="grid list-disc grid-cols-1 gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2">
                      <li>Selected tool &amp; operation type</li>
                      <li>Processing status</li>
                      <li>Credit cost</li>
                      <li>Operation timestamps</li>
                      <li>Result status</li>
                      <li>Relevant error information</li>
                    </ul>
                    <p className="border-t border-light-border pt-xs font-body text-body-sm text-light-text-secondary dark:border-dark-border dark:text-dark-text-secondary">
                      These records support tool functionality, usage history, troubleshooting, and accurate credit accounting.
                    </p>
                  </div>

                  <div className="nyrven-interactive-card flex flex-col gap-sm rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">F. Reports and Communications</h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Information voluntarily submitted through Report Bug forms, contact forms, or support requests—including optional email addresses, descriptions, reproduction steps, and optional screenshot attachments. Optional fields are never required unless explicitly marked as required by the form.
                    </p>
                  </div>

                  <div className="nyrven-interactive-card flex flex-col gap-sm rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">G. Technical and Security Information</h3>
                    <ul className="grid list-disc grid-cols-1 gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2">
                      <li>Source IP-derived risk signals</li>
                      <li>Request frequency &amp; session activity</li>
                      <li>Limited browser/device characteristics</li>
                      <li>Security &amp; abuse-prevention events</li>
                      <li className="sm:col-span-2">Authentication and application error logs</li>
                    </ul>
                    <p className="border-t border-light-border pt-xs font-body text-body-sm text-light-text-secondary dark:border-dark-border dark:text-dark-text-secondary">
                      Security telemetry is used strictly for service protection and abuse prevention, never as a public user profile.
                    </p>
                  </div>
                </div>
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
                    aria-controls="privacy-toc-list-wrap"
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

                <div id="privacy-toc-list-wrap" className="toc-list-wrap" data-collapsed={tocCollapsed ? 'true' : 'false'}>
                  <nav aria-label="Contents" className="toc-list-inner flex flex-col gap-xs">
                    {PRIVACY_TOC_ITEMS.map((item) => {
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
                  <Link to="/terms" className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface-raised px-md py-sm text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                    <span>Terms of Service</span>
                    <span className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">arrow_forward</span>
                  </Link>
                  <Link to="/license" className="nyrven-btn flex items-center justify-between rounded border border-light-border bg-light-surface-raised px-md py-sm text-body-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface">
                    <span>License</span>
                    <span className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">arrow_forward</span>
                  </Link>
                  <Link to="/privacy" aria-current="page" className="nyrven-btn flex items-center justify-between rounded border border-accent-cyan/40 bg-light-surface-raised px-md py-sm text-body-sm text-accent-cyan dark:bg-dark-surface-raised">
                    <span>Privacy Policy</span>
                    <span className="font-mono text-label-sm text-accent-cyan">Current</span>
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
              <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                Full-Width Privacy Overview &amp; Provisions · Sections 3–16
              </span>
              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                NYRVEN Privacy Policy v1.0.0
              </span>
            </div>

            {/* 4 Explanatory Overview Cards */}
            <div className="reveal-section grid grid-cols-1 gap-lg sm:grid-cols-2 lg:grid-cols-4">
              {[
                { id: 'section-5', icon: 'badge', refLabel: '§ 05', title: 'Account & Sessions', desc: 'Registered profiles, signed cookies, and one-time 500-credit guest sessions.' },
                { id: 'section-7', icon: 'account_balance_wallet', refLabel: '§ 07', title: 'Credits & Transactions', desc: 'Separate Daily & Purchased Credits, QRIS orders via BuatQris, and ledger integrity.' },
                { id: 'section-6', icon: 'folder_open', refLabel: '§ 06', title: 'Files & Processing', desc: 'Distinction between browser-local operations and server-side processing tools.' },
                { id: 'section-11', icon: 'shield', refLabel: '§ 11', title: 'Security & Abuse Prevention', desc: 'Server-side authorization, HMAC webhooks, rate limits, and risk minimization.' },
              ].map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => scrollToTarget(card.id)}
                  className="privacy-overview-card nyrven-interactive-card flex flex-col justify-between gap-md rounded-lg border border-light-border bg-light-surface p-xl text-left hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
                >
                  <div className="flex w-full items-center justify-between gap-sm">
                    <span className="flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-background-elevated text-light-on-surface dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">{card.icon}</span>
                    </span>
                    <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">{card.refLabel}</span>
                  </div>
                  <div className="flex flex-col gap-xs">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{card.title}</h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">{card.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* 3. How We Use Information */}
            <section id="section-3" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-lg border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">3. How We Use Information</h2>
                <CopyBtn id="section-3" label="Section 3. How We Use Information" />
              </div>
              <div className="grid grid-cols-1 gap-md md:grid-cols-2">
                {HOW_WE_USE_ITEMS.map((item) => (
                  <div key={item.title} className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{item.title}</h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">{item.desc}</p>
                  </div>
                ))}
              </div>
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                Collected information is not used for unrelated third-party advertising or cross-site behavioral profiling. Any additional analytics, marketing, or tracking behavior must be separately confirmed by the owner before publication.
              </p>
            </section>

            {/* 4. Cookies and Session Technologies */}
            <section id="section-4" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">4. Cookies and Session Technologies</h2>
                <CopyBtn id="section-4" label="Section 4. Cookies and Session Technologies" />
              </div>
              <div className="grid grid-cols-1 gap-xl md:grid-cols-2">
                <div className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">Technologies Used</span>
                  <ul className="flex list-disc flex-col gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <li>Signed first-party cookies</li>
                    <li>Anonymous guest session identifiers</li>
                    <li>Browser storage used as a recovery hint</li>
                    <li>Authentication session mechanisms</li>
                    <li>Necessary application state (e.g., theme and motion preferences)</li>
                  </ul>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-sm rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">Authoritative State &amp; Continuity</span>
                  <ul className="flex list-disc flex-col gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <li>Server-side records remain authoritative for guest identity and credit balances.</li>
                    <li>Local browser storage alone cannot guarantee account or guest balance integrity.</li>
                    <li>Clearing browser data may affect guest session continuity.</li>
                    <li>Registered login provides reliable account access across supported devices.</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* 5. Guest Sessions and Abuse Prevention */}
            <section id="section-5" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">5. Guest Sessions and Abuse Prevention</h2>
                <CopyBtn id="section-5" label="Section 5. Guest Sessions and Abuse Prevention" />
              </div>
              <div className="grid grid-cols-1 gap-lg md:grid-cols-3">
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm text-accent-cyan">One-Time 500-Credit Allowance</span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    A recognized guest identity receives one initial allowance of 500 credits. Guest credits do not refill daily, and refreshing the page does not issue a fresh allowance.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm text-accent-cyan">Proportionate Risk Signals</span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Guest sessions are managed via server-issued anonymous identifiers and server-side wallet records. IP-derived and limited device/browser signals may support abuse-risk assessment and are minimized and restricted.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm text-accent-cyan">Fair Recognition Limits</span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Shared public IP addresses are never automatically treated as proof that multiple visitors are the same person. Cross-browser recognition is risk-based and cannot be guaranteed; suspicious patterns may trigger proportionate rate limits or verification.
                  </p>
                </div>
              </div>
            </section>

            {/* 6. File Uploads and Processing */}
            <section id="section-6" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-lg border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">6. File Uploads and Processing</h2>
                <CopyBtn id="section-6" label="Section 6. File Uploads and Processing" />
              </div>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                How files are processed depends on the specific Useful Tool selected. Every Tool Workspace displays a dedicated notice stating whether an operation runs locally in the browser or on a processing server.
              </p>
              <div className="grid grid-cols-1 gap-lg md:grid-cols-2">
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">A. Browser-Based Processing</h3>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    When a tool processes files locally in the browser, files remain in the user&apos;s browser for that operation, to the extent confirmed by its actual implementation.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">B. Server-Based Processing</h3>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    When a tool requires server processing, files may be uploaded to the processing service for the disclosed purpose. Relevant file-handling and retention details are provided; actual storage and deletion depend on the implemented service.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">C. File Types and Limits</h3>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Each tool may enforce different supported file formats, file-size limits, and processing requirements based on its technical scope.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">D. File Retention</h3>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    [Owner-Configurable Policy: Exact temporary storage and deletion schedules for server-processed files will be documented and verified per tool before production release.]
                  </p>
                </div>
              </div>
            </section>

            {/* 7. Payments and Financial Records */}
            <section id="section-7" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">7. Payments and Financial Records</h2>
                <CopyBtn id="section-7" label="Section 7. Payments and Financial Records" />
              </div>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Credit purchases involve creating pending NYRVEN credit orders, recording transaction identifiers, generating QRIS checkout information, tracking payment status, confirming successful purchases, fulfilling Purchased Credits, and maintaining purchase history and reconciliation records.
              </p>
              <div className="grid grid-cols-1 gap-xl rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface md:grid-cols-2">
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase text-accent-cyan">Configured QRIS Provider: BuatQris</span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    NYRVEN uses <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">BuatQris</strong> as the configured payment provider for QRIS integration. Relevant transaction information is exchanged with BuatQris to process and verify purchases. BuatQris&apos;s independent retention and privacy practices are governed by its own third-party policies.
                  </p>
                </div>
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase text-accent-cyan">Payment Verification Safeguards</span>
                  <ul className="flex list-disc flex-col gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <li>Payment credentials and Secret Tokens are handled only by the trusted server and never exposed in browser code.</li>
                    <li>Credits are granted only after trusted payment verification.</li>
                    <li>Duplicate webhook events never grant credits more than once.</li>
                    <li>Sandbox or test transactions never issue real Purchased Credits.</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* 8. Announcements and Email Communications */}
            <section id="section-8" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">8. Announcements and Email Communications</h2>
                <CopyBtn id="section-8" label="Section 8. Announcements and Email Communications" />
              </div>
              <div className="grid grid-cols-1 gap-lg md:grid-cols-3">
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm text-accent-cyan">Account Announcements</span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Registered accounts may receive daily credit refill announcements, purchase confirmations, rank progression announcements, account-related notices, and relevant platform announcements.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm text-accent-cyan">Transactional Email Uses</span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Email addresses may be used for account verification, OTP delivery, password recovery where configured, and essential account communications.
                  </p>
                </div>
                <div className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm text-accent-cyan">OTP &amp; Log Security</span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    OTP contents never appear in ordinary delivery logs. Email delivery logs retain only appropriate delivery metadata, and authentication secrets are never displayed in user-facing pages.
                  </p>
                </div>
              </div>
            </section>

            {/* 9. How Information May Be Shared */}
            <section id="section-9" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">9. How Information May Be Shared</h2>
                <CopyBtn id="section-9" label="Section 9. How Information May Be Shared" />
              </div>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Information may be shared with services required to operate NYRVEN only to the extent necessary for their intended functions:
              </p>
              <div className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-5">
                {[
                  { tag: 'A. Infrastructure & DB', desc: 'Services supporting hosting, authentication, storage, and application operations.' },
                  { tag: 'B. Payment Providers', desc: 'BuatQris receives relevant transaction details needed to create, process, and verify QRIS payments.' },
                  { tag: 'C. Email Delivery', desc: 'Configured email services process recipient addresses and delivery metadata for verification and account notices.' },
                  { tag: 'D. Processing Services', desc: 'Where a tool requires an external processing service, relevant input data is transferred per its disclosed workflow.' },
                  { tag: 'E. Security & Legal', desc: 'Disclosed where reasonably necessary for security, fraud investigation, legal obligations, or valid official requests.' },
                ].map((item) => (
                  <div key={item.tag} className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <span className="font-mono text-label-sm text-accent-cyan">{item.tag}</span>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">{item.desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 10. Data Retention */}
            <section id="section-10" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">10. Data Retention</h2>
                <CopyBtn id="section-10" label="Section 10. Data Retention" />
              </div>
              <div className="grid grid-cols-1 gap-lg md:grid-cols-2 lg:grid-cols-3">
                {[
                  { title: 'A. Guest Session Records', desc: 'Cleaned up after an [owner-configured period of inactivity] following a documented cleanup policy, retaining only minimum necessary anti-abuse information.' },
                  { title: 'B. Raw Security Telemetry', desc: 'Subject to a [short, documented retention period]. Where practical, keyed/hash representations are preferred for risk correlation with restricted personnel access.' },
                  { title: 'C. Credit Ledger', desc: 'Grants, deductions, resets, refunds, adjustments, purchases, and reversals create immutable ledger records. Financial records are never silently deleted to alter balances.' },
                  { title: 'D. Purchase History', desc: 'Purchase history and purchase announcements are retained as permanent transaction records within the NYRVEN system according to the current product design.' },
                  { title: 'E. OTP & Authentication Data', desc: 'OTP values are never written to ordinary logs; delivery logs exclude OTP contents, and authentication data is handled through secure configured systems.' },
                  { title: 'F. Uploaded Files', desc: "Retention depends on each tool's processing architecture. Exact storage and deletion periods will be documented before production release." },
                ].map((item) => (
                  <div key={item.title} className="nyrven-interactive-card flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{item.title}</h3>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">{item.desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 11. Data Security */}
            <section id="section-11" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">11. Data Security</h2>
                <CopyBtn id="section-11" label="Section 11. Data Security" />
              </div>
              <div className="flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <div className="grid grid-cols-1 gap-md font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary sm:grid-cols-2 lg:grid-cols-4">
                  {SECURITY_CONTROLS.map((item) => (
                    <div key={item} className="flex items-center gap-xs">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-cyan" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
                <p className="border-t border-light-border pt-sm font-body text-body-sm text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                  While NYRVEN applies proportionate technical and organizational safeguards, no online system can guarantee absolute security or complete immunity from security incidents.
                </p>
              </div>
            </section>

            {/* 12. Data Access, Correction, and Requests */}
            <section id="section-12" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">12. Data Access, Correction, and Requests</h2>
                <CopyBtn id="section-12" label="Section 12. Data Access, Correction, and Requests" />
              </div>
              <div className="grid grid-cols-1 items-start gap-xl lg:grid-cols-12">
                <div className="flex flex-col gap-sm lg:col-span-7">
                  <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    You may contact NYRVEN at{' '}
                    <a href="mailto:nyrven.project@gmail.com" className="font-mono text-mono-sm text-accent-cyan hover:underline">
                      nyrven.project@gmail.com
                    </a>{' '}
                    regarding privacy-related questions or requests, including:
                  </p>
                  <ul className="flex list-disc flex-col gap-xs pl-lg font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <li>Questions about stored account information</li>
                    <li>Requests to correct inaccurate profile information</li>
                    <li>Questions about guest-session data</li>
                    <li>Requests concerning privacy-related processing</li>
                    <li>Questions about data retention</li>
                  </ul>
                </div>
                <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface lg:col-span-5">
                  <span className="font-mono text-label-sm uppercase text-accent-cyan">Verification &amp; Scope</span>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Requests may require reasonable verification of account ownership. Any deletion, correction, or restriction must account for applicable legal obligations, security requirements, and immutable financial/credit ledger records.
                  </p>
                </div>
              </div>
            </section>

            {/* 13. Children's Privacy & 14. Third-Party Websites and Services */}
            <div className="grid grid-cols-1 gap-xl border-b border-light-border pb-3xl dark:border-dark-border md:grid-cols-2">
              <section id="section-13" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md">
                <div className="flex items-center justify-between gap-md">
                  <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">13. Children&apos;s Privacy</h2>
                  <CopyBtn id="section-13" label="Section 13. Children's Privacy" />
                </div>
                <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <span className="font-mono text-label-sm uppercase text-warning">Owner-Reviewable Policy</span>
                  <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                    NYRVEN is not specifically designed for children. [Editable Owner Statement: Confirm intended audience and minimum account eligibility rules in accordance with applicable requirements before production publication.]
                  </p>
                </div>
              </section>

              <section id="section-14" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md">
                <div className="flex items-center justify-between gap-md">
                  <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">14. Third-Party Websites &amp; Services</h2>
                  <CopyBtn id="section-14" label="Section 14. Third-Party Websites and Services" />
                </div>
                <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                  <p className="font-body text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                    NYRVEN may link to or integrate with independent Project destinations, payment providers (such as BuatQris), infrastructure services, external APIs, and processing services. NYRVEN does not control external providers; their practices are governed by their own privacy policies and terms.
                  </p>
                </div>
              </section>
            </div>

            {/* 15. Changes to This Privacy Policy */}
            <section id="section-15" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md border-b border-light-border pb-3xl dark:border-dark-border">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">15. Changes to This Privacy Policy</h2>
                <CopyBtn id="section-15" label="Section 15. Changes to This Privacy Policy" />
              </div>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                This Privacy Policy may be updated when the platform, services, processing methods, or applicable requirements change. Current document metadata:
              </p>
              <div className="flex flex-wrap items-center gap-2xl rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">Version</span>
                  <span className="font-mono text-mono-sm text-accent-cyan">1.0.0</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">Effective Date</span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">December 27, 2026</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">Last Updated</span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">December 27, 2026</span>
                </div>
              </div>
            </section>

            {/* 16. Contact */}
            <section id="section-16" className="privacy-section reveal-section flex scroll-mt-24 flex-col gap-md">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">16. Contact</h2>
                <CopyBtn id="section-16" label="Section 16. Contact" />
              </div>
              <div className="grid grid-cols-1 items-center gap-lg rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface md:grid-cols-3">
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Studio</span>
                  <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">NYRVEN</span>
                </div>
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Developer</span>
                  <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">M S RADITYA</span>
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
                <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">© 2026 M S RADITYA. All Rights Reserved.</p>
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
