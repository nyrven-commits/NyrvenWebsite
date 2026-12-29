import { useState, useRef, useEffect } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useMotion } from '@/app/MotionProvider';
import { useTheme } from '@/app/ThemeProvider';
import { BrandLogo, GlobalSearchModal } from '@/components/shared';
import { TOOLS } from '@/data';
import { formatWibDateTime } from '@/data/tiers';
import { resolveEffectiveStaffRole } from '@/services/admin';
import { fetchPublicStudioAnnouncements } from '@/services/stage3';
import { fetchSystemSettings } from '@/services/stage4';
import type { UserAnnouncement } from '@/types/auth';

export interface PublicShellProps {
  children: ReactNode;
  headerRight?: ReactNode;
}

const DRAWER_SECTIONS = [
  { num: '01', label: 'Home', icon: 'home', to: '/' },
  { num: '02', label: 'README.md', icon: 'terminal', to: '/#readme' },
  { num: '03', label: 'Selected Projects', icon: 'layers', to: '/#projects' },
  { num: '04', label: 'Mini Projects', icon: 'science', to: '/#mini-projects' },
  { num: '05', label: 'Useful Tools', icon: 'handyman', to: '/#tools', badge: String(TOOLS.length) },
  { num: '06', label: 'What I Work With', icon: 'psychology', to: '/#skills' },
  { num: '07', label: 'Windows & Android', icon: 'devices', to: '/#platforms' },
  { num: '08', label: 'Tech Stack', icon: 'dns', to: '/#stack' },
  { num: '09', label: 'Developer Support', icon: 'volunteer_activism', to: '/#support' },
];

const DRAWER_RESOURCES = [
  { label: 'My Profile', to: '/profile' },
  { label: 'My Wallet', to: '/wallet' },
  { label: 'Buy Credits', to: '/wallet/buy' },
  { label: 'Documentation', to: '/docs' },
  { label: 'About Studio', to: '/about' },
  { label: 'FAQ', to: '/faq' },
  { label: 'Changelog', to: '/changelog' },
  { label: 'Report Bug', to: '/report-bug' },
  { label: 'Terms of Service', to: '/terms' },
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'License', to: '/license' },
];

