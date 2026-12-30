import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { AuthUser } from '@/types/auth';
import { DISPLAY_NAME_COOLDOWN_MS, formatWibDateTime } from '@/data/tiers';

export interface EditProfileModalProps {
  open: boolean;
  userProfile: AuthUser;
  focusField?: 'displayName' | 'bio';
  onClose: () => void;
  onOpenPhotoEditor: (currentPhoto: string | undefined, onApply: (dataUrl: string) => void) => void;
  onSaveProfile: (input: { displayName?: string; bio?: string; photoURL?: string }) => Promise<void>;
}

const BIO_MAX = 500;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase();
  return 'NY';
}

export function EditProfileModal({
  open,
  userProfile,
  focusField,
  onClose,
  onOpenPhotoEditor,
  onSaveProfile,
}: EditProfileModalProps) {
  const [displayName, setDisplayName] = useState(userProfile.displayName);
  const [bio, setBio] = useState(userProfile.bio || '');
  const [draftPhotoUrl, setDraftPhotoUrl] = useState<string>(userProfile.photoURL || '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmNameOpen, setConfirmNameOpen] = useState(false);

  const bioInputRef = useRef<HTMLTextAreaElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const cooldownUnlockMs = useMemo(() => {
    if (!userProfile.displayNameChangedAtMs) return null;
    const unlock = userProfile.displayNameChangedAtMs + DISPLAY_NAME_COOLDOWN_MS;
    return unlock > Date.now() ? unlock : null;
  }, [userProfile.displayNameChangedAtMs]);

  const isNameLocked = cooldownUnlockMs !== null;
  const initials = getInitials(displayName || userProfile.displayName);

  useEffect(() => {
    if (!open) return;
    setDisplayName(userProfile.displayName);
    setBio(userProfile.bio || '');
    setDraftPhotoUrl(userProfile.photoURL || '');
    setErrorMsg(null);
    setSaving(false);
    setConfirmNameOpen(false);

    const timer = window.setTimeout(() => {
      if (focusField === 'bio') {
        bioInputRef.current?.focus();
      } else if (!isNameLocked) {
        nameInputRef.current?.focus();
      }
    }, 40);
    return () => window.clearTimeout(timer);
  }, [focusField, isNameLocked, open, userProfile.bio, userProfile.displayName, userProfile.photoURL]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (confirmNameOpen) {
          setConfirmNameOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmNameOpen, onClose, open, saving]);

  if (!open) return null;

  const commitSave = async () => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const trimmedName = displayName.trim();
      const trimmedBio = bio.trim();
      await onSaveProfile({
        displayName: isNameLocked ? userProfile.displayName : trimmedName,
        bio: trimmedBio,
        photoURL: draftPhotoUrl,
      });
      setConfirmNameOpen(false);
      onClose();
    } catch (err) {
      setConfirmNameOpen(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = displayName.trim();
    if (!isNameLocked && (trimmedName.length < 2 || trimmedName.length > 80)) {
      setErrorMsg('Display name must be between 2 and 80 characters.');
      return;
    }

    if (bio.trim().length > BIO_MAX) {
      setErrorMsg(`Bio must be ${BIO_MAX} characters or fewer.`);
      return;
    }

    if (!isNameLocked && trimmedName !== userProfile.displayName) {
      setConfirmNameOpen(true);
      return;
    }

    void commitSave();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-dark-background/80 backdrop-blur-md flex items-center justify-center p-md sm:p-2xl"
        onClick={(e) => {
          if (e.target === e.currentTarget && !saving) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-modal-title"
          className="nyrven-modal-panel w-full max-w-xl max-h-[88vh] rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-lg sm:px-2xl py-lg border-b border-light-border dark:border-dark-border flex items-start justify-between gap-md shrink-0">
            <div className="flex flex-col gap-0.5">
              <h3
                id="edit-modal-title"
                className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Edit Profile
              </h3>
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                Manage your public profile information.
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

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0" noValidate>
            <div className="p-lg sm:p-2xl flex flex-col gap-xl overflow-y-auto">
              {errorMsg && (
                <div className="p-md rounded bg-error/10 border border-error/40 font-body text-body-sm text-error">
                  {errorMsg}
                </div>
              )}

              {/* Profile Photo */}
              <div className="flex flex-col gap-sm pb-lg border-b border-light-border dark:border-dark-border">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Profile Photo
                </span>
                <div className="flex flex-wrap items-center justify-between gap-lg">
                  <div className="flex items-center gap-md">
                    <div className="w-16 h-16 rounded-lg bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong flex items-center justify-center overflow-hidden shrink-0">
                      {draftPhotoUrl ? (
                        <img
                          src={draftPhotoUrl}
                          alt="Avatar preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-display text-title-lg text-light-on-surface dark:text-dark-primary">
                          {initials}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        {draftPhotoUrl ? 'Custom Studio Photo' : 'Initials Avatar'}
                      </span>
                      <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                        Square crop with circular preview across NYRVEN.
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-xs shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPhotoEditor(draftPhotoUrl || undefined, (newUrl) =>
                          setDraftPhotoUrl(newUrl)
                        )
                      }
                      className="nyrven-btn h-9 px-md rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-xs"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        photo_camera
                      </span>
                      <span>Change Photo</span>
                    </button>
                    {draftPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setDraftPhotoUrl('')}
                        className="nyrven-btn h-9 px-sm rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border font-label text-label-sm text-light-text-secondary dark:text-dark-text-secondary hover:text-error"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Display Name */}
              <div className="flex flex-col gap-xs pb-lg border-b border-light-border dark:border-dark-border">
                <div className="flex items-center justify-between gap-sm">
                  <label
                    htmlFor="edit-display-name"
                    className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                  >
                    Display Name
                  </label>
                  {isNameLocked && (
                    <span className="inline-flex items-center gap-1 px-sm py-0.5 rounded-sm bg-warning/10 border border-warning/40 font-mono text-label-sm text-warning">
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                        lock
                      </span>
                      <span>COOLDOWN ACTIVE</span>
                    </span>
                  )}
                </div>
                <input
                  ref={nameInputRef}
                  type="text"
                  id="edit-display-name"
                  value={displayName}
                  disabled={isNameLocked || saving}
                  maxLength={80}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="nyrven-caret-input h-11 px-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-accent-cyan focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:opacity-60 disabled:cursor-not-allowed"
                />
                {!isNameLocked ? (
                  <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                    Your display name can be changed once every 14 days.
                  </p>
                ) : (
                  <p className="font-mono text-label-sm text-warning">
                    You can change your display name again on{' '}
                    {formatWibDateTime(cooldownUnlockMs)}.
                  </p>
                )}
              </div>

              {/* Bio */}
              <div className="flex flex-col gap-xs pb-lg border-b border-light-border dark:border-dark-border">
                <div className="flex items-center justify-between gap-sm">
                  <label
                    htmlFor="edit-bio-input"
                    className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                  >
                    Bio{' '}
                    <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                      (Optional)
                    </span>
                  </label>
                  <span
                    className={`font-mono text-label-sm tabular-nums ${
                      bio.length > BIO_MAX
                        ? 'text-error'
                        : 'text-light-text-muted dark:text-dark-text-muted'
                    }`}
                  >
                    {bio.length} / {BIO_MAX} characters
                  </span>
                </div>
                <textarea
                  ref={bioInputRef}
                  id="edit-bio-input"
                  rows={3}
                  value={bio}
                  maxLength={BIO_MAX}
                  disabled={saving}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell people a little about yourself..."
                  className="nyrven-caret-input p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-accent-cyan focus-visible:ring-2 focus-visible:ring-accent-cyan resize-y"
                />
                <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                  Supports multiline text up to {BIO_MAX} characters.
                </span>
              </div>

              {/* Read-only Email */}
              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between gap-sm">
                  <span className="font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary">
                    Email Address
                  </span>
                  {userProfile.emailVerified ? (
                    <span className="inline-flex items-center gap-1 px-sm py-0.5 rounded-sm bg-success/10 border border-success/30 font-mono text-label-sm text-success">
                      VERIFIED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-sm py-0.5 rounded-sm bg-warning/10 border border-warning/40 font-mono text-label-sm text-warning">
                      UNVERIFIED
                    </span>
                  )}
                </div>
                <div className="h-11 px-md rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border flex items-center justify-between font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted">
                  <span className="truncate">{userProfile.email}</span>
                  <span className="inline-flex items-center gap-1 text-label-sm shrink-0">
                    <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                      lock
                    </span>
                    <span>Read-only</span>
                  </span>
                </div>
                <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                  Email cannot be changed through NYRVEN Profile settings.
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="px-lg sm:px-2xl py-lg border-t border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated flex items-center justify-end gap-sm shrink-0">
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
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Confirm Display Name Change Sub-Dialog */}
      {confirmNameOpen && (
        <div
          className="fixed inset-0 z-[70] bg-dark-background/85 backdrop-blur-md flex items-center justify-center p-md sm:p-2xl"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setConfirmNameOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-name-title"
            className="nyrven-modal-panel w-full max-w-md rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl p-2xl flex flex-col gap-lg"
          >
            <div className="flex items-start gap-md">
              <span
                className="material-symbols-outlined text-headline-md text-warning shrink-0"
                aria-hidden="true"
              >
                schedule
              </span>
              <div className="flex flex-col gap-xs">
                <h3
                  id="confirm-name-title"
                  className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Confirm Display Name Change
                </h3>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  After this change, you will need to wait 14 days before changing your display name
                  again.
                </p>
                <div className="mt-xs px-md py-sm rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface">
                  New name: <strong className="text-accent-cyan">{displayName.trim()}</strong>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-sm pt-sm border-t border-light-border dark:border-dark-border">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmNameOpen(false)}
                className="nyrven-btn h-10 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-label text-label-md"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void commitSave()}
                className="nyrven-primary-btn h-10 px-lg rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md flex items-center gap-xs"
              >
                {saving && (
                  <span
                    className="material-symbols-outlined text-title-md nyrven-spinner"
                    aria-hidden="true"
                  >
                    progress_activity
                  </span>
                )}
                <span>{saving ? 'Updating...' : 'Confirm Change'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
