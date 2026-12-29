import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useMotion } from '@/app/MotionProvider';
import { useTheme } from '@/app/ThemeProvider';
import { useToast } from '@/app/ToastProvider';
import { BrandLogo } from '@/components/shared';
import { formatWibDateTime } from '@/data/tiers';
import {
  clearAdminGateGrant,
  fetchAdminAuditLogs,
  fetchAdminUsers,
  getAdminGateGrant,
  resolveEffectiveStaffRole,
} from '@/services/admin';
import type { AdminAuditLog, AuthUser } from '@/types/auth';

export interface AdminNavItem {
  id: string;
  label: string;
  path: string;
  icon: string;
  stage: 1 | 2 | 3 | 4;
  adminOnly?: boolean;
  description: string;
}

export interface AdminNavGroup {
  group: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    group: 'Core',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        path: '/admin',
        icon: 'dashboard',
        stage: 1,
        description: 'Live studio metrics, credit flows, QRIS revenue summary, and staff audit trail.',
      },
      {
        id: 'users',
        label: 'User Management',
        path: '/admin/users',
        icon: 'group',
        stage: 1,
        description: 'Search accounts, inspect user drawers, moderate statuses, and manage user credits.',
      },
      {
        id: 'roles',
        label: 'Roles & Permissions',
        path: '/admin/roles',
        icon: 'admin_panel_settings',
        stage: 4,
        adminOnly: true,
        description: 'Role hierarchy matrix, moderator permission scopes, and Tier 10 staff access.',
      },
    ],
  },
  {
    group: 'Credits & Billing',
    items: [
      {
        id: 'qris',
        label: 'QRIS Transactions',
        path: '/admin/qris',
        icon: 'qr_code_2',
        stage: 2,
        adminOnly: true,
        description: 'Monitor BuatQris invoices, expiration windows, and payment settlements.',
      },
      {
        id: 'reconciliation',
        label: 'Payment Reconciliation',
        path: '/admin/reconciliation',
        icon: 'receipt_long',
        stage: 2,
        adminOnly: true,
        description: 'Verify unsettled orders and resolve QRIS webhook discrepancies.',
      },
      {
        id: 'webhooks',
        label: 'Webhook Logs',
        path: '/admin/webhooks',
        icon: 'webhook',
        stage: 2,
        adminOnly: true,
        description: 'Inspect payment callback signatures, HTTP status codes, and retries.',
      },
      {
        id: 'packages',
        label: 'Credit Packages',
        path: '/admin/packages',
        icon: 'inventory_2',
        stage: 2,
        adminOnly: true,
        description: 'Configure permanent credit bundles, pricing IDR, and bonus XP awards.',
      },
      {
        id: 'daily-resets',
        label: 'Daily Reset Monitor',
        path: '/admin/daily-resets',
        icon: 'restart_alt',
        stage: 2,
        adminOnly: true,
        description: '07:00 WIB refill-to-cap batch monitor and queue status across all tiers.',
      },
    ],
  },
  {
    group: 'Operations',
    items: [
      {
        id: 'tools',
        label: 'Tools & Pricing',
        path: '/admin/tools',
        icon: 'build',
        stage: 3,
        description: 'Useful Tools credit pricing, telemetry health, and maintenance toggles.',
      },
      {
        id: 'announcements',
        label: 'Announcements',
        path: '/admin/announcements',
        icon: 'campaign',
        stage: 3,
        description: 'Broadcast studio notices and targeted user inbox alerts.',
      },
    ],
  },
  {
    group: 'Content',
    items: [
      {
        id: 'projects',
        label: 'Projects CMS',
        path: '/admin/projects',
        icon: 'deployed_code',
        stage: 3,
        description: 'Publish and curate studio projects, screenshots, and release domains.',
      },
      {
        id: 'mini-projects',
        label: 'Mini Projects CMS',
        path: '/admin/mini-projects',
        icon: 'science',
        stage: 3,
        description: 'Manage experiments, tags, and interactive mini-project showcases.',
      },
      {
        id: 'changelog',
        label: 'Docs & Changelog',
        path: '/admin/changelog',
        icon: 'history_edu',
        stage: 3,
        description: 'Edit studio changelog entries, documentation notes, and FAQ entries.',
      },
    ],
  },
  {
    group: 'Insights & System',
    items: [
      {
        id: 'analytics',
        label: 'Analytics & Reports',
        path: '/admin/analytics',
        icon: 'monitoring',
        stage: 4,
        description: 'Retention cohorts, tier distribution trends, and exportable CSV reports.',
      },
      {
        id: 'audit-logs',
        label: 'Audit Log Viewer',
        path: '/admin/audit-logs',
        icon: 'fact_check',
        stage: 4,
        description: 'Full searchable viewer for immutable admin & moderator actions.',
      },
      {
        id: 'tiers',
        label: 'Rank & Tier Config',
        path: '/admin/tiers',
        icon: 'military_tech',
        stage: 4,
        adminOnly: true,
        description: 'Review public Tiers 1–9 XP thresholds and daily refill-to-cap limits.',
      },
      {
        id: 'settings',
        label: 'System Settings',
        path: '/admin/settings',
        icon: 'tune',
        stage: 4,
        adminOnly: true,
        description: 'Global maintenance toggles, guest starter allowance, and security defaults.',
      },
    ],
  },
];