export function PublicShell({ children, headerRight }: PublicShellProps) {
  const { theme, toggleTheme } = useTheme();
  const { reduceMotion, toggleMotion } = useMotion();
  const { firebaseUser, userProfile, announcements, markAnnouncementRead, signOutUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const walletRef = useRef<HTMLDivElement | null>(null);
  const bellRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const prevPathRef = useRef<string>(location.pathname);
  const [pageAnimating, setPageAnimating] = useState(false);
  const [studioBroadcasts, setStudioBroadcasts] = useState<UserAnnouncement[]>([]);
  const [maintenanceBanner, setMaintenanceBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicStudioAnnouncements(Boolean(firebaseUser)).then((rows) => {
      if (!active) return;
      setStudioBroadcasts(
        rows.map((r) => ({
          id: r.id,
          uid: firebaseUser?.uid ?? 'public',
          priority: r.priority,
          title: r.title,
          message: r.message,
          badgeLabel: r.badgeLabel,
          ctaLabel: r.ctaLabel,
          ctaHref: r.ctaHref,
          read: false,
          createdAtMs: r.publishedAtMs ?? r.updatedAtMs,
        }))
      );
    });
    void fetchSystemSettings().then((doc) => {
      if (!active) return;
      if (doc.settings.maintenanceMode) {
        setMaintenanceBanner(
          doc.settings.maintenanceMessage ||
            'Scheduled studio maintenance is in progress. Please check back shortly.'
        );
      } else {
        setMaintenanceBanner(null);
      }
    });
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  const combinedAnnouncements = (() => {
    const map = new Map<string, UserAnnouncement>();
    announcements.forEach((a) => map.set(a.id, a));
    studioBroadcasts.forEach((b) => {
      if (!map.has(b.id)) map.set(b.id, b);
    });
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  })();

  // Global Cmd/Ctrl + K and Escape shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        setDrawerOpen(false);
        setWalletOpen(false);
        setBellOpen(false);
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    if (!walletOpen && !bellOpen && !accountMenuOpen) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (walletOpen && walletRef.current && !walletRef.current.contains(target)) {
        setWalletOpen(false);
      }
      if (bellOpen && bellRef.current && !bellRef.current.contains(target)) {
        setBellOpen(false);
      }
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [walletOpen, bellOpen, accountMenuOpen]);

  // Smooth route transition on pathname change
  useEffect(() => {
    if (prevPathRef.current === location.pathname) return undefined;
    prevPathRef.current = location.pathname;
    if (reduceMotion) {
      setPageAnimating(false);
      return undefined;
    }
    setPageAnimating(true);
    const timer = window.setTimeout(() => setPageAnimating(false), 380);
    return () => window.clearTimeout(timer);
  }, [location.pathname, reduceMotion]);

  // Close overlays on navigation
  useEffect(() => {
    setDrawerOpen(false);
    setWalletOpen(false);
    setBellOpen(false);
    setAccountMenuOpen(false);
  }, [location.pathname, location.hash]);

  const initials = userProfile?.displayName
    ? userProfile.displayName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
    : firebaseUser?.email
      ? firebaseUser.email.slice(0, 2).toUpperCase()
      : 'NY';

  return (
    <div className="flex min-h-screen flex-col bg-light-background text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
      {/* Sticky Topbar */}
      <header className="sticky top-0 z-40 h-[72px] border-b border-light-border bg-light-background/95 backdrop-blur-md dark:border-dark-border dark:bg-dark-background/95">
        <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between gap-md px-lg lg:gap-xl lg:px-2xl">
          {/* Brand */}
          <Link
            to="/"
            onClick={() => {
              if (location.pathname === '/') {
                window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
              }
            }}
            className="flex shrink-0 items-center gap-md rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
          >
            <BrandLogo className="h-7 w-auto object-contain" />
            <span className="font-headline text-title-md tracking-tight text-light-on-background dark:text-dark-primary">
              Nyrven
            </span>
          </Link>

          {/* Global Search Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden h-10 min-w-0 max-w-md flex-1 items-center justify-between gap-md rounded border border-light-border bg-light-surface px-lg text-light-text-muted transition-colors duration-state-change hover:border-light-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted dark:hover:border-dark-border-strong md:flex"
          >
            <span className="flex min-w-0 items-center gap-sm">
              <span className="material-symbols-outlined shrink-0 text-title-md" aria-hidden="true">
                search
              </span>
              <span className="truncate font-body text-body-sm">
                Search projects, mini projects, and tools...
              </span>
            </span>
            <kbd className="shrink-0 rounded-sm border border-light-border bg-light-surface-raised px-sm py-xs font-mono text-mono-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">
              ⌘ K
            </kbd>
          </button>

          {/* Utility Controls, Credits & Auth */}
          <div className="flex shrink-0 items-center gap-xs sm:gap-sm">
            {/* Mobile Search Icon */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open Global Search"
              className="nyrven-btn inline-flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-surface text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary md:hidden"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                search
              </span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              id="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label="Toggle Dark or Light theme"
              title="Toggle theme (Dark / Light)"
              className="nyrven-btn inline-flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-surface text-light-text-secondary transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised dark:hover:text-dark-on-surface sm:h-10 sm:w-10"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            {/* Motion Toggle */}
            <button
              type="button"
              id="motion-toggle-btn"
              onClick={toggleMotion}
              aria-pressed={reduceMotion}
              title={
                reduceMotion
                  ? 'Reduced Motion active (click to enable Motion)'
                  : 'Motion On (click to Reduce Motion)'
              }
              className={`nyrven-btn inline-flex h-9 items-center gap-xs rounded border px-sm font-label text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan sm:h-10 sm:px-md ${
                reduceMotion
                  ? 'border-accent-cyan/45 bg-accent-cyan/10 text-[#0B7F8C] dark:text-accent-cyan'
                  : 'border-light-border bg-light-surface text-light-text-secondary hover:border-light-border-strong hover:bg-light-surface-raised hover:text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised dark:hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {reduceMotion ? 'motion_photos_off' : 'animation'}
              </span>
              <span className="hidden sm:inline">{reduceMotion ? 'Reduced' : 'Motion'}</span>
            </button>

            {/* Credits Balance Trigger + Wallet Popover */}
            {(() => {
              const isUnlimitedTier = Boolean(
                userProfile && (userProfile.tier >= 10 || (userProfile.role === 'admin' && userProfile.tier >= 10))
              );
              const isEmailVerified = Boolean(firebaseUser?.emailVerified || userProfile?.emailVerified);
              const dailyPercent =
                userProfile && userProfile.dailyCap > 0
                  ? Math.min(100, Math.round((userProfile.dailyCredits / userProfile.dailyCap) * 100))
                  : 0;
              const unreadCount = combinedAnnouncements.filter((a) => !a.read).length;

              return (
                <>
                  <div ref={walletRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={walletOpen}
                      aria-haspopup="dialog"
                      title="Credits Wallet"
                      onClick={() => {
                        setWalletOpen((prev) => !prev);
                        setBellOpen(false);
                        setAccountMenuOpen(false);
                      }}
                      className="nyrven-btn inline-flex h-9 items-center gap-xs rounded border border-light-border bg-light-surface px-sm text-light-on-surface transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised sm:h-10 sm:px-md"
                    >
                      <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                        toll
                      </span>
                      <span className="font-mono text-mono-sm font-medium tabular-nums">
                        {isUnlimitedTier
                          ? 'Unlimited'
                          : userProfile
                            ? (userProfile.dailyCredits + userProfile.purchasedCredits).toLocaleString()
                            : '500'}
                      </span>
                      {!isUnlimitedTier && (
                        <span className="hidden font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted lg:inline">
                          CR
                        </span>
                      )}
                    </button>

                    <div
                      role="dialog"
                      aria-label="Credits Wallet Popover"
                      data-open={walletOpen ? 'true' : 'false'}
                      className="nyrven-popover absolute right-0 z-50 mt-2 flex w-80 flex-col gap-md rounded-md border border-light-border-strong bg-light-surface p-lg shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
                    >
                      <div className="flex items-center justify-between border-b border-light-border pb-sm dark:border-dark-border">
                        <div className="flex flex-col">
                          <span className="font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                            Credits Wallet
                          </span>
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                            {isUnlimitedTier
                              ? 'Tier 10 Admin / Moderator'
                              : userProfile
                                ? `Tier ${userProfile.tier} Studio Member`
                                : 'Guest Allowance'}
                          </span>
                        </div>
                        <span className="rounded-sm border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-secondary">
                          {userProfile ? `TIER ${userProfile.tier}` : 'GUEST'}
                        </span>
                      </div>

                      <div className="flex flex-col gap-sm">
                        <div className="flex flex-col gap-xs rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                          <div className="flex items-center justify-between">
                            <span className="font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary">
                              Daily Credits
                            </span>
                            <span className="font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface">
                              {isUnlimitedTier
                                ? 'Unlimited'
                                : userProfile
                                  ? `${userProfile.dailyCredits.toLocaleString()} / ${userProfile.dailyCap.toLocaleString()}`
                                  : '500 / 500'}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-light-border dark:bg-dark-border">
                            <div
                              className="h-full rounded-full bg-accent-cyan"
                              style={{
                                width: `${isUnlimitedTier ? 100 : userProfile ? dailyPercent : 100}%`,
                              }}
                            />
                          </div>
                          <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                            {isUnlimitedTier
                              ? 'Unrestricted studio access enabled'
                              : userProfile
                                ? 'Refills daily at 07:00 WIB'
                                : 'One-time guest balance · No refill'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between rounded border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary">
                              Purchased Credits
                            </span>
                            <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                              Never expires
                            </span>
                          </div>
                          <span className="font-mono text-mono-sm font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                            {userProfile ? `${userProfile.purchasedCredits.toLocaleString()} CR` : '0 CR'}
                          </span>
                        </div>
                      </div>

                      {!userProfile ? (
                        <div className="grid grid-cols-2 gap-sm">
                          <Link
                            to="/wallet"
                            onClick={() => setWalletOpen(false)}
                            className="nyrven-btn inline-flex items-center justify-center rounded border border-light-border-strong bg-light-surface-raised px-md py-sm font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
                          >
                            Open Wallet
                          </Link>
                          <Link
                            to="/login"
                            onClick={() => setWalletOpen(false)}
                            className="nyrven-primary-btn inline-flex items-center justify-center rounded bg-light-primary px-md py-sm font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                          >
                            Sign In
                          </Link>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-sm">
                          <Link
                            to="/wallet"
                            onClick={() => setWalletOpen(false)}
                            className="nyrven-btn inline-flex items-center justify-center rounded border border-light-border-strong bg-light-surface-raised px-md py-sm font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
                          >
                            Open Wallet
                          </Link>
                          <Link
                            to="/wallet/buy"
                            onClick={() => setWalletOpen(false)}
                            className="nyrven-primary-btn inline-flex items-center justify-center rounded bg-light-primary px-md py-sm font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                          >
                            Buy Credits
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Notifications Bell Popover */}
                  <div ref={bellRef} className="relative hidden sm:block">
                    <button
                      type="button"
                      aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                      aria-expanded={bellOpen}
                      onClick={() => {
                        setBellOpen((prev) => !prev);
                        setWalletOpen(false);
                        setAccountMenuOpen(false);
                      }}
                      className="nyrven-btn relative inline-flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-surface text-light-text-secondary hover:border-light-border-strong hover:bg-light-surface-raised hover:text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised dark:hover:text-dark-on-surface sm:h-10 sm:w-10"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        notifications
                      </span>
                      {unreadCount > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent-cyan ring-2 ring-light-surface dark:ring-dark-surface"
                        />
                      )}
                    </button>
                    <div
                      role="dialog"
                      aria-label="Notifications"
                      data-open={bellOpen ? 'true' : 'false'}
                      className="nyrven-popover absolute right-0 z-50 mt-2 flex w-80 flex-col gap-sm rounded-md border border-light-border-strong bg-light-surface p-md shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
                    >
                      <div className="flex items-center justify-between border-b border-light-border pb-sm dark:border-dark-border">
                        <div className="flex items-center gap-xs">
                          <span className="font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                            Announcements
                          </span>
                          {unreadCount > 0 && (
                            <span className="rounded-sm bg-accent-cyan/15 px-1.5 py-0.5 font-mono text-[10px] text-accent-cyan tabular-nums">
                              {unreadCount} NEW
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setBellOpen(false)}
                          className="text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-primary"
                        >
                          <span className="material-symbols-outlined text-title-md">close</span>
                        </button>
                      </div>

                      {combinedAnnouncements.length > 0 ? (
                        <div className="flex max-h-64 flex-col gap-xs overflow-y-auto">
                          {combinedAnnouncements.slice(0, 4).map((item) => {
                            const isGold = item.priority === 'gold';
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  if (!item.read && announcements.some((a) => a.id === item.id)) {
                                    void markAnnouncementRead(item.id);
                                  }
                                  setBellOpen(false);
                                  const href = item.ctaHref?.trim() || '';
                                  if (/^https?:\/\//i.test(href)) {
                                    window.open(href, '_blank', 'noopener,noreferrer');
                                  } else if (href === '/' || /^\/[^/]/.test(href)) {
                                    navigate(href);
                                  } else {
                                    navigate(
                                      userProfile ? '/profile#recent-announcements' : '/changelog'
                                    );
                                  }
                                }}
                                className={`flex flex-col gap-0.5 rounded border p-sm text-left transition-colors ${
                                  isGold
                                    ? 'border-warning/40 bg-warning/10 hover:border-warning/60'
                                    : 'border-light-border bg-light-background-elevated hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:hover:border-dark-border-strong'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-xs">
                                  <span className="truncate font-title text-label-md text-light-on-surface dark:text-dark-on-surface">
                                    {item.title}
                                  </span>
                                  {!item.read && (
                                    <span
                                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                        isGold ? 'bg-warning' : 'bg-accent-cyan'
                                      }`}
                                    />
                                  )}
                                </div>
                                <p className="line-clamp-2 font-body text-label-sm text-light-text-secondary dark:text-dark-text-secondary">
                                  {item.message}
                                </p>
                                <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                                  {formatWibDateTime(item.createdAtMs)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="py-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          {userProfile
                            ? `Welcome back, ${userProfile.displayName}! No new studio announcements right now.`
                            : 'Sign in to access studio announcements and daily credit refills.'}
                        </p>
                      )}

                      <div className="flex items-center justify-between border-t border-light-border pt-sm dark:border-dark-border">
                        {userProfile ? (
                          <Link
                            to="/profile#recent-announcements"
                            onClick={() => setBellOpen(false)}
                            className="inline-flex items-center gap-xs font-label text-label-md text-accent-cyan hover:underline"
                          >
                            <span>All Announcements</span>
                            <span className="material-symbols-outlined text-body-md">arrow_forward</span>
                          </Link>
                        ) : (
                          <Link
                            to="/changelog"
                            onClick={() => setBellOpen(false)}
                            className="inline-flex items-center gap-xs font-label text-label-md text-accent-cyan hover:underline"
                          >
                            <span>View Changelog</span>
                            <span className="material-symbols-outlined text-body-md">arrow_forward</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Authentication Control: Sign In vs User Profile Avatar Menu */}
                  {headerRight ?? (
                    firebaseUser ? (
                      <div ref={accountMenuRef} className="relative">
                        <button
                          type="button"
                          aria-expanded={accountMenuOpen}
                          aria-haspopup="menu"
                          onClick={() => {
                            setAccountMenuOpen((prev) => !prev);
                            setWalletOpen(false);
                            setBellOpen(false);
                          }}
                          className="nyrven-btn inline-flex items-center gap-xs rounded border border-light-border bg-light-surface p-xs pr-sm text-light-on-surface hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface"
                        >
                          {userProfile?.photoURL ? (
                            <img src={userProfile.photoURL} alt={userProfile.displayName} className="h-7 w-7 rounded object-cover" />
                          ) : (
                            <div className="flex h-7 w-7 items-center justify-center rounded bg-accent-cyan/20 font-mono text-label-sm font-bold text-accent-cyan">
                              {initials}
                            </div>
                          )}
                          <span className="hidden max-w-[120px] truncate font-title text-title-md sm:inline">
                            {userProfile?.displayName || 'Member'}
                          </span>
                          <span className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">
                            expand_more
                          </span>
                        </button>

                        <div
                          role="menu"
                          aria-label="Account Menu"
                          data-open={accountMenuOpen ? 'true' : 'false'}
                          className="nyrven-popover absolute right-0 z-50 mt-2 flex w-64 flex-col gap-xs rounded-md border border-light-border-strong bg-light-surface p-sm shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
                        >
                          <div className="flex flex-col gap-1 border-b border-light-border px-md py-sm dark:border-dark-border">
                            <div className="flex items-center justify-between gap-sm">
                              <span className="truncate font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                                {userProfile?.displayName || 'Studio Member'}
                              </span>
                              <span className="shrink-0 rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                                {`TIER ${userProfile?.tier ?? 1} · ${(userProfile?.role || 'user').toUpperCase()}`}
                              </span>
                            </div>
                            <span className="truncate font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                              {firebaseUser.email}
                            </span>
                          </div>

                          {!isEmailVerified && (
                            <Link
                              to="/verify-email"
                              role="menuitem"
                              onClick={() => setAccountMenuOpen(false)}
                              className="flex w-full items-center gap-sm rounded-sm px-md py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/10"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                mark_email_unread
                              </span>
                              <span>Verify Email</span>
                            </Link>
                          )}

                          <Link
                            to="/profile"
                            role="menuitem"
                            aria-current={location.pathname === '/profile' ? 'page' : undefined}
                            onClick={() => setAccountMenuOpen(false)}
                            className={`flex w-full items-center justify-between rounded-sm px-md py-sm font-label text-label-md ${
                              location.pathname === '/profile'
                                ? 'bg-light-surface-raised text-accent-cyan dark:bg-dark-surface-raised'
                                : 'text-light-on-surface hover:bg-light-surface-raised dark:text-dark-on-surface dark:hover:bg-dark-surface-raised'
                            }`}
                          >
                            <span className="flex items-center gap-sm">
                              <span
                                className={`material-symbols-outlined text-title-md ${
                                  location.pathname === '/profile'
                                    ? 'text-accent-cyan'
                                    : 'text-light-text-muted dark:text-dark-text-muted'
                                }`}
                                aria-hidden="true"
                              >
                                person
                              </span>
                              <span>Profile</span>
                            </span>
                            {location.pathname === '/profile' && (
                              <span className="font-mono text-label-sm">Current</span>
                            )}
                          </Link>

                          <Link
                            to="/wallet"
                            role="menuitem"
                            aria-current={location.pathname === '/wallet' ? 'page' : undefined}
                            onClick={() => setAccountMenuOpen(false)}
                            className={`flex w-full items-center justify-between rounded-sm px-md py-sm font-label text-label-md ${
                              location.pathname === '/wallet'
                                ? 'bg-light-surface-raised text-accent-cyan dark:bg-dark-surface-raised'
                                : 'text-light-on-surface hover:bg-light-surface-raised dark:text-dark-on-surface dark:hover:bg-dark-surface-raised'
                            }`}
                          >
                            <span className="flex items-center gap-sm">
                              <span
                                className={`material-symbols-outlined text-title-md ${
                                  location.pathname === '/wallet'
                                    ? 'text-accent-cyan'
                                    : 'text-light-text-muted dark:text-dark-text-muted'
                                }`}
                                aria-hidden="true"
                              >
                                account_balance_wallet
                              </span>
                              <span>My Wallet</span>
                            </span>
                            {location.pathname === '/wallet' && (
                              <span className="font-mono text-label-sm">Current</span>
                            )}
                          </Link>

                          <Link
                            to="/profile#recent-announcements"
                            role="menuitem"
                            onClick={() => setAccountMenuOpen(false)}
                            className="flex w-full items-center justify-between rounded-sm px-md py-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-raised dark:text-dark-on-surface dark:hover:bg-dark-surface-raised"
                          >
                            <span className="flex items-center gap-sm">
                              <span className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">
                                notifications
                              </span>
                              <span>Announcements</span>
                            </span>
                            {unreadCount > 0 && (
                              <span className="rounded-sm bg-accent-cyan/15 px-1.5 py-0.5 font-mono text-[10px] text-accent-cyan tabular-nums">
                                {unreadCount}
                              </span>
                            )}
                          </Link>

                          <Link
                            to="/profile#account-security"
                            role="menuitem"
                            onClick={() => setAccountMenuOpen(false)}
                            className="flex w-full items-center gap-sm rounded-sm px-md py-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-raised dark:text-dark-on-surface dark:hover:bg-dark-surface-raised"
                          >
                            <span className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">
                              manage_accounts
                            </span>
                            <span>Account Settings</span>
                          </Link>

                          <Link
                            to="/wallet/buy"
                            role="menuitem"
                            onClick={() => setAccountMenuOpen(false)}
                            className="flex w-full items-center justify-between rounded-sm px-md py-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-raised dark:text-dark-on-surface dark:hover:bg-dark-surface-raised"
                          >
                            <span className="flex items-center gap-sm">
                              <span className="material-symbols-outlined text-title-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">
                                add_card
                              </span>
                              <span>Buy Credits</span>
                            </span>
                            {location.pathname === '/wallet/buy' && (
                              <span className="font-mono text-label-sm">Current</span>
                            )}
                          </Link>

                          {resolveEffectiveStaffRole(userProfile, firebaseUser) && (
                            <Link
                              to="/admin"
                              role="menuitem"
                              onClick={() => setAccountMenuOpen(false)}
                              className="mt-xs flex w-full items-center justify-between rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-md py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/20"
                            >
                              <span className="flex items-center gap-sm">
                                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                  admin_panel_settings
                                </span>
                                <span>Admin Control Center</span>
                              </span>
                              <span className="font-mono text-[10px] uppercase">Staff</span>
                            </Link>
                          )}

                          <div className="mt-xs border-t border-light-border pt-xs dark:border-dark-border">
                            <button
                              type="button"
                              role="menuitem"
                              onClick={async () => {
                                setAccountMenuOpen(false);
                                await signOutUser();
                              }}
                              className="flex w-full items-center gap-sm rounded-sm px-md py-sm font-label text-label-md text-error hover:bg-error/10"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                logout
                              </span>
                              <span>Sign Out</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <Link
                        to="/login"
                        className="nyrven-primary-btn inline-flex h-9 items-center justify-center gap-xs whitespace-nowrap rounded bg-light-primary px-sm font-label text-label-md text-light-on-primary transition-colors duration-state-change hover:bg-dark-surface-raised hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:bg-dark-primary dark:text-dark-on-primary sm:h-10 sm:px-md"
                      >
                        <span>Sign In</span>
                      </Link>
                    )
                  )}
                </>
              );
            })()}

            {/* Menu Button at Far Right */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="nyrven-btn inline-flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-surface text-light-on-surface transition-colors duration-state-change hover:border-light-border-strong hover:bg-light-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised sm:h-10 sm:w-10"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                menu
              </span>
            </button>
          </div>
        </div>
      </header>

      {maintenanceBanner && (
        <div
          role="status"
          className="border-b border-warning/40 bg-warning/10 px-lg py-sm text-center text-body-xs text-warning"
        >
          <span className="font-mono text-[11px] uppercase tracking-wider">Maintenance</span>
          <span className="mx-sm opacity-60">·</span>
          <span>{maintenanceBanner}</span>
        </div>
      )}

      <main
        id="top"
        key={location.pathname}
        onAnimationEnd={() => setPageAnimating(false)}
        className={`min-h-screen flex-1${pageAnimating && !reduceMotion ? ' nyrven-page-enter' : ''}`}
      >
        {children}
      </main>

      {/* 4-Column Footer */}
      <footer
        id="footer"
        className="border-t border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background"
      >
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-3xl px-2xl py-4xl md:grid-cols-12">
          {/* Brand Column */}
          <div className="flex flex-col gap-md md:col-span-4">
            <Link to="/" className="flex items-center gap-md">
              <BrandLogo className="h-6 w-auto object-contain" />
              <span className="font-headline text-title-md text-light-on-background dark:text-dark-primary">
                Nyrven
              </span>
            </Link>
            <p className="max-w-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              An independent space for software, experiments, and useful creations.
            </p>
          </div>

          {/* Navigation Column */}
          <div className="flex flex-col gap-sm md:col-span-3">
            <span className="mb-xs font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              Navigation
            </span>
            <Link to="/" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Home
            </Link>
            <Link to="/#projects" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Projects
            </Link>
            <Link to="/#mini-projects" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Mini Projects
            </Link>
            <Link to="/#tools" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Useful Tools
            </Link>
            <Link to="/about" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              About
            </Link>
            <Link to="/docs" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Docs
            </Link>
            <Link to="/faq" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              FAQ
            </Link>
            <Link to="/changelog" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Changelog
            </Link>
          </div>

          {/* Developer Column */}
          <div className="flex flex-col gap-sm md:col-span-3">
            <span className="mb-xs font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              Developer
            </span>
            <span className="font-title text-title-md text-light-on-background dark:text-dark-primary">
              M S RADITYA
            </span>
            <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Software Engineering &amp; Creative Technology
            </span>
            <a
              href="mailto:nyrven.project@gmail.com"
              className="mt-xs inline-flex items-center gap-xs font-mono text-mono-sm text-accent-cyan hover:underline"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                mail
              </span>
              <span>nyrven.project@gmail.com</span>
            </a>
          </div>

          {/* Connect Column */}
          <div className="flex flex-col gap-sm md:col-span-2">
            <span className="mb-xs font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              Connect
            </span>
            <Link to="/#support" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Instagram
            </Link>
            <Link to="/#support" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Discord
            </Link>
            <Link to="/" className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary">
              Website
            </Link>
            <a
              href="mailto:nyrven.project@gmail.com"
              className="text-body-sm text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary"
            >
              Email
            </a>
          </div>
        </div>

        <div className="border-t border-light-border dark:border-dark-border">
          <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-md px-2xl py-lg text-body-sm text-light-text-muted dark:text-dark-text-muted sm:flex-row">
            <span>© 2026 NYRVEN. All rights reserved.</span>
            <div className="flex flex-wrap items-center gap-xl">
              <Link to="/terms" className="hover:text-light-on-background dark:hover:text-dark-primary">
                Terms of Service
              </Link>
              <Link to="/privacy" className="hover:text-light-on-background dark:hover:text-dark-primary">
                Privacy Policy
              </Link>
              <Link to="/license" className="hover:text-light-on-background dark:hover:text-dark-primary">
                License
              </Link>
              <a
                href="#top"
                onClick={(event) => {
                  event.preventDefault();
                  window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
                }}
                className="inline-flex items-center gap-xs hover:text-light-on-background dark:hover:text-dark-primary"
              >
                <span>Back to top</span>
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  arrow_upward
                </span>
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* INTERACTIVE NAVIGATION DRAWER */}
      {drawerOpen && (
        <div
          id="nav-drawer-backdrop"
          className="fixed inset-0 z-50 flex justify-end bg-dark-background/80 backdrop-blur-md"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Site Navigation"
            onClick={(event) => event.stopPropagation()}
            className="nyrven-drawer-panel flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-light-border-strong bg-light-surface shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div>
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-light-border px-2xl py-xl dark:border-dark-border">
                <div className="flex items-center gap-md">
                  <BrandLogo className="h-6 w-auto object-contain" />
                  <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Nyrven
                  </span>
                  <span className="rounded-sm border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-mono-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">
                    STUDIO
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setDrawerOpen(false)}
                  className="nyrven-btn inline-flex h-9 items-center gap-xs rounded border border-light-border bg-light-surface-raised px-md font-mono text-mono-sm text-light-text-secondary hover:text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-secondary dark:hover:text-dark-on-surface"
                >
                  <span>ESC</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <div className="flex flex-col gap-xl p-2xl">
                {/* Quick Actions */}
                <div className="grid grid-cols-2 gap-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setSearchOpen(true);
                    }}
                    className="nyrven-btn flex items-center justify-between rounded-md border border-light-border bg-light-surface-raised p-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    <span className="flex items-center gap-xs font-label text-label-md">
                      <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                        search
                      </span>
                      <span>Quick Search</span>
                    </span>
                    <kbd className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      ⌘K
                    </kbd>
                  </button>
                  <a
                    href="mailto:nyrven.project@gmail.com"
                    className="nyrven-btn flex items-center justify-between rounded-md border border-light-border bg-light-surface-raised p-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    <span className="flex items-center gap-xs font-label text-label-md">
                      <span className="material-symbols-outlined text-title-md text-accent-cyan" aria-hidden="true">
                        mail
                      </span>
                      <span>Contact Studio</span>
                    </span>
                    <span className="material-symbols-outlined text-body-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">
                      north_east
                    </span>
                  </a>
                </div>

                {/* 09 Numbered Sections */}
                <div className="flex flex-col gap-xs">
                  <div className="mb-xs flex items-center justify-between px-xs">
                    <span className="font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                      Explore Studio
                    </span>
                    <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      09 SECTIONS
                    </span>
                  </div>
                  {DRAWER_SECTIONS.map((sec) => (
                    <Link
                      key={sec.num}
                      to={sec.to}
                      className="drawer-link group flex items-center justify-between gap-md rounded-md border border-transparent px-md py-sm transition-colors hover:border-light-border hover:bg-light-surface-raised dark:hover:border-dark-border dark:hover:bg-dark-surface-raised"
                    >
                      <div className="flex items-center gap-md">
                        <span className="w-5 font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          {sec.num}
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded border border-light-border bg-light-surface-raised group-hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface-raised">
                          <span className="material-symbols-outlined text-body-lg text-accent-cyan" aria-hidden="true">
                            {sec.icon}
                          </span>
                        </span>
                        <span className="font-title text-body-md text-light-on-surface dark:text-dark-on-surface">
                          {sec.label}
                        </span>
                        {sec.badge ? (
                          <span className="rounded-full border border-light-border bg-light-surface-raised px-sm py-0.5 font-mono text-label-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">
                            {sec.badge}
                          </span>
                        ) : null}
                      </div>
                      <span className="drawer-arrow material-symbols-outlined text-body-lg text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">
                        arrow_forward
                      </span>
                    </Link>
                  ))}
                </div>

                {/* Studio Pages Grid */}
                <div className="flex flex-col gap-md border-t border-light-border pt-xl dark:border-dark-border">
                  <span className="px-xs font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Resources &amp; Legal
                  </span>
                  <div className="grid grid-cols-2 gap-xs">
                    {DRAWER_RESOURCES.map((item) => {
                      const isActive = location.pathname === item.to;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          aria-current={isActive ? 'page' : undefined}
                          className={`drawer-link flex items-center justify-between rounded border px-md py-sm text-body-sm transition-colors ${
                            isActive
                              ? 'border-accent-cyan/50 bg-light-surface-raised text-accent-cyan dark:bg-dark-surface-raised'
                              : 'border-light-border bg-light-surface-raised/60 text-light-text-secondary hover:border-light-border-strong hover:text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised/60 dark:text-dark-text-secondary dark:hover:border-dark-border-strong dark:hover:text-dark-on-surface'
                          }`}
                        >
                          <span>{item.label}</span>
                          {isActive ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="flex items-center justify-between gap-md border-t border-light-border bg-light-background-elevated px-2xl py-lg dark:border-dark-border dark:bg-dark-background-elevated">
              <div className="flex flex-col">
                <span className="font-title text-label-md text-light-on-surface dark:text-dark-on-surface">
                  M S RADITYA
                </span>
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                  Production For Everything.
                </span>
              </div>
              <a
                href="mailto:nyrven.project@gmail.com"
                className="font-mono text-label-sm text-accent-cyan hover:underline"
              >
                nyrven.project@gmail.com
              </a>
            </div>
          </aside>
        </div>
      )}

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
