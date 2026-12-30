import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMotion } from '@/app/MotionProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { ScrollProgressBar } from '@/components/shared';
import { PublicShell } from '@/layouts';
import { auth } from '@/lib/firebase';
import { uploadReportBugScreenshot } from '@/services/imagekit';

const AFFECTED_OPTIONS = [
  { value: 'Home', hint: 'Landing & Overview' },
  { value: 'Projects', hint: 'Software & Detail Pages' },
  { value: 'Mini Projects', hint: 'Experiments & Prototypes' },
  { value: 'Useful Tools', hint: 'Browser Utility Workspaces' },
  { value: 'About', hint: 'Studio & Philosophy' },
  { value: 'FAQ', hint: 'Questions & Reference' },
  { value: 'Other', hint: 'Navigation, Theme, or Other' },
] as const;

const ISSUE_TYPES = [
  { value: 'Visual', icon: 'palette' },
  { value: 'Interaction', icon: 'touch_app' },
  { value: 'Performance', icon: 'speed' },
  { value: 'Tool Processing', icon: 'build' },
  { value: 'Other', icon: 'more_horiz' },
] as const;

const GUIDANCE_ITEMS = [
  'Which page or tool is affected.',
  'What action caused the issue.',
  'What was expected.',
  'What actually happened.',
  'Steps that help reproduce it.',
  'A screenshot when it helps explain the problem.',
] as const;

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function detectSafeBrowserSummary(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';
  const platform = typeof navigator !== 'undefined' && navigator.platform ? navigator.platform : 'Desktop';
  const w = typeof window !== 'undefined' ? window.innerWidth : 0;
  const h = typeof window !== 'undefined' ? window.innerHeight : 0;
  return `${browser} · ${platform} · ${w}×${h}`;
}

