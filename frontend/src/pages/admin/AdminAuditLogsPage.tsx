import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import { formatWibDateTime } from '@/data/tiers';
import { AdminShell } from '@/layouts/AdminShell';
import { downloadCsvFile, fetchFullAuditLogs, getAuditCategory } from '@/services/stage4';
import type { AdminActionType, AdminAuditLog } from '@/types/auth';

const PAGE_SIZE = 12;

export function AdminAuditLogsPage() {
  return (
    <AdminShell title="Audit Log Viewer">
      {({ staffRole }) => <AdminAuditLogsInner isAdmin={staffRole === 'admin'} />}
    </AdminShell>
  );
}

function AdminAuditLogsInner({ isAdmin }: { isAdmin: boolean }) {
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'moderator'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<'all' | AdminActionType>('all');
  const [daysFilter, setDaysFilter] = useState<'all' | '1' | '7' | '30' | '90'>('30');
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AdminAuditLog | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchFullAuditLogs(400);
      setLogs(rows);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load audit trail',
        description: err instanceof Error ? err.message : 'Please retry.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const categories = useMemo(
    () => Array.from(new Set(logs.map((l) => getAuditCategory(l.action)))).sort(),
    [logs]
  );

  const actionTypes = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cutoffMs =
      daysFilter === 'all' ? 0 : Date.now() - Number(daysFilter) * 24 * 60 * 60 * 1000;

    return logs.filter((l) => {
      if (cutoffMs > 0 && l.createdAtMs < cutoffMs) return false;
      if (roleFilter !== 'all' && l.actorRole !== roleFilter) return false;
      if (categoryFilter !== 'all' && getAuditCategory(l.action) !== categoryFilter) return false;
      if (actionFilter !== 'all' && l.action !== actionFilter) return false;
      if (!q) return true;
      return (
        l.id.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.targetLabel.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        (l.reason ?? '').toLowerCase().includes(q) ||
        (l.referenceId ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, searchQuery, roleFilter, categoryFilter, actionFilter, daysFilter]);

  const uniqueActors = useMemo(
    () => new Set(filteredLogs.map((l) => l.actorUid)).size,
    [filteredLogs]
  );

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleLogs = filteredLogs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const clearFilters = () => {
    setSearchQuery('');
    setRoleFilter('all');
    setCategoryFilter('all');
    setActionFilter('all');
    setDaysFilter('30');
    setPage(1);
  };

  const handleExport = () => {
    downloadCsvFile(
      'nyrven-audit-logs.csv',
      ['Timestamp WIB', 'Event ID', 'Actor', 'Role', 'Action', 'Category', 'Target', 'Summary', 'Reason', 'Reference'],
      filteredLogs.map((l) => [
        formatWibDateTime(l.createdAtMs),
        l.id,
        l.actorName,
        l.actorRole,
        l.action,
        getAuditCategory(l.action),
        l.targetLabel,
        l.summary,
        l.reason ?? '',
        l.referenceId ?? '',
      ])
    );
    pushToast({ variant: 'success', title: 'Audit logs exported as CSV' });
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent-cyan">
            Read-Only Immutable Records · Asia/Jakarta (WIB)
          </p>
          <h1 className="mt-xs font-headline text-headline-md text-dark-primary">
            Audit Log Viewer
          </h1>
          <p className="mt-xs max-w-2xl text-body-sm text-dark-secondary">
            Review administrative and moderation actions, inspect configuration changes, and maintain full accountability across NYRVEN.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="inline-flex items-center gap-xs rounded border border-dark-border bg-dark-surface px-md py-sm text-label-md text-dark-primary hover:border-dark-border-strong"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Refresh
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleExport}
              disabled={filteredLogs.length === 0}
              className="inline-flex items-center gap-xs rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background hover:opacity-90 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <p className="font-mono text-[11px] uppercase text-dark-muted">Total Audit Events</p>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-dark-primary">
            {filteredLogs.length}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">Matching current filters</p>
        </div>
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <p className="font-mono text-[11px] uppercase text-dark-muted">Loaded Window</p>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-success">
            {logs.length}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">Immutable Firestore entries</p>
        </div>
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <p className="font-mono text-[11px] uppercase text-dark-muted">Categories</p>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-accent-cyan">
            {categories.length}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">Operational scopes covered</p>
        </div>
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <p className="font-mono text-[11px] uppercase text-dark-muted">Unique Actors</p>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-accent-purple">
            {uniqueActors}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">Distinct staff accounts</p>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-sm rounded-xl border border-dark-border bg-dark-surface p-md">
        <div className="grid gap-sm md:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search actor, target, action, ref..."
            className="rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-muted focus:border-accent-cyan focus:outline-none lg:col-span-2"
          />
          <select
            value={daysFilter}
            onChange={(e) => {
              setDaysFilter(e.target.value as 'all' | '1' | '7' | '30' | '90');
              setPage(1);
            }}
            className="rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
          >
            <option value="1">Last 24 Hours</option>
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="all">All Loaded</option>
          </select>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as 'all' | 'admin' | 'moderator');
              setPage(1);
            }}
            className="rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
          >
            <option value="all">Role: All</option>
            <option value="admin">Admin</option>
            <option value="moderator">Moderator</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
          >
            <option value="all">Category: All</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-sm">
          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value as 'all' | AdminActionType);
              setPage(1);
            }}
            className="rounded-md border border-dark-border bg-dark-background px-md py-xs text-body-xs text-dark-primary"
          >
            <option value="all">Action Type: All</option>
            {actionTypes.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={clearFilters}
            className="text-label-sm text-accent-cyan hover:underline"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-dark-border bg-dark-surface">
        <table className="w-full min-w-[860px] text-left">
          <thead>
            <tr className="border-b border-dark-border font-mono text-[11px] uppercase tracking-wider text-dark-muted">
              <th className="px-lg py-md">Timestamp (WIB)</th>
              <th className="px-md py-md">Actor</th>
              <th className="px-md py-md">Role</th>
              <th className="px-md py-md">Action</th>
              <th className="px-md py-md">Category</th>
              <th className="px-md py-md">Target / Resource</th>
              <th className="px-lg py-md text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-border text-body-sm">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-lg py-xl text-center text-dark-muted">
                  Loading immutable audit records...
                </td>
              </tr>
            ) : visibleLogs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-lg py-xl text-center text-dark-muted">
                  No audit events match your current filters.
                </td>
              </tr>
            ) : (
              visibleLogs.map((log) => (
                <tr key={log.id} className="hover:bg-dark-surface-raised/50">
                  <td className="whitespace-nowrap px-lg py-sm font-mono text-[12px] text-dark-secondary">
                    {formatWibDateTime(log.createdAtMs)}
                  </td>
                  <td className="px-md py-sm">
                    <p className="font-medium text-dark-primary">{log.actorName}</p>
                    <p className="font-mono text-[10px] text-dark-muted">{log.actorUid.slice(0, 14)}</p>
                  </td>
                  <td className="px-md py-sm font-mono text-[11px] uppercase">
                    <span className={log.actorRole === 'admin' ? 'text-accent-cyan' : 'text-warning'}>
                      {log.actorRole}
                    </span>
                  </td>
                  <td className="px-md py-sm">
                    <p className="font-medium text-dark-primary">{log.action}</p>
                    <p className="font-mono text-[10px] text-dark-muted">{log.id}</p>
                  </td>
                  <td className="px-md py-sm text-[12px] text-dark-secondary">
                    {getAuditCategory(log.action)}
                  </td>
                  <td className="max-w-[260px] truncate px-md py-sm text-dark-primary">
                    {log.targetLabel}
                  </td>
                  <td className="px-lg py-sm text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="rounded border border-dark-border px-sm py-1 text-label-sm text-dark-primary hover:border-accent-cyan hover:text-accent-cyan"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-dark-border px-lg py-sm text-[12px] text-dark-muted">
          <span>
            Showing {visibleLogs.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
            {(currentPage - 1) * PAGE_SIZE + visibleLogs.length} of {filteredLogs.length} events
          </span>
          <div className="flex items-center gap-xs">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-dark-border px-sm py-1 text-dark-primary disabled:opacity-40"
            >
              Prev
            </button>
            <span className="px-xs font-mono">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-dark-border px-sm py-1 text-dark-primary disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Inspect Drawer */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
          <div className="flex h-full w-full max-w-lg flex-col border-l border-dark-border-strong bg-dark-surface">
            <div className="flex items-center justify-between border-b border-dark-border px-xl py-lg">
              <div>
                <p className="font-mono text-[11px] uppercase text-accent-cyan">Immutable Audit Record</p>
                <h2 className="mt-xs font-headline text-title-lg text-dark-primary">
                  {selectedLog.action}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded border border-dark-border p-xs text-dark-secondary hover:text-dark-primary"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex-1 space-y-lg overflow-y-auto p-xl text-body-sm">
              <div className="space-y-sm rounded-lg border border-dark-border bg-dark-background p-md">
                <div className="flex justify-between gap-md">
                  <span className="text-dark-muted">Event ID</span>
                  <span className="font-mono text-[12px] text-dark-primary">{selectedLog.id}</span>
                </div>
                <div className="flex justify-between gap-md">
                  <span className="text-dark-muted">Timestamp</span>
                  <span className="font-mono text-[12px] text-dark-primary">
                    {formatWibDateTime(selectedLog.createdAtMs)}
                  </span>
                </div>
                <div className="flex justify-between gap-md">
                  <span className="text-dark-muted">Actor</span>
                  <span className="text-dark-primary">{selectedLog.actorName}</span>
                </div>
                <div className="flex justify-between gap-md">
                  <span className="text-dark-muted">Actor Role</span>
                  <span className="font-mono text-[12px] uppercase text-accent-cyan">
                    {selectedLog.actorRole}
                  </span>
                </div>
                <div className="flex justify-between gap-md">
                  <span className="text-dark-muted">Category</span>
                  <span className="text-dark-primary">{getAuditCategory(selectedLog.action)}</span>
                </div>
                <div className="flex justify-between gap-md">
                  <span className="text-dark-muted">Target</span>
                  <span className="text-right text-dark-primary">{selectedLog.targetLabel}</span>
                </div>
                {selectedLog.referenceId && (
                  <div className="flex justify-between gap-md">
                    <span className="text-dark-muted">Reference</span>
                    <span className="font-mono text-[12px] text-dark-secondary">
                      {selectedLog.referenceId}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <p className="font-mono text-[11px] uppercase text-dark-muted">Summary</p>
                <p className="mt-xs rounded-lg border border-dark-border bg-dark-background p-md text-dark-primary">
                  {selectedLog.summary}
                </p>
              </div>

              {selectedLog.reason && (
                <div>
                  <p className="font-mono text-[11px] uppercase text-dark-muted">Recorded Reason</p>
                  <p className="mt-xs rounded-lg border border-dark-border bg-dark-background p-md text-dark-secondary">
                    {selectedLog.reason}
                  </p>
                </div>
              )}

              <p className="text-[12px] text-dark-muted">
                Audit records are append-only in Firestore security rules. Update and delete operations are permanently denied.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
