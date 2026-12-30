import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { formatWibDateTime } from '@/data/tiers';
import { AdminShell } from '@/layouts/AdminShell';
import {
  OWNER_ADMIN_EMAIL,
  adminUpdateUserRole,
  fetchAdminAuditLogs,
  fetchAdminUsers,
} from '@/services/admin';
import { PERMISSION_MATRIX, ROLE_DEFINITIONS, type PermissionScope } from '@/services/stage4';
import type { AdminAuditLog, AuthUser } from '@/types/auth';

type RoleTab = 'overview' | 'matrix' | 'members';

export function AdminRolesPage() {
  return (
    <AdminShell title="Roles & Permissions">
      {({ staffRole, userProfile }) => (
        <AdminRolesInner staffRole={staffRole} adminProfile={userProfile} />
      )}
    </AdminShell>
  );
}

function AdminRolesInner({
  staffRole,
  adminProfile,
}: {
  staffRole: 'admin' | 'moderator';
  adminProfile: AuthUser;
}) {
  const { pushToast } = useToast();
  const isAdmin = staffRole === 'admin';

  const [tab, setTab] = useState<RoleTab>('overview');
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [roleLogs, setRoleLogs] = useState<AdminAuditLog[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'all' | PermissionScope['module']>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | AuthUser['role']>('all');
  const [assignTarget, setAssignTarget] = useState<AuthUser | null>(null);
  const [nextRole, setNextRole] = useState<AuthUser['role']>('moderator');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [allUsers, logs] = await Promise.all([
        fetchAdminUsers(500),
        fetchAdminAuditLogs(120),
      ]);
      setUsers(allUsers);
      setRoleLogs(logs.filter((l) => l.action === 'ROLE_UPDATE' || l.action === 'ADMIN_BOOTSTRAP'));
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load role directory',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    if (isAdmin) {
      void loadData();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadData]);

  const roleCounts = useMemo(() => {
    const ownerUsers = users.filter((u) => u.email.toLowerCase() === OWNER_ADMIN_EMAIL);
    const adminUsers = users.filter(
      (u) => u.role === 'admin' && u.email.toLowerCase() !== OWNER_ADMIN_EMAIL
    );
    const modUsers = users.filter((u) => u.role === 'moderator');
    const memberUsers = users.filter((u) => u.role === 'user');
    return {
      owner: ownerUsers.length,
      admin: adminUsers.length,
      moderator: modUsers.length,
      user: memberUsers.length,
      staffTotal: ownerUsers.length + adminUsers.length + modUsers.length,
    };
  }, [users]);

  const filteredMatrix = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PERMISSION_MATRIX.filter((p) => {
      if (moduleFilter !== 'all' && p.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        p.key.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.module.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, moduleFilter]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users
      .filter((u) => {
        if (roleFilter !== 'all' && u.role !== roleFilter) return false;
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rankWeight = (u: AuthUser) => {
          if (u.email.toLowerCase() === OWNER_ADMIN_EMAIL) return 0;
          if (u.role === 'admin') return 1;
          if (u.role === 'moderator') return 2;
          return 3;
        };
        return rankWeight(a) - rankWeight(b) || a.displayName.localeCompare(b.displayName);
      });
  }, [users, roleFilter, searchQuery]);

  const openAssignModal = (user: AuthUser) => {
    setAssignTarget(user);
    setNextRole(user.role);
    setReason('');
  };

  const handleConfirmRoleChange = async () => {
    if (!assignTarget) return;
    if (!reason.trim()) {
      pushToast({ variant: 'error', title: 'Audit reason is required' });
      return;
    }
    setSaving(true);
    try {
      await adminUpdateUserRole({
        actor: {
          uid: adminProfile.uid,
          name: adminProfile.displayName || adminProfile.email,
          role: 'admin',
        },
        target: assignTarget,
        nextRole,
        reason: reason.trim(),
      });
      pushToast({
        variant: 'success',
        title: 'Role updated',
        description: `${assignTarget.displayName} is now ${nextRole.toUpperCase()}.`,
      });
      setAssignTarget(null);
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Role update blocked',
        description: err instanceof Error ? err.message : 'Unable to save role.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-[1440px] px-lg py-2xl lg:px-2xl">
        <div className="rounded-xl border border-dark-border bg-dark-surface p-2xl text-center">
          <span className="material-symbols-outlined text-[36px] text-warning">shield_lock</span>
          <h1 className="mt-md font-headline text-headline-sm text-dark-primary">
            Admin Access Required
          </h1>
          <p className="mx-auto mt-xs max-w-md text-body-sm text-dark-secondary">
            Role governance and staff privilege assignment are restricted to Tier 10 Admin accounts.
          </p>
          <Link
            to="/admin"
            className="mt-lg inline-flex items-center gap-xs rounded border border-dark-border-strong bg-dark-surface-raised px-md py-sm text-label-md text-dark-primary transition-colors hover:border-accent-cyan"
          >
            Back to Overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent-cyan">
            RBAC Governance · Tier 10 Protected
          </p>
          <h1 className="mt-xs font-headline text-headline-md text-dark-primary">
            Roles & Permissions
          </h1>
          <p className="mt-xs max-w-2xl text-body-sm text-dark-secondary">
            Inspect authoritative platform scopes across Owner, Admin, Moderator, and standard Member roles, and manage staff assignments with immutable audit logs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-xs rounded border border-dark-border bg-dark-surface px-md py-sm text-label-md text-dark-primary transition-colors hover:border-dark-border-strong hover:bg-dark-surface-raised"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setTab('members')}
            className="inline-flex items-center gap-xs rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background transition-opacity hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[16px]">person_add</span>
            Assign Role
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <div className="flex items-center justify-between text-label-sm text-dark-muted">
            <span>System Roles</span>
            <span className="material-symbols-outlined text-[18px] text-accent-cyan">shield</span>
          </div>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-dark-primary">
            {ROLE_DEFINITIONS.length}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">1 Protected · 3 System Tiers</p>
        </div>

        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <div className="flex items-center justify-between text-label-sm text-dark-muted">
            <span>Permission Scopes</span>
            <span className="material-symbols-outlined text-[18px] text-success">verified_user</span>
          </div>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-dark-primary">
            {PERMISSION_MATRIX.length}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">Enforced in UI & Firestore Rules</p>
        </div>

        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <div className="flex items-center justify-between text-label-sm text-dark-muted">
            <span>Staff Accounts</span>
            <span className="material-symbols-outlined text-[18px] text-accent-purple">admin_panel_settings</span>
          </div>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-dark-primary">
            {roleCounts.staffTotal}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">
            {roleCounts.owner} Owner · {roleCounts.admin} Admin · {roleCounts.moderator} Mod
          </p>
        </div>

        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <div className="flex items-center justify-between text-label-sm text-dark-muted">
            <span>Standard Members</span>
            <span className="material-symbols-outlined text-[18px] text-warning">group</span>
          </div>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-dark-primary">
            {roleCounts.user}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">Tiers 1–9 XP Progression</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-xs border-b border-dark-border pb-md">
        {(
          [
            { id: 'overview', label: 'Role Directory' },
            { id: 'matrix', label: `Permission Matrix (${PERMISSION_MATRIX.length})` },
            { id: 'members', label: `Assigned Members (${users.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-md px-md py-xs text-label-md transition-colors ${
              tab === item.id
                ? 'border border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                : 'border border-transparent text-dark-secondary hover:bg-dark-surface hover:text-dark-primary'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Role Directory */}
      {tab === 'overview' && (
        <div className="space-y-xl">
          <div className="overflow-x-auto rounded-xl border border-dark-border bg-dark-surface">
            <table className="w-full min-w-[780px] text-left">
              <thead>
                <tr className="border-b border-dark-border font-mono text-[11px] uppercase tracking-wider text-dark-muted">
                  <th className="px-lg py-md">Role</th>
                  <th className="px-lg py-md">Type</th>
                  <th className="px-lg py-md">Permission Scope</th>
                  <th className="px-lg py-md">System Tier</th>
                  <th className="px-lg py-md">Assigned</th>
                  <th className="px-lg py-md text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border text-body-sm">
                {ROLE_DEFINITIONS.map((role) => {
                  const count =
                    role.id === 'owner'
                      ? roleCounts.owner
                      : role.id === 'admin'
                        ? roleCounts.admin
                        : role.id === 'moderator'
                          ? roleCounts.moderator
                          : roleCounts.user;
                  return (
                    <tr key={role.id} className="transition-colors hover:bg-dark-surface-raised/60">
                      <td className="px-lg py-md">
                        <p className="font-medium text-dark-primary">{role.name}</p>
                        <p className="font-mono text-[11px] text-dark-muted">{role.identifier}</p>
                      </td>
                      <td className="px-lg py-md font-mono text-[11px] uppercase text-dark-secondary">
                        {role.type === 'PROTECTED' ? (
                          <span className="text-accent-cyan">Protected</span>
                        ) : (
                          <span>System</span>
                        )}
                      </td>
                      <td className="px-lg py-md">
                        <p className="text-dark-primary">{role.scopeLabel}</p>
                        <p className="font-mono text-[11px] text-dark-muted">
                          {role.permissionCount} / {PERMISSION_MATRIX.length} scopes
                        </p>
                      </td>
                      <td className="px-lg py-md font-mono text-[12px] text-dark-secondary">
                        {role.tierLabel}
                      </td>
                      <td className="px-lg py-md font-mono text-[12px] tabular-nums text-dark-primary">
                        {loading ? '—' : `${count} ${count === 1 ? 'account' : 'accounts'}`}
                      </td>
                      <td className="px-lg py-md text-right">
                        <div className="inline-flex items-center gap-xs">
                          <button
                            type="button"
                            onClick={() => setTab('matrix')}
                            className="rounded border border-dark-border px-sm py-1 text-label-sm text-dark-primary hover:border-dark-border-strong hover:bg-dark-surface-raised"
                          >
                            Matrix
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRoleFilter(role.id === 'owner' ? 'admin' : role.id);
                              setTab('members');
                            }}
                            className="rounded border border-dark-border px-sm py-1 text-label-sm text-dark-secondary hover:border-dark-border-strong hover:text-dark-primary"
                          >
                            Members
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Recent Role Changes */}
          <div className="space-y-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-dark-primary">Recent Role Changes</h2>
              <Link
                to="/admin/audit-logs"
                className="text-label-md text-accent-cyan hover:underline"
              >
                View Full Audit History →
              </Link>
            </div>
            {roleLogs.length === 0 ? (
              <div className="rounded-xl border border-dark-border bg-dark-surface p-xl text-center text-body-sm text-dark-muted">
                No role update events have been recorded yet.
              </div>
            ) : (
              <div className="grid gap-md md:grid-cols-3">
                {roleLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-dark-border bg-dark-surface p-lg"
                  >
                    <div className="flex items-center justify-between gap-sm text-[11px] text-dark-muted">
                      <span className="truncate font-medium text-dark-secondary">{log.actorName}</span>
                      <span className="shrink-0 font-mono">{formatWibDateTime(log.createdAtMs)}</span>
                    </div>
                    <p className="mt-sm font-medium text-accent-cyan">{log.summary}</p>
                    <p className="mt-xs text-body-xs text-dark-secondary">{log.targetLabel}</p>
                    {log.reason && (
                      <p className="mt-xs text-[12px] text-dark-muted">{log.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Permission Matrix */}
      {tab === 'matrix' && (
        <div className="space-y-md">
          <div className="flex flex-col gap-sm sm:flex-row sm:items-center">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search scope name, key, or module..."
              className="flex-1 rounded-md border border-dark-border bg-dark-surface px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-muted focus:border-accent-cyan focus:outline-none"
            />
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value as 'all' | PermissionScope['module'])}
              className="rounded-md border border-dark-border bg-dark-surface px-md py-sm text-body-sm text-dark-primary"
            >
              <option value="all">All Modules</option>
              <option value="Overview">Overview</option>
              <option value="Content">Content</option>
              <option value="Tools">Tools</option>
              <option value="Users">Users</option>
              <option value="Billing">Billing</option>
              <option value="Monitoring">Monitoring</option>
              <option value="System">System</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-dark-border bg-dark-surface">
            <table className="w-full min-w-[780px] text-left">
              <thead>
                <tr className="border-b border-dark-border font-mono text-[11px] uppercase tracking-wider text-dark-muted">
                  <th className="px-lg py-md">Permission Scope</th>
                  <th className="px-lg py-md">Module</th>
                  <th className="px-md py-md text-center">Owner</th>
                  <th className="px-md py-md text-center">Admin</th>
                  <th className="px-md py-md text-center">Moderator</th>
                  <th className="px-md py-md text-center">User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border text-body-sm">
                {filteredMatrix.map((scope) => (
                  <tr key={scope.key} className="hover:bg-dark-surface-raised/50">
                    <td className="px-lg py-sm">
                      <p className="font-medium text-dark-primary">{scope.label}</p>
                      <p className="text-[12px] text-dark-muted">
                        <span className="font-mono">{scope.key}</span> · {scope.description}
                      </p>
                    </td>
                    <td className="px-lg py-sm text-[12px] text-dark-secondary">{scope.module}</td>
                    {(['owner', 'admin', 'moderator', 'user'] as const).map((r) => (
                      <td key={r} className="px-md py-sm text-center">
                        <span
                          className={`material-symbols-outlined text-[18px] ${
                            scope[r] ? 'text-success' : 'text-dark-muted/40'
                          }`}
                        >
                          {scope[r] ? 'check_circle' : 'remove'}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Assigned Members */}
      {tab === 'members' && (
        <div className="space-y-md">
          <div className="flex flex-col gap-sm sm:flex-row sm:items-center">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search display name, email, or UID..."
              className="flex-1 rounded-md border border-dark-border bg-dark-surface px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-muted focus:border-accent-cyan focus:outline-none"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | AuthUser['role'])}
              className="rounded-md border border-dark-border bg-dark-surface px-md py-sm text-body-sm text-dark-primary"
            >
              <option value="all">All Roles</option>
              <option value="admin">Admin</option>
              <option value="moderator">Moderator</option>
              <option value="user">User</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-dark-border bg-dark-surface">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-b border-dark-border font-mono text-[11px] uppercase tracking-wider text-dark-muted">
                  <th className="px-lg py-md">Account</th>
                  <th className="px-lg py-md">Role</th>
                  <th className="px-lg py-md">Tier</th>
                  <th className="px-lg py-md">Status</th>
                  <th className="px-lg py-md text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border text-body-sm">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-lg py-xl text-center text-dark-muted">
                      Loading accounts...
                    </td>
                  </tr>
                ) : filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-lg py-xl text-center text-dark-muted">
                      No matching accounts found.
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((u) => {
                    const isOwner = u.email.toLowerCase() === OWNER_ADMIN_EMAIL;
                    const isSelf = u.uid === adminProfile.uid;
                    return (
                      <tr key={u.uid} className="hover:bg-dark-surface-raised/50">
                        <td className="px-lg py-sm">
                          <p className="font-medium text-dark-primary">{u.displayName}</p>
                          <p className="font-mono text-[11px] text-dark-muted">{u.email}</p>
                        </td>
                        <td className="px-lg py-sm font-mono text-[12px] uppercase">
                          {isOwner ? (
                            <span className="text-accent-cyan">Owner</span>
                          ) : u.role === 'admin' ? (
                            <span className="text-warning">Admin</span>
                          ) : u.role === 'moderator' ? (
                            <span className="text-accent-purple">Moderator</span>
                          ) : (
                            <span className="text-dark-secondary">User</span>
                          )}
                        </td>
                        <td className="px-lg py-sm font-mono text-[12px] text-dark-secondary">
                          LVL {u.tier}
                        </td>
                        <td className="px-lg py-sm font-mono text-[11px] uppercase">
                          <span
                            className={
                              u.status === 'active'
                                ? 'text-success'
                                : u.status === 'suspended'
                                  ? 'text-warning'
                                  : 'text-danger'
                            }
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-lg py-sm text-right">
                          {isOwner || isSelf ? (
                            <span className="font-mono text-[11px] text-dark-muted">
                              {isOwner ? 'Locked' : 'Current'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openAssignModal(u)}
                              className="rounded border border-dark-border px-sm py-1 text-label-sm text-dark-primary hover:border-accent-cyan hover:text-accent-cyan"
                            >
                              Change Role
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Change Role Dialog */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-md">
          <div className="w-full max-w-md rounded-xl border border-dark-border-strong bg-dark-surface p-xl shadow-2xl">
            <h2 className="font-headline text-title-lg text-dark-primary">Change Staff Role</h2>
            <p className="mt-xs text-body-sm text-dark-secondary">
              {assignTarget.displayName} · <span className="font-mono">{assignTarget.email}</span>
            </p>

            <div className="mt-lg space-y-md">
              <div>
                <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                  Target Role
                </label>
                <select
                  value={nextRole}
                  onChange={(e) => setNextRole(e.target.value as AuthUser['role'])}
                  className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                >
                  <option value="user">User (Reverts to earned XP Tier 1–9)</option>
                  <option value="moderator">Moderator (Tier 10 · Trust & Safety)</option>
                  <option value="admin">Admin (Tier 10 · Full Control Center)</option>
                </select>
              </div>

              <div>
                <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                  Reason (Logged in Audit Trail)
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe why this role assignment is being changed..."
                  className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-muted focus:border-accent-cyan focus:outline-none"
                />
              </div>

              <div className="rounded-md border border-warning/30 bg-warning/10 p-sm text-[12px] text-warning">
                Removing an Admin or Moderator role restores the account to its XP-earned public tier (1–9). Earned XP is never deleted.
              </div>
            </div>

            <div className="mt-xl flex items-center justify-end gap-sm">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                disabled={saving}
                className="rounded border border-dark-border px-md py-sm text-label-md text-dark-secondary hover:text-dark-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRoleChange()}
                disabled={saving}
                className="rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background hover:opacity-90 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Role'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
