import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { AuthPixelCanvas } from '@/components/shared';
import { AuthSplitShell } from '@/layouts/AuthSplitShell';
import { PublicShell } from '@/layouts/PublicShell';

export function CreateAccountPage() {
  const navigate = useNavigate();
  const { register, signInWithGoogle } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    terms?: string;
  }>({});

  const validateFields = () => {
    const errors: typeof fieldErrors = {};
    const cleanName = displayName.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      errors.displayName = 'Display name must be between 2 and 80 characters.';
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    if (!agreeTerms) {
      errors.terms = 'You must agree to the Terms of Service and Privacy Policy.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!validateFields()) return;

    setSubmitting(true);
    try {
      await register(displayName.trim(), email.trim(), password);
      navigate('/verify-email');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});
    try {
      await signInWithGoogle();
      navigate('/');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-up failed.');
      setSubmitting(false);
    }
  };

  const asideContent = (
    <div className="nyrven-grid-bg flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
      <div className="flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
        <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
          Account &amp; Credits Overview
        </span>
        <span className="rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-sm py-0.5 font-mono text-label-sm text-accent-cyan">
          TIER 1 START
        </span>
      </div>
      <ul className="flex flex-col gap-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            toll
          </span>
          <span>1,000 Daily Credits with refill-to-cap every day at 07:00 WIB.</span>
        </li>
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            mark_email_read
          </span>
          <span>Email verification is required via a 6-digit OTP challenge.</span>
        </li>
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            timer
          </span>
          <span>Verification code resend cooldown is strictly 20 minutes per request.</span>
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
          cardEyebrow="/register"
          cardMeta={
            <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
              Email Verification Required
            </span>
          }
          cardTitle="Create your account."
          cardDescription="Start your NYRVEN journey and keep your progress connected."
        >
          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogle}
            className="nyrven-btn flex h-11 w-full items-center justify-center gap-sm rounded-md border border-light-border bg-light-surface-raised px-lg font-label text-label-lg text-light-on-surface hover:border-light-border-strong disabled:opacity-50 dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface dark:hover:border-dark-border-strong"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5.04c1.9 0 3.6.66 4.95 1.94l3.7-3.7C18.42 1.18 15.48 0 12 0 7.31 0 3.25 2.69 1.27 6.6l4.32 3.35C6.6 6.84 9.08 5.04 12 5.04z"
              />
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.95 3.71-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M5.59 14.05c-.24-.71-.38-1.47-.38-2.25s.14-1.54.38-2.25L1.27 6.2C.46 7.82 0 9.66 0 11.8c0 2.14.46 3.98 1.27 5.6l4.32-3.35z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.71-2.88c-1.07.72-2.45 1.15-4.23 1.15-2.92 0-5.4-1.8-6.41-4.41l-4.32 3.35C3.25 21.31 7.31 24 12 24z"
              />
            </svg>
            <span>Sign up with Google</span>
          </button>

          <div className="flex items-center gap-md">
            <span className="h-px flex-1 bg-light-border dark:bg-dark-border" />
            <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
              or
            </span>
            <span className="h-px flex-1 bg-light-border dark:bg-dark-border" />
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-md">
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

            <div className="flex flex-col gap-xs">
              <label
                htmlFor="reg-name"
                className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Display Name
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (fieldErrors.displayName) setFieldErrors((p) => ({ ...p, displayName: undefined }));
                }}
                aria-invalid={fieldErrors.displayName ? 'true' : 'false'}
                placeholder="Alex Mercer"
                className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated px-md font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                  fieldErrors.displayName
                    ? 'border-error focus:border-error'
                    : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                }`}
              />
              {fieldErrors.displayName && (
                <p className="font-body text-body-sm text-error">{fieldErrors.displayName}</p>
              )}
            </div>

            <div className="flex flex-col gap-xs">
              <label
                htmlFor="reg-email"
                className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                }}
                aria-invalid={fieldErrors.email ? 'true' : 'false'}
                placeholder="you@domain.com"
                className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated px-md font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                  fieldErrors.email
                    ? 'border-error focus:border-error'
                    : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                }`}
              />
              {fieldErrors.email && (
                <p className="font-body text-body-sm text-error">{fieldErrors.email}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
              <div className="flex flex-col gap-xs">
                <label
                  htmlFor="reg-password"
                  className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    aria-invalid={fieldErrors.password ? 'true' : 'false'}
                    placeholder="Min. 8 chars"
                    className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated pl-md pr-10 font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                      fieldErrors.password
                        ? 'border-error focus:border-error'
                        : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-sm text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="font-body text-body-sm text-error">{fieldErrors.password}</p>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <label
                  htmlFor="reg-confirm"
                  className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="reg-confirm"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                      }
                    }}
                    aria-invalid={fieldErrors.confirmPassword ? 'true' : 'false'}
                    placeholder="Repeat password"
                    className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated pl-md pr-10 font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                      fieldErrors.confirmPassword
                        ? 'border-error focus:border-error'
                        : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((p) => !p)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-sm text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {showConfirm ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <p className="font-body text-body-sm text-error">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-xs pt-xs">
              <label className="flex cursor-pointer items-start gap-sm select-none">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => {
                    setAgreeTerms(e.target.checked);
                    if (fieldErrors.terms) setFieldErrors((p) => ({ ...p, terms: undefined }));
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-light-border bg-light-background-elevated text-accent-cyan focus:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated"
                />
                <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  I agree to the{' '}
                  <Link to="/terms" className="text-accent-cyan hover:underline">
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy" className="text-accent-cyan hover:underline">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              {fieldErrors.terms && (
                <p className="font-body text-body-sm text-error">{fieldErrors.terms}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="nyrven-primary-btn mt-xs flex h-11 w-full items-center justify-center gap-sm rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary disabled:opacity-60 dark:bg-dark-primary dark:text-dark-on-primary"
            >
              {submitting ? (
                <>
                  <span
                    className="nyrven-spinner h-4 w-4 rounded-full border-2 border-current border-t-transparent"
                    aria-hidden="true"
                  />
                  <span>Creating account...</span>
                </>
              ) : (
                <span>Create Account</span>
              )}
            </button>
          </form>

          <p className="border-t border-light-border pt-lg text-center font-body text-body-sm text-light-text-secondary dark:border-dark-border dark:text-dark-text-secondary">
            Already have an account?{' '}
            <Link to="/login" className="font-label text-accent-cyan hover:underline">
              Sign in
            </Link>
          </p>
        </AuthSplitShell>
      </AuthPixelCanvas>
    </PublicShell>
  );
}