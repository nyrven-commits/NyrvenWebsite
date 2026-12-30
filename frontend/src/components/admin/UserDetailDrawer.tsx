import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import {
  PUBLIC_TIERS,
  formatWibDateTime,
  getNextTierByLevel,
  getTierByLevel,
  getTierForXp,
} from '@/data/tiers';
import {
  adminAddModerationNote,
  adminAdjustUserXp,
  adminTriggerManualDailyReset,
  adminUpdateUserRole,
  fetchUserDetailBundle,
  type UserDetailBundle,
} from '@/services/admin';
import type { AuthUser, ModerationNote, ToolActivityRecord } from '@/types/auth';

type DrawerTab =
  | 'overview'
  | 'account'
  | 'rank'
  | 'wallet'
  | 'activity'
  | 'announcements'
  | 'moderation';

export interface UserDetailDrawerProps {
  open: boolean;
  onClose: () => void;
  targetUser: AuthUser | null;
  allUsers: AuthUser[];
  onSelectUser: (uid: string) => void;
  staffRole: 'admin' | 'moderator';
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  onUserUpdated: (updated: AuthUser) => void;
  onOpenCreditDialog: (user: AuthUser) => void;
  onOpenStatusModal: (
    user: AuthUser,
    action: 'suspend' | 'restore' | 'ban' | 'unban'
  ) => void;
}

