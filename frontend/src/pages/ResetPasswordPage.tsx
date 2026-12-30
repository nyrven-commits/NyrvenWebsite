import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { AuthPixelCanvas } from '@/components/shared';
import { AuthSplitShell } from '@/layouts/AuthSplitShell';
import { PublicShell } from '@/layouts/PublicShell';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const { confirmReset } = useAuth();

  const resetCode = searchParams.get('oobCode') || searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});

  const validateFields = () => {
    const errors: typeof fieldErrors = {};
    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!resetCode) {
      setErrorMessage('Recovery token is missing or invalid. Please request a new reset link.');
      return;
    }
    if (!validateFields()) return;

    setSubmitting(true);
    try {
      await confirmReset(resetCode, password);
      setSuccess(true);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to update password. The token may have expired.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const asideContent = (
    <div className="nyrven-grid-bg flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
      <div className="flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
          nyrven.id / credentials
        </span>
        <span
          className={`rounded-sm border px-sm py-0.5 font-mono text-label-sm ${
            resetCode
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-error/40 bg-error/10 text-error'
          }`}
        >
          {resetCode ? 'TOKEN VALID' : 'TOKEN MISSING'}
        </span>
      </div>
      <ul className="flex flex-col gap-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            password
          </span>
          <span>Minimum 8 characters required for credential security.</span>
        </li>
        <li className="flex items-start gap-sm">
          <span className="material-symbols-outlined mt-0.5 text-title-md text-accent-cyan" aria-hidden="true">
            key
          </span>
          <span>Recovery tokens are single-use and invalidate upon password update.</span>
        </li>
      </ul>
    </div>
  );

  return (
    <PublicShell>
      <AuthPixelCanvas>
        <AuthSplitShell
          eyebrow="Set New Password"
          headline="Secure your NYRVEN credentials."
          description="Update your password to restore access to your projects, tools, and personal progress."
          aside={asideContent}
          cardEyebrow="/reset-password"
          cardMeta={
            <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
              Credential Update
            </span>
          }
          cardTitle="Choose a new password."
          cardDescription="Enter and confirm your new password below."
        >
          {!resetCode && !success && (
            <div
              role="alert"
              className="flex items-start gap-sm rounded-md border border-error/40 bg-error/10 p-md text-body-sm text-error"
            >
              <span className="material-symbols-outlined mt-0.5 text-title-md shrink-0" aria-hidden="true">
                warning
              </span>
              <div className="flex flex-col gap-xs">
                <span>
                  This recovery link is missing an active reset token or has expired.
                </span>
                <Link to="/forgot-password" className="font-label text-label-sm underline">
                  Request a new reset link
                </Link>
              </div>
            </div>
          )}

          {success ? (
            <div className="flex flex-col gap-lg">
              <div
                role="status"
                className="flex items-start gap-sm rounded-md border border-success/35 bg-success/10 p-md text-body-sm text-light-on-surface dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined mt-0.5 text-title-md shrink-0 text-success" aria-hidden="true">
                  check_circle
                </span>
                <span>
                  Password updated successfully. You can now sign in with your new credentials.
                </span>
              </div>

              <Link
                to="/login"
                className="nyrven-primary-btn flex h-11 w-full items-center justify-center gap-sm rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span>Continue to Sign In</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </div>
          ) : (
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
                  htmlFor="reset-password"
                  className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                >
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="reset-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    aria-invalid={fieldErrors.password ? 'true' : 'false'}
                    placeholder="Minimum 8 characters"
                    className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated pl-md pr-11 font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                      fieldErrors.password
                        ? 'border-error focus:border-error'
                        : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-sm text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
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
                  htmlFor="reset-confirm"
                  className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    id="reset-confirm"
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
                    placeholder="Repeat new password"
                    className={`nyrven-caret-input nyrven-field-control h-11 w-full rounded-md border bg-light-background-elevated pl-md pr-11 font-body text-body-md text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
                      fieldErrors.confirmPassword
                        ? 'border-error focus:border-error'
                        : 'border-light-border focus:border-light-border-strong dark:border-dark-border dark:focus:border-dark-border-strong'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((p) => !p)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-sm text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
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

              <button
                type="submit"
                disabled={!resetCode || submitting}
                className="nyrven-primary-btn flex h-11 w-full items-center justify-center gap-sm rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"
              >
                {submitting ? (
                  <>
                    <span
                      className="nyrven-spinner h-4 w-4 rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                    <span>Updating password...</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </button>

              <p className="border-t border-light-border pt-lg text-center font-body text-body-sm text-light-text-secondary dark:border-dark-border dark:text-dark-text-secondary">
                <Link to="/login" className="font-label text-accent-cyan hover:underline">
                  Back to Sign In
                </Link>
              </p>
            </form>
          )}
        </AuthSplitShell>
      </AuthPixelCanvas>
    </PublicShell>
  );
}