import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { formatMmSs, useAuth } from '@/app/AuthProvider';
import { AuthPixelCanvas } from '@/components/shared';
import { AuthSplitShell } from '@/layouts/AuthSplitShell';
import { PublicShell } from '@/layouts/PublicShell';

export function ForgotPasswordPage() {
  const { recoveryCooldownSeconds, sendPasswordReset } = useAuth();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSentMessage(null);

    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    setEmailError(null);

    setSubmitting(true);
    try {
      const res = await sendPasswordReset(trimmed);
      setSentMessage(
        res.message || 'If an account matches that email address, recovery instructions have been sent.'
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to process recovery request right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const asideContent = (
    <div className="nyrven-grid-bg flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
      <div className="flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
          nyrven.id / recovery
        </span>
        <span className="rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-sm py-0.5 font-mono text-label-sm text-accent-cyan">
          PRIVACY SAFE
        </span>
      </div>
      <ul className="flex flex-col gap-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            shield_lock
          </span>
          <span>Account existence is never revealed in recovery responses.</span>
        </li>
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            schedule
          </span>
          <span>Strict 20-minute (20:00) cooldown between recovery requests.</span>
        </li>
      </ul>
    </div>
  );

  return (
    <PublicShell>
      <AuthPixelCanvas>
        <AuthSplitShell
          eyebrow="Account Recovery"
          headline="Regain access to your workspace."
          description="Recovery links are issued privately to verified email addresses without disclosing account registration status."
          aside={asideContent}
          cardEyebrow="/forgot-password"
          cardMeta={
            <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
              Recovery
            </span>
          }
          cardTitle="Reset your password."
          cardDescription="Enter your email address and we'll send recovery instructions if an account matches."
        >
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-lg">
            {errorMessage && (
              <div
                role="alert"
                className="nyrven-error-msg flex items-start gap-sm rounded-md border border-error/40 bg-error/10 p-md text-body-sm text-error"
              >
                <span className="material-symbols-outlined mt-0.5 text-title-md shrink-0" aria-hidden="true">
                  error
                </span>
                <span>{errorMessage}</span>
              </div>
            )}

            {sentMessage && (
              <div
                role="status"
                className="flex items-start gap-sm rounded-md border border-success/35 bg-success/10 p-md text-body-sm text-light-on-surface dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined mt-0.5 text-title-md shrink-0 text-success" aria-hidden="true">
                  mark_email_read
                </span>
                <span>{sentMessage}</span>
              </div>
            )}

            <div className="flex flex-col gap-xs">
              <label
                htmlFor="forgot-email"
                className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Email Address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                aria-invalid={emailError ? 'true' : 'false'}
                aria-describedby={emailError ? 'forgot-email-error' : undefined}
                placeholder="you@domain.com"
                className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated px-md font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                  emailError
                    ? 'border-error focus:border-error'
                    : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                }`}
              />
              {emailError && (
                <p id="forgot-email-error" className="font-body text-body-sm text-error">
                  {emailError}
                </p>
              )}
            </div>

            {recoveryCooldownSeconds > 0 && (
              <div className="flex items-center justify-between rounded-md border border-light-border bg-light-background-elevated px-md py-sm dark:border-dark-border dark:bg-dark-background-elevated">
                <span className="font-mono text-mono-sm text-light-text-secondary dark:text-dark-text-secondary">
                  Recovery cooldown active
                </span>
                <span className="font-mono text-mono-sm font-medium tabular-nums text-accent-cyan">
                  {formatMmSs(recoveryCooldownSeconds)}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || recoveryCooldownSeconds > 0}
              className="nyrven-primary-btn flex h-11 w-full items-center justify-center gap-sm rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"
            >
              {submitting ? (
                <>
                  <span
                    className="nyrven-spinner h-4 w-4 rounded-full border-2 border-current border-t-transparent"
                    aria-hidden="true"
                  />
                  <span>Sending...</span>
                </>
              ) : recoveryCooldownSeconds > 0 ? (
                <span>Wait {formatMmSs(recoveryCooldownSeconds)}</span>
              ) : (
                <span>Send Reset Instructions</span>
              )}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-sm border-t border-light-border pt-lg font-body text-body-sm text-light-text-secondary dark:border-dark-border dark:text-dark-text-secondary">
            <span>
              Remembered your password?{' '}
              <Link to="/login" className="font-label text-accent-cyan hover:underline">
                Back to Sign In
              </Link>
            </span>
            <Link to="/reset-password" className="font-label text-label-sm text-light-text-muted hover:text-accent-cyan dark:text-dark-text-muted dark:hover:text-accent-cyan">
              Have a recovery code?
            </Link>
          </div>
        </AuthSplitShell>
      </AuthPixelCanvas>
    </PublicShell>
  );
}