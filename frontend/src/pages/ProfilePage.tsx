import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { PublicShell } from '@/layouts/PublicShell';
import { ScrollProgressBar } from '@/components/shared';
import { EditProfileModal } from '@/components/profile/EditProfileModal';
import { PhotoEditorModal } from '@/components/profile/PhotoEditorModal';
import { ChangePasswordModal } from '@/components/profile/ChangePasswordModal';
import { uploadAvatarToImageKit } from '@/services/imagekit';
import {
  formatCountdownHm,
  formatWibDateTime,
  getNextTierByLevel,
  getSecondsUntilNextWibReset,
  getTierByLevel,
} from '@/data/tiers';
import type { PurchaseRecord, ToolActivityRecord, UserAnnouncement } from '@/types/auth';

type DrawerView =
  | { kind: 'all-activity' }
  | { kind: 'purchase-history' }
  | { kind: 'announcements' }
  | { kind: 'sessions' }
  | { kind: 'activity-item'; item: ToolActivityRecord }
  | { kind: 'purchase-item'; item: PurchaseRecord }
  | { kind: 'announcement-item'; item: UserAnnouncement };

function getTierIcon(tierLevel: number): string {
  switch (tierLevel) {
    case 1:
      return 'rocket_launch';
    case 2:
      return 'explore';
    case 3:
      return 'construction';
    case 4:
      return 'handyman';
    case 5:
      return 'code';
    case 6:
      return 'engineering';
    case 7:
      return 'architecture';
    case 8:
      return 'lightbulb';
    case 9:
      return 'military_tech';
    default:
      return 'all_inclusive';
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase();
  return 'NY';
}

function formatWibDateOnly(ms: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

function formatIdr(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

export default function ProfilePage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const {
    firebaseUser,
    userProfile,
    authLoading,
    activities,
    purchases,
    announcements,
    accountDataLoading,
    markAnnouncementRead,
    updateUserProfile,
    changeUserPassword,
    signOutUser,
  } = useAuth();

  usePageMotion(pageRef, [Boolean(userProfile), authLoading]);

  const [countdownSeconds, setCountdownSeconds] = useState<number>(() =>
    getSecondsUntilNextWibReset()
  );
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editFocusField, setEditFocusField] = useState<'displayName' | 'bio'>('displayName');
  const [photoModalState, setPhotoModalState] = useState<{
    open: boolean;
    initialUrl?: string;
    onApply?: (dataUrl: string) => void;
  }>({ open: false });
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [drawerView, setDrawerView] = useState<DrawerView | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdownSeconds(getSecondsUntilNextWibReset());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!drawerView && !signOutOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (signOutOpen && !signingOut) setSignOutOpen(false);
        else if (drawerView) setDrawerView(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerView, signOutOpen, signingOut]);

  const isAdminUnlimited = Boolean(
    userProfile && (userProfile.tier >= 10 || userProfile.role === 'admin')
  );
  const tierInfo = useMemo(
    () => (userProfile ? getTierByLevel(userProfile.tier) : getTierByLevel(1)),
    [userProfile]
  );
  const nextTier = useMemo(
    () => (userProfile ? getNextTierByLevel(userProfile.tier) : null),
    [userProfile]
  );

  const xpProgress = useMemo(() => {
    if (!userProfile || userProfile.tier >= 10) {
      return { xp: userProfile?.xp ?? 0, percent: 100, remaining: 0 };
    }
    const xp = Math.max(0, userProfile.xp ?? 0);
    if (!nextTier) {
      return { xp, percent: 100, remaining: 0 };
    }
    const span = Math.max(1, nextTier.minXp - tierInfo.minXp);
    const earnedInTier = Math.max(0, xp - tierInfo.minXp);
    const percent = Math.min(100, Math.max(0, Number(((earnedInTier / span) * 100).toFixed(1))));
    const remaining = Math.max(0, nextTier.minXp - xp);
    return { xp, percent, remaining };
  }, [nextTier, tierInfo.minXp, userProfile]);

  const activityStats = useMemo(() => {
    const total = activities.length;
    const successful = activities.filter((a) => a.status === 'completed').length;
    const sevenDaysAgo = Date.now() - 7 * 86_400_000;
    const recent7d = activities.filter((a) => a.createdAtMs >= sevenDaysAgo).length;
    const successRate = total > 0 ? ((successful / total) * 100).toFixed(1) : '0.0';
    return { total, successful, recent7d, successRate };
  }, [activities]);

  const unreadAnnouncementsCount = useMemo(
    () => announcements.filter((a) => !a.read).length,
    [announcements]
  );

  const hasPasswordProvider = useMemo(() => {
    if (firebaseUser) {
      return firebaseUser.providerData.some((p) => p?.providerId === 'password');
    }
    return userProfile?.authProvider === 'password';
  }, [firebaseUser, userProfile?.authProvider]);

  const handleOpenBuyCredits = () => {
    navigate('/wallet/buy');
  };

  const handleSaveDirectPhoto = async (dataUrl: string) => {
    const fileSlug = (userProfile?.uid || 'member').slice(0, 16);
    const uploaded = await uploadAvatarToImageKit(dataUrl, `avatar-${fileSlug}.jpg`);
    await updateUserProfile({ photoURL: uploaded.url });
    pushToast({
      title: 'Profile photo updated',
      description:
        uploaded.provider === 'imagekit'
          ? 'Uploaded securely via ImageKit CDN and saved to your profile.'
          : 'Saved to your profile (ImageKit env keys not configured in this preview).',
      variant: 'success',
    });
  };

  const handleOpenAnnouncement = (ann: UserAnnouncement) => {
    if (!ann.read) {
      void markAnnouncementRead(ann.id);
    }
    setDrawerView({ kind: 'announcement-item', item: { ...ann, read: true } });
  };

  const handleConfirmSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
      setSignOutOpen(false);
      pushToast({
        title: 'Signed out',
        description: 'You have been signed out of NYRVEN.',
        variant: 'info',
      });
      navigate('/');
    } finally {
      setSigningOut(false);
    }
  };

  const initials = getInitials(userProfile?.displayName || 'NYRVEN');
  const dailyCap = userProfile ? Math.max(1, userProfile.dailyCap || tierInfo.dailyCap) : 1000;
  const dailyCredits = userProfile?.dailyCredits ?? 0;
  const dailyPct = isAdminUnlimited
    ? 100
    : Math.min(100, Math.max(0, Math.round((dailyCredits / dailyCap) * 100)));
  const lastUpdatedMs = userProfile?.updatedAtMs || userProfile?.createdAtMs || Date.now();

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div ref={pageRef} className="nyrven-page-enter min-h-screen bg-light-background dark:bg-dark-background">
        <div className="max-w-[1240px] mx-auto px-lg sm:px-2xl py-2xl sm:py-3xl flex flex-col gap-2xl sm:gap-3xl">
          {/* Page Header */}
          <section className="flex flex-col gap-md pb-xl border-b border-light-border dark:border-dark-border hero-enter-1">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-xs font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted"
            >
              <Link to="/" className="hover:text-light-on-surface dark:hover:text-dark-on-surface">
                Home
              </Link>
              <span>/</span>
              <span className="text-light-on-surface dark:text-dark-on-surface">Profile</span>
            </nav>

            <div className="flex flex-wrap items-end justify-between gap-xl">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-label-sm text-accent-cyan uppercase tracking-wider">
                  ACCOUNT OVERVIEW
                </span>
                <h1 className="font-display text-display-md sm:text-display-lg text-light-on-background dark:text-dark-primary">
                  My Profile
                </h1>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Your account, progress, and activity across NYRVEN.
                </p>
              </div>
              {userProfile && (
                <div className="flex items-center gap-xs font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted tabular-nums shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" />
                  <span>Updated {formatWibDateTime(lastUpdatedMs)}</span>
                </div>
              )}
            </div>
          </section>

          {/* Loading State */}
          {authLoading && (
            <div className="flex flex-col gap-2xl animate-pulse">
              <div className="h-44 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2xl">
                <div className="lg:col-span-7 h-80 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border" />
                <div className="lg:col-span-5 h-80 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border" />
              </div>
            </div>
          )}

          {/* Signed-Out Guest Prompt */}
          {!authLoading && !userProfile && (
            <section className="max-w-xl mx-auto w-full my-xl rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong p-2xl sm:p-3xl flex flex-col items-center text-center gap-lg hero-enter-2">
              <div className="w-14 h-14 rounded-lg bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center text-accent-cyan">
                <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                  account_circle
                </span>
              </div>
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-label-sm text-accent-cyan uppercase tracking-wider">
                  GUEST SESSION
                </span>
                <h2 className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Sign in to view your NYRVEN Profile
                </h2>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Manage your studio identity, track XP rank progression, inspect tool activity, and
                  configure account security once signed in.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-sm pt-xs">
                <Link
                  to="/login"
                  className="nyrven-primary-btn h-11 px-xl rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg flex items-center gap-xs"
                >
                  <span>Sign In</span>
                </Link>
                <Link
                  to="/register"
                  className="nyrven-btn h-11 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-xs"
                >
                  <span>Create Account</span>
                </Link>
                <Link
                  to="/"
                  className="nyrven-btn h-11 px-lg rounded bg-transparent border border-light-border dark:border-dark-border font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary flex items-center"
                >
                  Return to Home
                </Link>
              </div>
            </section>
          )}

          {/* Authenticated Profile Content */}
          {!authLoading && userProfile && (
            <>
              {/* Profile Identity Card */}
              <section
                aria-label="Profile Identity"
                className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-xl hero-enter-2"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-xl min-w-0">
                    {/* Avatar */}
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoModalState({
                          open: true,
                          initialUrl: userProfile.photoURL,
                          onApply: (dataUrl) => {
                            void handleSaveDirectPhoto(dataUrl);
                          },
                        })
                      }
                      aria-label="Change profile avatar"
                      className="group relative w-20 h-20 rounded-lg bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border-strong dark:border-dark-border-strong flex items-center justify-center shrink-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
                    >
                      {userProfile.photoURL ? (
                        <img
                          src={userProfile.photoURL}
                          alt={userProfile.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-display text-headline-lg text-light-on-surface dark:text-dark-primary">
                          {initials}
                        </span>
                      )}
                      <span className="absolute inset-0 bg-dark-background/75 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-0.5 text-dark-primary">
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          photo_camera
                        </span>
                        <span className="font-mono text-label-sm">Edit</span>
                      </span>
                    </button>

                    {/* Name, Email & Badges */}
                    <div className="flex flex-col gap-sm min-w-0">
                      <div className="flex items-center gap-md flex-wrap">
                        <h2 className="font-display text-headline-md sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface break-words">
                          {userProfile.displayName}
                        </h2>
                        <span
                          className={`px-sm py-0.5 rounded-sm border font-mono text-label-sm ${
                            isAdminUnlimited
                              ? 'bg-accent-purple/10 border-accent-purple/40 text-accent-purple'
                              : 'bg-accent-cyan/10 border-accent-cyan/30 text-accent-cyan'
                          }`}
                        >
                          {isAdminUnlimited
                            ? 'TIER 10 · STUDIO ADMIN'
                            : `TIER ${tierInfo.level} · ${tierInfo.name.toUpperCase()}`}
                        </span>
                        <span className="px-sm py-0.5 rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary uppercase">
                          {userProfile.role === 'admin'
                            ? 'ADMIN'
                            : userProfile.role === 'moderator'
                              ? 'MODERATOR'
                              : 'MEMBER'}
                        </span>
                      </div>

                      <div className="flex items-center gap-sm flex-wrap">
                        <span className="font-mono text-body-sm text-light-text-secondary dark:text-dark-text-secondary break-all">
                          {userProfile.email}
                        </span>
                        {userProfile.emailVerified ? (
                          <span className="inline-flex items-center gap-1 px-sm py-0.5 rounded-sm bg-success/10 border border-success/30 font-mono text-label-sm text-success">
                            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                              verified
                            </span>
                            <span>VERIFIED</span>
                          </span>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 px-sm py-0.5 rounded-sm bg-warning/10 border border-warning/40 font-mono text-label-sm text-warning">
                              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                                warning
                              </span>
                              <span>UNVERIFIED</span>
                            </span>
                            <Link
                              to="/verify-email"
                              className="inline-flex items-center gap-1 px-sm py-0.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
                            >
                              <span>Verify Email</span>
                              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                                arrow_forward
                              </span>
                            </Link>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-x-xl gap-y-xs pt-xs font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted flex-wrap">
                        <span>
                          Member since{' '}
                          <strong className="font-medium text-light-on-surface dark:text-dark-on-surface">
                            {userProfile.createdAtMs
                              ? formatWibDateOnly(userProfile.createdAtMs)
                              : 'Registered'}
                          </strong>
                        </span>
                        <span>
                          Status:{' '}
                          <strong className="font-medium text-light-on-surface dark:text-dark-on-surface uppercase">
                            {userProfile.status}
                          </strong>
                        </span>
                        <span>
                          Account ID:{' '}
                          <strong className="font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            NYR-{userProfile.uid.slice(0, 6).toUpperCase()}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-sm shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditFocusField('displayName');
                        setEditModalOpen(true);
                      }}
                      className="nyrven-btn h-10 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-xs"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        edit
                      </span>
                      <span>Edit Profile</span>
                    </button>
                  </div>
                </div>

                {/* Bio */}
                <div className="pt-lg border-t border-light-border dark:border-dark-border flex flex-col sm:flex-row sm:items-start justify-between gap-md sm:gap-2xl">
                  <div className="flex flex-col gap-xs max-w-2xl">
                    <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                      Bio
                    </span>
                    {userProfile.bio && userProfile.bio.trim().length > 0 ? (
                      <p className="font-body text-body-md leading-relaxed text-light-text-secondary dark:text-dark-text-secondary whitespace-pre-line">
                        {userProfile.bio}
                      </p>
                    ) : (
                      <p className="font-body text-body-md text-light-text-muted dark:text-dark-text-muted italic">
                        No bio added yet.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditFocusField('bio');
                      setEditModalOpen(true);
                    }}
                    className="self-start font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted hover:text-accent-cyan transition-colors shrink-0"
                  >
                    Edit Bio
                  </button>
                </div>
              </section>

              {/* Main 12-Col Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2xl items-start hero-enter-3">
                {/* PRIMARY COLUMN (7 cols) */}
                <div className="lg:col-span-7 flex flex-col gap-2xl">
                  {/* Rank & Tier Progression */}
                  <section
                    id="rank-progression"
                    aria-labelledby="heading-progress"
                    className="nyrven-interactive-card reveal-section rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-xl"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-md">
                      <div className="flex flex-col gap-xs">
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                          Rank &amp; Tier Progression
                        </span>
                        <h2
                          id="heading-progress"
                          className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Your Progress
                        </h2>
                        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          Keep building, experimenting, and moving forward.
                        </p>
                      </div>
                      <span
                        className={`px-md py-1 rounded-sm border font-mono text-label-sm shrink-0 ${
                          isAdminUnlimited
                            ? 'bg-accent-purple/10 border-accent-purple/30 text-accent-purple'
                            : 'bg-accent-cyan/10 border-accent-cyan/30 text-accent-cyan'
                        }`}
                      >
                        {isAdminUnlimited
                          ? 'TIER 10 · ADMIN'
                          : `TIER ${tierInfo.level} · ${tierInfo.name.toUpperCase()}`}
                      </span>
                    </div>

                    {!isAdminUnlimited ? (
                      <div className="flex flex-col gap-lg">
                        <div className="p-lg rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-md">
                          <div className="flex items-center justify-between gap-md">
                            <div className="flex items-baseline gap-sm">
                              <span className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                                {xpProgress.xp.toLocaleString()}
                              </span>
                              <span className="font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted tabular-nums">
                                {nextTier
                                  ? `/ ${nextTier.minXp.toLocaleString()} XP`
                                  : 'XP (Max Public Tier)'}
                              </span>
                            </div>
                            <span className="font-mono text-label-sm text-accent-cyan tabular-nums">
                              {xpProgress.percent}%
                            </span>
                          </div>

                          <div className="w-full h-2 rounded-full bg-light-surface-raised dark:bg-dark-surface-raised overflow-hidden border border-light-border dark:border-dark-border">
                            <div
                              className="h-full rounded-full bg-accent-cyan transition-all duration-300"
                              style={{ width: `${xpProgress.percent}%` }}
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-md font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary">
                            <span>
                              {nextTier
                                ? `${xpProgress.remaining.toLocaleString()} XP remaining to Tier ${nextTier.level} · ${nextTier.name}`
                                : 'Maximum public rank Pioneer achieved'}
                            </span>
                            <span className="text-light-text-muted dark:text-dark-text-muted">
                              {nextTier
                                ? `Next: ${nextTier.dailyCap.toLocaleString()} daily CR`
                                : `${tierInfo.dailyCap.toLocaleString()} daily CR cap`}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                          <div className="p-md rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border flex items-center justify-between gap-sm">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                                Current Tier
                              </span>
                              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                                Tier {tierInfo.level} · {tierInfo.name}
                              </span>
                            </div>
                            <span
                              className="material-symbols-outlined text-title-lg text-accent-cyan"
                              aria-hidden="true"
                            >
                              {getTierIcon(tierInfo.level)}
                            </span>
                          </div>
                          <div className="p-md rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border flex items-center justify-between gap-sm">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                                Next Tier
                              </span>
                              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                                {nextTier
                                  ? `Tier ${nextTier.level} · ${nextTier.name} (${nextTier.minXp.toLocaleString()} XP)`
                                  : 'Pioneer Tier Reached'}
                              </span>
                            </div>
                            <span
                              className="material-symbols-outlined text-title-lg text-light-text-muted dark:text-dark-text-muted"
                              aria-hidden="true"
                            >
                              {nextTier ? getTierIcon(nextTier.level) : 'military_tech'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-lg rounded-md bg-accent-purple/10 border border-accent-purple/30 flex flex-wrap items-center justify-between gap-lg">
                        <div className="flex flex-col gap-1 max-w-md">
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                            Tier 10 · Admin / Moderator Role
                          </span>
                          <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                            Special administrative state with unlimited tool access. Public tier
                            progression does not apply.
                          </span>
                        </div>
                        <span className="px-md py-1 rounded-sm bg-accent-purple/15 border border-accent-purple/40 font-mono text-label-sm text-accent-purple shrink-0">
                          UNLIMITED
                        </span>
                      </div>
                    )}

                    <div className="pt-md border-t border-light-border dark:border-dark-border flex flex-col gap-xs">
                      <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        Successful tool operations and verified purchases may contribute XP. Failed,
                        cancelled, or abandoned operations do not earn tool-operation XP.
                      </span>
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        9-tier launch progression (Starter → Pioneer); higher ranks raise your daily
                        refill cap.
                      </span>
                    </div>
                  </section>

                  {/* Credit Overview */}
                  <section
                    id="credit-overview"
                    aria-labelledby="heading-credits"
                    className="nyrven-interactive-card reveal-section rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-xl"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-md">
                      <div className="flex flex-col gap-xs">
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                          Wallet Summary
                        </span>
                        <h2
                          id="heading-credits"
                          className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Credit Overview
                        </h2>
                        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          Your available credits, daily allowance, and next refill.
                        </p>
                      </div>
                      <div className="flex items-center gap-sm shrink-0">
                        <Link
                          to="/wallet"
                          className="nyrven-btn h-9 px-md rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border-strong dark:border-dark-border-strong font-label text-label-md text-light-on-surface dark:text-dark-on-surface flex items-center"
                        >
                          Open Wallet
                        </Link>
                        <button
                          type="button"
                          onClick={handleOpenBuyCredits}
                          className="nyrven-primary-btn h-9 px-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                        >
                          Buy Credits
                        </button>
                      </div>
                    </div>

                    {!isAdminUnlimited ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-lg">
                        {/* Daily Credits */}
                        <div className="p-lg rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col justify-between gap-md">
                          <div className="flex flex-col gap-sm">
                            <div className="flex items-center justify-between gap-sm">
                              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider shrink-0">
                                Daily Credits
                              </span>
                              <span className="px-sm py-0.5 rounded-sm bg-accent-cyan/10 border border-accent-cyan/30 font-mono text-label-sm text-accent-cyan tabular-nums shrink-0">
                                07:00 WIB
                              </span>
                            </div>
                            <div className="flex items-baseline gap-xs">
                              <span className="font-display text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                                {dailyCredits.toLocaleString()}
                              </span>
                              <span className="font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted tabular-nums">
                                / {dailyCap.toLocaleString()} CR
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-light-surface-raised dark:bg-dark-surface-raised overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  dailyPct <= 15 ? 'bg-warning' : 'bg-accent-cyan'
                                }`}
                                style={{ width: `${dailyPct}%` }}
                              />
                            </div>
                          </div>
                          <div className="flex flex-col gap-1 pt-sm border-t border-light-border dark:border-dark-border">
                            <span className="font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary tabular-nums">
                              Next reset: 07:00 WIB (~{formatCountdownHm(countdownSeconds)})
                            </span>
                            <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                              Daily credits refill up to your tier allowance at the scheduled reset.
                            </span>
                          </div>
                        </div>

                        {/* Purchased Credits */}
                        <div className="p-lg rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col justify-between gap-md">
                          <div className="flex flex-col gap-sm">
                            <div className="flex items-center justify-between gap-sm">
                              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                                Purchased Credits
                              </span>
                              <span className="px-sm py-0.5 rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary">
                                Permanent
                              </span>
                            </div>
                            <div className="flex items-center gap-sm">
                              <span
                                className="material-symbols-outlined text-headline-md text-warning"
                                aria-hidden="true"
                              >
                                account_balance_wallet
                              </span>
                              <span className="font-display text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                                {userProfile.purchasedCredits.toLocaleString()}
                              </span>
                              <span className="font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted">
                                CR
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-col gap-1 pt-sm border-t border-light-border dark:border-dark-border">
                            <span className="font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary">
                              Never expires
                            </span>
                            <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                              Purchased credits do not expire through the daily refill system.
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-lg rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-accent-purple/30 flex flex-wrap items-center justify-between gap-lg">
                        <div className="flex items-center gap-md">
                          <span
                            className="material-symbols-outlined text-headline-md text-accent-purple"
                            aria-hidden="true"
                          >
                            all_inclusive
                          </span>
                          <div className="flex flex-col gap-0.5">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                              UNLIMITED Tool Access
                            </span>
                            <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                              Eligible Tier 10 Admin / Moderator accounts bypass daily credit caps.
                            </span>
                          </div>
                        </div>
                        <span className="px-md py-1 rounded-sm bg-accent-purple/10 border border-accent-purple/30 font-mono text-label-sm text-accent-purple">
                          UNLIMITED
                        </span>
                      </div>
                    )}

                    <p className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                      Daily credits are consumed before purchased credits. Scheduled resets do not
                      replenish guest accounts.
                    </p>
                  </section>

                  {/* Recent Tool Activity */}
                  <section
                    aria-labelledby="heading-tool-activity"
                    className="nyrven-interactive-card reveal-section rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-lg"
                  >
                    <div className="flex items-center justify-between gap-md">
                      <div className="flex flex-col gap-xs">
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                          Execution Log
                        </span>
                        <h2
                          id="heading-tool-activity"
                          className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Recent Tool Activity
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerView({ kind: 'all-activity' })}
                        className="font-mono text-label-sm text-accent-cyan hover:underline shrink-0"
                      >
                        View All Activity →
                      </button>
                    </div>

                    {accountDataLoading ? (
                      <div className="flex flex-col gap-sm animate-pulse">
                        <div className="h-14 rounded bg-light-background-elevated dark:bg-dark-background-elevated" />
                        <div className="h-14 rounded bg-light-background-elevated dark:bg-dark-background-elevated" />
                      </div>
                    ) : activities.length > 0 ? (
                      <div className="flex flex-col divide-y divide-light-border dark:divide-dark-border border border-light-border dark:border-dark-border rounded-md overflow-hidden">
                        {activities.slice(0, 5).map((act) => {
                          const isSuccess = act.status === 'completed';
                          const isRefunded = act.status === 'refunded';
                          return (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => setDrawerView({ kind: 'activity-item', item: act })}
                              className="w-full text-left px-lg py-md bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised transition-colors flex items-center justify-between gap-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
                            >
                              <div className="flex items-center gap-md min-w-0">
                                <span
                                  className={`material-symbols-outlined text-title-lg shrink-0 ${
                                    isSuccess
                                      ? 'text-accent-cyan'
                                      : isRefunded
                                        ? 'text-warning'
                                        : 'text-error'
                                  }`}
                                  aria-hidden="true"
                                >
                                  {isSuccess
                                    ? 'auto_fix_high'
                                    : isRefunded
                                      ? 'replay'
                                      : 'error_outline'}
                                </span>
                                <div className="flex flex-col min-w-0">
                                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                                    {act.toolName}
                                  </span>
                                  <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted truncate">
                                    {act.category} · {formatWibDateTime(act.createdAtMs)}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-md shrink-0">
                                <span className="font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary tabular-nums">
                                  {act.creditsUsed > 0 ? `-${act.creditsUsed} CR` : '0 CR'}
                                </span>
                                <span
                                  className={`px-sm py-0.5 rounded-sm border font-mono text-label-sm uppercase ${
                                    isSuccess
                                      ? 'bg-success/10 border-success/30 text-success'
                                      : isRefunded
                                        ? 'bg-warning/10 border-warning/30 text-warning'
                                        : 'bg-error/10 border-error/30 text-error'
                                  }`}
                                >
                                  {isSuccess ? 'SUCCESS' : act.status.toUpperCase()}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-2xl rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed border-light-border-strong dark:border-dark-border-strong flex flex-col items-center text-center gap-xs">
                        <span
                          className="material-symbols-outlined text-headline-md text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          history
                        </span>
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          No tool activity yet.
                        </span>
                        <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          Your completed tool operations will appear here.
                        </span>
                      </div>
                    )}
                  </section>

                  {/* Recent Purchases */}
                  <section
                    aria-labelledby="heading-purchases"
                    className="nyrven-interactive-card reveal-section rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-lg"
                  >
                    <div className="flex items-center justify-between gap-md">
                      <div className="flex flex-col gap-xs">
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                          Billing Records
                        </span>
                        <h2
                          id="heading-purchases"
                          className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Recent Purchases
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerView({ kind: 'purchase-history' })}
                        className="font-mono text-label-sm text-accent-cyan hover:underline shrink-0"
                      >
                        View Purchase History →
                      </button>
                    </div>

                    {accountDataLoading ? (
                      <div className="h-16 rounded bg-light-background-elevated dark:bg-dark-background-elevated animate-pulse" />
                    ) : purchases.length > 0 ? (
                      <div className="flex flex-col divide-y divide-light-border dark:divide-dark-border border border-light-border dark:border-dark-border rounded-md overflow-hidden">
                        {purchases.slice(0, 4).map((pur) => {
                          const isPaid = pur.status === 'paid';
                          return (
                            <button
                              key={pur.id}
                              type="button"
                              onClick={() => setDrawerView({ kind: 'purchase-item', item: pur })}
                              className="w-full text-left px-lg py-md bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised transition-colors flex items-center justify-between gap-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
                            >
                              <div className="flex flex-col min-w-0">
                                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                                  {pur.packageName} · {pur.creditsAdded.toLocaleString()} CR
                                </span>
                                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted truncate">
                                  {pur.referenceCode || pur.id} · {formatWibDateTime(pur.createdAtMs)}
                                </span>
                              </div>
                              <div className="flex items-center gap-md shrink-0">
                                <span className="font-mono text-body-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                                  {formatIdr(pur.amountIdr)}
                                </span>
                                <span
                                  className={`px-sm py-0.5 rounded-sm border font-mono text-label-sm uppercase ${
                                    isPaid
                                      ? 'bg-success/10 border-success/30 text-success'
                                      : 'bg-warning/10 border-warning/30 text-warning'
                                  }`}
                                >
                                  {pur.status.toUpperCase()}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-xl rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed border-light-border-strong dark:border-dark-border-strong flex flex-col items-center text-center gap-xs">
                        <span
                          className="material-symbols-outlined text-headline-md text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          receipt_long
                        </span>
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          No purchase records yet.
                        </span>
                        <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          Completed credit pack purchases will appear here.
                        </span>
                      </div>
                    )}
                  </section>
                </div>

                {/* SECONDARY COLUMN (5 cols) */}
                <div className="lg:col-span-5 flex flex-col gap-2xl">
                  {/* Your Activity */}
                  <section
                    aria-labelledby="heading-usage"
                    className="nyrven-interactive-card reveal-section rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-lg"
                  >
                    <div className="flex flex-col gap-xs">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                        Usage Snapshot
                      </span>
                      <h2
                        id="heading-usage"
                        className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                      >
                        Your Activity
                      </h2>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      A snapshot of your work across NYRVEN tools.
                    </p>

                    {activityStats.total > 0 ? (
                      <div className="grid grid-cols-2 gap-md">
                        <div className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-xs">
                          <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                            Total Operations
                          </span>
                          <span className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {activityStats.total}
                          </span>
                        </div>
                        <div className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-xs">
                          <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                            Successful
                          </span>
                          <span className="font-display text-headline-md text-success tabular-nums">
                            {activityStats.successful}
                          </span>
                        </div>
                        <div className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-xs">
                          <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                            Recent (7d)
                          </span>
                          <span className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {activityStats.recent7d}
                          </span>
                        </div>
                        <div className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-xs">
                          <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                            Success Rate
                          </span>
                          <span className="font-display text-headline-md text-accent-cyan tabular-nums">
                            {activityStats.successRate}%
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-lg rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed border-light-border-strong dark:border-dark-border-strong text-center font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        No tool usage recorded yet. Run any NYRVEN tool to start building your
                        activity summary.
                      </div>
                    )}
                  </section>

                  {/* Recent Announcements */}
                  <section
                    id="recent-announcements"
                    aria-labelledby="heading-announcements"
                    className="nyrven-interactive-card reveal-section rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-lg"
                  >
                    <div className="flex flex-col gap-xs">
                      <div className="flex items-center justify-between gap-md">
                        <div className="flex items-center gap-sm">
                          <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                            Notifications
                          </span>
                          {unreadAnnouncementsCount > 0 && (
                            <span className="px-sm py-0.5 rounded-sm bg-accent-cyan/10 border border-accent-cyan/30 font-mono text-label-sm text-accent-cyan shrink-0">
                              {unreadAnnouncementsCount} new
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setDrawerView({ kind: 'announcements' })}
                          className="font-mono text-label-sm text-accent-cyan hover:underline shrink-0"
                        >
                          View All →
                        </button>
                      </div>
                      <h2
                        id="heading-announcements"
                        className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                      >
                        Recent Announcements
                      </h2>
                    </div>

                    {announcements.length > 0 ? (
                      <div className="flex flex-col gap-sm">
                        {announcements.slice(0, 4).map((ann) => {
                          const isGold = ann.priority === 'gold';
                          const isInfo = ann.priority === 'info';
                          return (
                            <button
                              key={ann.id}
                              type="button"
                              onClick={() => handleOpenAnnouncement(ann)}
                              className={`w-full text-left p-md rounded-md border transition-colors flex items-start gap-md focus-visible:outline-none focus-visible:ring-2 ${
                                isGold
                                  ? 'bg-warning/10 border-warning/40 hover:border-warning/70 focus-visible:ring-warning'
                                  : isInfo
                                    ? 'bg-light-background-elevated dark:bg-dark-background-elevated border-accent-cyan/30 hover:border-accent-cyan/60 focus-visible:ring-accent-cyan'
                                    : 'bg-light-background-elevated dark:bg-dark-background-elevated border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong focus-visible:ring-accent-cyan'
                              }`}
                            >
                              <span
                                className={`material-symbols-outlined text-title-lg shrink-0 mt-0.5 ${
                                  isGold
                                    ? 'text-warning'
                                    : isInfo
                                      ? 'text-accent-cyan'
                                      : 'text-light-on-surface dark:text-dark-on-surface'
                                }`}
                                aria-hidden="true"
                              >
                                {isGold ? 'toll' : isInfo ? 'workspace_premium' : 'refresh'}
                              </span>
                              <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-sm">
                                  <span
                                    className={`font-title text-title-md ${
                                      isGold
                                        ? 'text-warning'
                                        : 'text-light-on-surface dark:text-dark-on-surface'
                                    }`}
                                  >
                                    {ann.title}
                                  </span>
                                  {!ann.read && (
                                    <span
                                      className={`w-2 h-2 rounded-full shrink-0 ${
                                        isGold ? 'bg-warning' : 'bg-accent-cyan'
                                      }`}
                                    />
                                  )}
                                </div>
                                <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                                  {ann.message}
                                </span>
                                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                                  {formatWibDateTime(ann.createdAtMs)}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-lg rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed border-light-border-strong dark:border-dark-border-strong text-center font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        No announcements right now. Account notices and credit resets will appear
                        here.
                      </div>
                    )}
                  </section>

                  {/* Account & Security */}
                  <section
                    id="account-security"
                    aria-labelledby="heading-security"
                    className="nyrven-interactive-card reveal-section rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-md"
                  >
                    <h2
                      id="heading-security"
                      className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                    >
                      Account &amp; Security
                    </h2>

                    <div className="flex flex-col divide-y divide-light-border dark:divide-dark-border border border-light-border dark:border-dark-border rounded-md overflow-hidden">
                      <button
                        type="button"
                        onClick={() => {
                          setEditFocusField('displayName');
                          setEditModalOpen(true);
                        }}
                        className="w-full text-left px-md py-sm bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised flex items-center justify-between gap-sm"
                      >
                        <span className="flex items-center gap-sm font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          <span
                            className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                            aria-hidden="true"
                          >
                            badge
                          </span>
                          <span>Edit Profile</span>
                        </span>
                        <span
                          className="material-symbols-outlined text-body-lg text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </button>

                      {hasPasswordProvider ? (
                        <button
                          type="button"
                          onClick={() => setChangePwOpen(true)}
                          className="w-full text-left px-md py-sm bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised flex items-center justify-between gap-sm"
                        >
                          <span className="flex items-center gap-sm font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                            <span
                              className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                              aria-hidden="true"
                            >
                              lock_reset
                            </span>
                            <span>Change Password</span>
                          </span>
                          <span
                            className="material-symbols-outlined text-body-lg text-light-text-muted dark:text-dark-text-muted"
                            aria-hidden="true"
                          >
                            chevron_right
                          </span>
                        </button>
                      ) : (
                        <div className="px-md py-sm bg-light-background-elevated dark:bg-dark-background-elevated flex items-start gap-sm">
                          <span
                            className="material-symbols-outlined text-title-md text-accent-cyan shrink-0 mt-0.5"
                            aria-hidden="true"
                          >
                            verified_user
                          </span>
                          <div className="flex flex-col gap-0.5">
                            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                              Google Sign-In Active
                            </span>
                            <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                              This account uses Google sign-in. Password management is handled by
                              Google.
                            </span>
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setDrawerView({ kind: 'sessions' })}
                        className="w-full text-left px-md py-sm bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised flex items-center justify-between gap-sm"
                      >
                        <span className="flex items-center gap-sm font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          <span
                            className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                            aria-hidden="true"
                          >
                            devices
                          </span>
                          <span>Active Sessions</span>
                        </span>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          1 active
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDrawerView({ kind: 'announcements' })}
                        className="w-full text-left px-md py-sm bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised flex items-center justify-between gap-sm"
                      >
                        <span className="flex items-center gap-sm font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          <span
                            className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                            aria-hidden="true"
                          >
                            campaign
                          </span>
                          <span>Announcements</span>
                        </span>
                        <span
                          className="material-symbols-outlined text-body-lg text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </button>

                      <Link
                        to="/wallet"
                        className="w-full text-left px-md py-sm bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised flex items-center justify-between gap-sm"
                      >
                        <span className="flex items-center gap-sm font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          <span
                            className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                            aria-hidden="true"
                          >
                            account_balance_wallet
                          </span>
                          <span>Wallet</span>
                        </span>
                        <span
                          className="material-symbols-outlined text-body-lg text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => setDrawerView({ kind: 'purchase-history' })}
                        className="w-full text-left px-md py-sm bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised flex items-center justify-between gap-sm"
                      >
                        <span className="flex items-center gap-sm font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          <span
                            className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted"
                            aria-hidden="true"
                          >
                            receipt_long
                          </span>
                          <span>Purchase History</span>
                        </span>
                        <span
                          className="material-symbols-outlined text-body-lg text-light-text-muted dark:text-dark-text-muted"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSignOutOpen(true)}
                        className="w-full text-left px-md py-sm bg-light-background-elevated dark:bg-dark-background-elevated hover:bg-error/10 flex items-center justify-between gap-sm"
                      >
                        <span className="flex items-center gap-sm font-label text-label-md text-error">
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            logout
                          </span>
                          <span>Sign Out</span>
                        </span>
                        <span
                          className="material-symbols-outlined text-body-lg text-error"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </button>
                    </div>
                  </section>

                  {/* Need Help? */}
                  <section
                    aria-labelledby="heading-support"
                    className="nyrven-interactive-card reveal-section rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-xl sm:p-2xl flex flex-col gap-md"
                  >
                    <h2
                      id="heading-support"
                      className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                    >
                      Need Help?
                    </h2>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Something not working as expected? Find help or report an issue.
                    </p>
                    <div className="flex flex-wrap gap-sm">
                      <Link
                        to="/faq"
                        className="nyrven-btn h-9 px-md rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-label text-label-md flex items-center gap-xs"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          help
                        </span>
                        <span>Visit FAQ</span>
                      </Link>
                      <Link
                        to="/report-bug"
                        className="nyrven-btn h-9 px-md rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-label text-label-md flex items-center gap-xs"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          bug_report
                        </span>
                        <span>Report a Bug</span>
                      </Link>
                      <a
                        href="mailto:nyrven.project@gmail.com"
                        className="nyrven-btn h-9 px-md rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-label text-label-md flex items-center gap-xs"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          mail
                        </span>
                        <span>Contact Support</span>
                      </a>
                    </div>
                  </section>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modals */}
      {userProfile && (
        <EditProfileModal
          open={editModalOpen}
          userProfile={userProfile}
          focusField={editFocusField}
          onClose={() => setEditModalOpen(false)}
          onOpenPhotoEditor={(currentUrl, onApply) =>
            setPhotoModalState({
              open: true,
              initialUrl: currentUrl,
              onApply,
            })
          }
          onSaveProfile={async (input) => {
            await updateUserProfile(input);
            pushToast({
              title: 'Profile updated',
              description: 'Your changes have been saved to your NYRVEN account.',
              variant: 'success',
            });
          }}
        />
      )}

      <PhotoEditorModal
        open={photoModalState.open}
        initialPhotoUrl={photoModalState.initialUrl}
        onClose={() => setPhotoModalState({ open: false })}
        onSavePhoto={async (dataUrl) => {
          if (photoModalState.onApply) {
            photoModalState.onApply(dataUrl);
          }
        }}
      />

      <ChangePasswordModal
        open={changePwOpen}
        onClose={() => setChangePwOpen(false)}
        onSubmitPassword={async (currentPassword, newPassword) => {
          await changeUserPassword(currentPassword, newPassword);
          pushToast({
            title: 'Password updated',
            description: 'Your account password has been changed successfully.',
            variant: 'success',
          });
        }}
      />

      {/* Sign Out Confirmation Dialog */}
      {signOutOpen && (
        <div
          className="fixed inset-0 z-50 bg-dark-background/80 backdrop-blur-md flex items-center justify-center p-md sm:p-2xl"
          onClick={(e) => {
            if (e.target === e.currentTarget && !signingOut) setSignOutOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="signout-title"
            className="nyrven-modal-panel w-full max-w-md rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl p-2xl flex flex-col gap-lg"
          >
            <div className="flex flex-col gap-xs">
              <h3
                id="signout-title"
                className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Sign out of NYRVEN?
              </h3>
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                You will need to sign in again to access your account.
              </p>
            </div>
            <div className="flex items-center justify-end gap-sm pt-sm border-t border-light-border dark:border-dark-border">
              <button
                type="button"
                disabled={signingOut}
                onClick={() => setSignOutOpen(false)}
                className="nyrven-btn h-10 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleConfirmSignOut()}
                className="nyrven-btn h-10 px-lg rounded bg-error/15 border border-error/40 text-error font-label text-label-md flex items-center gap-xs"
              >
                {signingOut && (
                  <span
                    className="material-symbols-outlined text-title-md nyrven-spinner"
                    aria-hidden="true"
                  >
                    progress_activity
                  </span>
                )}
                <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Slide-Over Drawer */}
      {drawerView && (
        <div
          className="fixed inset-0 z-50 bg-dark-background/80 backdrop-blur-md flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerView(null);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-drawer-title"
            className="w-full max-w-md h-full bg-light-surface dark:bg-dark-surface border-l border-light-border-strong dark:border-dark-border-strong flex flex-col justify-between shadow-2xl overflow-y-auto"
          >
            <div>
              <div className="px-2xl py-lg border-b border-light-border dark:border-dark-border flex items-center justify-between">
                <span className="font-mono text-label-sm text-accent-cyan uppercase tracking-wider">
                  {drawerView.kind === 'all-activity'
                    ? 'Tool History'
                    : drawerView.kind === 'purchase-history'
                      ? 'Billing Records'
                      : drawerView.kind === 'announcements'
                        ? 'Announcements Center'
                        : drawerView.kind === 'sessions'
                          ? 'Security'
                          : drawerView.kind === 'activity-item'
                            ? 'Operation Detail'
                            : drawerView.kind === 'purchase-item'
                              ? 'Purchase Receipt'
                              : 'Notification Detail'}
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerView(null)}
                  aria-label="Close detail drawer"
                  className="nyrven-btn w-8 h-8 rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <div className="p-2xl flex flex-col gap-md">
                <h3
                  id="detail-drawer-title"
                  className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                >
                  {drawerView.kind === 'all-activity'
                    ? 'All Tool Activity'
                    : drawerView.kind === 'purchase-history'
                      ? 'Purchase History'
                      : drawerView.kind === 'announcements'
                        ? 'All Announcements'
                        : drawerView.kind === 'sessions'
                          ? 'Active Sessions'
                          : drawerView.kind === 'activity-item'
                            ? drawerView.item.toolName
                            : drawerView.kind === 'purchase-item'
                              ? drawerView.item.packageName
                              : drawerView.item.title}
                </h3>

                {drawerView.kind === 'sessions' && (
                  <div className="flex flex-col gap-md font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <div className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-xs">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        Current Session
                      </span>
                      <span>Browser Session · Authenticated · Active now</span>
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Provider: {userProfile?.authProvider === 'google' ? 'Google OAuth' : 'Email / Password'}
                      </span>
                    </div>
                    <p className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                      Raw IP addresses and device fingerprints are never exposed.
                    </p>
                  </div>
                )}

                {drawerView.kind === 'all-activity' && (
                  <div className="flex flex-col gap-sm">
                    {activities.length === 0 ? (
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        No tool operations recorded yet.
                      </p>
                    ) : (
                      activities.map((a) => (
                        <div
                          key={a.id}
                          className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between gap-sm">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                              {a.toolName}
                            </span>
                            <span className="font-mono text-label-sm text-accent-cyan">
                              -{a.creditsUsed} CR
                            </span>
                          </div>
                          <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                            {a.category} · {a.status.toUpperCase()} · {formatWibDateTime(a.createdAtMs)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {drawerView.kind === 'purchase-history' && (
                  <div className="flex flex-col gap-sm">
                    {purchases.length === 0 ? (
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        No credit purchases recorded yet.
                      </p>
                    ) : (
                      purchases.map((p) => (
                        <div
                          key={p.id}
                          className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between gap-sm">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                              {p.packageName}
                            </span>
                            <span className="font-mono text-label-sm text-success">
                              +{p.creditsAdded.toLocaleString()} CR
                            </span>
                          </div>
                          <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                            {formatIdr(p.amountIdr)} · {p.status.toUpperCase()} ·{' '}
                            {formatWibDateTime(p.createdAtMs)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {drawerView.kind === 'announcements' && (
                  <div className="flex flex-col gap-sm">
                    {announcements.length === 0 ? (
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        No announcements in your inbox.
                      </p>
                    ) : (
                      announcements.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => handleOpenAnnouncement(a)}
                          className="text-left p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border hover:border-accent-cyan/50 flex flex-col gap-1"
                        >
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                            {a.title}
                          </span>
                          <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                            {a.message}
                          </span>
                          <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                            {formatWibDateTime(a.createdAtMs)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}

                {drawerView.kind === 'activity-item' && (
                  <div className="flex flex-col gap-md font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <div className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-xs font-mono text-label-sm">
                      <div>
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          Status:
                        </strong>{' '}
                        {drawerView.item.status.toUpperCase()}
                      </div>
                      <div>
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          Category:
                        </strong>{' '}
                        {drawerView.item.category}
                      </div>
                      <div>
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          Credits Consumed:
                        </strong>{' '}
                        {drawerView.item.creditsUsed} CR ({drawerView.item.walletSource})
                      </div>
                      <div>
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          XP Earned:
                        </strong>{' '}
                        +{drawerView.item.xpEarned ?? 0} XP
                      </div>
                      <div>
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          Timestamp:
                        </strong>{' '}
                        {formatWibDateTime(drawerView.item.createdAtMs)}
                      </div>
                    </div>
                    {drawerView.item.summary && <p>{drawerView.item.summary}</p>}
                  </div>
                )}

                {drawerView.kind === 'purchase-item' && (
                  <div className="p-md rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-xs font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary">
                    <div>
                      <strong className="text-light-on-surface dark:text-dark-on-surface">
                        Reference:
                      </strong>{' '}
                      {drawerView.item.referenceCode || drawerView.item.id}
                    </div>
                    <div>
                      <strong className="text-light-on-surface dark:text-dark-on-surface">
                        Permanent Credits Added:
                      </strong>{' '}
                      +{drawerView.item.creditsAdded.toLocaleString()} CR
                    </div>
                    <div>
                      <strong className="text-light-on-surface dark:text-dark-on-surface">
                        Amount Paid:
                      </strong>{' '}
                      {formatIdr(drawerView.item.amountIdr)}
                    </div>
                    <div>
                      <strong className="text-light-on-surface dark:text-dark-on-surface">
                        Payment Method:
                      </strong>{' '}
                      {drawerView.item.paymentMethod.toUpperCase()}
                    </div>
                    <div>
                      <strong className="text-light-on-surface dark:text-dark-on-surface">
                        Status:
                      </strong>{' '}
                      {drawerView.item.status.toUpperCase()}
                    </div>
                    <div>
                      <strong className="text-light-on-surface dark:text-dark-on-surface">
                        Timestamp:
                      </strong>{' '}
                      {formatWibDateTime(drawerView.item.createdAtMs)}
                    </div>
                  </div>
                )}

                {drawerView.kind === 'announcement-item' && (
                  <div className="flex flex-col gap-md">
                    <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                      {drawerView.item.message}
                    </p>
                    <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                      {formatWibDateTime(drawerView.item.createdAtMs)}
                    </span>
                    {drawerView.item.ctaHref && drawerView.item.ctaHref.startsWith('/') && (
                      <Link
                        to={drawerView.item.ctaHref}
                        onClick={() => setDrawerView(null)}
                        className="nyrven-primary-btn self-start h-9 px-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md flex items-center"
                      >
                        {drawerView.item.ctaLabel || 'Open'}
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="px-2xl py-lg border-t border-light-border dark:border-dark-border font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
              NYRVEN Account Overview
            </div>
          </aside>
        </div>
      )}
    </PublicShell>
  );
}