export function ReportBugPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const dropdownWrapRef = useRef<HTMLDivElement>(null);
  const dropdownBtnRef = useRef<HTMLButtonElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const issueTypeFirstBtnRef = useRef<HTMLButtonElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { reduceMotion } = useMotion();
  const { pushToast } = useToast();
  usePageMotion(pageRef);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [affectedPage, setAffectedPage] = useState('');
  const [affectedDetail, setAffectedDetail] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [issueType, setIssueType] = useState('');
  const [description, setDescription] = useState('');
  const [steps, setSteps] = useState('');
  const [deviceConsent, setDeviceConsent] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState('');

  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    size: number;
    url: string;
    rawFile?: File;
    imagekitFileId?: string;
    imagekitFilePath?: string;
    storageProvider?: 'imagekit' | 'local_fallback';
  } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const [emailError, setEmailError] = useState(false);
  const [affectedError, setAffectedError] = useState(false);
  const [issueTypeError, setIssueTypeError] = useState(false);
  const [descError, setDescError] = useState(false);

  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isPreviewReady, setIsPreviewReady] = useState(false);

  // Revoke previous object URL when attachment changes or unmounts
  useEffect(() => {
    return () => {
      if (attachedFile?.url) {
        URL.revokeObjectURL(attachedFile.url);
      }
    };
  }, [attachedFile]);

  // Outside click & Escape handling for custom dropdown & Clear Confirmation dialog
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownWrapRef.current && !dropdownWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setClearModalOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const hasEnteredData = Boolean(
    name.trim() ||
      email.trim() ||
      affectedPage ||
      affectedDetail.trim() ||
      issueType ||
      description.trim() ||
      steps.trim() ||
      deviceConsent ||
      deviceInfo.trim() ||
      attachedFile
  );

  const clearAttachment = () => {
    setAttachedFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAttachFile = (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFileError('Unsupported screenshot format. Please choose PNG, JPG, or WebP.');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setFileError('Selected file exceeds the 5 MB upload size limit.');
      return;
    }
    const url = URL.createObjectURL(file);
    setAttachedFile({ name: file.name, size: file.size, url, rawFile: file });
    pushToast({ title: 'Screenshot attached', variant: 'success' });
  };

  const handleConsentToggle = (checked: boolean) => {
    setDeviceConsent(checked);
    if (checked) {
      setDeviceInfo(detectSafeBrowserSummary());
      pushToast({ title: 'Basic browser & viewport summary added', variant: 'info' });
    } else {
      setDeviceInfo('');
    }
  };

  const resetAllForm = () => {
    setName('');
    setEmail('');
    setAffectedPage('');
    setAffectedDetail('');
    setDropdownOpen(false);
    setIssueType('');
    setDescription('');
    setSteps('');
    setDeviceConsent(false);
    setDeviceInfo('');
    clearAttachment();
    setEmailError(false);
    setAffectedError(false);
    setIssueTypeError(false);
    setDescError(false);
    setIsPreviewReady(false);
  };

  const validateAndSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isValidating) return;

    const trimmedEmail = email.trim();
    const badEmail = Boolean(trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail));
    const badAffected = !affectedPage;
    const badIssueType = !issueType;
    const badDesc = !description.trim();

    setEmailError(badEmail);
    setAffectedError(badAffected);
    setIssueTypeError(badIssueType);
    setDescError(badDesc);

    const firstInvalid: HTMLElement | null = badEmail
      ? emailRef.current
      : badAffected
      ? dropdownBtnRef.current
      : badIssueType
      ? issueTypeFirstBtnRef.current
      : badDesc
      ? descRef.current
      : null;

    if (firstInvalid) {
      firstInvalid.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      firstInvalid.focus({ preventScroll: true });
      pushToast({ title: 'Please complete the highlighted required fields', variant: 'warning' });
      return;
    }

    setIsValidating(true);

    try {
      let uploadedPrivately = false;
      if (attachedFile?.rawFile && !attachedFile.imagekitFilePath && auth.currentUser) {
        try {
          const uploadRes = await uploadReportBugScreenshot(attachedFile.rawFile);
          setAttachedFile((prev) =>
            prev
              ? {
                  ...prev,
                  imagekitFileId: uploadRes.fileId,
                  imagekitFilePath: uploadRes.filePath,
                  storageProvider: uploadRes.provider,
                }
              : prev
          );
          uploadedPrivately = uploadRes.provider === 'imagekit';
        } catch (err) {
          pushToast({
            title:
              err instanceof Error
                ? err.message
                : 'Screenshot upload to ImageKit failed; keeping local preview.',
            variant: 'warning',
          });
        }
      }

      setIsPreviewReady(true);
      pushToast({
        title: uploadedPrivately
          ? 'Report validated & screenshot stored privately on ImageKit'
          : 'Report validated locally (preview mode)',
        variant: uploadedPrivately ? 'success' : 'info',
      });
      window.scrollTo({ top: 180, behavior: reduceMotion ? 'auto' : 'smooth' });
    } finally {
      setIsValidating(false);
    }
  };

  const handleCopyReportJson = () => {
    const payload = {
      reporter: {
        name: name.trim() || null,
        email: email.trim() || null,
      },
      affectedPage,
      affectedDetail: affectedDetail.trim() || null,
      issueType,
      description: description.trim(),
      stepsToReproduce: steps.trim() || null,
      environmentSummary: deviceInfo.trim() || null,
      attachment: attachedFile
        ? {
            name: attachedFile.name,
            bytes: attachedFile.size,
            provider: attachedFile.storageProvider || 'local_fallback',
            fileId: attachedFile.imagekitFileId || null,
            filePath: attachedFile.imagekitFilePath || null,
          }
        : null,
      validatedAt: new Date().toISOString(),
    };
    navigator.clipboard?.writeText(JSON.stringify(payload, null, 2)).catch(() => {});
    pushToast({ title: 'Validated report JSON copied', variant: 'success' });
  };

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div ref={pageRef} className="nyrven-page-enter relative">

      {/* 1. PAGE HEADER */}
      <section className="relative overflow-hidden border-b border-light-border dark:border-dark-border bg-light-background dark:bg-dark-background">
        {/* Restrained Spectral Pixel Cluster Backdrop */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 nyrven-container">
          <div className="absolute right-8 top-12 grid grid-cols-6 gap-2 opacity-25">
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-cyan pixel-twinkle" />
            <span className="w-2.5 h-2.5 rounded-sm bg-dark-border" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-purple pixel-twinkle pixel-twinkle-delay-1" />
            <span className="w-2.5 h-2.5 rounded-sm bg-transparent" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-magenta pixel-twinkle pixel-twinkle-delay-2" />
            <span className="w-2.5 h-2.5 rounded-sm bg-dark-border" />
            <span className="w-2.5 h-2.5 rounded-sm bg-transparent" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-blue pixel-twinkle pixel-twinkle-delay-3" />
            <span className="w-2.5 h-2.5 rounded-sm bg-dark-border" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-green pixel-twinkle pixel-twinkle-delay-1" />
            <span className="w-2.5 h-2.5 rounded-sm bg-transparent" />
            <span className="w-2.5 h-2.5 rounded-sm bg-spectral-yellow pixel-twinkle pixel-twinkle-delay-2" />
          </div>
        </div>

        <div className="relative nyrven-container pt-3xl pb-4xl flex flex-col gap-2xl">
          {/* Breadcrumb + Back Link */}
          <div className="hero-enter-1 flex flex-wrap items-center justify-between gap-lg">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-sm font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted"
            >
              <Link
                to="/"
                className="hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
              >
                Home
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-light-on-surface dark:text-dark-on-surface">Report Bug</span>
            </nav>

            <Link
              to="/"
              className="nyrven-btn inline-flex items-center gap-xs px-md py-xs rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary font-mono text-mono-sm"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                arrow_back
              </span>
              <span>Back to Home</span>
            </Link>
          </div>

          {/* Title & Supporting Copy */}
          <div className="flex flex-col gap-md max-w-4xl">
            <div className="hero-enter-2 flex flex-col gap-sm">
              <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                Support &amp; Diagnostics
              </span>
              <h1 className="font-headline text-display-md sm:text-display-xl text-light-on-background dark:text-dark-primary tracking-tight text-balance">
                Report a Bug
              </h1>
              <p className="font-headline text-headline-md sm:text-headline-lg text-light-text-secondary dark:text-dark-text-secondary text-balance">
                Help make NYRVEN better.
              </p>
            </div>

            <p className="hero-enter-3 font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary max-w-prose text-pretty">
              Found something that does not work as expected? Share the details so the issue can be
              understood and investigated.
            </p>
          </div>
        </div>
      </section>

      {/* 2. MAIN BUG REPORT FORM & SUPPORTING GUIDANCE */}
      <section className="border-b border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated">
        <div className="nyrven-container py-5xl grid grid-cols-1 lg:grid-cols-12 gap-3xl items-start">
          {/* MAIN FORM COLUMN (8 cols) */}
          <div className="lg:col-span-8 hero-enter-4">
            {!isPreviewReady ? (
              <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong p-xl sm:p-3xl">
                <form onSubmit={validateAndSubmit} noValidate className="flex flex-col gap-3xl">
                  {/* GROUP 1: REPORTER DETAILS (OPTIONAL) */}
                  <div className="flex flex-col gap-xl pb-2xl border-b border-light-border dark:border-dark-border">
                    <div className="flex flex-wrap items-center justify-between gap-md">
                      <div className="flex flex-col gap-xs">
                        <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                          01 · Contact
                        </span>
                        <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                          Reporter Information
                        </h2>
                      </div>
                      <span className="px-sm py-0.5 rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        All fields optional
                      </span>
                    </div>

                    {/* Field 1: Name */}
                    <div className="flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <label
                          htmlFor="bug-name"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Name
                        </label>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          Optional
                        </span>
                      </div>
                      <input
                        id="bug-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                        className="nyrven-field-control w-full h-11 px-lg rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/20 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-text-muted dark:placeholder:text-dark-text-muted"
                      />
                    </div>

                    {/* Field 2: Email */}
                    <div className="flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <label
                          htmlFor="bug-email"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Email Address
                        </label>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          Optional
                        </span>
                      </div>
                      <input
                        ref={emailRef}
                        id="bug-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (emailError) setEmailError(false);
                        }}
                        placeholder="you@example.com"
                        aria-describedby="bug-email-help bug-email-err"
                        aria-invalid={emailError}
                        className={`nyrven-field-control w-full h-11 px-lg rounded bg-light-background-elevated dark:bg-dark-background-elevated border focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/20 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-text-muted dark:placeholder:text-dark-text-muted ${
                          emailError
                            ? 'border-error'
                            : 'border-light-border-strong dark:border-dark-border-strong'
                        }`}
                      />
                      <p
                        id="bug-email-help"
                        className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted"
                      >
                        Provide an email address only if you would like us to respond to your report.
                      </p>
                      {emailError && (
                        <div
                          id="bug-email-err"
                          className="nyrven-error-msg flex items-center gap-xs text-error font-body text-body-sm"
                        >
                          <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                            error
                          </span>
                          <span>
                            Enter a valid email address (for example, name@domain.com) or leave this field blank.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* GROUP 2: CONTEXT & CLASSIFICATION (REQUIRED) */}
                  <div className="reveal-section flex flex-col gap-xl pb-2xl border-b border-light-border dark:border-dark-border">
                    <div className="flex flex-wrap items-center justify-between gap-md">
                      <div className="flex flex-col gap-xs">
                        <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                          02 · Classification
                        </span>
                        <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                          Where &amp; What
                        </h2>
                      </div>
                      <span className="px-sm py-0.5 rounded-sm bg-accent-cyan/10 border border-accent-cyan/30 font-mono text-label-sm text-accent-cyan">
                        Required
                      </span>
                    </div>

                    {/* Field 3: Affected Page / Tool (Custom Dropdown) */}
                    <div className="flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <span
                          id="affected-page-label"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Affected Page or Tool <span className="text-error" aria-hidden="true">*</span>
                        </span>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          Required
                        </span>
                      </div>

                      <div className="relative" ref={dropdownWrapRef}>
                        <button
                          ref={dropdownBtnRef}
                          type="button"
                          aria-haspopup="listbox"
                          aria-expanded={dropdownOpen}
                          aria-labelledby="affected-page-label affected-dropdown-text"
                          onClick={() => setDropdownOpen((o) => !o)}
                          className={`nyrven-field-control w-full h-11 px-lg rounded bg-light-background-elevated dark:bg-dark-background-elevated border hover:border-light-on-surface/40 dark:hover:border-dark-on-surface/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan flex items-center justify-between gap-md text-left ${
                            affectedError
                              ? 'border-error'
                              : 'border-light-border-strong dark:border-dark-border-strong'
                          }`}
                        >
                          <span
                            id="affected-dropdown-text"
                            className={`font-body text-body-md ${
                              affectedPage
                                ? 'text-light-on-surface dark:text-dark-on-surface'
                                : 'text-light-text-muted dark:text-dark-text-muted'
                            }`}
                          >
                            {affectedPage || 'Select an affected page or tool...'}
                          </span>
                          <span
                            className={`material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted transition-transform duration-200 ${
                              dropdownOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          >
                            expand_more
                          </span>
                        </button>

                        <div
                          role="listbox"
                          aria-labelledby="affected-page-label"
                          data-open={dropdownOpen}
                          className="nyrven-dropdown-menu absolute left-0 right-0 mt-2 rounded-md bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl p-xs z-30 flex flex-col gap-xs"
                        >
                          {AFFECTED_OPTIONS.map((opt) => {
                            const selected = affectedPage === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => {
                                  setAffectedPage(opt.value);
                                  setAffectedError(false);
                                  setDropdownOpen(false);
                                }}
                                className={`w-full px-md py-sm rounded text-left font-body text-body-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised flex items-center justify-between transition-colors ${
                                  selected ? 'bg-light-surface-raised dark:bg-dark-surface-raised' : ''
                                }`}
                              >
                                <span>{opt.value}</span>
                                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                                  {opt.hint}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {affectedPage && (
                        <div className="pt-xs flex flex-col gap-xs">
                          <label
                            htmlFor="bug-affected-detail"
                            className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary"
                          >
                            Specific page or tool name (optional)
                          </label>
                          <input
                            id="bug-affected-detail"
                            name="affectedDetail"
                            type="text"
                            value={affectedDetail}
                            onChange={(e) => setAffectedDetail(e.target.value)}
                            placeholder="Enter the specific tool, project, or section name if helpful..."
                            className="nyrven-field-control w-full h-10 px-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/20 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-text-muted dark:placeholder:text-dark-text-muted"
                          />
                        </div>
                      )}

                      {affectedError && (
                        <div className="nyrven-error-msg flex items-center gap-xs text-error font-body text-body-sm">
                          <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                            error
                          </span>
                          <span>Select the affected page or tool so we know where the issue occurred.</span>
                        </div>
                      )}
                    </div>

                    {/* Field 4: Issue Type (Segmented Selection) */}
                    <div className="flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <span
                          id="issue-type-label"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Issue Type <span className="text-error" aria-hidden="true">*</span>
                        </span>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          Required
                        </span>
                      </div>

                      <div
                        role="radiogroup"
                        aria-labelledby="issue-type-label"
                        className="flex flex-wrap items-center gap-sm"
                      >
                        {ISSUE_TYPES.map((t, idx) => {
                          const active = issueType === t.value;
                          return (
                            <button
                              key={t.value}
                              ref={idx === 0 ? issueTypeFirstBtnRef : undefined}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                setIssueType(t.value);
                                setIssueTypeError(false);
                              }}
                              className={
                                active
                                  ? 'nyrven-btn h-11 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-accent-cyan font-label text-label-md text-accent-cyan flex items-center justify-center gap-xs whitespace-nowrap'
                                  : 'nyrven-btn h-11 px-lg rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary flex items-center justify-center gap-xs whitespace-nowrap'
                              }
                            >
                              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                {t.icon}
                              </span>
                              <span>{t.value}</span>
                            </button>
                          );
                        })}
                      </div>

                      {issueTypeError && (
                        <div className="nyrven-error-msg flex items-center gap-xs text-error font-body text-body-sm">
                          <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                            error
                          </span>
                          <span>
                            Choose an issue type (Visual, Interaction, Performance, Tool Processing, or Other).
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* GROUP 3: ISSUE DETAILS */}
                  <div className="reveal-section flex flex-col gap-xl pb-2xl border-b border-light-border dark:border-dark-border">
                    <div className="flex flex-col gap-xs">
                      <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                        03 · Details
                      </span>
                      <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        What Happened
                      </h2>
                    </div>

                    {/* Field 5: Describe the Issue */}
                    <div className="flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <label
                          htmlFor="bug-description"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Describe the Issue <span className="text-error" aria-hidden="true">*</span>
                        </label>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          Required
                        </span>
                      </div>
                      <textarea
                        ref={descRef}
                        id="bug-description"
                        name="description"
                        rows={5}
                        value={description}
                        onChange={(e) => {
                          setDescription(e.target.value);
                          if (descError) setDescError(false);
                        }}
                        aria-describedby="bug-desc-err"
                        aria-invalid={descError}
                        placeholder="Describe what happened, what you expected to happen, and any details that may help us understand the issue..."
                        className={`nyrven-field-control w-full p-lg rounded bg-light-background-elevated dark:bg-dark-background-elevated border focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/20 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-text-muted dark:placeholder:text-dark-text-muted leading-relaxed resize-y ${
                          descError
                            ? 'border-error'
                            : 'border-light-border-strong dark:border-dark-border-strong'
                        }`}
                      />
                      {descError && (
                        <div
                          id="bug-desc-err"
                          className="nyrven-error-msg flex items-center gap-xs text-error font-body text-body-sm"
                        >
                          <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                            error
                          </span>
                          <span>Please describe what happened and what you expected to happen.</span>
                        </div>
                      )}
                    </div>

                    {/* Field 6: Steps to Reproduce */}
                    <div className="flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <label
                          htmlFor="bug-steps"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Steps to Reproduce
                        </label>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          Optional
                        </span>
                      </div>
                      <textarea
                        id="bug-steps"
                        name="steps"
                        rows={4}
                        value={steps}
                        onChange={(e) => setSteps(e.target.value)}
                        placeholder="1. Open the affected page... 2. Click the relevant element... 3. Describe what happened..."
                        className="nyrven-field-control w-full p-lg rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/20 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-text-muted dark:placeholder:text-dark-text-muted leading-relaxed resize-y"
                      />
                    </div>
                  </div>

                  {/* GROUP 4: DIAGNOSTICS & SCREENSHOT ATTACHMENT (OPTIONAL) */}
                  <div className="reveal-section flex flex-col gap-xl pb-2xl border-b border-light-border dark:border-dark-border">
                    <div className="flex flex-col gap-xs">
                      <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                        04 · Environment &amp; Evidence
                      </span>
                      <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        Diagnostics &amp; Screenshot
                      </h2>
                    </div>

                    {/* Field 7: Browser & Device Information */}
                    <div className="flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <label
                          htmlFor="bug-device"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Browser &amp; Device Information
                        </label>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          Optional
                        </span>
                      </div>

                      <div className="p-lg rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-md">
                        {/* Explicit Consent Control */}
                        <label className="flex items-start gap-md cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={deviceConsent}
                            onChange={(e) => handleConsentToggle(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded-sm bg-light-surface dark:bg-dark-surface border-light-border-strong dark:border-dark-border-strong text-accent-cyan focus:ring-accent-cyan/30"
                          />
                          <span className="flex flex-col gap-xs">
                            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                              Include basic browser &amp; viewport summary
                            </span>
                            <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted text-pretty">
                              With your consent, NYRVEN reads only your browser name, OS platform, and
                              current viewport size. Nothing is collected silently, and no network or
                              IP details are included.
                            </span>
                          </span>
                        </label>

                        <input
                          id="bug-device"
                          name="deviceInfo"
                          type="text"
                          value={deviceInfo}
                          onChange={(e) => setDeviceInfo(e.target.value)}
                          placeholder="Or enter manually (for example: Chrome on Windows 11, 1440×900)"
                          className="nyrven-field-control w-full h-10 px-md rounded bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/20 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-text-muted dark:placeholder:text-dark-text-muted"
                        />
                      </div>
                    </div>

                    {/* Field 8: Attach Screenshot */}
                    <div className="flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          Attach Screenshot
                        </span>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          Optional
                        </span>
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        onChange={(e) => handleAttachFile(e.target.files?.[0])}
                      />

                      {!attachedFile ? (
                        <div
                          tabIndex={0}
                          role="region"
                          aria-label="Screenshot upload area"
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOver(true);
                          }}
                          onDragLeave={() => setDragOver(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOver(false);
                            handleAttachFile(e.dataTransfer?.files?.[0]);
                          }}
                          className={`nyrven-field-control p-2xl rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed hover:border-accent-cyan/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan flex flex-col items-center text-center gap-md transition-colors ${
                            dragOver
                              ? 'border-accent-cyan bg-accent-cyan/5'
                              : 'border-light-border-strong dark:border-dark-border-strong'
                          }`}
                        >
                          <span className="w-12 h-12 rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex items-center justify-center text-accent-cyan">
                            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                              cloud_upload
                            </span>
                          </span>
                          <div className="flex flex-col gap-xs max-w-md">
                            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                              Drag and drop a screenshot here, or browse from your device.
                            </p>
                            <p className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                              Accepted formats: PNG, JPG, WebP · Max file size: 5 MB
                            </p>
                          </div>
                          <div className="flex items-center gap-sm flex-wrap justify-center">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="nyrven-btn inline-flex items-center gap-xs h-10 px-lg rounded bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                folder_open
                              </span>
                              <span>Browse Files</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="p-lg rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-accent-cyan/40 flex items-center justify-between gap-lg">
                          <div className="flex items-center gap-md min-w-0">
                            <img
                              src={attachedFile.url}
                              alt={`Screenshot preview: ${attachedFile.name}`}
                              className="w-16 h-12 rounded object-cover border border-light-border dark:border-dark-border shrink-0 bg-dark-background"
                            />
                            <div className="flex flex-col min-w-0">
                              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface truncate">
                                {attachedFile.name}
                              </span>
                              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                                {Math.max(1, Math.round(attachedFile.size / 1024))} KB · Attached locally
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              clearAttachment();
                              pushToast({ title: 'Attachment removed', variant: 'info' });
                            }}
                            className="nyrven-btn inline-flex items-center gap-xs h-9 px-md rounded bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary hover:text-error shrink-0"
                          >
                            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                              delete
                            </span>
                            <span>Remove</span>
                          </button>
                        </div>
                      )}

                      {fileError && (
                        <div className="nyrven-error-msg flex items-center gap-xs text-error font-body text-body-sm">
                          <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                            error
                          </span>
                          <span>{fileError}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* FORM ACTIONS */}
                  <div className="flex flex-wrap items-center justify-between gap-lg pt-xs">
                    <button
                      type="button"
                      onClick={() => {
                        if (!hasEnteredData) {
                          pushToast({ title: 'Form is already empty', variant: 'info' });
                          return;
                        }
                        setClearModalOpen(true);
                      }}
                      className="nyrven-btn inline-flex items-center justify-center gap-xs h-11 px-xl rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        restart_alt
                      </span>
                      <span>Clear Form</span>
                    </button>

                    <button
                      type="submit"
                      disabled={isValidating}
                      className="nyrven-primary-btn inline-flex items-center justify-center gap-sm h-11 px-2xl rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <span
                        className={`material-symbols-outlined text-title-md ${
                          isValidating ? 'nyrven-spin' : ''
                        }`}
                        aria-hidden="true"
                      >
                        {isValidating ? 'progress_activity' : 'fact_check'}
                      </span>
                      <span>{isValidating ? 'Validating...' : 'Validate & Preview Report'}</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              /* HONEST UI-ONLY VALIDATED REPORT SUMMARY PANEL */
              <div className="panel-swap-anim rounded-lg bg-light-surface dark:bg-dark-surface border border-accent-cyan/50 p-3xl sm:p-4xl flex flex-col items-start gap-xl">
                <div className="w-14 h-14 rounded-md bg-accent-cyan/10 border border-accent-cyan/30 flex items-center justify-center text-accent-cyan">
                  <span className="material-symbols-outlined text-display-md" aria-hidden="true">
                    task_alt
                  </span>
                </div>
                <div className="flex flex-col gap-sm max-w-2xl">
                  <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                    Phase 2 UI-Only Validation · Ready
                  </span>
                  <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                    Report Validated Locally
                  </h2>
                  <p className="font-body text-body-lg text-light-text-secondary dark:text-dark-text-secondary text-pretty">
                    All required fields passed client-side checks. No data has been transmitted because backend bug-report storage is scheduled for a later phase.
                  </p>
                </div>

                <dl className="w-full p-xl rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border grid grid-cols-1 sm:grid-cols-2 gap-md text-body-sm">
                  <div>
                    <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase">
                      Affected Area
                    </dt>
                    <dd className="font-body text-light-on-surface dark:text-dark-on-surface mt-xs">
                      {affectedPage}
                      {affectedDetail.trim() ? ` — ${affectedDetail.trim()}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase">
                      Issue Type
                    </dt>
                    <dd className="font-mono text-accent-cyan mt-xs">{issueType}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase">
                      Summary
                    </dt>
                    <dd className="font-body text-light-text-secondary dark:text-dark-text-secondary mt-xs whitespace-pre-wrap">
                      {description.trim()}
                    </dd>
                  </div>
                  {deviceInfo.trim() && (
                    <div className="sm:col-span-2">
                      <dt className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase">
                        Environment
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-text-secondary dark:text-dark-text-secondary mt-xs">
                        {deviceInfo.trim()}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="flex items-center gap-md flex-wrap pt-sm">
                  <button
                    type="button"
                    onClick={handleCopyReportJson}
                    className="nyrven-primary-btn inline-flex items-center gap-xs h-11 px-xl rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      content_copy
                    </span>
                    <span>Copy JSON Summary</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPreviewReady(false)}
                    className="nyrven-btn inline-flex items-center gap-xs h-11 px-xl rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      edit
                    </span>
                    <span>Edit Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetAllForm}
                    className="nyrven-btn inline-flex items-center gap-xs h-11 px-xl rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      add_circle
                    </span>
                    <span>Start New Report</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* COMPACT SUPPORTING GUIDANCE COLUMN (4 cols) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 flex flex-col gap-xl hero-enter-4">
            <div className="nyrven-interactive-card rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-2xl flex flex-col gap-lg">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-mono-sm text-accent-cyan uppercase tracking-wider">
                  Guidance
                </span>
                <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  A helpful report includes:
                </h2>
              </div>

              <ul className="flex flex-col gap-md">
                {GUIDANCE_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-sm">
                    <span
                      className="material-symbols-outlined text-body-lg text-accent-cyan shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_small
                    </span>
                    <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* FAQ Redirect Card */}
            <div className="nyrven-interactive-card rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-2xl flex flex-col gap-md">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                  Before Reporting
                </span>
                <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Looking for an answer?
                </h3>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary text-pretty">
                  Check the FAQ for details on project statuses, Useful Tools behavior, and credit rules.
                </p>
              </div>
              <Link
                to="/faq"
                className="nyrven-btn inline-flex items-center justify-center gap-xs h-10 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface w-fit"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  help
                </span>
                <span>Browse FAQ</span>
              </Link>
            </div>
          </aside>
        </div>
      </section>

      {/* CUSTOM CLEAR CONFIRMATION DIALOG */}
      {clearModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setClearModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-dark-background/80 backdrop-blur-sm flex items-center justify-center p-lg"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-modal-title"
            className="nyrven-modal-panel w-full max-w-md rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl p-2xl flex flex-col gap-xl"
          >
            <div className="flex items-start gap-md">
              <span className="w-10 h-10 rounded-md bg-warning/10 border border-warning/30 flex items-center justify-center text-warning shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  warning
                </span>
              </span>
              <div className="flex flex-col gap-xs">
                <h2
                  id="clear-modal-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Clear form details?
                </h2>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary text-pretty">
                  This will reset all entered fields, consent selection, and any attached screenshot.
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-sm">
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                className="nyrven-btn h-10 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  resetAllForm();
                  setClearModalOpen(false);
                  pushToast({ title: 'Form cleared', variant: 'info' });
                }}
                className="nyrven-primary-btn h-10 px-lg rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
              >
                Clear Form
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </PublicShell>
  );
}

export default ReportBugPage;
