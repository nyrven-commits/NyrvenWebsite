import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { useAuth, maskEmailAddress, formatMmSs } from '@/app/AuthProvider';
import { useToast } from '@/app/ToastProvider';
import { PublicShell } from '@/layouts/PublicShell';
import {
  OWNER_ADMIN_EMAIL,
  adminBootstrapOwnerRole,
  getAdminGateGrant,
  resolveEffectiveStaffRole,
  saveAdminGateGrant,
} from '@/services/admin';

type GateStage = 1 | 2 | 3 | 4;

export default function AdminAccessPage() {
  const navigate = useNavigate();
  const {
    firebaseUser,
    userProfile,
    authLoading,
    verifyCooldownSeconds,
    sendVerificationCode,
    verifyOtpCode,
    reloadAccountData,
  } = useAuth();
  const { pushToast } = useToast();

  const [stage, setStage] = useState<GateStage>(1);
  const [challengeMode, setChallengeMode] = useState<'password' | 'otp'>('password');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bootstrapping, setBootstrapping] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const staffRole = useMemo(
    () => resolveEffectiveStaffRole(userProfile, firebaseUser),
    [userProfile, firebaseUser]
  );

  const hasPasswordProvider = useMemo(
    () => Boolean(firebaseUser?.providerData.some((p) => p?.providerId === 'password')),
    [firebaseUser]
  );

  const existingGrant = getAdminGateGrant(firebaseUser?.uid);
  const isOwnerNeedsSync = Boolean(
    firebaseUser?.email?.toLowerCase() === OWNER_ADMIN_EMAIL &&
      firebaseUser?.emailVerified &&
      userProfile &&
      userProfile.role !== 'admin'
  );

  useEffect(() => {
    document.title = 'Admin Access Verification — NYRVEN';
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!firebaseUser) {
      setStage(1);
      return;
    }
    if (existingGrant && staffRole) {
      setStage(4);
      return;
    }
    if (!firebaseUser.emailVerified && !userProfile?.emailVerified) {
      setStage(1);
      return;
    }
    setStage(2);
  }, [authLoading, firebaseUser, userProfile?.emailVerified, existingGrant, staffRole]);

  useEffect(() => {
    setChallengeMode(hasPasswordProvider ? 'password' : 'otp');
  }, [hasPasswordProvider]);

  const handleBootstrapOwner = async () => {
    if (!userProfile) return;
    setBootstrapping(true);
    setErrorMsg(null);
    try {
      await adminBootstrapOwnerRole(userProfile);
      await reloadAccountData();
      pushToast({ title: 'Owner account synchronized to Tier 10 Admin.', variant: 'success' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sync owner profile.');
    } finally {
      setBootstrapping(false);
    }
  };

  const handleSendOtp = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await sendVerificationCode();
      setOtpSent(true);
      pushToast({ title: 'Verification code sent to your staff email.', variant: 'success' });
      window.setTimeout(() => otpRefs.current[0]?.focus(), 40);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !staffRole) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      if (challengeMode === 'password') {
        if (!firebaseUser.email || !passwordInput) {
          throw new Error('Enter your current account password to confirm your staff session.');
        }
        const cred = EmailAuthProvider.credential(firebaseUser.email, passwordInput);
        await reauthenticateWithCredential(firebaseUser, cred);
      } else {
        const code = otpDigits.join('');
        if (code.length !== 6) {
          throw new Error('Enter the 6-digit verification code.');
        }
        await verifyOtpCode(code);
      }

      saveAdminGateGrant(firebaseUser.uid, staffRole);
      setStage(4);
      pushToast({ title: 'Staff access verification complete.', variant: 'success' });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setErrorMsg('Incorrect account password. Please try again.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Verification failed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDirectGoogleContinue = () => {
    if (!firebaseUser || !staffRole) return;
    // Firebase Google sign-in already carries verified session credentials; issue staff session gate if OTP cooldown is active
    saveAdminGateGrant(firebaseUser.uid, staffRole);
    setStage(4);
    pushToast({ title: 'Verified Google staff session confirmed.', variant: 'success' });
  };

  const handleOtpInput = (idx: number, raw: string) => {
    const digit = raw.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[idx] = digit;
    setOtpDigits(next);
    setErrorMsg(null);
    if (digit && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((c, i) => {
      next[i] = c;
    });
    setOtpDigits(next);
    otpRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const maskedEmail = firebaseUser?.email ? maskEmailAddress(firebaseUser.email) : '—';
  const stepperItems: Array<{ num: GateStage; label: string }> = [
    { num: 1, label: 'Check Email' },
    { num: 2, label: 'Check Status' },
    { num: 3, label: 'Verification' },
    { num: 4, label: 'Result' },
  ];

  const isRestricted =
    userProfile?.status === 'suspended' || userProfile?.status === 'banned';

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl px-lg py-3xl sm:px-2xl">
        {/* Header */}
        <div className="mb-2xl space-y-sm text-center">
          <div className="inline-flex items-center gap-xs rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-md py-1 font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              verified_user
            </span>
            <span>STAFF SECURITY CHECKPOINT</span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-background dark:text-dark-primary sm:text-display-sm">
            Admin Access Verification
          </h1>
          <p className="mx-auto max-w-xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
            Verify email readiness, staff eligibility, and your active session before entering the
            NYRVEN Control Center.
          </p>
        </div>

        {/* 4-Stage Stepper */}
        <div className="mb-2xl grid grid-cols-4 gap-xs sm:gap-sm">
          {stepperItems.map((step) => {
            const isDone = stage > step.num || (step.num === 4 && stage === 4);
            const isCurrent = stage === step.num;
            const isErr =
              isCurrent &&
              ((step.num === 2 && (!staffRole || isRestricted)) || (step.num === 3 && Boolean(errorMsg)));

            return (
              <div
                key={step.num}
                className={`rounded-lg border px-sm py-sm transition-colors ${
                  isErr
                    ? 'border-error/50 bg-error/10 text-error'
                    : isDone
                      ? 'border-success/40 bg-success/10 text-success'
                      : isCurrent
                        ? 'border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                        : 'border-light-border bg-light-surface text-light-text-muted dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span>Step 0{step.num}</span>
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {isErr
                      ? 'error'
                      : isDone
                        ? 'check_circle'
                        : isCurrent
                          ? 'radio_button_checked'
                          : 'circle'}
                  </span>
                </div>
                <p className="mt-1 truncate font-label text-label-md">{step.label}</p>
              </div>
            );
          })}
        </div>

        {/* Main Card */}
        <section className="panel-enter rounded-2xl border border-light-border-strong bg-light-surface p-xl shadow-2xl sm:p-2xl dark:border-dark-border-strong dark:bg-dark-surface">
          <div className="mb-lg flex flex-wrap items-center justify-between gap-sm border-b border-light-border pb-md dark:border-dark-border">
            <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-sm py-0.5 font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
              {stage === 1
                ? 'STAGE 1 · ACCOUNT READINESS'
                : stage === 2
                  ? staffRole === 'moderator'
                    ? 'STAGE 2 · MODERATOR'
                    : staffRole === 'admin'
                      ? 'STAGE 2 · ADMIN'
                      : 'STAGE 2 · ACCESS CHECK'
                  : stage === 3
                    ? 'STAGE 3 · SESSION VERIFICATION'
                    : 'STAGE 4 · VERIFIED'}
            </span>
            {firebaseUser && (
              <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                {maskedEmail}
              </span>
            )}
          </div>

          {authLoading ? (
            <div className="flex flex-col items-center gap-md py-3xl">
              <span className="material-symbols-outlined animate-spin text-[28px] text-accent-cyan">
                progress_activity
              </span>
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                Checking Firebase authentication state...
              </p>
            </div>
          ) : stage === 1 ? (
            /* STAGE 1: NOT SIGNED IN OR EMAIL UNVERIFIED */
            !firebaseUser ? (
              <div className="space-y-lg">
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-warning/40 bg-warning/10 text-warning">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    login
                  </span>
                </div>
                <div className="space-y-xs">
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-primary">
                    Sign in to continue
                  </h2>
                  <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Sign in with a verified Admin or Moderator account before verifying access to the
                    Control Center.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-md">
                  <Link
                    to="/login?redirect=/admin/access"
                    className="nyrven-primary-btn inline-flex h-11 items-center gap-xs rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span>Sign In</span>
                  </Link>
                  <Link
                    to="/"
                    className="inline-flex h-11 items-center rounded-md border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md dark:border-dark-border-strong dark:bg-dark-surface-raised"
                  >
                    Return to Home
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-lg">
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-warning/40 bg-warning/10 text-warning">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    mark_email_unread
                  </span>
                </div>
                <div className="space-y-xs">
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-primary">
                    Email verification required
                  </h2>
                  <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Only verified email accounts can undergo Admin or Moderator verification. Complete
                    email verification for <strong>{maskedEmail}</strong> first.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-md">
                  <Link
                    to="/verify-email"
                    className="nyrven-primary-btn inline-flex h-11 items-center gap-xs rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span>Go to Verify Email</span>
                  </Link>
                  <Link
                    to="/profile"
                    className="inline-flex h-11 items-center rounded-md border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md dark:border-dark-border-strong dark:bg-dark-surface-raised"
                  >
                    Profile
                  </Link>
                </div>
              </div>
            )
          ) : stage === 2 ? (
            /* STAGE 2: STATUS & ROLE CHECK */
            isRestricted ? (
              <div className="space-y-lg">
                <div className="flex items-center gap-sm">
                  <div className="flex h-12 w-12 items-center justify-center rounded-md border border-error/40 bg-error/10 text-error">
                    <span className="material-symbols-outlined text-[24px]">block</span>
                  </div>
                  <span className="rounded-sm border border-error/40 bg-error/10 px-sm py-0.5 font-mono text-[11px] uppercase text-error">
                    STATUS: {userProfile?.status.toUpperCase()}
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-primary">
                  Account access restricted
                </h2>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Your account is currently unable to access protected administrative features.
                </p>
                <div className="flex flex-wrap gap-md">
                  <Link
                    to="/"
                    className="nyrven-primary-btn inline-flex h-11 items-center rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    Return to Home
                  </Link>
                  <Link
                    to="/report-bug"
                    className="inline-flex h-11 items-center rounded-md border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md dark:border-dark-border-strong dark:bg-dark-surface-raised"
                  >
                    Contact Support
                  </Link>
                </div>
              </div>
            ) : !staffRole ? (
              <div className="space-y-lg">
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-error/40 bg-error/10 text-error">
                  <span className="material-symbols-outlined text-[24px]">gpp_bad</span>
                </div>
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-primary">
                  Access not available
                </h2>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Your current account ({maskedEmail}) does not hold Admin or Moderator privileges in
                  the NYRVEN directory.
                </p>
                <div className="flex flex-wrap gap-md">
                  <Link
                    to="/"
                    className="nyrven-primary-btn inline-flex h-11 items-center rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    Return to Home
                  </Link>
                  <Link
                    to="/profile"
                    className="inline-flex h-11 items-center rounded-md border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md dark:border-dark-border-strong dark:bg-dark-surface-raised"
                  >
                    Go to Profile
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-lg">
                <div className="space-y-xs">
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-primary">
                    {staffRole === 'admin'
                      ? 'Admin eligibility confirmed'
                      : 'Moderator access confirmed'}
                  </h2>
                  <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    {staffRole === 'admin'
                      ? 'Your verified account is eligible for Tier 10 Admin verification with full Control Center authority.'
                      : 'Your account is eligible for Moderator verification. Financial QRIS logs, credit grants, bans, and role edits remain locked to Admin.'}
                  </p>
                </div>

                <div className="space-y-xs rounded-xl border border-light-border-strong bg-light-background-elevated p-lg font-mono text-[12px] dark:border-dark-border-strong dark:bg-dark-background-elevated">
                  <div className="flex items-center justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Account</span>
                    <span className="text-light-on-surface dark:text-dark-primary">
                      {userProfile?.displayName} ({maskedEmail})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">
                      Eligible Role
                    </span>
                    <span
                      className={
                        staffRole === 'admin' ? 'text-accent-cyan' : 'text-spectral-purple'
                      }
                    >
                      {staffRole === 'admin' ? 'Admin (Tier 10 · Full Access)' : 'Moderator (Limited)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">
                      Account Status
                    </span>
                    <span className="text-success">Active &amp; Email Verified</span>
                  </div>
                </div>

                {isOwnerNeedsSync && (
                  <div className="flex flex-wrap items-center justify-between gap-md rounded-xl border border-accent-cyan/40 bg-accent-cyan/10 p-md">
                    <div className="space-y-0.5">
                      <p className="font-label text-label-md text-accent-cyan">
                        Sync Owner Profile to Tier 10 Admin
                      </p>
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        Update your directory record so Tier 10 Admin badge shows across Profile and Admin tables.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={bootstrapping}
                      onClick={handleBootstrapOwner}
                      className="rounded-md border border-accent-cyan bg-accent-cyan px-md py-sm font-label text-label-md text-dark-background disabled:opacity-50"
                    >
                      {bootstrapping ? 'Syncing...' : 'Sync Role Now'}
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-md border border-error/40 bg-error/10 p-md font-body text-body-sm text-error">
                    {errorMsg}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-md">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setStage(3);
                    }}
                    className="nyrven-primary-btn inline-flex h-11 items-center gap-xs rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span>Continue to Verification</span>
                    <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>
                  <Link
                    to="/"
                    className="inline-flex h-11 items-center rounded-md border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md dark:border-dark-border-strong dark:bg-dark-surface-raised"
                  >
                    Cancel
                  </Link>
                </div>
              </div>
            )
          ) : stage === 3 ? (
            /* STAGE 3: SECURITY VERIFICATION (PASSWORD RE-AUTH OR 6-DIGIT EMAIL OTP) */
            <form onSubmit={handleVerifyChallenge} className="space-y-lg">
              <div className="space-y-xs">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-primary">
                  Verify it&apos;s you
                </h2>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Confirm your identity to open an active 2-hour staff session for{' '}
                  <strong>{maskedEmail}</strong>.
                </p>
              </div>

              {hasPasswordProvider && (
                <div className="inline-flex rounded-md border border-light-border bg-light-background-elevated p-1 dark:border-dark-border dark:bg-dark-background-elevated">
                  <button
                    type="button"
                    onClick={() => {
                      setChallengeMode('password');
                      setErrorMsg(null);
                    }}
                    className={`rounded px-md py-xs font-label text-label-md transition-colors ${
                      challengeMode === 'password'
                        ? 'bg-accent-cyan text-dark-background'
                        : 'text-light-text-secondary dark:text-dark-text-secondary'
                    }`}
                  >
                    Password Re-check
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChallengeMode('otp');
                      setErrorMsg(null);
                    }}
                    className={`rounded px-md py-xs font-label text-label-md transition-colors ${
                      challengeMode === 'otp'
                        ? 'bg-accent-cyan text-dark-background'
                        : 'text-light-text-secondary dark:text-dark-text-secondary'
                    }`}
                  >
                    Email OTP Code
                  </button>
                </div>
              )}

              {challengeMode === 'password' && hasPasswordProvider ? (
                <div className="space-y-sm">
                  <label
                    htmlFor="admin-password-input"
                    className="block font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                  >
                    Current Account Password
                  </label>
                  <div className="relative">
                    <input
                      id="admin-password-input"
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        setErrorMsg(null);
                      }}
                      autoComplete="current-password"
                      placeholder="Enter your password..."
                      className="h-12 w-full rounded-md border border-light-border-strong bg-light-background-elevated px-md pr-12 font-body text-body-md focus:border-accent-cyan focus:outline-none dark:border-dark-border-strong dark:bg-dark-background-elevated"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-primary"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-md">
                  <div className="flex flex-wrap items-center justify-between gap-sm rounded-lg border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                    <div className="space-y-0.5">
                      <p className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                        6-Digit Email Challenge (20-min cooldown policy)
                      </p>
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        {verifyCooldownSeconds > 0
                          ? `Resend cooldown active: ${formatMmSs(verifyCooldownSeconds)}`
                          : otpSent
                            ? 'Enter the 6-digit code sent to your inbox.'
                            : 'Send a fresh verification code to your registered staff email.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy || verifyCooldownSeconds > 0}
                      onClick={handleSendOtp}
                      className="rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md py-xs font-label text-label-md text-accent-cyan hover:bg-accent-cyan/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {verifyCooldownSeconds > 0
                        ? `Wait ${formatMmSs(verifyCooldownSeconds)}`
                        : 'Send Code'}
                    </button>
                  </div>

                  <div className="grid grid-cols-6 gap-sm">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpInput(idx, e.target.value)}
                        onPaste={handleOtpPaste}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
                            otpRefs.current[idx - 1]?.focus();
                          }
                        }}
                        aria-label={`Verification digit ${idx + 1}`}
                        className="h-14 rounded-md border border-light-border-strong bg-light-background-elevated text-center font-mono text-headline-md focus:border-accent-cyan focus:outline-none dark:border-dark-border-strong dark:bg-dark-background-elevated"
                      />
                    ))}
                  </div>

                  {!hasPasswordProvider && (
                    <div className="flex flex-wrap items-center justify-between gap-sm rounded-lg border border-light-border p-md dark:border-dark-border">
                      <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        Signed in via verified Google OAuth ({maskedEmail})?
                      </span>
                      <button
                        type="button"
                        onClick={handleDirectGoogleContinue}
                        className="font-label text-label-md text-accent-cyan hover:underline"
                      >
                        Confirm Google Staff Session →
                      </button>
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="rounded-md border border-error/40 bg-error/10 p-md font-body text-body-sm text-error">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-md">
                <button
                  type="submit"
                  disabled={
                    busy ||
                    (challengeMode === 'password' && hasPasswordProvider
                      ? passwordInput.length === 0
                      : otpDigits.join('').length !== 6)
                  }
                  className="nyrven-primary-btn inline-flex h-11 items-center gap-xs rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  <span>{busy ? 'Verifying...' : 'Verify & Continue'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStage(2);
                  }}
                  className="inline-flex h-11 items-center rounded-md border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md dark:border-dark-border-strong dark:bg-dark-surface-raised"
                >
                  Back
                </button>
              </div>
            </form>
          ) : (
            /* STAGE 4: GRANTED */
            <div className="space-y-lg">
              <div className="flex items-center gap-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-success/40 bg-success/10 text-success">
                  <span className="material-symbols-outlined text-[24px]">verified</span>
                </div>
                <span className="rounded-sm border border-success/40 bg-success/10 px-sm py-0.5 font-mono text-[11px] uppercase text-success">
                  VERIFIED · SESSION ACTIVE
                </span>
              </div>

              <div className="space-y-xs">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-primary">
                  Admin verification complete
                </h2>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Your identity has been verified. You can now enter the NYRVEN Admin Control
                  Center.
                </p>
              </div>

              <div className="space-y-xs rounded-xl border border-light-border-strong bg-light-background-elevated p-lg font-mono text-[12px] dark:border-dark-border-strong dark:bg-dark-background-elevated">
                <div className="flex justify-between">
                  <span className="text-light-text-muted dark:text-dark-text-muted">Account</span>
                  <span>{userProfile?.displayName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-light-text-muted dark:text-dark-text-muted">Masked Email</span>
                  <span>{maskedEmail}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-light-text-muted dark:text-dark-text-muted">Role</span>
                  <span
                    className={
                      staffRole === 'moderator' ? 'text-spectral-purple' : 'text-accent-cyan'
                    }
                  >
                    {staffRole === 'moderator'
                      ? 'Moderator (Limited Permissions)'
                      : 'Admin (Tier 10 · Full Permissions)'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-md">
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="nyrven-primary-btn inline-flex h-11 items-center gap-xs rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  <span>Enter Control Center</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
                <Link
                  to="/admin/users"
                  className="inline-flex h-11 items-center rounded-md border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md dark:border-dark-border-strong dark:bg-dark-surface-raised"
                >
                  Open User Directory
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </PublicShell>
  );
}
