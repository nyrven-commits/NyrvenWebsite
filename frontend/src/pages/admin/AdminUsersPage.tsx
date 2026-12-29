import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { UserDetailDrawer } from '@/components/admin/UserDetailDrawer';
import { WalletCreditDialog } from '@/components/admin/WalletCreditDialog';
import { PUBLIC_TIERS, formatWibDateTime, getTierByLevel } from '@/data/tiers';
import { AdminShell } from '@/layouts/AdminShell';
import { adminModerateUserStatus, fetchAdminUsers } from '@/services/admin';
import type { AuthUser } from '@/types/auth';

type SortField = 'createdAtMs' | 'displayName' | 'tier' | 'dailyCredits' | 'purchasedCredits';
type SortDir = 'asc' | 'desc';

export default function AdminUsersPage() {
  return (
    <AdminShell title="User Management">
      {({ staffRole, userProfile }) => (
        <UsersDirectoryWorkspace
          staffRole={staffRole}
          actor={{ uid: userProfile.uid, name: userProfile.displayName, role: staffRole }}
        />
      )}
    </AdminShell>
  );
}

function UsersDirectoryWorkspace({
  staffRole,
  actor,
}: {
  staffRole: 'admin' | 'moderator';
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useToast();

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & search
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>(() => searchParams.get('status') || 'all');
  const [verifiedFilter, setVerifiedFilter] = useState<string>('all');
  const [joinedFilter, setJoinedFilter] = useState<string>('all');
  const [balanceFilter, setBalanceFilter] = useState<string>('all');

  // Table state
  const [sortField, setSortField] = useState<SortField>('createdAtMs');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);

  // Drawers & Modals
  const [drawerUid, setDrawerUid] = useState<string | null>(() => searchParams.get('user'));
  const [creditDialogUser, setCreditDialogUser] = useState<AuthUser | null>(null);
  const [statusModal, setStatusModal] = useState<{
    targets: AuthUser[];
    action: 'suspend' | 'restore' | 'ban' | 'unban';
  } | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusUntil, setStatusUntil] = useState('');
  const [banConfirmCheck, setBanConfirmCheck] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchAdminUsers(250);
      setUsers(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch user directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchText.trim().toLowerCase()), 180);
    return () => window.clearTimeout(t);
  }, [searchText]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, roleFilter, tierFilter, statusFilter, verifiedFilter, joinedFilter, balanceFilter, pageSize]);

  const kpiCounts = useMemo(() => {
    return {
      total: users.length,
      active: users.filter((u) => u.status === 'active').length,
      suspended: users.filter((u) => u.status === 'suspended').length,
      banned: users.filter((u) => u.status === 'banned').length,
      verified: users.filter((u) => u.emailVerified).length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const now = Date.now();
    const list = users.filter((u) => {
      if (debouncedSearch) {
        const hay = `${u.displayName} ${u.email} ${u.uid}`.toLowerCase();
        if (!hay.includes(debouncedSearch)) return false;
      }
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (tierFilter !== 'all' && String(u.tier) !== tierFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (verifiedFilter === 'verified' && !u.emailVerified) return false;
      if (verifiedFilter === 'unverified' && u.emailVerified) return false;
      if (joinedFilter === '7d' && (!u.createdAtMs || now - u.createdAtMs > 7 * 86400000)) return false;
      if (joinedFilter === '30d' && (!u.createdAtMs || now - u.createdAtMs > 30 * 86400000)) return false;
      if (balanceFilter === 'purchased' && u.purchasedCredits <= 0) return false;
      if (balanceFilter === 'low_daily' && u.dailyCredits >= u.dailyCap * 0.25) return false;
      return true;
    });

    list.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'displayName') {
        return a.displayName.localeCompare(b.displayName) * mul;
      }
      const va = (a[sortField] ?? 0) as number;
      const vb = (b[sortField] ?? 0) as number;
      return (va - vb) * mul;
    });
    return list;
  }, [
    users,
    debouncedSearch,
    roleFilter,
    tierFilter,
    statusFilter,
    verifiedFilter,
    joinedFilter,
    balanceFilter,
    sortField,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const pagedUsers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, page, pageSize]);

  const drawerUser = useMemo(
    () => (drawerUid ? users.find((u) => u.uid === drawerUid) ?? null : null),
    [users, drawerUid]
  );

  const handleUserUpdated = (updated: AuthUser) => {
    setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const clearFilters = () => {
    setSearchText('');
    setRoleFilter('all');
    setTierFilter('all');
    setStatusFilter('all');
    setVerifiedFilter('all');
    setJoinedFilter('all');
    setBalanceFilter('all');
    if (searchParams.has('status')) {
      const next = new URLSearchParams(searchParams);
      next.delete('status');
      setSearchParams(next, { replace: true });
    }
  };

  const openDrawer = (uid: string) => {
    setDrawerUid(uid);
    const next = new URLSearchParams(searchParams);
    next.set('user', uid);
    setSearchParams(next, { replace: true });
  };

  const closeDrawer = () => {
    setDrawerUid(null);
    const next = new URLSearchParams(searchParams);
    next.delete('user');
    setSearchParams(next, { replace: true });
  };

  const openStatusConfirmModal = (
    targets: AuthUser[],
    action: 'suspend' | 'restore' | 'ban' | 'unban'
  ) => {
    setStatusReason('');
    setStatusUntil('');
    setBanConfirmCheck(false);
    setStatusModal({ targets, action });
  };

  const handleCommitStatusModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModal) return;
    if (!statusReason.trim()) {
      pushToast({ title: 'A moderation reason is required.', variant: 'error' });
      return;
    }
    const needsCheck = statusModal.action === 'ban' || statusModal.action === 'unban';
    if (needsCheck && !banConfirmCheck) {
      pushToast({
        title: 'Please check the irreversible/high-impact confirmation box.',
        variant: 'warning',
      });
      return;
    }

    setStatusBusy(true);
    try {
      let updatedCount = 0;
      for (const target of statusModal.targets) {
        const res = await adminModerateUserStatus({
          actor,
          target,
          action: statusModal.action,
          reason: statusReason,
          suspendedUntil: statusUntil,
        });
        handleUserUpdated({
          ...target,
          status: res.nextStatus,
          statusReason: statusReason.trim(),
          updatedAtMs: Date.now(),
        });
        updatedCount += 1;
      }
      setStatusModal(null);
      setSelectedUids([]);
      pushToast({
        title: `${updatedCount} account${updatedCount === 1 ? '' : 's'} updated cleanly.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : 'Moderation update failed.',
        variant: 'error',
      });
    } finally {
      setStatusBusy(false);
    }
  };

  const handleExportCsv = () => {
    const sourceRows =
      selectedUids.length > 0
        ? users.filter((u) => selectedUids.includes(u.uid))
        : filteredUsers;

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      'uid',
      'displayName',
      ...(staffRole === 'admin' ? ['email'] : []),
      'role',
      'tier',
      'status',
      'emailVerified',
      'dailyCredits',
      'dailyCap',
      'purchasedCredits',
      'xp',
    ];

    const csvLines = [
      headers.join(','),
      ...sourceRows.map((u) =>
        [
          u.uid,
          u.displayName,
          ...(staffRole === 'admin' ? [u.email] : []),
          u.role,
          u.tier,
          u.status,
          u.emailVerified,
          u.dailyCredits,
          u.dailyCap,
          u.purchasedCredits,
          u.xp ?? 0,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nyrven-users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({
      title: `Exported ${sourceRows.length} user record(s) to CSV.`,
      variant: 'success',
    });
  };

  const allPagedSelected =
    pagedUsers.length > 0 && pagedUsers.every((u) => selectedUids.includes(u.uid));

  const toggleSelectAllPaged = () => {
    if (allPagedSelected) {
      setSelectedUids((prev) => prev.filter((id) => !pagedUsers.some((u) => u.uid === id)));
    } else {
      const nextIds = new Set([...selectedUids, ...pagedUsers.map((u) => u.uid)]);
      setSelectedUids(Array.from(nextIds));
    }
  };

  const selectedTargets = users.filter((u) => selectedUids.includes(u.uid));

  return (
    <div className="mx-auto max-w-[1320px] space-y-lg px-lg py-xl lg:px-2xl lg:py-2xl">
      {/* Page Header */}
      <div className="flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
            DIRECTORY · ACCOUNTS &amp; MODERATION
          </span>
          <h1 className="mt-1 font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
            User Management
          </h1>
          <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
            Inspect user profiles, rank tiers, wallet pools, moderation notes, and audit trails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredUsers.length === 0}
            className="inline-flex h-10 items-center gap-xs rounded-md border border-light-border bg-light-surface px-md font-label text-label-md hover:border-accent-cyan disabled:opacity-50 dark:border-dark-border dark:bg-dark-surface"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="inline-flex h-10 items-center gap-xs rounded-md border border-light-border bg-light-surface px-md font-label text-label-md hover:border-accent-cyan disabled:opacity-50 dark:border-dark-border dark:bg-dark-surface"
          >
            <span className={`material-symbols-outlined text-[18px] ${loading ? 'animate-spin' : ''}`}>
              refresh
            </span>
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 5 Clickable KPI Filter Cards */}
      <div className="grid grid-cols-2 gap-sm sm:grid-cols-3 lg:grid-cols-5">
        {[
          { key: 'total', label: 'Total Accounts', count: kpiCounts.total, active: statusFilter === 'all' && verifiedFilter === 'all', cls: 'text-light-on-surface dark:text-dark-primary', onClick: clearFilters },
          { key: 'active', label: 'Active', count: kpiCounts.active, active: statusFilter === 'active', cls: 'text-success', onClick: () => { setStatusFilter('active'); setVerifiedFilter('all'); } },
          { key: 'suspended', label: 'Suspended', count: kpiCounts.suspended, active: statusFilter === 'suspended', cls: 'text-warning', onClick: () => { setStatusFilter('suspended'); setVerifiedFilter('all'); } },
          { key: 'banned', label: 'Banned', count: kpiCounts.banned, active: statusFilter === 'banned', cls: 'text-error', onClick: () => { setStatusFilter('banned'); setVerifiedFilter('all'); } },
          { key: 'verified', label: 'Email Verified', count: kpiCounts.verified, active: verifiedFilter === 'verified', cls: 'text-accent-cyan', onClick: () => { setVerifiedFilter('verified'); setStatusFilter('all'); } },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={card.onClick}
            className={`rounded-xl border p-md text-left transition-colors ${
              card.active
                ? 'border-accent-cyan bg-accent-cyan/10'
                : 'border-light-border bg-light-surface hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong'
            }`}
          >
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              {card.label}
            </span>
            <p className={`mt-1 font-headline text-headline-sm tabular-nums ${card.cls}`}>
              {loading ? '—' : card.count.toLocaleString()}
            </p>
          </button>
        ))}
      </div>

      {/* Search & 6 Filters */}
      <div className="space-y-sm rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
        <div className="grid grid-cols-1 gap-sm md:grid-cols-12">
          <div className="relative md:col-span-4">
            <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-light-text-muted">
              search
            </span>
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search display name, email, or UID..."
              className="h-10 w-full rounded-md border border-light-border-strong bg-light-background-elevated pl-9 pr-3 font-body text-body-sm focus:border-accent-cyan focus:outline-none dark:border-dark-border-strong dark:bg-dark-background-elevated"
            />
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-10 rounded-md border border-light-border bg-light-background-elevated px-sm font-label text-label-md md:col-span-2 dark:border-dark-border dark:bg-dark-background-elevated"
          >
            <option value="all">All Roles</option>
            <option value="user">User</option>
            <option value="moderator">Moderator</option>
            <option value="admin">Admin</option>
          </select>

          <select
            aria-label="Filter by tier"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="h-10 rounded-md border border-light-border bg-light-background-elevated px-sm font-label text-label-md md:col-span-2 dark:border-dark-border dark:bg-dark-background-elevated"
          >
            <option value="all">All Tiers</option>
            {PUBLIC_TIERS.map((t) => (
              <option key={t.level} value={String(t.level)}>
                T{t.level} · {t.name}
              </option>
            ))}
            <option value="10">T10 · Admin</option>
          </select>

          <select
            aria-label="Filter by account status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-md border border-light-border bg-light-background-elevated px-sm font-label text-label-md md:col-span-2 dark:border-dark-border dark:bg-dark-background-elevated"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="banned">Banned</option>
          </select>

          <select
            aria-label="Filter by email verification"
            value={verifiedFilter}
            onChange={(e) => setVerifiedFilter(e.target.value)}
            className="h-10 rounded-md border border-light-border bg-light-background-elevated px-sm font-label text-label-md md:col-span-2 dark:border-dark-border dark:bg-dark-background-elevated"
          >
            <option value="all">Any Verification</option>
            <option value="verified">Email Verified</option>
            <option value="unverified">Unverified</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-sm pt-xs">
          <div className="flex flex-wrap items-center gap-xs">
            <select
              aria-label="Filter by join window"
              value={joinedFilter}
              onChange={(e) => setJoinedFilter(e.target.value)}
              className="h-8 rounded border border-light-border bg-light-background-elevated px-sm font-mono text-[11px] dark:border-dark-border dark:bg-dark-background-elevated"
            >
              <option value="all">Joined: Any Time</option>
              <option value="7d">Joined: Last 7 Days</option>
              <option value="30d">Joined: Last 30 Days</option>
            </select>

            <select
              aria-label="Filter by wallet pool"
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value)}
              className="h-8 rounded border border-light-border bg-light-background-elevated px-sm font-mono text-[11px] dark:border-dark-border dark:bg-dark-background-elevated"
            >
              <option value="all">Wallet: All Pools</option>
              <option value="purchased">Has Purchased Credits</option>
              <option value="low_daily">Low Daily Allowance (&lt;25%)</option>
            </select>

            <button
              type="button"
              onClick={clearFilters}
              className="h-8 rounded border border-light-border px-sm font-mono text-[11px] text-light-text-secondary hover:border-accent-cyan dark:border-dark-border dark:text-dark-text-secondary"
            >
              Clear Filters
            </button>
          </div>

          <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
            Showing {filteredUsers.length} of {users.length} accounts
          </span>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedTargets.length > 0 && (
        <div className="panel-enter flex flex-wrap items-center justify-between gap-md rounded-xl border border-accent-cyan/50 bg-accent-cyan/10 px-lg py-md">
          <div className="flex items-center gap-sm font-label text-label-md text-accent-cyan">
            <span className="material-symbols-outlined text-[18px]">check_box</span>
            <span>{selectedTargets.length} selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-xs">
            {staffRole === 'admin' && (
              <>
                <button
                  type="button"
                  onClick={() => openStatusConfirmModal(selectedTargets, 'suspend')}
                  className="rounded-md border border-warning/50 bg-warning/15 px-md py-xs font-label text-label-md text-warning"
                >
                  Bulk Suspend
                </button>
                <button
                  type="button"
                  onClick={() => openStatusConfirmModal(selectedTargets, 'restore')}
                  className="rounded-md border border-success/50 bg-success/15 px-md py-xs font-label text-label-md text-success"
                >
                  Bulk Restore
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-md border border-accent-cyan/50 bg-light-surface px-md py-xs font-label text-label-md dark:bg-dark-surface"
            >
              Download Selected CSV
            </button>
            <button
              type="button"
              onClick={() => setSelectedUids([])}
              className="rounded-md border border-light-border px-md py-xs font-label text-label-md dark:border-dark-border"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-error/40 bg-error/10 p-md font-body text-body-sm text-error">
          {errorMsg}
        </div>
      )}

      {/* Directory Table */}
      <div className="overflow-hidden rounded-xl border border-light-border-strong bg-light-surface dark:border-dark-border-strong dark:bg-dark-surface">
        <div className="table-scroll overflow-x-auto">
          <table className="w-full min-w-[840px] text-left font-body text-body-sm">
            <thead>
              <tr className="border-b border-light-border bg-light-background-elevated font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted">
                <th className="w-10 px-md py-3">
                  <input
                    type="checkbox"
                    checked={allPagedSelected}
                    onChange={toggleSelectAllPaged}
                    aria-label="Select all visible rows"
                    className="h-4 w-4 accent-accent-cyan"
                  />
                </th>
                <th className="px-md py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('displayName')}
                    className="inline-flex items-center gap-1 hover:text-accent-cyan"
                  >
                    <span>User</span>
                    {sortField === 'displayName' && (
                      <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </button>
                </th>
                <th className="px-md py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('tier')}
                    className="inline-flex items-center gap-1 hover:text-accent-cyan"
                  >
                    <span>Role &amp; Tier</span>
                    {sortField === 'tier' && <span>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                  </button>
                </th>
                <th className="px-md py-3">Status</th>
                <th className="px-md py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('dailyCredits')}
                    className="inline-flex items-center gap-1 hover:text-accent-cyan"
                  >
                    <span>Daily Pool</span>
                    {sortField === 'dailyCredits' && (
                      <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </button>
                </th>
                <th className="px-md py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('purchasedCredits')}
                    className="inline-flex items-center gap-1 hover:text-accent-cyan"
                  >
                    <span>Purchased</span>
                    {sortField === 'purchasedCredits' && (
                      <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </button>
                </th>
                <th className="px-md py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('createdAtMs')}
                    className="inline-flex items-center gap-1 hover:text-accent-cyan"
                  >
                    <span>Joined</span>
                    {sortField === 'createdAtMs' && <span>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                  </button>
                </th>
                <th className="px-md py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-3xl text-center font-mono text-[12px] text-light-text-muted">
                    Loading user directory from Firestore...
                  </td>
                </tr>
              ) : pagedUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-3xl text-center font-body text-body-md text-light-text-muted">
                    No user accounts match the selected filters.
                  </td>
                </tr>
              ) : (
                pagedUsers.map((u) => {
                  const checked = selectedUids.includes(u.uid);
                  const statusCls =
                    u.status === 'active'
                      ? 'border-success/40 bg-success/10 text-success'
                      : u.status === 'suspended'
                        ? 'border-warning/40 bg-warning/10 text-warning'
                        : 'border-error/40 bg-error/10 text-error';
                  const tierName = u.tier === 10 ? 'Admin' : getTierByLevel(u.tier).name;
                  return (
                    <tr
                      key={u.uid}
                      className="transition-colors hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                    >
                      <td className="px-md py-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedUids((prev) =>
                              checked ? prev.filter((id) => id !== u.uid) : [...prev, u.uid]
                            )
                          }
                          aria-label={`Select ${u.displayName}`}
                          className="h-4 w-4 accent-accent-cyan"
                        />
                      </td>
                      <td className="px-md py-3">
                        <button
                          type="button"
                          onClick={() => openDrawer(u.uid)}
                          className="text-left hover:text-accent-cyan"
                        >
                          <p className="font-label text-label-md text-light-on-surface dark:text-dark-primary">
                            {u.displayName}
                          </p>
                          <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            {u.email}
                          </p>
                        </button>
                      </td>
                      <td className="px-md py-3">
                        <span
                          className={`inline-block rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                            u.role === 'admin'
                              ? 'border-accent-cyan/40 bg-accent-cyan/10 text-accent-cyan'
                              : u.role === 'moderator'
                                ? 'border-spectral-purple/40 bg-spectral-purple/10 text-spectral-purple'
                                : 'border-light-border bg-light-background-elevated text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary'
                          }`}
                        >
                          {u.role} · T{u.tier} {tierName}
                        </span>
                      </td>
                      <td className="px-md py-3">
                        <span
                          className={`inline-block rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase ${statusCls}`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-md py-3 text-right font-mono text-[12px] tabular-nums">
                        {u.dailyCredits.toLocaleString()}{' '}
                        <span className="text-[10px] text-light-text-muted">
                          /{u.dailyCap.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-md py-3 text-right font-mono text-[12px] tabular-nums text-success">
                        {u.purchasedCredits.toLocaleString()}
                      </td>
                      <td className="px-md py-3 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                        {u.createdAtMs ? formatWibDateTime(u.createdAtMs) : '—'}
                      </td>
                      <td className="px-md py-3">
                        <div className="flex items-center justify-end gap-xs">
                          <button
                            type="button"
                            onClick={() => openDrawer(u.uid)}
                            className="rounded border border-light-border px-sm py-1 font-mono text-[11px] hover:border-accent-cyan hover:text-accent-cyan dark:border-dark-border"
                          >
                            Inspect
                          </button>
                          {staffRole === 'admin' && (
                            <button
                              type="button"
                              onClick={() => setCreditDialogUser(u)}
                              className="rounded border border-accent-cyan/40 bg-accent-cyan/10 px-sm py-1 font-mono text-[11px] text-accent-cyan hover:bg-accent-cyan/20"
                            >
                              Credits
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-sm border-t border-light-border px-lg py-md font-mono text-[11px] dark:border-dark-border">
          <div className="flex items-center gap-sm">
            <span className="text-light-text-muted dark:text-dark-text-muted">Rows per page:</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-8 rounded border border-light-border bg-light-background-elevated px-sm dark:border-dark-border dark:bg-dark-background-elevated"
            >
              <option value={6}>6</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </select>
          </div>

          <div className="flex items-center gap-sm">
            <span className="text-light-text-muted dark:text-dark-text-muted">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-light-border px-sm py-1 disabled:opacity-40 dark:border-dark-border"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-light-border px-sm py-1 disabled:opacity-40 dark:border-dark-border"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* User Detail & Moderation Slide-over Drawer */}
      <UserDetailDrawer
        open={Boolean(drawerUser)}
        onClose={closeDrawer}
        targetUser={drawerUser}
        allUsers={users}
        onSelectUser={(uid) => openDrawer(uid)}
        staffRole={staffRole}
        actor={actor}
        onUserUpdated={handleUserUpdated}
        onOpenCreditDialog={(u) => setCreditDialogUser(u)}
        onOpenStatusModal={(u, action) => openStatusConfirmModal([u], action)}
      />

      {/* Wallet Credit Grant/Deduct Dialog */}
      <WalletCreditDialog
        open={Boolean(creditDialogUser)}
        onClose={() => setCreditDialogUser(null)}
        targetUser={creditDialogUser}
        actor={actor}
        onCommitted={handleUserUpdated}
      />

      {/* Single / Bulk Moderation Confirmation Modal */}
      {statusModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-md backdrop-blur-sm"
          onClick={() => !statusBusy && setStatusModal(null)}
        >
          <form
            onSubmit={handleCommitStatusModal}
            onClick={(e) => e.stopPropagation()}
            className="panel-enter w-full max-w-md space-y-md rounded-2xl border border-light-border-strong bg-light-surface p-xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div>
              <span
                className={`inline-block rounded-sm border px-sm py-0.5 font-mono text-[10px] uppercase ${
                  statusModal.action === 'ban' || statusModal.action === 'unban'
                    ? 'border-error/40 text-error'
                    : statusModal.action === 'suspend'
                      ? 'border-warning/40 text-warning'
                      : 'border-success/40 text-success'
                }`}
              >
                {statusModal.action}
              </span>
              <h3 className="mt-sm font-headline text-title-lg">
                Confirm {statusModal.action} ({statusModal.targets.length} account
                {statusModal.targets.length === 1 ? '' : 's'})
              </h3>
            </div>

            {statusModal.action === 'ban' && (
              <div className="rounded-lg border border-error/40 bg-error/10 p-sm font-body text-body-sm text-error">
                Banning blocks authentication access immediately and notifies the immutable audit log.
              </div>
            )}

            <div className="space-y-xs">
              <label htmlFor="mod-reason" className="font-label text-label-md">
                Moderation Reason (Required)
              </label>
              <textarea
                id="mod-reason"
                rows={2}
                maxLength={280}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Document specific policy or support reason..."
                className="w-full rounded-md border border-light-border-strong bg-light-background-elevated p-sm font-body text-body-sm dark:border-dark-border-strong dark:bg-dark-background-elevated"
              />
            </div>

            {statusModal.action === 'suspend' && (
              <div className="space-y-xs">
                <label htmlFor="mod-until" className="font-label text-label-md">
                  Suspension Duration / Until (Optional)
                </label>
                <input
                  id="mod-until"
                  type="text"
                  maxLength={60}
                  value={statusUntil}
                  onChange={(e) => setStatusUntil(e.target.value)}
                  placeholder="e.g. 7 days or Until review"
                  className="h-10 w-full rounded-md border border-light-border bg-light-background-elevated px-sm font-mono text-[12px] dark:border-dark-border dark:bg-dark-background-elevated"
                />
              </div>
            )}

            {(statusModal.action === 'ban' || statusModal.action === 'unban') && (
              <label className="flex items-start gap-sm rounded-lg border border-light-border p-sm font-body text-body-sm dark:border-dark-border">
                <input
                  type="checkbox"
                  checked={banConfirmCheck}
                  onChange={(e) => setBanConfirmCheck(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-error"
                />
                <span>I confirm this high-impact {statusModal.action} action is authorized.</span>
              </label>
            )}

            <div className="flex justify-end gap-sm pt-xs">
              <button
                type="button"
                disabled={statusBusy}
                onClick={() => setStatusModal(null)}
                className="rounded-md border border-light-border px-md py-xs font-label text-label-md dark:border-dark-border"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={statusBusy}
                className="nyrven-primary-btn rounded-md bg-light-primary px-lg py-xs font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                {statusBusy ? 'Applying...' : `Confirm ${statusModal.action}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