export const FLAT_ADMIN_NAV_ITEMS = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

export interface AdminShellProps {
  title?: string;
  activeNavId?: string;
  onSelectNav?: (id: string) => void;
  children: ReactNode | ((ctx: { staffRole: 'admin' | 'moderator'; userProfile: AuthUser }) => ReactNode);
}

export function AdminShell({ title, activeNavId, onSelectNav, children }: AdminShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { firebaseUser, userProfile, authLoading, signOutUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { reduceMotion, toggleMotion } = useMotion();
  const { pushToast } = useToast();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [alerts, setAlerts] = useState<AdminAuditLog[]>([]);
  const [flaggedUsersCount, setFlaggedUsersCount] = useState(0);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);

  const staffRole = resolveEffectiveStaffRole(userProfile, firebaseUser);
  const gateGrant = getAdminGateGrant(firebaseUser?.uid);
  const isGateValid = Boolean(
    staffRole &&
      gateGrant &&
      gateGrant.uid === firebaseUser?.uid &&
      gateGrant.expiresAtMs > Date.now()
  );

  useEffect(() => {
    const baseTitle = title ? `${title} — NYRVEN Admin` : 'Admin Control Center — NYRVEN';
    document.title = baseTitle;
  }, [title]);

  useEffect(() => {
    setMobileDrawerOpen(false);
    setNotifOpen(false);
    setAccountMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setAccountMenuOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    if (!staffRole || !isGateValid) return;
    let active = true;
    Promise.all([
      fetchAdminAuditLogs(8).catch(() => []),
      fetchAdminUsers(80).catch(() => []),
    ]).then(([logs, users]) => {
      if (!active) return;
      setAlerts(logs);
      setFlaggedUsersCount(
        users.filter((u) => u.status === 'suspended' || u.status === 'banned').length
      );
    });
    return () => {
      active = false;
    };
  }, [staffRole, isGateValid]);

  const visibleGroups = useMemo(() => {
    return ADMIN_NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((item) => staffRole === 'admin' || !item.adminOnly),
    })).filter((g) => g.items.length > 0);
  }, [staffRole]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-light-background text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
        <div className="flex flex-col items-center gap-md rounded-xl border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface">
          <span className="material-symbols-outlined animate-spin text-[28px] text-accent-cyan">
            progress_activity
          </span>
          <p className="font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
            Verifying staff session...
          </p>
        </div>
      </div>
    );
  }

  if (!onSelectNav && (!firebaseUser || !userProfile || !staffRole || !isGateValid)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-light-background px-lg text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
        <div className="panel-enter w-full max-w-lg rounded-2xl border border-light-border-strong bg-light-surface p-2xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface">
          <div className="flex items-center gap-md border-b border-light-border pb-lg dark:border-dark-border">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-warning/40 bg-warning/10 text-warning">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                shield_lock
              </span>
            </div>
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
                ADMIN ACCESS VERIFICATION REQUIRED
              </span>
              <h1 className="font-headline text-title-lg text-light-on-surface dark:text-dark-primary">
                Protected Control Center
              </h1>
            </div>
          </div>

          <p className="mt-lg font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
            {!firebaseUser
              ? 'Sign in with an eligible staff account and complete Admin Access Verification before entering the Control Center.'
              : !staffRole
                ? 'Your current account does not hold active Admin or Moderator privileges.'
                : 'Your staff verification session has not been initialized or has expired. Complete the verification checkpoint to continue.'}
          </p>

          <div className="mt-xl flex flex-wrap items-center gap-md">
            <button
              type="button"
              onClick={() => navigate('/admin/access')}
              className="nyrven-primary-btn inline-flex h-11 items-center gap-xs rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                verified_user
              </span>
              <span>Verify Staff Access</span>
            </button>
            <Link
              to="/"
              className="inline-flex h-11 items-center gap-xs rounded-md border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md text-light-on-surface hover:border-accent-cyan dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
            >
              <span>Return to Studio</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const safeProfile: AuthUser = userProfile ?? {
    uid: 'preview',
    email: 'preview@nyrven.studio',
    displayName: 'Staff Preview',
    emailVerified: true,
    role: 'admin',
    tier: 10,
    status: 'active',
    dailyCredits: 1000,
    dailyCap: 1000,
    purchasedCredits: 0,
  };

  const initials = (safeProfile.displayName || 'Staff')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const gateRemainingMins = gateGrant
    ? Math.max(1, Math.round((gateGrant.expiresAtMs - Date.now()) / 60000))
    : 120;

  return (
    <div className="flex min-h-screen flex-col bg-light-background text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
      {/* Topbar */}
      <header className="sticky top-0 z-30 h-16 border-b border-light-border bg-light-background/90 backdrop-blur-md dark:border-dark-border dark:bg-dark-background/90">
        <div className="flex h-full items-center justify-between gap-md px-lg lg:px-xl">
          <div className="flex items-center gap-md">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open admin sidebar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-light-border bg-light-surface hover:border-accent-cyan lg:hidden dark:border-dark-border dark:bg-dark-surface"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>

            <Link to="/admin" className="flex items-center gap-sm">
              <BrandLogo className="h-6 w-auto object-contain" />
              <span className="font-headline text-title-md tracking-tight text-light-on-background dark:text-dark-primary">
                Nyrven
              </span>
              <span className="hidden rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan sm:inline-flex">
                ADMIN
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-sm">
            {/* Role Scope Indicator */}
            <div
              className={`hidden items-center gap-xs rounded-sm border px-sm py-1 font-mono text-[11px] sm:inline-flex ${
                staffRole === 'admin'
                  ? 'border-accent-cyan/40 bg-accent-cyan/10 text-accent-cyan'
                  : 'border-spectral-purple/40 bg-spectral-purple/10 text-spectral-purple'
              }`}
              title={`Verified session valid for ~${gateRemainingMins}m`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              <span>
                {staffRole === 'admin' ? 'ADMIN · Full Access' : 'MODERATOR · Limited Scope'}
              </span>
            </div>

            {/* Admin Alerts Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  setNotifOpen((prev) => !prev);
                }}
                aria-label="Open staff alerts"
                aria-expanded={notifOpen}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-light-border bg-light-surface hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
                {(alerts.length > 0 || flaggedUsersCount > 0) && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent-cyan px-1 font-mono text-[9px] font-bold text-dark-background">
                    {Math.min(99, alerts.length + flaggedUsersCount)}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="panel-enter absolute right-0 top-[calc(100%+8px)] z-50 w-80 overflow-hidden rounded-xl border border-light-border-strong bg-light-surface shadow-2xl sm:w-96 dark:border-dark-border-strong dark:bg-dark-surface">
                  <div className="flex items-center justify-between border-b border-light-border px-lg py-md dark:border-dark-border">
                    <div>
                      <p className="font-title text-title-sm text-light-on-surface dark:text-dark-primary">
                        Control Center Alerts
                      </p>
                      <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                        {flaggedUsersCount} moderated account{flaggedUsersCount === 1 ? '' : 's'}
                      </p>
                    </div>
                    <Link
                      to="/admin/users?status=suspended"
                      onClick={() => setNotifOpen(false)}
                      className="font-mono text-[11px] text-accent-cyan hover:underline"
                    >
                      Inspect Flagged →
                    </Link>
                  </div>
                  <div className="max-h-80 divide-y divide-light-border overflow-y-auto dark:divide-dark-border">
                    {alerts.length === 0 ? (
                      <div className="p-lg text-center font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                        No recent staff audit events yet.
                      </div>
                    ) : (
                      alerts.slice(0, 5).map((log) => (
                        <div key={log.id} className="space-y-1 p-md hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised">
                          <div className="flex items-center justify-between gap-sm font-mono text-[10px]">
                            <span className="rounded-sm border border-light-border px-1.5 py-0.5 text-accent-cyan dark:border-dark-border">
                              {log.action}
                            </span>
                            <span className="text-light-text-muted dark:text-dark-text-muted">
                              {formatWibDateTime(log.createdAtMs)}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                            {log.summary}
                          </p>
                          <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            Actor: {log.actorName} · Target: {log.targetLabel}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-light-border bg-light-surface hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
            >
              <span className="material-symbols-outlined text-[20px]">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            {/* Motion Toggle */}
            <button
              type="button"
              onClick={toggleMotion}
              aria-label="Toggle reduce motion"
              className="hidden h-9 items-center gap-xs rounded-md border border-light-border bg-light-surface px-sm font-mono text-[11px] hover:border-light-border-strong sm:inline-flex dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
            >
              <span className="material-symbols-outlined text-[16px]">
                {reduceMotion ? 'motion_photos_off' : 'motion_photos_on'}
              </span>
              <span>{reduceMotion ? 'Reduced' : 'Motion'}</span>
            </button>

            {/* Staff Account Menu */}
            <div ref={accountRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setAccountMenuOpen((prev) => !prev);
                }}
                aria-expanded={accountMenuOpen}
                className="flex h-9 items-center gap-xs rounded-md border border-light-border bg-light-surface pl-1.5 pr-sm hover:border-accent-cyan dark:border-dark-border dark:bg-dark-surface"
              >
                {safeProfile.photoURL ? (
                  <img
                    src={safeProfile.photoURL}
                    alt={safeProfile.displayName}
                    className="h-6 w-6 rounded object-cover"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded bg-accent-cyan/15 font-mono text-[11px] font-semibold text-accent-cyan">
                    {initials}
                  </span>
                )}
                <span className="hidden max-w-[110px] truncate font-label text-label-md sm:inline">
                  {safeProfile.displayName}
                </span>
                <span className="material-symbols-outlined text-[16px] text-light-text-muted dark:text-dark-text-muted">
                  expand_more
                </span>
              </button>

              {accountMenuOpen && (
                <div className="panel-enter absolute right-0 top-[calc(100%+8px)] z-50 w-64 overflow-hidden rounded-xl border border-light-border-strong bg-light-surface p-sm shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface">
                  <div className="border-b border-light-border px-md py-sm dark:border-dark-border">
                    <p className="truncate font-title text-title-sm text-light-on-surface dark:text-dark-primary">
                      {safeProfile.displayName}
                    </p>
                    <p className="truncate font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      {safeProfile.email}
                    </p>
                    <p className="mt-1 font-mono text-[10px] uppercase text-accent-cyan">
                      {staffRole === 'admin' ? 'Tier 10 · Admin' : `Tier ${safeProfile.tier} · Moderator`}
                    </p>
                  </div>

                  <div className="space-y-0.5 py-xs">
                    <Link
                      to="/profile"
                      className="flex items-center gap-sm rounded-md px-md py-sm font-label text-label-md hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                    >
                      <span className="material-symbols-outlined text-[18px] text-light-text-muted dark:text-dark-text-muted">
                        person
                      </span>
                      <span>My Studio Profile</span>
                    </Link>
                    <Link
                      to="/wallet"
                      className="flex items-center gap-sm rounded-md px-md py-sm font-label text-label-md hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                    >
                      <span className="material-symbols-outlined text-[18px] text-light-text-muted dark:text-dark-text-muted">
                        account_balance_wallet
                      </span>
                      <span>My Wallet</span>
                    </Link>
                    <Link
                      to="/"
                      className="flex items-center gap-sm rounded-md px-md py-sm font-label text-label-md hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                    >
                      <span className="material-symbols-outlined text-[18px] text-light-text-muted dark:text-dark-text-muted">
                        public
                      </span>
                      <span>Public Studio Site</span>
                    </Link>
                    {firebaseUser && (
                      <button
                        type="button"
                        onClick={() => {
                          clearAdminGateGrant(firebaseUser.uid);
                          pushToast({ title: 'Staff verification session locked.', variant: 'info' });
                          navigate('/admin/access');
                        }}
                        className="flex w-full items-center gap-sm rounded-md px-md py-sm text-left font-label text-label-md hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                      >
                        <span className="material-symbols-outlined text-[18px] text-warning">
                          lock
                        </span>
                        <span>Lock Admin Session</span>
                      </button>
                    )}
                  </div>

                  {firebaseUser && (
                    <div className="border-t border-light-border pt-xs dark:border-dark-border">
                      <button
                        type="button"
                        onClick={async () => {
                          clearAdminGateGrant(firebaseUser.uid);
                          await signOutUser();
                          navigate('/login');
                        }}
                        className="flex w-full items-center gap-sm rounded-md px-md py-sm text-left font-label text-label-md text-error hover:bg-error/10"
                      >
                        <span className="material-symbols-outlined text-[18px]">logout</span>
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Frame: Desktop Sidebar + Workspace */}
      <div className="flex flex-1">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 flex-col border-r border-light-border bg-light-surface transition-[width] duration-200 lg:flex dark:border-dark-border dark:bg-dark-surface ${
            sidebarCollapsed ? 'w-[68px]' : 'w-[248px]'
          }`}
        >
          <div className="flex items-center justify-between border-b border-light-border px-md py-sm dark:border-dark-border">
            {!sidebarCollapsed && (
              <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                CONTROL MODULES
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded border border-light-border text-light-text-secondary hover:border-accent-cyan hover:text-accent-cyan dark:border-dark-border dark:text-dark-text-secondary"
            >
              <span className="material-symbols-outlined text-[16px]">
                {sidebarCollapsed ? 'chevron_right' : 'chevron_left'}
              </span>
            </button>
          </div>

          <nav
            aria-label="Admin Control Center navigation"
            className="admin-sidebar-scroll flex-1 space-y-lg overflow-y-auto px-sm py-md"
          >
            {visibleGroups.map((group) => (
              <div key={group.group} className="space-y-1">
                {!sidebarCollapsed && (
                  <p className="px-sm pb-0.5 font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    {group.group}
                  </p>
                )}
                {group.items.map((item) => {
                  const isActive = activeNavId
                    ? activeNavId === item.id
                    : item.path === '/admin'
                      ? location.pathname === '/admin'
                      : location.pathname.startsWith(item.path);
                  return (
                    <Link
                      key={item.id}
                      to={onSelectNav ? '#admin-preview' : item.path}
                      onClick={(e) => {
                        if (onSelectNav) {
                          e.preventDefault();
                          onSelectNav(item.id);
                        }
                      }}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`flex items-center justify-between gap-sm rounded-md px-sm py-2 font-label text-label-md transition-colors ${
                        isActive
                          ? 'bg-accent-cyan/12 text-accent-cyan'
                          : 'text-light-text-secondary hover:bg-light-surface-raised hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised dark:hover:text-dark-primary'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-sm">
                        <span className="material-symbols-outlined shrink-0 text-[18px]">
                          {item.icon}
                        </span>
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!sidebarCollapsed && item.stage > 4 && (
                        <span className="shrink-0 rounded-sm border border-light-border px-1 py-0.5 font-mono text-[9px] text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                          S{item.stage}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="border-t border-light-border p-sm dark:border-dark-border">
            <Link
              to="/"
              title="Return to Studio"
              className="flex items-center gap-sm rounded-md px-sm py-2 font-label text-label-md text-light-text-secondary hover:bg-light-surface-raised hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised dark:hover:text-dark-primary"
            >
              <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              {!sidebarCollapsed && <span>Back to Studio</span>}
            </Link>
          </div>
        </aside>

        {/* Workspace Content */}
        <main className="min-w-0 flex-1">
          {typeof children === 'function'
            ? children({ staffRole: staffRole ?? 'admin', userProfile: safeProfile })
            : children}
        </main>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-dark-background/80 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Admin Navigation"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-72 flex-col border-r border-light-border-strong bg-light-surface shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div className="flex items-center justify-between border-b border-light-border px-lg py-md dark:border-dark-border">
              <div className="flex items-center gap-sm">
                <BrandLogo className="h-6 w-auto object-contain" />
                <span className="font-headline text-title-md">Nyrven Admin</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-light-border dark:border-dark-border"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <nav className="flex-1 space-y-lg overflow-y-auto p-md">
              {visibleGroups.map((group) => (
                <div key={group.group} className="space-y-1">
                  <p className="px-sm font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    {group.group}
                  </p>
                  {group.items.map((item) => {
                    const isActive =
                      item.path === '/admin'
                        ? location.pathname === '/admin'
                        : location.pathname.startsWith(item.path);
                    return (
                      <Link
                        key={item.id}
                        to={item.path}
                        className={`flex items-center justify-between rounded-md px-sm py-2 font-label text-label-md ${
                          isActive
                            ? 'bg-accent-cyan/12 text-accent-cyan'
                            : 'text-light-text-secondary hover:bg-light-surface-raised dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised'
                        }`}
                      >
                        <span className="flex items-center gap-sm">
                          <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                          <span>{item.label}</span>
                        </span>
                        {item.stage > 4 && (
                          <span className="rounded-sm border border-light-border px-1 font-mono text-[9px] text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                            S{item.stage}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}
    </div>
  );
}

export function AdminStagedModulePage({ sectionId }: { sectionId: string }) {
  const item = FLAT_ADMIN_NAV_ITEMS.find((i) => i.path === `/admin/${sectionId}`);
  const stageDescriptions: Record<number, string> = {
    2: 'Stage 2 — Credits, BuatQris Transactions, Webhooks & Daily Reset Queue',
    3: 'Stage 3 — Content CMS, Announcements & Useful Tools Operations',
    4: 'Stage 4 — Role Permissions, Rank Tier Config, Analytics & Audit Viewer',
  };

  return (
    <AdminShell title={item?.label || 'Scheduled Module'}>
      {({ staffRole }) => (
        <div className="mx-auto max-w-4xl px-lg py-3xl lg:px-2xl">
          <div className="panel-enter rounded-2xl border border-light-border-strong bg-light-surface p-2xl dark:border-dark-border-strong dark:bg-dark-surface">
            <div className="flex flex-wrap items-center justify-between gap-md border-b border-light-border pb-lg dark:border-dark-border">
              <div className="flex items-center gap-md">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-accent-cyan/40 bg-accent-cyan/10 text-accent-cyan">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    {item?.icon || 'layers'}
                  </span>
                </div>
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
                    {item ? stageDescriptions[item.stage] : 'STAGED DELIVERY ROADMAP'}
                  </span>
                  <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-primary">
                    {item?.label || 'Scheduled Admin Module'}
                  </h1>
                </div>
              </div>
              <span className="rounded-sm border border-warning/40 bg-warning/10 px-sm py-1 font-mono text-[11px] uppercase text-warning">
                Scheduled · Stage {item?.stage ?? 2}
              </span>
            </div>

            <p className="mt-lg font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
              {item?.description ||
                'This Control Center module is scheduled in the next rollout stage so every subsystem stays thoroughly verified.'}
            </p>

            {item?.adminOnly && staffRole === 'moderator' ? (
              <div className="mt-lg rounded-lg border border-spectral-purple/40 bg-spectral-purple/10 p-md font-body text-body-sm text-spectral-purple">
                Moderator accounts have read-only / limited scope on financial and configuration sections.
              </div>
            ) : (
              <div className="mt-lg rounded-lg border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                <p className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  CURRENTLY LIVE IN STAGE 1
                </p>
                <div className="mt-sm flex flex-wrap gap-sm">
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-xs rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/20"
                  >
                    <span className="material-symbols-outlined text-[16px]">dashboard</span>
                    <span>Control Center Overview</span>
                  </Link>
                  <Link
                    to="/admin/users"
                    className="inline-flex items-center gap-xs rounded-md border border-light-border-strong bg-light-surface px-md py-sm font-label text-label-md hover:border-accent-cyan dark:border-dark-border-strong dark:bg-dark-surface"
                  >
                    <span className="material-symbols-outlined text-[16px]">group</span>
                    <span>User Management &amp; Drawer</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
