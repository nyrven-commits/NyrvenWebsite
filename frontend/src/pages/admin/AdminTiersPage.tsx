import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { formatWibDateTime } from '@/data/tiers';
import { AdminShell } from '@/layouts/AdminShell';
import { fetchAdminAuditLogs, fetchAdminUsers } from '@/services/admin';
import {
  DEFAULT_TIERS_CONFIG,
  fetchTiersConfig,
  saveTiersConfig,
  validateTierProgression,
} from '@/services/stage4';
import type {
  AdminAuditLog,
  AuthUser,
  TierConfigItem,
  TiersConfigDocument,
  XpEarningRule,
} from '@/types/auth';

type TierTab = 'progression' | 'xp-rules' | 'history';

export function AdminTiersPage() {
  return (
    <AdminShell title="Rank & Tier Config">
      {({ staffRole, userProfile }) => (
        <AdminTiersInner isAdmin={staffRole === 'admin'} adminProfile={userProfile} />
      )}
    </AdminShell>
  );
}

function AdminTiersInner({
  isAdmin,
  adminProfile,
}: {
  isAdmin: boolean;
  adminProfile: AuthUser;
}) {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<TierTab>('progression');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [savedDoc, setSavedDoc] = useState<TiersConfigDocument>(DEFAULT_TIERS_CONFIG);
  const [draftTiers, setDraftTiers] = useState<TierConfigItem[]>(DEFAULT_TIERS_CONFIG.tiers);
  const [draftRules, setDraftRules] = useState<XpEarningRule[]>(DEFAULT_TIERS_CONFIG.xpRules);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [historyLogs, setHistoryLogs] = useState<AdminAuditLog[]>([]);
  const [editingTier, setEditingTier] = useState<TierConfigItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [publishReason, setPublishReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, allUsers, logs] = await Promise.all([
        fetchTiersConfig(),
        fetchAdminUsers(500).catch(() => []),
        fetchAdminAuditLogs(100).catch(() => []),
      ]);
      setSavedDoc(cfg);
      setDraftTiers(cfg.tiers.map((t) => ({ ...t })));
      setDraftRules(cfg.xpRules.map((r) => ({ ...r })));
      setUsers(allUsers);
      setHistoryLogs(logs.filter((l) => l.action === 'TIER_CONFIG_UPDATE'));
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load tier configuration',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const validationErrors = useMemo(() => validateTierProgression(draftTiers), [draftTiers]);

  const isDirty = useMemo(() => {
    return (
      JSON.stringify(draftTiers) !== JSON.stringify(savedDoc.tiers) ||
      JSON.stringify(draftRules) !== JSON.stringify(savedDoc.xpRules)
    );
  }, [draftTiers, draftRules, savedDoc]);

  const capReductionImpact = useMemo(() => {
    const affected: { level: number; name: string; oldCap: number; newCap: number; usersCount: number }[] = [];
    for (const draft of draftTiers) {
      const old = savedDoc.tiers.find((t) => t.level === draft.level);
      if (old && draft.dailyCap < old.dailyCap) {
        const count = users.filter((u) => u.tier === draft.level && u.role === 'user').length;
        affected.push({
          level: draft.level,
          name: draft.name,
          oldCap: old.dailyCap,
          newCap: draft.dailyCap,
          usersCount: count,
        });
      }
    }
    return affected;
  }, [draftTiers, savedDoc.tiers, users]);

  const visibleTiers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...draftTiers].sort((a, b) => a.level - b.level);
    if (!q) return sorted;
    return sorted.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        String(t.level).includes(q) ||
        t.accentLabel.toLowerCase().includes(q)
    );
  }, [draftTiers, searchQuery]);

  const handleSaveTierEdit = () => {
    if (!editingTier) return;
    setDraftTiers((prev) =>
      prev.map((t) => (t.level === editingTier.level ? { ...editingTier } : t))
    );
    setEditingTier(null);
  };

  const handlePublish = async () => {
    if (!isAdmin) return;
    if (validationErrors.length > 0) {
      pushToast({ variant: 'error', title: 'Validation failed', description: validationErrors[0] });
      return;
    }
    if (!publishReason.trim()) {
      pushToast({ variant: 'error', title: 'Change reason is required' });
      return;
    }
    setSaving(true);
    try {
      const updated = await saveTiersConfig({
        adminProfile,
        nextVersion: savedDoc.version + 1,
        tiers: draftTiers,
        xpRules: draftRules,
        reason: publishReason.trim(),
      });
      setSavedDoc(updated);
      setDraftTiers(updated.tiers.map((t) => ({ ...t })));
      setDraftRules(updated.xpRules.map((r) => ({ ...r })));
      setConfirmOpen(false);
      setPublishReason('');
      pushToast({
        variant: 'success',
        title: `Rank configuration v${updated.version} published`,
      });
      const logs = await fetchAdminAuditLogs(100).catch(() => []);
      setHistoryLogs(logs.filter((l) => l.action === 'TIER_CONFIG_UPDATE'));
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Publish failed',
        description: err instanceof Error ? err.message : 'Unable to save tier configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDraft = () => {
    setDraftTiers(savedDoc.tiers.map((t) => ({ ...t })));
    setDraftRules(savedDoc.xpRules.map((r) => ({ ...r })));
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
            Rank & Tier configuration changes affect daily credit caps platform-wide and require Admin access.
          </p>
          <Link
            to="/admin"
            className="mt-lg inline-flex items-center rounded border border-dark-border-strong bg-dark-surface-raised px-md py-sm text-label-md text-dark-primary"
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
            v{savedDoc.version} · Fixed 9 Public Tiers + Tier 10 System
          </p>
          <h1 className="mt-xs font-headline text-headline-md text-dark-primary">
            Rank & Tier Configuration
          </h1>
          <p className="mt-xs text-body-sm text-dark-secondary">
            Manage XP thresholds, refill-to-cap daily credit limits, and XP earning rules.
            {savedDoc.updatedAtMs
              ? ` Last published ${formatWibDateTime(savedDoc.updatedAtMs)} by ${savedDoc.updatedBy ?? 'Admin'}.`
              : ' Using default studio progression.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          {isDirty && (
            <button
              type="button"
              onClick={handleResetDraft}
              className="rounded border border-dark-border px-md py-sm text-label-md text-dark-secondary hover:text-dark-primary"
            >
              Discard Draft
            </button>
          )}
          <button
            type="button"
            disabled={!isDirty || validationErrors.length > 0}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-xs rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background hover:opacity-90 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-[16px]">publish</span>
            Preview & Publish
          </button>
        </div>
      </div>

      {/* Validation & Cap Reduction Warnings */}
      {validationErrors.length > 0 && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-md text-body-sm text-danger">
          <p className="font-medium">Progression validation errors:</p>
          <ul className="mt-xs list-inside list-disc space-y-0.5 text-[13px]">
            {validationErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {capReductionImpact.length > 0 && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-md text-body-sm text-warning">
          <p className="font-medium">Daily cap reduction detected</p>
          <p className="mt-xs text-[13px]">
            {capReductionImpact
              .map(
                (i) =>
                  `LVL ${i.level} ${i.name}: ${i.oldCap.toLocaleString()} → ${i.newCap.toLocaleString()} cr (${i.usersCount} user${i.usersCount === 1 ? '' : 's'})`
              )
              .join(' · ')}
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-sm border-b border-dark-border pb-md">
        <div className="flex flex-wrap gap-xs">
          {(
            [
              { id: 'progression', label: 'Tier Progression (9 + System)' },
              { id: 'xp-rules', label: 'XP Earning Rules' },
              { id: 'history', label: 'History' },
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
        <div className="flex items-center gap-md text-label-sm">
          <Link to="/admin/daily-resets" className="text-dark-secondary hover:text-accent-cyan">
            Daily Reset Monitor →
          </Link>
          <Link to="/admin/users" className="text-dark-secondary hover:text-accent-cyan">
            User Management →
          </Link>
        </div>
      </div>

      {/* Progression Tab */}
      {tab === 'progression' && (
        <div className="space-y-xl">
          <div className="rounded-xl border border-dark-border bg-dark-surface">
            <div className="flex flex-col gap-sm border-b border-dark-border px-lg py-md sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-headline text-title-md text-dark-primary">
                  Public Progression Tiers (Fixed 9 Levels)
                </h2>
                <p className="text-body-xs text-dark-muted">
                  Thresholds must remain strictly ascending. Tiers cannot be added or removed.
                </p>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tier name..."
                className="rounded-md border border-dark-border bg-dark-background px-md py-xs text-body-xs text-dark-primary placeholder:text-dark-muted focus:border-accent-cyan focus:outline-none sm:w-56"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left">
                <thead>
                  <tr className="border-b border-dark-border font-mono text-[11px] uppercase tracking-wider text-dark-muted">
                    <th className="px-lg py-sm">Level</th>
                    <th className="px-md py-sm">Preview</th>
                    <th className="px-md py-sm">Tier Name</th>
                    <th className="px-md py-sm">Accent</th>
                    <th className="px-md py-sm text-right">Required XP</th>
                    <th className="px-md py-sm text-right">Daily Credit Cap</th>
                    <th className="px-md py-sm text-right">Users</th>
                    <th className="px-lg py-sm text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-border text-body-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="px-lg py-xl text-center text-dark-muted">
                        Loading tier configuration...
                      </td>
                    </tr>
                  ) : (
                    visibleTiers.map((t) => {
                      const count = users.filter((u) => u.tier === t.level && u.role === 'user').length;
                      return (
                        <tr key={t.level} className="hover:bg-dark-surface-raised/50">
                          <td className="px-lg py-sm font-mono text-[12px] text-dark-muted">
                            LVL {t.level}
                          </td>
                          <td className="px-md py-sm font-mono text-[11px]" style={{ color: t.accentHex }}>
                            LVL {t.level} · {t.name}
                          </td>
                          <td className="px-md py-sm font-medium text-dark-primary">{t.name}</td>
                          <td className="px-md py-sm text-[12px] text-dark-secondary">
                            <span
                              className="mr-xs inline-block h-2.5 w-2.5 rounded-full align-middle"
                              style={{ backgroundColor: t.accentHex }}
                            />
                            {t.accentLabel} · <span className="font-mono text-[11px]">{t.accentHex}</span>
                          </td>
                          <td className="px-md py-sm text-right font-mono text-[12px] tabular-nums text-dark-primary">
                            {t.minXp.toLocaleString()} XP
                          </td>
                          <td className="px-md py-sm text-right font-mono text-[12px] tabular-nums text-accent-cyan">
                            {t.dailyCap.toLocaleString()} cr
                          </td>
                          <td className="px-md py-sm text-right font-mono text-[12px] tabular-nums text-dark-secondary">
                            {count}
                          </td>
                          <td className="px-lg py-sm text-right">
                            <button
                              type="button"
                              onClick={() => setEditingTier({ ...t })}
                              className="rounded border border-dark-border px-sm py-1 text-label-sm text-dark-primary hover:border-accent-cyan hover:text-accent-cyan"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Special System Tier 10 */}
          <div className="rounded-xl border border-warning/40 bg-dark-surface p-xl">
            <div className="flex flex-col gap-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-sm">
                <span className="material-symbols-outlined text-[22px] text-warning">verified_user</span>
                <h2 className="font-headline text-title-lg text-dark-primary">
                  Special System Tier — Level 10
                </h2>
              </div>
              <span className="font-mono text-[11px] uppercase text-warning">
                Protected · Role-Assigned · Cannot be unlocked via XP
              </span>
            </div>

            <div className="mt-lg grid gap-md sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-dark-border bg-dark-background p-md">
                <p className="font-mono text-[10px] uppercase text-dark-muted">Admin Designation</p>
                <p className="mt-xs font-mono text-body-sm text-warning">LVL 10 · ADMIN</p>
              </div>
              <div className="rounded-lg border border-dark-border bg-dark-background p-md">
                <p className="font-mono text-[10px] uppercase text-dark-muted">Moderator Designation</p>
                <p className="mt-xs font-mono text-body-sm text-accent-purple">LVL 10 · MODERATOR</p>
              </div>
              <div className="rounded-lg border border-dark-border bg-dark-background p-md">
                <p className="font-mono text-[10px] uppercase text-dark-muted">XP Requirement</p>
                <p className="mt-xs font-medium text-dark-primary">Assigned by Role</p>
              </div>
              <div className="rounded-lg border border-dark-border bg-dark-background p-md">
                <p className="font-mono text-[10px] uppercase text-dark-muted">Daily Allowance</p>
                <p className="mt-xs font-mono text-body-sm text-accent-cyan">Unlimited</p>
              </div>
            </div>

            <p className="mt-md text-body-xs text-dark-secondary">
              Tier 10 is assigned exclusively through{' '}
              <Link to="/admin/roles" className="text-accent-cyan hover:underline">
                Roles & Permissions
              </Link>
              . Removing an Admin or Moderator role restores the account to its earned public tier (1–9); XP is never deleted.
            </p>
          </div>
        </div>
      )}

      {/* XP Rules Tab */}
      {tab === 'xp-rules' && (
        <div className="space-y-md">
          {draftRules.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-col gap-md rounded-xl border border-dark-border bg-dark-surface p-lg sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="max-w-xl">
                <h3 className="font-medium text-dark-primary">{rule.label}</h3>
                <p className="mt-xs text-body-xs text-dark-secondary">{rule.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-md">
                <div className="flex items-center gap-xs">
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={rule.xpAmount}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setDraftRules((prev) =>
                        prev.map((r) => (r.id === rule.id ? { ...r, xpAmount: val } : r))
                      );
                    }}
                    className="w-24 rounded-md border border-dark-border bg-dark-background px-sm py-xs text-right font-mono text-body-sm text-dark-primary"
                  />
                  <span className="font-mono text-[11px] text-dark-muted">{rule.unit}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraftRules((prev) =>
                      prev.map((r) => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r))
                    )
                  }
                  className={`rounded border px-sm py-1 font-mono text-[11px] uppercase ${
                    rule.enabled
                      ? 'border-success/50 bg-success/10 text-success'
                      : 'border-dark-border text-dark-muted'
                  }`}
                >
                  {rule.enabled ? 'Enabled' : 'Paused'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* History Tab */}
      {tab === 'history' && (
        <div className="rounded-xl border border-dark-border bg-dark-surface">
          {historyLogs.length === 0 ? (
            <p className="p-2xl text-center text-body-sm text-dark-muted">
              No tier configuration updates have been published yet.
            </p>
          ) : (
            <div className="divide-y divide-dark-border">
              {historyLogs.map((log) => (
                <div key={log.id} className="flex flex-col gap-xs p-lg sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-dark-primary">{log.summary}</p>
                    <p className="text-body-xs text-dark-secondary">
                      By {log.actorName} {log.reason ? `· ${log.reason}` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-dark-muted">
                    {formatWibDateTime(log.createdAtMs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Tier Dialog */}
      {editingTier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-md">
          <div className="w-full max-w-md rounded-xl border border-dark-border-strong bg-dark-surface p-xl">
            <h2 className="font-headline text-title-lg text-dark-primary">
              Edit Level {editingTier.level} Tier
            </h2>
            <div className="mt-lg space-y-md">
              <div>
                <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                  Tier Name
                </label>
                <input
                  type="text"
                  value={editingTier.name}
                  onChange={(e) => setEditingTier({ ...editingTier, name: e.target.value })}
                  className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-md">
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Required XP
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={editingTier.level === 1}
                    value={editingTier.minXp}
                    onChange={(e) =>
                      setEditingTier({ ...editingTier, minXp: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Daily Cap (cr)
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={100000}
                    value={editingTier.dailyCap}
                    onChange={(e) =>
                      setEditingTier({ ...editingTier, dailyCap: Number(e.target.value) || 100 })
                    }
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-md">
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Accent Hex
                  </label>
                  <input
                    type="text"
                    value={editingTier.accentHex}
                    onChange={(e) => setEditingTier({ ...editingTier, accentHex: e.target.value })}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Accent Label
                  </label>
                  <input
                    type="text"
                    value={editingTier.accentLabel}
                    onChange={(e) => setEditingTier({ ...editingTier, accentLabel: e.target.value })}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                  />
                </div>
              </div>
            </div>
            <div className="mt-xl flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => setEditingTier(null)}
                className="rounded border border-dark-border px-md py-sm text-label-md text-dark-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveTierEdit}
                className="rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background"
              >
                Apply to Draft
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Publish Dialog */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-md">
          <div className="w-full max-w-md rounded-xl border border-dark-border-strong bg-dark-surface p-xl">
            <h2 className="font-headline text-title-lg text-dark-primary">
              Publish Tier Configuration v{savedDoc.version + 1}
            </h2>
            <p className="mt-xs text-body-sm text-dark-secondary">
              Changes will be persisted to Firestore and recorded in the immutable audit log.
            </p>
            <div className="mt-lg">
              <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                Reason for Change
              </label>
              <textarea
                rows={3}
                value={publishReason}
                onChange={(e) => setPublishReason(e.target.value)}
                placeholder="e.g., Adjusted Level 5–9 refill-to-cap limits for Q1..."
                className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-muted focus:border-accent-cyan focus:outline-none"
              />
            </div>
            <div className="mt-xl flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={saving}
                className="rounded border border-dark-border px-md py-sm text-label-md text-dark-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handlePublish()}
                className="rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background disabled:opacity-50"
              >
                {saving ? 'Publishing...' : 'Confirm & Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