export function UserDetailDrawer({
  open,
  onClose,
  targetUser,
  allUsers,
  onSelectUser,
  staffRole,
  actor,
  onUserUpdated,
  onOpenCreditDialog,
  onOpenStatusModal,
}: UserDetailDrawerProps) {
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<DrawerTab>('overview');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bundle, setBundle] = useState<UserDetailBundle | null>(null);

  // Sub-modals & forms
  const [ledgerFilter, setLedgerFilter] = useState<string>('all');
  const [opDetail, setOpDetail] = useState<ToolActivityRecord | null>(null);
  const [xpModalOpen, setXpModalOpen] = useState(false);
  const [xpOp, setXpOp] = useState<'grant' | 'deduct'>('grant');
  const [xpAmountStr, setXpAmountStr] = useState('250');
  const [xpReason, setXpReason] = useState('');
  const [xpBusy, setXpBusy] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  const [noteCategory, setNoteCategory] = useState<ModerationNote['category']>('General');
  const [noteText, setNoteText] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const [roleValue, setRoleValue] = useState<AuthUser['role']>('user');
  const [roleReason, setRoleReason] = useState('');
  const [roleBusy, setRoleBusy] = useState(false);

  const loadBundle = useCallback(async () => {
    if (!targetUser) return;
    setLoading(true);
    setLoadError(null);
    try {
      const next = await fetchUserDetailBundle(targetUser.uid, staffRole);
      setBundle(next);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load user telemetry.');
    } finally {
      setLoading(false);
    }
  }, [targetUser, staffRole]);

  useEffect(() => {
    if (!open || !targetUser) return;
    setRoleValue(targetUser.role);
    setRoleReason('');
    setNoteText('');
    setLedgerFilter('all');
    loadBundle();
  }, [open, targetUser?.uid, loadBundle]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (xpModalOpen) setXpModalOpen(false);
        else if (resetModalOpen) setResetModalOpen(false);
        else if (opDetail) setOpDetail(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, xpModalOpen, resetModalOpen, opDetail, onClose]);

  const filteredLedger = useMemo(() => {
    const rows = bundle?.ledger ?? [];
    if (ledgerFilter === 'all') return rows;
    return rows.filter((l) => l.type === ledgerFilter);
  }, [bundle?.ledger, ledgerFilter]);

  if (!open || !targetUser) return null;

  const isAdminActor = staffRole === 'admin';
  const isStaffTarget = targetUser.role !== 'user';
  const canModeratorActOnTarget =
    staffRole === 'moderator' &&
    targetUser.role === 'user' &&
    targetUser.status !== 'banned' &&
    targetUser.uid !== actor.uid;
  const canModerateStatus =
    targetUser.uid !== actor.uid && (isAdminActor || canModeratorActOnTarget);

  const tierDef =
    targetUser.tier === 10
      ? {
          level: 10,
          name: 'Admin / Staff',
          icon: 'shield_person',
          dailyCap: targetUser.dailyCap,
          minXp: 0,
        }
      : getTierByLevel(targetUser.tier);
  const nextTier = targetUser.tier >= 9 ? null : getNextTierByLevel(targetUser.tier);
  const currentXp = targetUser.xp ?? 0;

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(targetUser.uid).catch(() => {});
    pushToast({ title: `Copied UID ${targetUser.uid}`, variant: 'success' });
  };

  const handleSubmitXp = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseInt(xpAmountStr || '0', 10);
    if (!Number.isInteger(amt) || amt <= 0 || xpReason.trim().length < 4) {
      pushToast({ title: 'Provide a valid positive XP integer and reason.', variant: 'error' });
      return;
    }
    setXpBusy(true);
    try {
      const res = await adminAdjustUserXp({
        actor,
        target: targetUser,
        op: xpOp,
        amount: amt,
        reason: xpReason,
      });
      onUserUpdated({
        ...targetUser,
        xp: res.nextXp,
        tier: res.nextTier,
        dailyCap: res.nextDailyCap,
        updatedAtMs: Date.now(),
      });
      setXpModalOpen(false);
      setXpReason('');
      await loadBundle();
      pushToast({ title: 'Rank XP updated & audit log recorded.', variant: 'success' });
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : 'Failed to adjust XP.',
        variant: 'error',
      });
    } finally {
      setXpBusy(false);
    }
  };

  const handleManualReset = async () => {
    setResetBusy(true);
    try {
      const res = await adminTriggerManualDailyReset(actor, targetUser);
      onUserUpdated({
        ...targetUser,
        dailyCredits: targetUser.dailyCap,
        updatedAtMs: Date.now(),
      });
      setResetModalOpen(false);
      await loadBundle();
      pushToast({
        title: `Manual daily reset applied (+${res.refillAmount.toLocaleString()} credits).`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : 'Failed to reset daily balance.',
        variant: 'error',
      });
    } finally {
      setResetBusy(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setNoteBusy(true);
    try {
      const created = await adminAddModerationNote({
        actor,
        targetUid: targetUser.uid,
        targetLabel: `${targetUser.displayName} (${targetUser.email})`,
        category: noteCategory,
        text: noteText,
      });
      setBundle((prev) =>
        prev
          ? { ...prev, notes: [created, ...prev.notes] }
          : {
              ledger: [],
              activities: [],
              purchases: [],
              announcements: [],
              notes: [created],
              auditLogs: [],
            }
      );
      setNoteText('');
      pushToast({ title: 'Internal moderation note added.', variant: 'success' });
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : 'Unable to save note.',
        variant: 'error',
      });
    } finally {
      setNoteBusy(false);
    }
  };

  const handleRoleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminActor || roleValue === targetUser.role) return;
    setRoleBusy(true);
    try {
      await adminUpdateUserRole({
        actor,
        target: targetUser,
        nextRole: roleValue,
        reason: roleReason,
      });
      const resolved = getTierForXp(targetUser.xp ?? 0);
      const isStaffRole = roleValue === 'admin' || roleValue === 'moderator';
      onUserUpdated({
        ...targetUser,
        role: roleValue,
        tier: isStaffRole ? 10 : resolved.level,
        dailyCap: isStaffRole ? Math.max(targetUser.dailyCap || 1000, resolved.dailyCap) : resolved.dailyCap,
        updatedAtMs: Date.now(),
      });
      setRoleReason('');
      await loadBundle();
      pushToast({ title: `Role updated to ${roleValue.toUpperCase()}.`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : 'Unable to update role.',
        variant: 'error',
      });
    } finally {
      setRoleBusy(false);
    }
  };

  const tabs: Array<{ id: DrawerTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'account', label: 'Account' },
    { id: 'rank', label: 'Rank & XP' },
    { id: 'wallet', label: 'Wallet & Credits' },
    { id: 'activity', label: 'Tool Activity' },
    { id: 'announcements', label: 'Announcements' },
    { id: 'moderation', label: 'Moderation' },
  ];

  const statusBadgeCls =
    targetUser.status === 'active'
      ? 'border-success/40 bg-success/10 text-success'
      : targetUser.status === 'suspended'
        ? 'border-warning/40 bg-warning/10 text-warning'
        : 'border-error/40 bg-error/10 text-error';

  const initials = (targetUser.displayName || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex justify-end bg-dark-background/75 backdrop-blur-sm"
        onClick={onClose}
      >
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="User Detail & Moderation Drawer"
          onClick={(e) => e.stopPropagation()}
          className="drawer-enter flex h-full w-full max-w-[740px] flex-col border-l border-light-border-strong bg-light-background shadow-2xl dark:border-dark-border-strong dark:bg-dark-background"
        >
          {/* Drawer Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-sm border-b border-light-border bg-light-surface px-lg py-md dark:border-dark-border dark:bg-dark-surface">
            <div className="flex min-w-0 items-center gap-sm">
              <select
                aria-label="Switch inspected user"
                value={targetUser.uid}
                onChange={(e) => onSelectUser(e.target.value)}
                className="h-9 max-w-[230px] rounded-md border border-light-border-strong bg-light-background-elevated px-sm font-label text-label-md focus:border-accent-cyan focus:outline-none dark:border-dark-border-strong dark:bg-dark-background-elevated"
              >
                {allUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.role})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleCopyUid}
                className="inline-flex h-9 items-center gap-1 rounded-md border border-light-border px-sm font-mono text-[11px] hover:border-accent-cyan dark:border-dark-border"
                title="Copy UID"
              >
                <span className="max-w-[110px] truncate">{targetUser.uid}</span>
                <span className="material-symbols-outlined text-[14px]">content_copy</span>
              </button>
            </div>

            <div className="flex items-center gap-xs">
              <button
                type="button"
                onClick={loadBundle}
                disabled={loading}
                aria-label="Reload user details"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-light-border hover:border-accent-cyan dark:border-dark-border"
              >
                <span className={`material-symbols-outlined text-[18px] ${loading ? 'animate-spin' : ''}`}>
                  refresh
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close user drawer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-light-border hover:border-accent-cyan dark:border-dark-border"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>

          {/* Identity Header Card */}
          <div className="border-b border-light-border bg-light-surface px-lg py-md dark:border-dark-border dark:bg-dark-surface">
            <div className="flex flex-wrap items-center justify-between gap-md">
              <div className="flex min-w-0 items-center gap-md">
                {targetUser.photoURL ? (
                  <img
                    src={targetUser.photoURL}
                    alt={targetUser.displayName}
                    className="h-12 w-12 shrink-0 rounded-xl border border-light-border object-cover dark:border-dark-border"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-accent-cyan/40 bg-accent-cyan/15 font-headline text-title-md text-accent-cyan">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-xs">
                    <h2 className="truncate font-headline text-title-lg text-light-on-surface dark:text-dark-primary">
                      {targetUser.displayName}
                    </h2>
                    <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase ${statusBadgeCls}`}>
                      {targetUser.status}
                    </span>
                    <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-accent-cyan">
                      {targetUser.role} · T{targetUser.tier}
                    </span>
                  </div>
                  <p className="truncate font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                    {targetUser.email} ·{' '}
                    <span className={targetUser.emailVerified ? 'text-success' : 'text-warning'}>
                      {targetUser.emailVerified ? 'Email Verified' : 'Unverified'}
                    </span>
                  </p>
                </div>
              </div>

              {isAdminActor && (
                <button
                  type="button"
                  onClick={() => onOpenCreditDialog(targetUser)}
                  className="nyrven-primary-btn inline-flex items-center gap-xs rounded-md bg-light-primary px-md py-sm font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  <span className="material-symbols-outlined text-[16px]">tune</span>
                  <span>Adjust Credits</span>
                </button>
              )}
            </div>

            {/* Tabs */}
            <div className="table-scroll -mx-lg mt-md flex gap-1 overflow-x-auto px-lg">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded-md border px-sm py-1.5 font-label text-label-md transition-colors ${
                    activeTab === tab.id
                      ? 'border-accent-cyan/50 bg-accent-cyan/12 text-accent-cyan'
                      : 'border-transparent text-light-text-secondary hover:bg-light-surface-raised hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised dark:hover:text-dark-primary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-lg">
            {loading ? (
              <div className="space-y-md py-2xl text-center">
                <span className="material-symbols-outlined animate-spin text-[28px] text-accent-cyan">
                  progress_activity
                </span>
                <p className="font-mono text-[12px] text-light-text-muted dark:text-dark-text-muted">
                  Loading Firestore profile &amp; subcollections...
                </p>
              </div>
            ) : loadError ? (
              <div className="rounded-xl border border-error/40 bg-error/10 p-lg text-error">
                <p className="font-title text-title-md">Failed to load user details</p>
                <p className="mt-1 font-body text-body-sm">{loadError}</p>
                <button
                  type="button"
                  onClick={loadBundle}
                  className="mt-md rounded-md border border-error/50 px-md py-xs font-label text-label-md"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div key={activeTab} className="panel-enter space-y-lg">
                {/* OVERVIEW TAB */}
                {activeTab === 'overview' && (
                  <>
                    <div className="grid grid-cols-2 gap-sm sm:grid-cols-4">
                      <div className="rounded-xl border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
                        <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                          Rank XP
                        </p>
                        <p className="mt-1 font-headline text-title-lg tabular-nums">
                          {currentXp.toLocaleString()}
                        </p>
                        <p className="font-mono text-[10px] text-accent-cyan">{tierDef.name}</p>
                      </div>
                      <div className="rounded-xl border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
                        <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                          Daily Credits
                        </p>
                        <p className="mt-1 font-headline text-title-lg tabular-nums text-accent-cyan">
                          {targetUser.dailyCredits.toLocaleString()}
                        </p>
                        <p className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                          Cap {targetUser.dailyCap.toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
                        <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                          Purchased Pool
                        </p>
                        <p className="mt-1 font-headline text-title-lg tabular-nums text-success">
                          {targetUser.purchasedCredits.toLocaleString()}
                        </p>
                        <p className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                          Permanent
                        </p>
                      </div>
                      <div className="rounded-xl border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
                        <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                          Tool Runs
                        </p>
                        <p className="mt-1 font-headline text-title-lg tabular-nums">
                          {(bundle?.activities ?? []).length}
                        </p>
                        <p className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                          {(bundle?.notes ?? []).length} mod notes
                        </p>
                      </div>
                    </div>

                    {targetUser.status !== 'active' && (
                      <div className="rounded-xl border border-warning/40 bg-warning/10 p-md">
                        <p className="font-mono text-[11px] uppercase text-warning">
                          Account Restricted · {targetUser.status.toUpperCase()}
                        </p>
                        <p className="mt-xs font-body text-body-sm">
                          {targetUser.statusReason || 'No reason documented.'}
                        </p>
                      </div>
                    )}

                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <div className="mb-sm flex items-center justify-between">
                        <h3 className="font-title text-title-md">Latest Ledger Entries</h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('wallet')}
                          className="font-mono text-[11px] text-accent-cyan hover:underline"
                        >
                          Open Wallet Tab →
                        </button>
                      </div>
                      {(bundle?.ledger ?? []).length === 0 ? (
                        <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                          No credit ledger entries recorded for this account.
                        </p>
                      ) : (
                        <div className="divide-y divide-light-border dark:divide-dark-border">
                          {(bundle?.ledger ?? []).slice(0, 4).map((l) => (
                            <div key={l.id} className="flex items-center justify-between py-xs text-body-sm">
                              <div className="min-w-0">
                                <p className="truncate font-label text-label-md">{l.title}</p>
                                <p className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                                  {formatWibDateTime(l.createdAtMs)} · {l.walletSource}
                                </p>
                              </div>
                              <span
                                className={`font-mono text-[12px] font-semibold tabular-nums ${
                                  l.amountDelta >= 0 ? 'text-success' : 'text-error'
                                }`}
                              >
                                {l.amountDelta >= 0 ? '+' : ''}
                                {l.amountDelta.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* ACCOUNT TAB */}
                {activeTab === 'account' && (
                  <div className="space-y-lg">
                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <h3 className="mb-md font-title text-title-md">Identity &amp; Metadata</h3>
                      <dl className="divide-y divide-light-border font-body text-body-sm dark:divide-dark-border">
                        {[
                          ['Firebase UID', targetUser.uid],
                          ['Display Name', targetUser.displayName],
                          ['Email Address', targetUser.email],
                          ['Auth Provider', targetUser.authProvider || 'password'],
                          ['Bio', targetUser.bio || '—'],
                          ['Joined', targetUser.createdAtMs ? formatWibDateTime(targetUser.createdAtMs) : '—'],
                          ['Last Updated', targetUser.updatedAtMs ? formatWibDateTime(targetUser.updatedAtMs) : '—'],
                        ].map(([k, v]) => (
                          <div key={k} className="flex items-start justify-between gap-md py-sm">
                            <dt className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                              {k}
                            </dt>
                            <dd className="max-w-[65%] break-words text-right">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>

                    {/* Role Assignment (Admin Only) */}
                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <div className="flex items-center justify-between">
                        <h3 className="font-title text-title-md">Role Assignment</h3>
                        <span className="font-mono text-[10px] uppercase text-accent-cyan">
                          ADMIN ONLY
                        </span>
                      </div>
                      {!isAdminActor ? (
                        <p className="mt-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          Only Tier 10 Admin accounts can promote or demote user roles.
                        </p>
                      ) : (
                        <form onSubmit={handleRoleUpdate} className="mt-md space-y-sm">
                          <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                            <select
                              value={roleValue}
                              onChange={(e) => setRoleValue(e.target.value as AuthUser['role'])}
                              className="h-10 rounded-md border border-light-border-strong bg-light-background-elevated px-sm font-label text-label-md dark:border-dark-border-strong dark:bg-dark-background-elevated"
                            >
                              <option value="user">User (Public Tiers 1–9)</option>
                              <option value="moderator">Moderator (Limited Staff)</option>
                              <option value="admin">Admin (Tier 10 Full)</option>
                            </select>
                            <input
                              type="text"
                              value={roleReason}
                              onChange={(e) => setRoleReason(e.target.value)}
                              placeholder="Reason for role change..."
                              className="h-10 rounded-md border border-light-border bg-light-background-elevated px-sm font-body text-body-sm dark:border-dark-border dark:bg-dark-background-elevated"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={roleBusy || roleValue === targetUser.role}
                            className="nyrven-primary-btn rounded-md bg-light-primary px-md py-xs font-label text-label-md text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"
                          >
                            {roleBusy ? 'Saving...' : 'Update Role & Sync Audit Log'}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                )}

                {/* RANK & XP TAB */}
                {activeTab === 'rank' && (
                  <div className="space-y-lg">
                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <div className="flex flex-wrap items-center justify-between gap-sm">
                        <div>
                          <span className="font-mono text-[10px] uppercase text-accent-cyan">
                            TIER {targetUser.tier} · {tierDef.name.toUpperCase()}
                          </span>
                          <h3 className="mt-0.5 font-headline text-headline-sm tabular-nums">
                            {currentXp.toLocaleString()} XP
                          </h3>
                        </div>
                        {isAdminActor && targetUser.role === 'user' && (
                          <button
                            type="button"
                            onClick={() => setXpModalOpen(true)}
                            className="rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md py-xs font-label text-label-md text-accent-cyan hover:bg-accent-cyan/20"
                          >
                            Adjust XP
                          </button>
                        )}
                      </div>

                      {nextTier && targetUser.tier < 10 && (
                        <div className="mt-md space-y-1">
                          <div className="flex justify-between font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            <span>Next: T{nextTier.level} {nextTier.name}</span>
                            <span>
                              {currentXp.toLocaleString()} / {nextTier.minXp.toLocaleString()} XP
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-light-background-elevated dark:bg-dark-background-elevated">
                            <div
                              className="h-full bg-accent-cyan"
                              style={{
                                width: `${Math.min(100, Math.round((currentXp / Math.max(1, nextTier.minXp)) * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <h4 className="mb-sm font-title text-title-md">Public Rank Thresholds</h4>
                      <div className="grid grid-cols-1 gap-xs sm:grid-cols-3">
                        {PUBLIC_TIERS.map((t) => (
                          <div
                            key={t.level}
                            className={`rounded-lg border p-sm ${
                              targetUser.tier === t.level
                                ? 'border-accent-cyan bg-accent-cyan/10'
                                : 'border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated'
                            }`}
                          >
                            <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                              Tier {t.level} · {t.minXp.toLocaleString()} XP
                            </p>
                            <p className="font-label text-label-md">{t.name}</p>
                            <p className="font-mono text-[10px] text-accent-cyan">
                              Cap {t.dailyCap.toLocaleString()}/day
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* WALLET & CREDITS TAB */}
                {activeTab === 'wallet' && (
                  <div className="space-y-lg">
                    <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
                      <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase text-accent-cyan">
                            Daily Credits (07:00 WIB Refill)
                          </span>
                          {isAdminActor && (
                            <button
                              type="button"
                              onClick={() => setResetModalOpen(true)}
                              className="font-mono text-[10px] text-accent-cyan hover:underline"
                            >
                              Manual Reset →
                            </button>
                          )}
                        </div>
                        <p className="mt-xs font-headline text-headline-sm tabular-nums">
                          {targetUser.dailyCredits.toLocaleString()} / {targetUser.dailyCap.toLocaleString()}
                        </p>
                      </div>

                      <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase text-success">
                            Purchased Credits (Permanent)
                          </span>
                          {isAdminActor && (
                            <button
                              type="button"
                              onClick={() => onOpenCreditDialog(targetUser)}
                              className="font-mono text-[10px] text-success hover:underline"
                            >
                              Grant / Deduct →
                            </button>
                          )}
                        </div>
                        <p className="mt-xs font-headline text-headline-sm tabular-nums text-success">
                          {targetUser.purchasedCredits.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* Ledger Table */}
                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <div className="mb-md flex flex-wrap items-center justify-between gap-sm">
                        <h3 className="font-title text-title-md">Credit Ledger</h3>
                        <select
                          aria-label="Filter credit ledger type"
                          value={ledgerFilter}
                          onChange={(e) => setLedgerFilter(e.target.value)}
                          className="h-8 rounded border border-light-border bg-light-background-elevated px-sm font-mono text-[11px] dark:border-dark-border dark:bg-dark-background-elevated"
                        >
                          <option value="all">All Types</option>
                          <option value="spend">Spend</option>
                          <option value="purchase">Purchase</option>
                          <option value="refill">Refill</option>
                          <option value="adjustment">Admin Adjustment</option>
                        </select>
                      </div>

                      {filteredLedger.length === 0 ? (
                        <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                          No ledger entries match this filter.
                        </p>
                      ) : (
                        <div className="table-scroll overflow-x-auto">
                          <table className="w-full text-left font-body text-body-sm">
                            <thead>
                              <tr className="border-b border-light-border font-mono text-[10px] uppercase text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                                <th className="py-2 pr-sm">Time</th>
                                <th className="py-2 pr-sm">Event</th>
                                <th className="py-2 pr-sm">Wallet</th>
                                <th className="py-2 text-right">Delta</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-light-border dark:divide-dark-border">
                              {filteredLedger.map((entry) => (
                                <tr key={entry.id}>
                                  <td className="whitespace-nowrap py-2 pr-sm font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                                    {formatWibDateTime(entry.createdAtMs)}
                                  </td>
                                  <td className="py-2 pr-sm">
                                    <p className="font-label text-label-md">{entry.title}</p>
                                    {entry.note && (
                                      <p className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                                        {entry.note}
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-2 pr-sm font-mono text-[11px] uppercase">
                                    {entry.walletSource}
                                  </td>
                                  <td
                                    className={`py-2 text-right font-mono text-[12px] font-semibold tabular-nums ${
                                      entry.amountDelta >= 0 ? 'text-success' : 'text-error'
                                    }`}
                                  >
                                    {entry.amountDelta >= 0 ? '+' : ''}
                                    {entry.amountDelta.toLocaleString()}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* QRIS Orders (Admin Only) */}
                    {isAdminActor && (
                      <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                        <h3 className="mb-sm font-title text-title-md">QRIS Purchase Orders</h3>
                        {(bundle?.purchases ?? []).length === 0 ? (
                          <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                            No credit purchase orders for this account.
                          </p>
                        ) : (
                          <div className="space-y-xs">
                            {(bundle?.purchases ?? []).map((p) => (
                              <div
                                key={p.id}
                                className="flex flex-wrap items-center justify-between gap-sm rounded-lg border border-light-border bg-light-background-elevated p-sm font-mono text-[11px] dark:border-dark-border dark:bg-dark-background-elevated"
                              >
                                <div>
                                  <span className="font-semibold text-light-on-surface dark:text-dark-primary">
                                    {p.packageName}
                                  </span>{' '}
                                  <span className="text-light-text-muted dark:text-dark-text-muted">
                                    · +{p.creditsAdded.toLocaleString()} cr · Rp{' '}
                                    {(p.totalAmountIdr ?? p.amountIdr).toLocaleString('id-ID')}
                                  </span>
                                </div>
                                <span
                                  className={`uppercase ${
                                    p.status === 'paid'
                                      ? 'text-success'
                                      : p.status === 'pending'
                                        ? 'text-warning'
                                        : 'text-error'
                                  }`}
                                >
                                  {p.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* TOOL ACTIVITY TAB */}
                {activeTab === 'activity' && (
                  <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="mb-md font-title text-title-md">Recent Tool Activity</h3>
                    {(bundle?.activities ?? []).length === 0 ? (
                      <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                        No tool runs recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-xs">
                        {(bundle?.activities ?? []).map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => setOpDetail(act)}
                            className="flex w-full items-center justify-between rounded-lg border border-light-border bg-light-background-elevated p-md text-left hover:border-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated"
                          >
                            <div>
                              <p className="font-label text-label-md">{act.toolName}</p>
                              <p className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                                {act.category} · {formatWibDateTime(act.createdAtMs)}
                              </p>
                            </div>
                            <div className="text-right font-mono text-[11px]">
                              <p className="text-accent-cyan">−{act.creditsUsed} cr</p>
                              <p className={act.status === 'completed' ? 'text-success' : 'text-error'}>
                                {act.status}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ANNOUNCEMENTS TAB */}
                {activeTab === 'announcements' && (
                  <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                    <h3 className="mb-md font-title text-title-md">Account Announcements</h3>
                    {(bundle?.announcements ?? []).length === 0 ? (
                      <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                        No announcements sent to this user.
                      </p>
                    ) : (
                      <div className="space-y-sm">
                        {(bundle?.announcements ?? []).map((ann) => (
                          <div
                            key={ann.id}
                            className={`rounded-lg border p-md ${
                              ann.priority === 'gold'
                                ? 'border-warning/50 bg-warning/10'
                                : 'border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated'
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                              <span className="text-accent-cyan">
                                {ann.priority} {ann.badgeLabel ? `· ${ann.badgeLabel}` : ''}
                              </span>
                              <span className="text-light-text-muted dark:text-dark-text-muted">
                                {ann.read ? 'Read' : 'Unread'} · {formatWibDateTime(ann.createdAtMs)}
                              </span>
                            </div>
                            <p className="mt-1 font-title text-title-sm">{ann.title}</p>
                            <p className="mt-0.5 font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                              {ann.message}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* MODERATION TAB */}
                {activeTab === 'moderation' && (
                  <div className="space-y-lg">
                    {/* Status Action Controls */}
                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <div className="flex flex-wrap items-center justify-between gap-sm">
                        <div>
                          <h3 className="font-title text-title-md">Moderation Controls</h3>
                          <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            {targetUser.uid === actor.uid
                              ? 'Self-moderation is disabled.'
                              : !isAdminActor && isStaffTarget
                                ? 'Moderators cannot moderate staff accounts.'
                                : !isAdminActor && targetUser.status === 'banned'
                                  ? 'Only Admin can unban banned accounts.'
                                  : 'Every status mutation is logged immutably.'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-xs">
                          {canModerateStatus && targetUser.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => onOpenStatusModal(targetUser, 'suspend')}
                              className="rounded-md border border-warning/50 bg-warning/10 px-md py-xs font-label text-label-md text-warning hover:bg-warning/20"
                            >
                              Suspend Account
                            </button>
                          )}
                          {canModerateStatus && targetUser.status === 'suspended' && (
                            <button
                              type="button"
                              onClick={() => onOpenStatusModal(targetUser, 'restore')}
                              className="rounded-md border border-success/50 bg-success/10 px-md py-xs font-label text-label-md text-success hover:bg-success/20"
                            >
                              Restore Account
                            </button>
                          )}
                          {isAdminActor && targetUser.uid !== actor.uid && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenStatusModal(
                                  targetUser,
                                  targetUser.status === 'banned' ? 'unban' : 'ban'
                                )
                              }
                              className="rounded-md border border-error/50 bg-error/10 px-md py-xs font-label text-label-md text-error hover:bg-error/20"
                            >
                              {targetUser.status === 'banned' ? 'Unban Account' : 'Ban Account'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Internal Moderation Notes */}
                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <div className="mb-md flex items-center justify-between">
                        <h3 className="font-title text-title-md">Internal Moderation Notes</h3>
                        <span className="rounded-sm border border-warning/40 bg-warning/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-warning">
                          STAFF ONLY
                        </span>
                      </div>

                      <div className="space-y-sm">
                        {(bundle?.notes ?? []).length === 0 ? (
                          <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                            No internal moderation notes recorded yet.
                          </p>
                        ) : (
                          (bundle?.notes ?? []).map((n) => (
                            <div
                              key={n.id}
                              className="space-y-1 rounded-lg border border-light-border bg-light-background-elevated p-sm dark:border-dark-border dark:bg-dark-background-elevated"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-xs font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                                <span>
                                  {n.authorName} ({n.authorRole.toUpperCase()}) · {n.category}
                                </span>
                                <span>{formatWibDateTime(n.createdAtMs)}</span>
                              </div>
                              <p className="font-body text-body-sm">{n.text}</p>
                            </div>
                          ))
                        )}
                      </div>

                      <form
                        onSubmit={handleAddNote}
                        className="mt-md space-y-sm border-t border-light-border pt-md dark:border-dark-border"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-sm">
                          <span className="font-label text-label-md">Add Internal Note</span>
                          <select
                            aria-label="Moderation note category"
                            value={noteCategory}
                            onChange={(e) =>
                              setNoteCategory(e.target.value as ModerationNote['category'])
                            }
                            className="h-8 rounded border border-light-border bg-light-background-elevated px-sm font-mono text-[11px] dark:border-dark-border dark:bg-dark-background-elevated"
                          >
                            <option value="General">General</option>
                            <option value="Billing">Billing</option>
                            <option value="Abuse">Abuse</option>
                            <option value="Verification">Verification</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          maxLength={600}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Internal staff context (never visible to the user)..."
                          className="w-full rounded-md border border-light-border bg-light-background-elevated p-sm font-body text-body-sm focus:border-accent-cyan focus:outline-none dark:border-dark-border dark:bg-dark-background-elevated"
                        />
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={noteBusy || !noteText.trim()}
                            className="rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md py-xs font-label text-label-md text-accent-cyan hover:bg-accent-cyan/20 disabled:opacity-50"
                          >
                            {noteBusy ? 'Saving...' : 'Add Internal Note'}
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* Audit History for this User */}
                    <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
                      <h3 className="mb-sm font-title text-title-md">Audit History</h3>
                      {(bundle?.auditLogs ?? []).length === 0 ? (
                        <p className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                          No prior audit log entries for this user.
                        </p>
                      ) : (
                        <div className="space-y-xs">
                          {(bundle?.auditLogs ?? []).map((m) => (
                            <div
                              key={m.id}
                              className="space-y-0.5 rounded-lg border border-light-border bg-light-background-elevated p-sm font-body text-body-sm dark:border-dark-border dark:bg-dark-background-elevated"
                            >
                              <div className="flex flex-wrap justify-between gap-xs">
                                <span className="font-mono text-[11px] font-semibold text-accent-cyan">
                                  {m.action}
                                </span>
                                <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                                  {formatWibDateTime(m.createdAtMs)}
                                </span>
                              </div>
                              <p>{m.summary}</p>
                              <p className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                                Actor: {m.actorName} ({m.actorRole})
                                {m.reason ? ` · Reason: ${m.reason}` : ''}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* XP Adjustment Modal */}
      {xpModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-md backdrop-blur-sm"
          onClick={() => !xpBusy && setXpModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitXp}
            onClick={(e) => e.stopPropagation()}
            className="panel-enter w-full max-w-md space-y-md rounded-2xl border border-light-border-strong bg-light-surface p-xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <h3 className="font-headline text-title-lg">Adjust Rank XP</h3>
            <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
              {targetUser.displayName} · Current: {currentXp.toLocaleString()} XP
            </p>
            <div className="grid grid-cols-2 gap-sm">
              <select
                value={xpOp}
                onChange={(e) => setXpOp(e.target.value as 'grant' | 'deduct')}
                className="h-10 rounded-md border border-light-border-strong bg-light-background-elevated px-sm font-label text-label-md dark:border-dark-border-strong dark:bg-dark-background-elevated"
              >
                <option value="grant">+ Grant XP</option>
                <option value="deduct">− Deduct XP</option>
              </select>
              <input
                type="text"
                inputMode="numeric"
                value={xpAmountStr}
                onChange={(e) => setXpAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                className="h-10 rounded-md border border-light-border-strong bg-light-background-elevated px-sm font-mono text-body-md dark:border-dark-border-strong dark:bg-dark-background-elevated"
              />
            </div>
            <textarea
              rows={2}
              value={xpReason}
              onChange={(e) => setXpReason(e.target.value)}
              placeholder="Audit reason (required)..."
              className="w-full rounded-md border border-light-border bg-light-background-elevated p-sm font-body text-body-sm dark:border-dark-border dark:bg-dark-background-elevated"
            />
            <div className="flex justify-end gap-sm">
              <button
                type="button"
                disabled={xpBusy}
                onClick={() => setXpModalOpen(false)}
                className="rounded-md border border-light-border px-md py-xs font-label text-label-md dark:border-dark-border"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={xpBusy}
                className="nyrven-primary-btn rounded-md bg-light-primary px-lg py-xs font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                {xpBusy ? 'Saving...' : 'Apply XP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Daily Reset Modal */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-md backdrop-blur-sm"
          onClick={() => !resetBusy && setResetModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="panel-enter w-full max-w-md space-y-md rounded-2xl border border-light-border-strong bg-light-surface p-xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <h3 className="font-headline text-title-lg">Manual Daily Refill-to-Cap</h3>
            <div className="space-y-xs rounded-lg border border-light-border bg-light-background-elevated p-md font-mono text-[12px] dark:border-dark-border dark:bg-dark-background-elevated">
              <div className="flex justify-between">
                <span className="text-light-text-muted">Current Daily</span>
                <span>{targetUser.dailyCredits.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-muted">Tier Daily Cap</span>
                <span>{targetUser.dailyCap.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-accent-cyan">
                <span>Refill Amount</span>
                <span>+{Math.max(0, targetUser.dailyCap - targetUser.dailyCredits).toLocaleString()}</span>
              </div>
            </div>
            <div className="flex justify-end gap-sm">
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => setResetModalOpen(false)}
                className="rounded-md border border-light-border px-md py-xs font-label text-label-md dark:border-dark-border"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetBusy}
                onClick={handleManualReset}
                className="nyrven-primary-btn rounded-md bg-accent-cyan px-lg py-xs font-label text-label-md text-dark-background"
              >
                {resetBusy ? 'Applying...' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Operation Detail Modal */}
      {opDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-md backdrop-blur-sm"
          onClick={() => setOpDetail(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="panel-enter w-full max-w-md space-y-md rounded-2xl border border-light-border-strong bg-light-surface p-xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <h3 className="font-headline text-title-lg">{opDetail.toolName}</h3>
            <div className="space-y-xs rounded-lg border border-light-border bg-light-background-elevated p-md font-mono text-[11px] dark:border-dark-border dark:bg-dark-background-elevated">
              <div className="flex justify-between">
                <span>Category</span>
                <span>{opDetail.category}</span>
              </div>
              <div className="flex justify-between">
                <span>Status</span>
                <span className="uppercase text-accent-cyan">{opDetail.status}</span>
              </div>
              <div className="flex justify-between">
                <span>Credits Used</span>
                <span>{opDetail.creditsUsed} ({opDetail.walletSource})</span>
              </div>
              <div className="flex justify-between">
                <span>XP Earned</span>
                <span>+{opDetail.xpEarned} XP</span>
              </div>
              <div className="flex justify-between">
                <span>Timestamp</span>
                <span>{formatWibDateTime(opDetail.createdAtMs)}</span>
              </div>
            </div>
            {opDetail.summary && <p className="font-body text-body-sm">{opDetail.summary}</p>}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOpDetail(null)}
                className="rounded-md border border-light-border px-md py-xs font-label text-label-md dark:border-dark-border"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
