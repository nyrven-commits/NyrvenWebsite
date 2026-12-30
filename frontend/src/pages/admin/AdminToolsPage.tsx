import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import { formatWibDateTime } from '@/data/tiers';
import { AdminShell } from '@/layouts/AdminShell';
import { fetchAdminAuditLogs } from '@/services/admin';
import {
  adminRefundToolOperation,
  DEFAULT_TOOL_CATALOG,
  fetchToolCatalogConfig,
  fetchToolOperationsJoined,
  saveToolCatalogConfig,
  toFirestoreId,
  type JoinedToolOperation,
} from '@/services/stage3';
import type { ToolCategory } from '@/data/types';
import type {
  AdminAuditLog,
  AuthUser,
  ToolAvailabilityStatus,
  ToolCatalogConfigDocument,
  ToolCatalogEntry,
  ToolProcessingMode,
} from '@/types/auth';

type ToolsTab = 'catalogue' | 'monitoring' | 'audit';

const CATEGORY_LABELS: Record<'all' | ToolCategory, string> = {
  all: 'All Categories',
  image: 'Image',
  document: 'Document & PDF',
  media: 'Video & Audio',
  developer: 'Developer & Text',
};

function AvailabilityBadge({ status }: { status: ToolAvailabilityStatus }) {
  if (status === 'AVAILABLE') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        AVAILABLE
      </span>
    );
  }
  if (status === 'MAINTENANCE') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-400">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        MAINTENANCE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-dark-border bg-dark-background-elevated px-2 py-0.5 font-mono text-[10px] font-semibold text-dark-text-muted">
      COMING SOON
    </span>
  );
}

function OpStatusBadge({ status }: { status: JoinedToolOperation['status'] }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
        COMPLETED
      </span>
    );
  }
  if (status === 'refunded') {
    return (
      <span className="inline-flex items-center rounded border border-accent-cyan/30 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-accent-cyan">
        REFUNDED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-400">
      FAILED
    </span>
  );
}

export function AdminToolsPage() {
  return (
    <AdminShell title="Tools & Pricing" activeNavId="tools">
      {({ staffRole, userProfile }) => (
        <AdminToolsContent staffRole={staffRole} userProfile={userProfile} />
      )}
    </AdminShell>
  );
}

