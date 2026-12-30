import { useEffect, useState, type FormEvent } from 'react';

export interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitPassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

export function ChangePasswordModal({
  open,
  onClose,
  onSubmitPassword,
}: ChangePasswordModalProps) {
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setErrorMsg(null);
    setSaving(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open, saving]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentPw) {
      setErrorMsg('Please enter your current password.');
      return;
    }

    if (newPw.length < 8 || !/[A-Z]/.test(newPw) || !/\d/.test(newPw)) {
      setErrorMsg('New password must be at least 8 characters and include an uppercase letter and a number.');
      return;
    }

    if (newPw !== confirmPw) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }

    if (newPw === currentPw) {
      setErrorMsg('New password must be different from your current password.');
      return;
    }

    setSaving(true);
    try {
      await onSubmitPassword(currentPw, newPw);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-dark-background/80 backdrop-blur-md flex items-center justify-center p-md sm:p-2xl"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cp-modal-title"
        className="nyrven-modal-panel w-full max-w-md rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl overflow-hidden"
      >
        <div className="px-lg sm:px-2xl py-lg border-b border-light-border dark:border-dark-border flex items-start justify-between gap-md">
          <div className="flex flex-col gap-0.5">
            <h3
              id="cp-modal-title"
              className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Change Password
            </h3>
            <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Verify your current password before setting a new one.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="nyrven-btn w-8 h-8 rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border flex items-center justify-center text-light-text-muted dark:text-dark-text-muted shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-lg sm:p-2xl flex flex-col gap-lg" noValidate>
          {errorMsg && (
            <div className="p-md rounded bg-error/10 border border-error/40 font-body text-body-sm text-error">
              {errorMsg}
            </div>
          )}

          {/* Current Password */}
          <div className="flex flex-col gap-xs">
            <label
              htmlFor="cp-current"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              Current Password
            </label>
            <div className="relative flex items-center">
              <input
                type={showCurrent ? 'text' : 'password'}
                id="cp-current"
                value={currentPw}
                disabled={saving}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Enter current password"
                autoComplete="current-password"
                className="nyrven-caret-input w-full h-11 pl-md pr-11 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-accent-cyan focus-visible:ring-2 focus-visible:ring-accent-cyan"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((s) => !s)}
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                className="absolute right-2 w-8 h-8 rounded flex items-center justify-center text-light-text-muted dark:text-dark-text-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {showCurrent ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          {/* New Password */}
          <div className="flex flex-col gap-xs">
            <label
              htmlFor="cp-new"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              New Password
            </label>
            <div className="relative flex items-center">
              <input
                type={showNew ? 'text' : 'password'}
                id="cp-new"
                value={newPw}
                disabled={saving}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                className="nyrven-caret-input w-full h-11 pl-md pr-11 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-accent-cyan focus-visible:ring-2 focus-visible:ring-accent-cyan"
              />
              <button
                type="button"
                onClick={() => setShowNew((s) => !s)}
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                className="absolute right-2 w-8 h-8 rounded flex items-center justify-center text-light-text-muted dark:text-dark-text-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {showNew ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
            <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
              Min 8 chars, include uppercase &amp; a number.
            </span>
          </div>

          {/* Confirm New Password */}
          <div className="flex flex-col gap-xs">
            <label
              htmlFor="cp-confirm"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              Confirm New Password
            </label>
            <div className="relative flex items-center">
              <input
                type={showConfirm ? 'text' : 'password'}
                id="cp-confirm"
                value={confirmPw}
                disabled={saving}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                className="nyrven-caret-input w-full h-11 pl-md pr-11 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-accent-cyan focus-visible:ring-2 focus-visible:ring-accent-cyan"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((s) => !s)}
                aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                className="absolute right-2 w-8 h-8 rounded flex items-center justify-center text-light-text-muted dark:text-dark-text-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {showConfirm ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          <div className="pt-md border-t border-light-border dark:border-dark-border flex items-center justify-end gap-sm">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="nyrven-btn h-10 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="nyrven-primary-btn h-10 px-lg rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md flex items-center gap-xs disabled:opacity-50"
            >
              {saving && (
                <span
                  className="material-symbols-outlined text-title-md nyrven-spinner"
                  aria-hidden="true"
                >
                  progress_activity
                </span>
              )}
              <span>{saving ? 'Updating...' : 'Update Password'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
