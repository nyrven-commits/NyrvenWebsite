import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatMmSs, maskEmailAddress, useAuth } from '@/app/AuthProvider';
import { AuthPixelCanvas } from '@/components/shared';
import { AuthSplitShell } from '@/layouts/AuthSplitShell';
import { PublicShell } from '@/layouts/PublicShell';

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const {
    firebaseUser,
    authLoading,
    verifyCooldownSeconds,
    otpExpiresAt,
    syncOtpStatus,
    sendVerificationCode,
    verifyOtpCode,
    checkFirebaseLinkVerified,
  } = useAuth();

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [checkingLink, setCheckingLink] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [expirySecondsLeft, setExpirySecondsLeft] = useState<number>(300);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (firebaseUser) {
      void syncOtpStatus();
    }
  }, [firebaseUser, syncOtpStatus]);

  useEffect(() => {
    if (!otpExpiresAt) {
      setExpirySecondsLeft(300);
      return undefined;
    }

    const updateTimer = () => {
      const remaining = Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 1000));
      setExpirySecondsLeft(remaining);
    };

    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(interval);
  }, [otpExpiresAt]);

  const maskedEmail = firebaseUser?.email ? maskEmailAddress(firebaseUser.email) : 'your email address';
  const otpString = digits.join('');
  const isExpired = otpExpiresAt !== null && expirySecondsLeft <= 0;

  const handleDigitChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    setErrorMessage(null);

    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < chars.length && index + i < 6; i += 1) {
          next[index + i] = chars[i];
        }
        return next;
      });
      const targetIdx = Math.min(5, index + chars.length);
      inputRefs.current[targetIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = clean;
      return next;
    });

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
      return;
    }
    if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
      return;
    }
    if (e.key === 'Backspace') {
      if (digits[index]) {
        e.preventDefault();
        setDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        e.preventDefault();
        setDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
        inputRefs.current[index - 1]?.focus();
      }
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!text) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < text.length; i += 1) {
      next[i] = text[i];
    }
    setDigits(next);
    setErrorMessage(null);
    const focusIdx = Math.min(5, Math.max(0, text.length - 1));
    inputRefs.current[focusIdx]?.focus();
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (otpString.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const ok = await verifyOtpCode(otpString);
      if (ok) {
        navigate('/email-verified');
      } else {
        setErrorMessage('Incorrect verification code. Please double check your inbox.');
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to verify code. Please check your inbox and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (verifyCooldownSeconds > 0 || resending) return;
    setResending(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await sendVerificationCode();
      setDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
      if (result.delivery === 'firebase_link_fallback') {
        setStatusMessage(
          'A verification challenge and Firebase email verification link were dispatched. Next request unlocked in 20 minutes.'
        );
      } else {
        setStatusMessage(
          'A fresh 6-digit verification code has been sent to your email. Next resend unlocked in 20 minutes.'
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to send verification code right now.'
      );
    } finally {
      setResending(false);
    }
  };

  const handleRefreshLinkStatus = async () => {
    setCheckingLink(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const verified = await checkFirebaseLinkVerified();
      if (verified) {
        navigate('/email-verified');
      } else {
        setStatusMessage(
          'Email link has not been confirmed yet. Check your inbox or enter your 6-digit code above.'
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to refresh verification status right now.'
      );
    } finally {
      setCheckingLink(false);
    }
  };

  const asideContent = (
    <div className="nyrven-grid-bg flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
      <div className="flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
        <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
          Verification Policy
        </span>
        <span className="rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-sm py-0.5 font-mono text-label-sm text-accent-cyan">
          6-DIGIT OTP
        </span>
      </div>
      <ul className="flex flex-col gap-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            hourglass_bottom
          </span>
          <span>Verification codes expire after 5 minutes (05:00).</span>
        </li>
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            schedule
          </span>
          <span>Strict resend cooldown is 20 minutes (20:00) per request.</span>
        </li>
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            pin
          </span>
          <span>Maximum 5 verification attempts per challenge.</span>
        </li>
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            autorenew
          </span>
          <span>Requesting a new code invalidates the previous code.</span>
        </li>
      </ul>
    </div>
  );

  return (
    <PublicShell>
      <AuthPixelCanvas>
        <AuthSplitShell
          eyebrow="Independent Software Studio"
          headline="A space to build, explore, and create."
          description="Your NYRVEN account connects your tools, projects, activity, and personal progress in one place."
          aside={asideContent}
          cardEyebrow="/verify-email"
          cardMeta={
            <span
              className={`rounded-sm border px-sm py-0.5 font-mono text-label-sm tabular-nums ${
                isExpired
                  ? 'border-error/40 bg-error/10 text-error'
                  : 'border-accent-cyan/30 bg-accent-cyan/10 text-accent-cyan'
              }`}
            >
              {isExpired ? 'Code expired' : `Expires in ${formatMmSs(expirySecondsLeft)}`}
            </span>
          }
          cardTitle="Verify your email."
          cardDescription={`We've sent a six-digit verification code to ${maskedEmail}.`}
        >
          {!authLoading && !firebaseUser ? (
            <div className="flex flex-col gap-md rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Sign in or create an account first so we can issue a verification challenge to your email address.
              </p>
              <div className="flex flex-wrap gap-sm">
                <Link
                  to="/login"
                  className="nyrven-primary-btn inline-flex h-10 items-center justify-center rounded-md bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="nyrven-btn inline-flex h-10 items-center justify-center rounded-md border border-light-border bg-light-surface-raised px-lg font-label text-label-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                >
                  Create Account
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerify} noValidate className="flex flex-col gap-lg">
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

              {statusMessage && (
                <div
                  role="status"
                  className="flex items-start gap-sm rounded-md border border-accent-cyan/35 bg-accent-cyan/10 p-md text-body-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  <span className="material-symbols-outlined mt-0.5 text-title-md shrink-0 text-accent-cyan" aria-hidden="true">
                    info
                  </span>
                  <span>{statusMessage}</span>
                </div>
              )}

              <div className="flex flex-col gap-xs">
                <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  6-Digit Verification Code
                </label>
                <div className="grid grid-cols-6 gap-sm sm:gap-md">
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        inputRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      maxLength={1}
                      aria-label={`Verification digit ${index + 1}`}
                      value={digit}
                      onChange={(e) => handleDigitChange(index, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      onPaste={handlePaste}
                      className={`nyrven-caret-input nyrven-field-control h-13 w-full rounded-md border bg-light-background-elevated text-center font-mono text-[22px] font-bold tabular-nums text-light-on-surface focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface sm:h-14 ${
                        errorMessage
                          ? 'border-error focus:border-error'
                          : digit
                            ? 'border-accent-cyan/70 focus:border-accent-cyan'
                            : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || otpString.length !== 6}
                className="nyrven-primary-btn flex h-11 w-full items-center justify-center gap-sm rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"
              >
                {submitting ? (
                  <>
                    <span
                      className="nyrven-spinner h-4 w-4 rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <span>Verify &amp; Continue</span>
                )}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-light-border bg-light-background-elevated px-md py-sm dark:border-dark-border dark:bg-dark-background-elevated">
                <span className="font-mono text-mono-sm tabular-nums text-light-text-secondary dark:text-dark-text-secondary">
                  {verifyCooldownSeconds > 0
                    ? `Resend available in ${formatMmSs(verifyCooldownSeconds)}`
                    : "Didn't receive a code?"}
                </span>
                <button
                  type="button"
                  disabled={verifyCooldownSeconds > 0 || resending}
                  onClick={handleResend}
                  className="font-label text-label-md text-accent-cyan hover:underline disabled:cursor-not-allowed disabled:text-light-text-muted disabled:no-underline dark:disabled:text-dark-text-muted"
                >
                  {resending ? 'Sending...' : 'Resend Code'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-sm border-t border-light-border pt-md dark:border-dark-border">
                <button
                  type="button"
                  disabled={checkingLink}
                  onClick={handleRefreshLinkStatus}
                  className="inline-flex items-center gap-xs font-label text-label-sm text-light-text-secondary hover:text-accent-cyan disabled:opacity-50 dark:text-dark-text-secondary dark:hover:text-accent-cyan"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    refresh
                  </span>
                  <span>
                    {checkingLink ? 'Checking link status...' : 'Verified via email link? Refresh status'}
                  </span>
                </button>
                <Link
                  to="/login"
                  className="font-label text-label-sm text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
                >
                  Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </AuthSplitShell>
      </AuthPixelCanvas>
    </PublicShell>
  );
}