import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { AuthPixelCanvas } from '@/components/shared';
import { AuthSplitShell } from '@/layouts/AuthSplitShell';
import { PublicShell } from '@/layouts/PublicShell';

export function SignInPage() {
  const navigate = useNavigate();
  const { signIn, signInWithGoogle } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const validateFields = () => {
    let valid = true;
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailError('Please enter a valid email address.');
      valid = false;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError('Please enter your password.');
      valid = false;
    } else {
      setPasswordError(null);
    }
    return valid;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!validateFields()) return;

    setSubmitting(true);
    try {
      await signIn(email.trim(), password, rememberMe);
      navigate('/');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Sign in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    setEmailError(null);
    setPasswordError(null);
    try {
      await signInWithGoogle();
      navigate('/');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
      setSubmitting(false);
    }
  };

  const asideContent = (
    <div className="nyrven-grid-bg flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
      <div className="flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
        <div className="flex items-center gap-sm font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
          <span className="flex items-center gap-xs" aria-hidden="true">
            <span className="h-2 w-2 rounded-sm bg-spectral-cyan" />
            <span className="h-2 w-2 rounded-sm bg-spectral-purple" />
            <span className="h-2 w-2 rounded-sm bg-spectral-magenta" />
          </span>
          <span>nyrven.id / session</span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-sm py-0.5 font-mono text-label-sm text-accent-cyan">
          <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
          ACTIVE
        </span>
      </div>
      <ul className="flex flex-col gap-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
        <li className="flex items-center gap-sm">
          <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
            schedule
          </span>
          <span>Daily credits refill to tier cap at 07:00 WIB</span>
        </li>
        <li className="flex items-center gap-sm">
          <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
            account_balance_wallet
          </span>
          <span>Purchased credits stay permanently in your wallet</span>
        </li>
        <li className="flex items-center gap-sm">
          <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
            sync
          </span>
          <span>Cross-device tool &amp; workspace history sync</span>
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
          cardEyebrow="/login"
          cardMeta={
            <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
              Account Access
            </span>
          }
          cardTitle="Welcome back."
          cardDescription="Sign in to continue your NYRVEN experience."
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
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-md">
            <span className="h-px flex-1 bg-light-border dark:bg-dark-border" />
            <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
              or
            </span>
            <span className="h-px flex-1 bg-light-border dark:bg-dark-border" />
          </div>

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

            <div className="flex flex-col gap-xs">
              <label
                htmlFor="login-email"
                className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                aria-invalid={emailError ? 'true' : 'false'}
                aria-describedby={emailError ? 'login-email-error' : undefined}
                placeholder="you@domain.com"
                className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated px-md font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                  emailError
                    ? 'border-error focus:border-error'
                    : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                }`}
              />
              {emailError && (
                <p id="login-email-error" className="font-body text-body-sm text-error">
                  {emailError}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="font-label text-label-sm text-accent-cyan hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  aria-invalid={passwordError ? 'true' : 'false'}
                  aria-describedby={passwordError ? 'login-password-error' : undefined}
                  placeholder="Enter your password"
                  className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated pl-md pr-11 font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                    passwordError
                      ? 'border-error focus:border-error'
                      : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-sm text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              {passwordError && (
                <p id="login-password-error" className="font-body text-body-sm text-error">
                  {passwordError}
                </p>
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-sm select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-light-border bg-light-background-elevated text-accent-cyan focus:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated"
              />
              <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                Remember me on this browser
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="nyrven-primary-btn flex h-11 w-full items-center justify-center gap-sm rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary disabled:opacity-60 dark:bg-dark-primary dark:text-dark-on-primary"
            >
              {submitting ? (
                <>
                  <span
                    className="nyrven-spinner h-4 w-4 rounded-full border-2 border-current border-t-transparent"
                    aria-hidden="true"
                  />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </form>

          <p className="border-t border-light-border pt-lg text-center font-body text-body-sm text-light-text-secondary dark:border-dark-border dark:text-dark-text-secondary">
            New to NYRVEN?{' '}
            <Link to="/register" className="font-label text-accent-cyan hover:underline">
              Create account
            </Link>
          </p>
        </AuthSplitShell>
      </AuthPixelCanvas>
    </PublicShell>
  );
}