function AdminToolsContent({
  staffRole,
  userProfile,
}: {
  staffRole: 'admin' | 'moderator';
  userProfile: AuthUser;
}) {
  const { pushToast } = useToast();
  const isAdmin = staffRole === 'admin';

  const [activeTab, setActiveTab] = useState<ToolsTab>('catalogue');
  const [loading, setLoading] = useState(true);
  const [catalogConfig, setCatalogConfig] = useState<ToolCatalogConfigDocument>({
    version: 1,
    tools: DEFAULT_TOOL_CATALOG,
  });
  const [operations, setOperations] = useState<JoinedToolOperation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  // Catalogue filters
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ToolCategory>('all');
  const [availFilter, setAvailFilter] = useState<'all' | ToolAvailabilityStatus>('all');
  const [modeFilter, setModeFilter] = useState<'all' | ToolProcessingMode>('all');

  // Monitoring filters
  const [opSearch, setOpSearch] = useState('');
  const [opStatusFilter, setOpStatusFilter] = useState<'all' | 'completed' | 'failed' | 'refunded'>('all');
  const [opCatFilter, setOpCatFilter] = useState<'all' | string>('all');

  // Modals / Drawers
  const [editingTool, setEditingTool] = useState<ToolCatalogEntry | null>(null);
  const [isNewTool, setIsNewTool] = useState(false);
  const [editReason, setEditReason] = useState('');
  const [savingTool, setSavingTool] = useState(false);

  const [selectedOp, setSelectedOp] = useState<JoinedToolOperation | null>(null);
  const [refundTarget, setRefundTarget] = useState<JoinedToolOperation | null>(null);
  const [refundReason, setRefundReason] = useState('Refunded after verified processing error');
  const [refunding, setRefunding] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, ops, audits] = await Promise.all([
        fetchToolCatalogConfig(),
        fetchToolOperationsJoined(200),
        fetchAdminAuditLogs(100),
      ]);
      setCatalogConfig(cfg);
      setOperations(ops);
      setAuditLogs(
        audits.filter((a) => a.action === 'TOOL_CONFIG_UPDATE' || a.action === 'TOOL_RUN_REFUND')
      );
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load Tools telemetry',
        description: err instanceof Error ? err.message : 'Check Firestore connection.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const catalogStats = useMemo(() => {
    const tools = catalogConfig.tools;
    const available = tools.filter((t) => t.availability === 'AVAILABLE').length;
    const comingSoon = tools.filter((t) => t.availability === 'COMING_SOON').length;
    const maintenance = tools.filter((t) => t.availability === 'MAINTENANCE').length;
    const failedOps = operations.filter((o) => o.status === 'failed').length;
    const refundedCredits = operations
      .filter((o) => o.status === 'refunded')
      .reduce((sum, o) => sum + o.creditsUsed, 0);
    return { total: tools.length, available, comingSoon, maintenance, failedOps, refundedCredits };
  }, [catalogConfig.tools, operations]);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogConfig.tools.filter((tool) => {
      if (catFilter !== 'all' && tool.category !== catFilter) return false;
      if (availFilter !== 'all' && tool.availability !== availFilter) return false;
      if (modeFilter !== 'all' && tool.processingMode !== modeFilter) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.slug.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.workspaceType.toLowerCase().includes(q)
      );
    });
  }, [availFilter, catFilter, catalogConfig.tools, modeFilter, searchQuery]);

  const filteredOps = useMemo(() => {
    const q = opSearch.trim().toLowerCase();
    return operations.filter((op) => {
      if (opStatusFilter !== 'all' && op.status !== opStatusFilter) return false;
      if (opCatFilter !== 'all' && op.category !== opCatFilter) return false;
      if (!q) return true;
      return (
        op.id.toLowerCase().includes(q) ||
        op.toolName.toLowerCase().includes(q) ||
        op.uid.toLowerCase().includes(q) ||
        (op.userDisplayName ?? '').toLowerCase().includes(q) ||
        (op.userEmail ?? '').toLowerCase().includes(q)
      );
    });
  }, [opCatFilter, opSearch, opStatusFilter, operations]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, { runs: number; credits: number; failed: number }>();
    operations.forEach((op) => {
      const cur = counts.get(op.category) ?? { runs: 0, credits: 0, failed: 0 };
      cur.runs += 1;
      cur.credits += op.creditsUsed;
      if (op.status === 'failed') cur.failed += 1;
      counts.set(op.category, cur);
    });
    return Array.from(counts.entries());
  }, [operations]);

  const openEditTool = (tool: ToolCatalogEntry) => {
    setEditingTool({ ...tool });
    setIsNewTool(false);
    setEditReason('');
  };

  const openAddTool = () => {
    setEditingTool({
      slug: '',
      name: '',
      category: 'developer',
      icon: 'handyman',
      description: '',
      processingNote: 'Runs in browser sandbox when enabled.',
      availability: 'COMING_SOON',
      processingMode: 'Browser',
      workspaceType: 'Code & Formatter Pad',
      creditCost: 10,
      xpReward: 5,
    });
    setIsNewTool(true);
    setEditReason('');
  };

  const handleSaveTool = async () => {
    if (!editingTool || !isAdmin) return;
    const cleanName = editingTool.name.trim();
    const cleanSlug = toFirestoreId(editingTool.slug || cleanName, 'tool');
    if (!cleanName) {
      pushToast({ variant: 'error', title: 'Tool name is required' });
      return;
    }

    const updatedEntry: ToolCatalogEntry = {
      ...editingTool,
      slug: cleanSlug,
      name: cleanName,
      creditCost: Math.max(0, Math.round(Number(editingTool.creditCost) || 0)),
      xpReward: Math.max(0, Math.round(Number(editingTool.xpReward) || 0)),
    };

    const existingIdx = catalogConfig.tools.findIndex((t) => t.slug === cleanSlug);
    const nextTools = [...catalogConfig.tools];
    if (isNewTool && existingIdx === -1) {
      nextTools.unshift(updatedEntry);
    } else if (existingIdx >= 0) {
      nextTools[existingIdx] = updatedEntry;
    } else {
      nextTools.unshift(updatedEntry);
    }

    setSavingTool(true);
    try {
      const saved = await saveToolCatalogConfig({
        adminProfile: userProfile,
        nextVersion: catalogConfig.version + 1,
        tools: nextTools,
        reason: editReason.trim() || `Updated ${cleanName} rate card & availability`,
      });
      setCatalogConfig(saved);
      setEditingTool(null);
      pushToast({
        variant: 'success',
        title: `Saved ${cleanName}`,
        description: `Catalog v${saved.version} published live to NYRVEN Useful Tools.`,
      });
      void loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to save tool catalog',
        description: err instanceof Error ? err.message : 'Unable to write config.',
      });
    } finally {
      setSavingTool(false);
    }
  };

  const handleQuickAvailability = async (
    tool: ToolCatalogEntry,
    availability: ToolAvailabilityStatus
  ) => {
    if (!isAdmin || tool.availability === availability) return;
    const nextTools = catalogConfig.tools.map((t) =>
      t.slug === tool.slug ? { ...t, availability } : t
    );
    try {
      const saved = await saveToolCatalogConfig({
        adminProfile: userProfile,
        nextVersion: catalogConfig.version + 1,
        tools: nextTools,
        reason: `Switched ${tool.name} status to ${availability}`,
      });
      setCatalogConfig(saved);
      pushToast({
        variant: 'success',
        title: `${tool.name} -> ${availability}`,
      });
      void loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Unable to save change.',
      });
    }
  };

  const handleConfirmRefund = async () => {
    if (!refundTarget || !isAdmin) return;
    if (!refundReason.trim()) {
      pushToast({ variant: 'error', title: 'Refund reason is required for the audit trail.' });
      return;
    }
    setRefunding(true);
    try {
      await adminRefundToolOperation({
        adminProfile: userProfile,
        operation: refundTarget,
        reason: refundReason.trim(),
      });
      pushToast({
        variant: 'success',
        title: `Refunded +${refundTarget.creditsUsed} credits`,
        description: `Restored balance and notified ${refundTarget.userDisplayName || refundTarget.uid}.`,
      });
      setRefundTarget(null);
      setSelectedOp(null);
      void loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Refund failed',
        description: err instanceof Error ? err.message : 'Transaction aborted.',
      });
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="flex flex-col justify-between gap-md md:flex-row md:items-end">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
            Operations · Stage 3
          </span>
          <h1 className="mt-1 font-display text-headline-lg text-dark-primary">
            Useful Tools & Pricing Operations
          </h1>
          <p className="mt-1 font-body text-body-md text-dark-text-secondary">
            Configure Useful Tools rate cards, availability flags, processing engines, and inspect live execution health & credit refunds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded border border-dark-border bg-dark-surface px-md py-sm font-label text-label-md text-dark-text-secondary hover:border-dark-border-strong hover:text-dark-primary disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            <span>Refresh</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openAddTool}
              className="inline-flex items-center gap-1.5 rounded border border-accent-cyan/40 bg-accent-cyan/15 px-md py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/25"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>Add Useful Tool</span>
            </button>
          )}
        </div>
      </div>

      {/* Moderator Read-Only Notice */}
      {!isAdmin && (
        <div className="flex items-start gap-md rounded-md border border-amber-500/30 bg-amber-500/10 p-md">
          <span className="material-symbols-outlined mt-0.5 text-[18px] text-amber-400">
            visibility
          </span>
          <div>
            <p className="font-title text-label-lg text-amber-300">
              Moderator Read-Only Inspection Scope
            </p>
            <p className="font-body text-body-sm text-dark-text-secondary">
              You can inspect tool pricing cards, availability flags, and live tool operations. Only Tier 10 Administrators can modify credit rate cards or process credit refunds.
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-md lg:grid-cols-5">
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Catalogue Tools
          </span>
          <p className="mt-1 font-display text-headline-md text-dark-primary tabular-nums">
            {catalogStats.total}
          </p>
          <span className="font-mono text-[11px] text-dark-text-muted">
            v{catalogConfig.version} active schema
          </span>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Available Now
          </span>
          <p className="mt-1 font-display text-headline-md text-emerald-400 tabular-nums">
            {catalogStats.available}
          </p>
          <span className="font-mono text-[11px] text-dark-text-muted">
            Live public utilities
          </span>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Coming Soon / Maint.
          </span>
          <p className="mt-1 font-display text-headline-md text-amber-400 tabular-nums">
            {catalogStats.comingSoon} / {catalogStats.maintenance}
          </p>
          <span className="font-mono text-[11px] text-dark-text-muted">
            Upcoming or paused
          </span>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Tracked Operations
          </span>
          <p className="mt-1 font-display text-headline-md text-dark-primary tabular-nums">
            {operations.length}
          </p>
          <span className="font-mono text-[11px] text-rose-400">
            {catalogStats.failedOps} failed pending review
          </span>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Credits Refunded
          </span>
          <p className="mt-1 font-display text-headline-md text-accent-cyan tabular-nums">
            {catalogStats.refundedCredits.toLocaleString('en-US')} cr
          </p>
          <span className="font-mono text-[11px] text-dark-text-muted">
            Safe refund ledger verified
          </span>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-xs border-b border-dark-border pb-sm">
        {(
          [
            { id: 'catalogue', label: `Catalogue & Rate Cards (${catalogConfig.tools.length})`, icon: 'tune' },
            { id: 'monitoring', label: `Operation Monitoring (${operations.length})`, icon: 'monitoring' },
            { id: 'audit', label: `Audit Trail (${auditLogs.length})`, icon: 'history' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded px-md py-sm font-label text-label-md transition-colors ${
                active
                  ? 'bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/40'
                  : 'border border-transparent text-dark-text-secondary hover:bg-dark-surface hover:text-dark-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CATALOGUE & RATE CARDS */}
      {activeTab === 'catalogue' && (
        <div className="space-y-lg">
          <div className="grid gap-md rounded-md border border-dark-border bg-dark-surface p-md md:grid-cols-4">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tool name, slug, workspace..."
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-text-muted focus:border-accent-cyan focus:outline-none"
            />
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'all' | ToolCategory)}
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary focus:border-accent-cyan focus:outline-none"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={availFilter}
              onChange={(e) => setAvailFilter(e.target.value as 'all' | ToolAvailabilityStatus)}
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary focus:border-accent-cyan focus:outline-none"
            >
              <option value="all">All Availability States</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="COMING_SOON">COMING_SOON</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
            </select>
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as 'all' | ToolProcessingMode)}
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary focus:border-accent-cyan focus:outline-none"
            >
              <option value="all">All Processing Modes</option>
              <option value="Browser">Browser</option>
              <option value="Server">Server</option>
              <option value="External">External</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-md border border-dark-border bg-dark-surface">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-dark-border bg-dark-background-elevated font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
                  <th className="px-lg py-md">Tool & Slug</th>
                  <th className="px-md py-md">Category & Workspace</th>
                  <th className="px-md py-md">Engine</th>
                  <th className="px-md py-md text-right">Credit Cost</th>
                  <th className="px-md py-md text-right">XP</th>
                  <th className="px-md py-md">Availability</th>
                  <th className="px-lg py-md text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border text-body-sm">
                {filteredTools.map((tool) => (
                  <tr
                    key={tool.slug}
                    className="transition-colors hover:bg-dark-surface-raised/60"
                  >
                    <td className="px-lg py-md">
                      <div className="flex items-center gap-md">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-dark-border bg-dark-background">
                          <span className="material-symbols-outlined text-[18px] text-accent-cyan">
                            {tool.icon}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-title text-label-lg text-dark-primary">{tool.name}</p>
                          <p className="font-mono text-[11px] text-dark-text-muted">/{tool.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-md py-md">
                      <span className="font-mono text-[11px] uppercase text-dark-text-secondary">
                        {tool.category}
                      </span>
                      <p className="text-[12px] text-dark-text-muted">{tool.workspaceType}</p>
                    </td>
                    <td className="px-md py-md">
                      <span className="rounded border border-dark-border bg-dark-background px-2 py-0.5 font-mono text-[11px] text-dark-text-secondary">
                        {tool.processingMode}
                      </span>
                    </td>
                    <td className="px-md py-md text-right font-mono text-label-md text-accent-cyan tabular-nums">
                      {tool.creditCost === 0 ? 'FREE' : `${tool.creditCost} cr`}
                    </td>
                    <td className="px-md py-md text-right font-mono text-[12px] text-dark-text-secondary tabular-nums">
                      +{tool.xpReward}
                    </td>
                    <td className="px-md py-md">
                      <AvailabilityBadge status={tool.availability} />
                    </td>
                    <td className="px-lg py-md text-right">
                      <div className="inline-flex items-center gap-xs">
                        {isAdmin && (
                          <select
                            aria-label={`Availability for ${tool.name}`}
                            value={tool.availability}
                            onChange={(e) =>
                              void handleQuickAvailability(
                                tool,
                                e.target.value as ToolAvailabilityStatus
                              )
                            }
                            className="rounded border border-dark-border bg-dark-background px-2 py-1 font-mono text-[11px] text-dark-text-secondary focus:border-accent-cyan focus:outline-none"
                          >
                            <option value="AVAILABLE">Available</option>
                            <option value="COMING_SOON">Coming Soon</option>
                            <option value="MAINTENANCE">Maintenance</option>
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditTool(tool)}
                          className="rounded border border-dark-border bg-dark-background px-sm py-1 font-label text-label-sm text-dark-primary hover:border-accent-cyan/50 hover:text-accent-cyan"
                        >
                          {isAdmin ? 'Edit' : 'Inspect'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredTools.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-lg py-3xl text-center text-dark-text-muted">
                      No tools match your current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: OPERATION MONITORING */}
      {activeTab === 'monitoring' && (
        <div className="space-y-lg">
          {/* Category Usage Bars */}
          {categoryBreakdown.length > 0 && (
            <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
              {categoryBreakdown.map(([cat, stat]) => (
                <div key={cat} className="rounded-md border border-dark-border bg-dark-surface p-md">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase text-dark-text-secondary">
                      {cat}
                    </span>
                    <span className="font-mono text-[11px] text-accent-cyan tabular-nums">
                      {stat.runs} runs
                    </span>
                  </div>
                  <p className="mt-1 font-title text-title-md text-dark-primary tabular-nums">
                    {stat.credits.toLocaleString('en-US')} cr spent
                  </p>
                  <p className="font-mono text-[11px] text-rose-400 tabular-nums">
                    {stat.failed} failed runs
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Op Filters */}
          <div className="grid gap-md rounded-md border border-dark-border bg-dark-surface p-md md:grid-cols-3">
            <input
              type="search"
              value={opSearch}
              onChange={(e) => setOpSearch(e.target.value)}
              placeholder="Filter by tool, UID, email, run ID..."
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-text-muted focus:border-accent-cyan focus:outline-none"
            />
            <select
              value={opStatusFilter}
              onChange={(e) =>
                setOpStatusFilter(e.target.value as 'all' | 'completed' | 'failed' | 'refunded')
              }
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary focus:border-accent-cyan focus:outline-none"
            >
              <option value="all">All Execution Statuses</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed (Refund Eligible)</option>
              <option value="refunded">Refunded</option>
            </select>
            <select
              value={opCatFilter}
              onChange={(e) => setOpCatFilter(e.target.value)}
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary focus:border-accent-cyan focus:outline-none"
            >
              <option value="all">All Categories</option>
              <option value="image">Image</option>
              <option value="document">Document</option>
              <option value="media">Media</option>
              <option value="developer">Developer</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-md border border-dark-border bg-dark-surface">
            <table className="w-full min-w-[840px] border-collapse text-left">
              <thead>
                <tr className="border-b border-dark-border bg-dark-background-elevated font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
                  <th className="px-lg py-md">Run ID & Timestamp</th>
                  <th className="px-md py-md">Tool</th>
                  <th className="px-md py-md">Account</th>
                  <th className="px-md py-md">Source</th>
                  <th className="px-md py-md text-right">Credits</th>
                  <th className="px-md py-md">Status</th>
                  <th className="px-lg py-md text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border text-body-sm">
                {filteredOps.map((op) => (
                  <tr
                    key={`${op.uid}_${op.id}`}
                    className="transition-colors hover:bg-dark-surface-raised/60"
                  >
                    <td className="px-lg py-md">
                      <p className="font-mono text-[11px] text-dark-primary">{op.id}</p>
                      <p className="font-mono text-[10px] text-dark-text-muted">
                        {formatWibDateTime(op.createdAtMs)}
                      </p>
                    </td>
                    <td className="px-md py-md">
                      <p className="font-title text-label-md text-dark-primary">{op.toolName}</p>
                      <p className="font-mono text-[11px] text-dark-text-muted">{op.category}</p>
                    </td>
                    <td className="px-md py-md">
                      <p className="font-body text-body-sm text-dark-primary">
                        {op.userDisplayName || op.uid}
                      </p>
                      <p className="font-mono text-[11px] text-dark-text-muted">
                        {op.userEmail || `UID: ${op.uid.slice(0, 10)}`}
                      </p>
                    </td>
                    <td className="px-md py-md font-mono text-[11px] uppercase text-dark-text-secondary">
                      {op.walletSource}
                    </td>
                    <td className="px-md py-md text-right font-mono text-label-md text-dark-primary tabular-nums">
                      {op.creditsUsed} cr
                    </td>
                    <td className="px-md py-md">
                      <OpStatusBadge status={op.status} />
                    </td>
                    <td className="px-lg py-md text-right">
                      <div className="inline-flex items-center gap-xs">
                        <button
                          type="button"
                          onClick={() => setSelectedOp(op)}
                          className="rounded border border-dark-border bg-dark-background px-sm py-1 font-label text-label-sm text-dark-text-secondary hover:text-dark-primary"
                        >
                          Detail
                        </button>
                        {isAdmin && op.status === 'failed' && op.creditsUsed > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(op);
                              setRefundReason('Refunded after verified processing error');
                            }}
                            className="rounded border border-accent-cyan/40 bg-accent-cyan/15 px-sm py-1 font-label text-label-sm text-accent-cyan hover:bg-accent-cyan/25"
                          >
                            Safe Refund
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredOps.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-lg py-3xl text-center text-dark-text-muted">
                      No recorded tool operations found yet in Firestore collectionGroup(tool_activity).
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CONFIGURATION & REFUND AUDIT */}
      {activeTab === 'audit' && (
        <div className="overflow-x-auto rounded-md border border-dark-border bg-dark-surface">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-dark-border bg-dark-background-elevated font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
                <th className="px-lg py-md">Timestamp (WIB)</th>
                <th className="px-md py-md">Action</th>
                <th className="px-md py-md">Actor</th>
                <th className="px-md py-md">Target</th>
                <th className="px-lg py-md">Summary & Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-border text-body-sm">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-lg py-md font-mono text-[11px] text-dark-text-muted">
                    {formatWibDateTime(log.createdAtMs)}
                  </td>
                  <td className="px-md py-md">
                    <span className="rounded border border-dark-border bg-dark-background px-2 py-0.5 font-mono text-[10px] text-accent-cyan">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-md py-md text-dark-primary">{log.actorName}</td>
                  <td className="px-md py-md font-mono text-[12px] text-dark-text-secondary">
                    {log.targetLabel}
                  </td>
                  <td className="px-lg py-md">
                    <p className="text-dark-primary">{log.summary}</p>
                    {log.reason && (
                      <p className="mt-0.5 font-mono text-[11px] text-dark-text-muted">
                        Reason: {log.reason}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-lg py-3xl text-center text-dark-text-muted">
                    No tool configuration or refund audit events yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TOOL EDIT MODAL */}
      {editingTool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-lg">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-dark-border bg-dark-surface p-xl shadow-2xl">
            <div className="flex items-start justify-between border-b border-dark-border pb-md">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  {isNewTool ? 'Register Useful Tool' : 'Configure Useful Tool Rate Card'}
                </span>
                <h2 className="mt-0.5 font-title text-title-lg text-dark-primary">
                  {isNewTool ? 'New Useful Tool' : editingTool.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingTool(null)}
                className="rounded p-1 text-dark-text-muted hover:text-dark-primary"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="mt-lg space-y-md">
              <div className="grid gap-md sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Tool Name
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={editingTool.name}
                    onChange={(e) =>
                      setEditingTool((prev) => (prev ? { ...prev, name: e.target.value } : null))
                    }
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin || !isNewTool}
                    value={editingTool.slug}
                    onChange={(e) =>
                      setEditingTool((prev) => (prev ? { ...prev, slug: e.target.value } : null))
                    }
                    placeholder="auto-generated-slug"
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid gap-md sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Category
                  </label>
                  <select
                    disabled={!isAdmin}
                    value={editingTool.category}
                    onChange={(e) =>
                      setEditingTool((prev) =>
                        prev ? { ...prev, category: e.target.value as ToolCategory } : null
                      )
                    }
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
                  >
                    <option value="image">Image</option>
                    <option value="document">Document</option>
                    <option value="media">Media</option>
                    <option value="developer">Developer</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Availability
                  </label>
                  <select
                    disabled={!isAdmin}
                    value={editingTool.availability}
                    onChange={(e) =>
                      setEditingTool((prev) =>
                        prev
                          ? { ...prev, availability: e.target.value as ToolAvailabilityStatus }
                          : null
                      )
                    }
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
                  >
                    <option value="AVAILABLE">AVAILABLE</option>
                    <option value="COMING_SOON">COMING_SOON</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Processing Mode
                  </label>
                  <select
                    disabled={!isAdmin}
                    value={editingTool.processingMode}
                    onChange={(e) =>
                      setEditingTool((prev) =>
                        prev
                          ? { ...prev, processingMode: e.target.value as ToolProcessingMode }
                          : null
                      )
                    }
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
                  >
                    <option value="Browser">Browser</option>
                    <option value="Server">Server</option>
                    <option value="External">External</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-md sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Credit Cost
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    disabled={!isAdmin}
                    value={editingTool.creditCost}
                    onChange={(e) =>
                      setEditingTool((prev) =>
                        prev ? { ...prev, creditCost: Number(e.target.value) } : null
                      )
                    }
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-accent-cyan disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    XP Reward
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    disabled={!isAdmin}
                    value={editingTool.xpReward}
                    onChange={(e) =>
                      setEditingTool((prev) =>
                        prev ? { ...prev, xpReward: Number(e.target.value) } : null
                      )
                    }
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Material Icon
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={editingTool.icon}
                    onChange={(e) =>
                      setEditingTool((prev) => (prev ? { ...prev, icon: e.target.value } : null))
                    }
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  Workspace Type Label
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={editingTool.workspaceType}
                  onChange={(e) =>
                    setEditingTool((prev) =>
                      prev ? { ...prev, workspaceType: e.target.value } : null
                    )
                  }
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  Public Description
                </label>
                <textarea
                  rows={2}
                  disabled={!isAdmin}
                  value={editingTool.description}
                  onChange={(e) =>
                    setEditingTool((prev) =>
                      prev ? { ...prev, description: e.target.value } : null
                    )
                  }
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  Processing Note
                </label>
                <textarea
                  rows={2}
                  disabled={!isAdmin}
                  value={editingTool.processingNote}
                  onChange={(e) =>
                    setEditingTool((prev) =>
                      prev ? { ...prev, processingNote: e.target.value } : null
                    )
                  }
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
                />
              </div>

              {isAdmin && (
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Audit Change Reason (optional)
                  </label>
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="e.g., Adjusted rate card & enabled public launch"
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                  />
                </div>
              )}
            </div>

            <div className="mt-xl flex items-center justify-end gap-sm border-t border-dark-border pt-md">
              <button
                type="button"
                onClick={() => setEditingTool(null)}
                className="rounded border border-dark-border px-md py-sm font-label text-label-md text-dark-text-secondary hover:text-dark-primary"
              >
                Close
              </button>
              {isAdmin && (
                <button
                  type="button"
                  disabled={savingTool}
                  onClick={() => void handleSaveTool()}
                  className="rounded border border-accent-cyan/40 bg-accent-cyan/20 px-lg py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/30 disabled:opacity-50"
                >
                  {savingTool ? 'Publishing...' : 'Save & Publish Live'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* OPERATION DETAIL DRAWER / MODAL */}
      {selectedOp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-lg">
          <div className="w-full max-w-lg rounded-lg border border-dark-border bg-dark-surface p-xl shadow-2xl">
            <div className="flex items-start justify-between border-b border-dark-border pb-md">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  Tool Execution Record
                </span>
                <h2 className="mt-0.5 font-title text-title-lg text-dark-primary">
                  {selectedOp.toolName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOp(null)}
                className="rounded p-1 text-dark-text-muted hover:text-dark-primary"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="mt-lg space-y-sm text-body-sm">
              <div className="flex justify-between border-b border-dark-border/50 pb-xs">
                <span className="text-dark-text-muted">Operation ID</span>
                <span className="font-mono text-dark-primary">{selectedOp.id}</span>
              </div>
              <div className="flex justify-between border-b border-dark-border/50 pb-xs">
                <span className="text-dark-text-muted">Account</span>
                <span className="text-dark-primary">
                  {selectedOp.userDisplayName || selectedOp.uid} ({selectedOp.userEmail || '—'})
                </span>
              </div>
              <div className="flex justify-between border-b border-dark-border/50 pb-xs">
                <span className="text-dark-text-muted">Credits Deducted</span>
                <span className="font-mono text-accent-cyan">
                  {selectedOp.creditsUsed} cr ({selectedOp.walletSource})
                </span>
              </div>
              <div className="flex justify-between border-b border-dark-border/50 pb-xs">
                <span className="text-dark-text-muted">Status</span>
                <OpStatusBadge status={selectedOp.status} />
              </div>
              <div className="flex justify-between border-b border-dark-border/50 pb-xs">
                <span className="text-dark-text-muted">Timestamp</span>
                <span className="font-mono text-dark-secondary">
                  {formatWibDateTime(selectedOp.createdAtMs)}
                </span>
              </div>
              {selectedOp.summary && (
                <div className="rounded border border-dark-border bg-dark-background p-md">
                  <span className="font-mono text-[10px] uppercase text-dark-text-muted">
                    Execution Summary
                  </span>
                  <p className="mt-1 text-dark-text-secondary">{selectedOp.summary}</p>
                </div>
              )}
            </div>
            <div className="mt-xl flex justify-end gap-sm border-t border-dark-border pt-md">
              <button
                type="button"
                onClick={() => setSelectedOp(null)}
                className="rounded border border-dark-border px-md py-sm font-label text-label-md text-dark-text-secondary"
              >
                Close
              </button>
              {isAdmin && selectedOp.status === 'failed' && selectedOp.creditsUsed > 0 && (
                <button
                  type="button"
                  onClick={() => setRefundTarget(selectedOp)}
                  className="rounded border border-accent-cyan/40 bg-accent-cyan/20 px-md py-sm font-label text-label-md text-accent-cyan"
                >
                  Refund {selectedOp.creditsUsed} Credits
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SAFE REFUND CONFIRMATION MODAL */}
      {refundTarget && isAdmin && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-lg">
          <div className="w-full max-w-md rounded-lg border border-accent-cyan/40 bg-dark-surface p-xl shadow-2xl">
            <h3 className="font-title text-title-lg text-dark-primary">
              Confirm Safe Credit Refund
            </h3>
            <p className="mt-2 font-body text-body-sm text-dark-text-secondary">
              This will atomically restore <strong className="text-accent-cyan">+{refundTarget.creditsUsed} credits</strong> back to{' '}
              <span className="text-dark-primary">{refundTarget.userDisplayName || refundTarget.uid}</span>, append a refund entry to <code className="font-mono text-[11px]">credit_ledger</code>, send an account notice, and log <code className="font-mono text-[11px]">TOOL_RUN_REFUND</code>.
            </p>
            <div className="mt-md">
              <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                Audit Reason (Required)
              </label>
              <textarea
                rows={2}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
              />
            </div>
            <div className="mt-lg flex justify-end gap-sm">
              <button
                type="button"
                disabled={refunding}
                onClick={() => setRefundTarget(null)}
                className="rounded border border-dark-border px-md py-sm font-label text-label-md text-dark-text-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={refunding}
                onClick={() => void handleConfirmRefund()}
                className="rounded border border-accent-cyan/40 bg-accent-cyan/20 px-lg py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/30 disabled:opacity-50"
              >
                {refunding ? 'Refunding...' : 'Execute Safe Refund'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminToolsPage;
