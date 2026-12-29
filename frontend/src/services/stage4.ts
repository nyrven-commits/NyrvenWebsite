import {
  Timestamp,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { PUBLIC_TIERS, GUEST_STARTER_CREDITS, DISPLAY_NAME_COOLDOWN_DAYS } from '@/data/tiers';
import { fetchAdminAuditLogs, fetchAdminUsers } from '@/services/admin';
import { sanitizePlainText, toFirestoreId } from '@/services/stage3';
import type {
  AdminActionType,
  AdminAuditLog,
  AuthUser,
  CreditLedgerEntry,
  PurchaseRecord,
  SystemIntegrationStatus,
  SystemSettingsData,
  SystemSettingsDocument,
  TierConfigItem,
  TiersConfigDocument,
  ToolActivityRecord,
  XpEarningRule,
} from '@/types/auth';

function toMillis(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (
    value &&
    typeof value === 'object' &&
    'seconds' in value &&
    typeof (value as { seconds: unknown }).seconds === 'number'
  ) {
    const sec = (value as { seconds: number; nanoseconds?: number }).seconds;
    const ns = (value as { seconds: number; nanoseconds?: number }).nanoseconds ?? 0;
    return sec * 1000 + Math.floor(ns / 1_000_000);
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

async function recordStage4Audit(params: {
  actor: AuthUser;
  action: AdminActionType;
  targetUid: string;
  targetLabel: string;
  summary: string;
  reason?: string;
  referenceId?: string;
}) {
  const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await setDoc(doc(db, 'admin_audit_logs', id), {
    id,
    actorUid: params.actor.uid,
    actorName: sanitizePlainText(params.actor.displayName || params.actor.email || 'Admin', 80),
    actorRole: params.actor.role === 'moderator' ? 'moderator' : 'admin',
    action: params.action,
    targetUid: toFirestoreId(params.targetUid, 'target'),
    targetLabel: sanitizePlainText(params.targetLabel, 120),
    summary: sanitizePlainText(params.summary, 300),
    ...(params.reason ? { reason: sanitizePlainText(params.reason, 300) } : {}),
    ...(params.referenceId ? { referenceId: sanitizePlainText(params.referenceId, 120) } : {}),
    createdAt: serverTimestamp(),
  });
}

// ============================================================================
// SAFE CSV EXPORT (Formula-Injection Neutralization)
// ============================================================================

export function neutralizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmedStart = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = trimmedStart.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  const headerLine = headers.map((h) => neutralizeCsvCell(h)).join(',');
  const bodyLines = rows.map((row) => row.map((cell) => neutralizeCsvCell(cell)).join(','));
  const csvContent = `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ============================================================================
// 1. ROLES & PERMISSIONS MATRIX (21 authoritative platform scopes)
// ============================================================================

export interface PermissionScope {
  key: string;
  module: 'Overview' | 'Content' | 'Tools' | 'Users' | 'Billing' | 'Monitoring' | 'System';
  label: string;
  description: string;
  owner: boolean;
  admin: boolean;
  moderator: boolean;
  user: boolean;
}

export const PERMISSION_MATRIX: PermissionScope[] = [
  { key: 'overview.view', module: 'Overview', label: 'View Control Center', description: 'Access Admin Overview summary and health snapshots.', owner: true, admin: true, moderator: true, user: false },
  { key: 'analytics.view', module: 'Overview', label: 'View Analytics & Reports', description: 'Inspect live growth, revenue, credit, and tool usage reports.', owner: true, admin: true, moderator: true, user: false },
  { key: 'analytics.export', module: 'Overview', label: 'Export CSV Reports', description: 'Download aggregated studio report CSV files.', owner: true, admin: true, moderator: false, user: false },
  { key: 'cms.projects.read', module: 'Content', label: 'Inspect Projects CMS', description: 'Browse draft, published, and archived studio projects.', owner: true, admin: true, moderator: true, user: false },
  { key: 'cms.projects.write', module: 'Content', label: 'Publish & Edit Projects', description: 'Create, update, import scripts, and publish projects.', owner: true, admin: true, moderator: false, user: false },
  { key: 'cms.mini.write', module: 'Content', label: 'Publish Mini Projects', description: 'Create, edit, and publish compact mini projects.', owner: true, admin: true, moderator: false, user: false },
  { key: 'cms.changelog.write', module: 'Content', label: 'Publish Docs & Changelog', description: 'Edit release logs, notes, and docs studio banners.', owner: true, admin: true, moderator: false, user: false },
  { key: 'announcements.broadcast', module: 'Content', label: 'Broadcast Announcements', description: 'Publish studio notices and fan-out targeted inbox alerts.', owner: true, admin: true, moderator: false, user: false },
  { key: 'tools.catalog.write', module: 'Tools', label: 'Edit Tool Pricing & Status', description: 'Change tool credit cost, processing mode, and availability.', owner: true, admin: true, moderator: false, user: false },
  { key: 'tools.runs.refund', module: 'Tools', label: 'Refund Failed Tool Runs', description: 'Issue atomic credit refunds for failed tool executions.', owner: true, admin: true, moderator: false, user: false },
  { key: 'users.list', module: 'Users', label: 'Search & Inspect Accounts', description: 'Browse registered accounts, wallet totals, and activity.', owner: true, admin: true, moderator: true, user: false },
  { key: 'users.moderate', module: 'Users', label: 'Suspend / Restore Users', description: 'Temporarily suspend or restore standard user accounts.', owner: true, admin: true, moderator: true, user: false },
  { key: 'users.notes.write', module: 'Users', label: 'Add Internal Mod Notes', description: 'Record staff-only moderation context on user accounts.', owner: true, admin: true, moderator: true, user: false },
  { key: 'users.ban', module: 'Users', label: 'Ban / Unban Accounts', description: 'Permanently ban or reinstate platform access.', owner: true, admin: true, moderator: false, user: false },
  { key: 'users.credits.adjust', module: 'Users', label: 'Grant / Deduct Credits', description: 'Manually adjust daily or permanent credits with ledger proof.', owner: true, admin: true, moderator: false, user: false },
  { key: 'users.roles.manage', module: 'Users', label: 'Manage Staff Roles', description: 'Promote or demote User, Moderator, and Admin roles.', owner: true, admin: true, moderator: false, user: false },
  { key: 'billing.qris.manage', module: 'Billing', label: 'QRIS & Reconciliation', description: 'Inspect orders, reconcile settlements, and retry webhooks.', owner: true, admin: true, moderator: false, user: false },
  { key: 'billing.packages.write', module: 'Billing', label: 'Configure Credit Packages', description: 'Modify credit packs, custom pricing rules, and XP rate.', owner: true, admin: true, moderator: false, user: false },
  { key: 'ops.resets.trigger', module: 'Billing', label: 'Daily Reset Monitor', description: 'Inspect and trigger 07:00 WIB refill-to-cap cohort runs.', owner: true, admin: true, moderator: false, user: false },
  { key: 'monitoring.audit.view', module: 'Monitoring', label: 'Inspect Audit Log Viewer', description: 'Read-only access to immutable administrative audit events.', owner: true, admin: true, moderator: true, user: false },
  { key: 'system.config.write', module: 'System', label: 'Rank Tiers & Settings', description: 'Modify public Tiers 1–9 caps and global platform settings.', owner: true, admin: true, moderator: false, user: false },
];

export interface RoleSummaryDefinition {
  id: 'owner' | 'admin' | 'moderator' | 'user';
  name: string;
  identifier: string;
  type: 'PROTECTED' | 'SYSTEM';
  scopeLabel: string;
  tierLabel: string;
  description: string;
  permissionCount: number;
}

export const ROLE_DEFINITIONS: RoleSummaryDefinition[] = [
  {
    id: 'owner',
    name: 'Owner / Super Admin',
    identifier: 'owner',
    type: 'PROTECTED',
    scopeLabel: 'Full Platform Root (Locked)',
    tierLabel: 'LVL 10 · ADMIN',
    description: 'Primary verified studio owner account protected from role downgrade or suspension.',
    permissionCount: PERMISSION_MATRIX.filter((p) => p.owner).length,
  },
  {
    id: 'admin',
    name: 'Admin',
    identifier: 'admin',
    type: 'SYSTEM',
    scopeLabel: 'Full Operations & Governance',
    tierLabel: 'LVL 10 · ADMIN',
    description: 'Manages billing, credit packages, CMS publishing, tool refunds, tiers, and staff roles.',
    permissionCount: PERMISSION_MATRIX.filter((p) => p.admin).length,
  },
  {
    id: 'moderator',
    name: 'Moderator',
    identifier: 'moderator',
    type: 'SYSTEM',
    scopeLabel: 'Trust, Safety & Read-Only Ops',
    tierLabel: 'LVL 10 · MODERATOR',
    description: 'Inspects dashboards, audit logs, users, suspends/restores accounts, and writes internal notes.',
    permissionCount: PERMISSION_MATRIX.filter((p) => p.moderator).length,
  },
  {
    id: 'user',
    name: 'User',
    identifier: 'user',
    type: 'SYSTEM',
    scopeLabel: 'Standard Member Access',
    tierLabel: 'LVL 1–9 · XP TIER',
    description: 'Uses public tools, daily refill-to-cap credits, permanent credit purchases, and profile settings.',
    permissionCount: PERMISSION_MATRIX.filter((p) => p.user).length,
  },
];

// ============================================================================
// 2. ANALYTICS & REPORTS (Live Firestore Aggregation)
// ============================================================================

export type AnalyticsRangeKey = '24h' | '7d' | '30d' | '90d' | 'all';

export interface AnalyticsBucket {
  key: string;
  label: string;
  grossPaidIdr: number;
  feeIdr: number;
  netIdr: number;
  completedOrders: number;
  pendingOrders: number;
  failedOrders: number;
  creditsSold: number;
  dailyCreditsConsumed: number;
  purchasedCreditsConsumed: number;
  refundCredits: number;
  newUsers: number;
  activeUsers: number;
}

export interface AnalyticsToolUsageRow {
  toolId: string;
  toolName: string;
  category: string;
  totalRuns: number;
  creditsUsed: number;
  failedRuns: number;
}

export interface LiveAnalyticsSummary {
  rangeKey: AnalyticsRangeKey;
  rangeStartMs: number;
  rangeEndMs: number;
  totalPaidIdr: number;
  totalFeesIdr: number;
  netRevenueIdr: number;
  completedOrders: number;
  pendingOrders: number;
  failedOrders: number;
  avgOrderValueIdr: number;
  creditsSold: number;
  creditsConsumedDaily: number;
  creditsConsumedPurchased: number;
  creditsConsumedTotal: number;
  refundsTotalCredits: number;
  newUsersInRange: number;
  activeUsersInRange: number;
  totalRegisteredUsers: number;
  buckets: AnalyticsBucket[];
  toolUsage: AnalyticsToolUsageRow[];
  totalToolRuns: number;
  feesTracked: boolean;
}

function getRangeBounds(rangeKey: AnalyticsRangeKey, nowMs: number): { startMs: number; bucketCount: number } {
  const day = 24 * 60 * 60 * 1000;
  switch (rangeKey) {
    case '24h':
      return { startMs: nowMs - day, bucketCount: 6 };
    case '7d':
      return { startMs: nowMs - 7 * day, bucketCount: 7 };
    case '30d':
      return { startMs: nowMs - 30 * day, bucketCount: 8 };
    case '90d':
      return { startMs: nowMs - 90 * day, bucketCount: 9 };
    case 'all':
      return { startMs: nowMs - 180 * day, bucketCount: 8 };
  }
}

function formatShortWibBucket(startMs: number, endMs: number, is24h: boolean): string {
  const opts: Intl.DateTimeFormatOptions = is24h
    ? { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }
    : { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short' };
  const fmt = new Intl.DateTimeFormat('en-GB', opts);
  if (is24h) return fmt.format(new Date(endMs));
  const a = fmt.format(new Date(startMs));
  const b = fmt.format(new Date(endMs));
  return a === b ? a : `${a.split(' ')[0]}–${b}`;
}

export async function fetchAnalyticsData(rangeKey: AnalyticsRangeKey): Promise<LiveAnalyticsSummary> {
  const nowMs = Date.now();
  const { startMs: defaultStart, bucketCount } = getRangeBounds(rangeKey, nowMs);

  const [users, purchasesSnap, opsSnap, ledgerSnap] = await Promise.all([
    fetchAdminUsers(500),
    getDocs(query(collectionGroup(db, 'purchases'), limit(500))).catch(() => null),
    getDocs(query(collectionGroup(db, 'tool_activity'), limit(500))).catch(() => null),
    getDocs(query(collectionGroup(db, 'credit_ledger'), limit(500))).catch(() => null),
  ]);

  const purchases: PurchaseRecord[] = [];
  purchasesSnap?.forEach((dSnap) => {
    const d = dSnap.data();
    purchases.push({
      id: String(d.id ?? dSnap.id),
      uid: String(d.uid ?? ''),
      packageName: String(d.packageName ?? 'Credit Pack'),
      creditsAdded: Number(d.creditsAdded ?? 0),
      amountIdr: Number(d.amountIdr ?? 0),
      paymentMethod: (d.paymentMethod as PurchaseRecord['paymentMethod']) ?? 'qris',
      status: (d.status as PurchaseRecord['status']) ?? 'pending',
      feeAmountIdr: d.feeAmountIdr !== undefined ? Number(d.feeAmountIdr) : undefined,
      createdAtMs: toMillis(d.createdAt) ?? nowMs,
      paidAtMs: toMillis(d.paidAt),
    });
  });

  const ops: ToolActivityRecord[] = [];
  opsSnap?.forEach((dSnap) => {
    const d = dSnap.data();
    ops.push({
      id: String(d.id ?? dSnap.id),
      uid: String(d.uid ?? ''),
      toolId: String(d.toolId ?? 'unknown'),
      toolName: String(d.toolName ?? 'Tool'),
      category: String(d.category ?? 'developer'),
      status: (d.status as ToolActivityRecord['status']) ?? 'completed',
      creditsUsed: Number(d.creditsUsed ?? 0),
      walletSource: (d.walletSource as ToolActivityRecord['walletSource']) ?? 'daily',
      xpEarned: Number(d.xpEarned ?? 0),
      createdAtMs: toMillis(d.createdAt) ?? nowMs,
    });
  });

  const ledger: CreditLedgerEntry[] = [];
  ledgerSnap?.forEach((dSnap) => {
    const d = dSnap.data();
    ledger.push({
      id: String(d.id ?? dSnap.id),
      uid: String(d.uid ?? ''),
      type: (d.type as CreditLedgerEntry['type']) ?? 'spend',
      walletSource: (d.walletSource as CreditLedgerEntry['walletSource']) ?? 'daily',
      title: String(d.title ?? ''),
      amountDelta: Number(d.amountDelta ?? 0),
      dailyDelta: d.dailyDelta !== undefined ? Number(d.dailyDelta) : undefined,
      purchasedDelta: d.purchasedDelta !== undefined ? Number(d.purchasedDelta) : undefined,
      createdAtMs: toMillis(d.createdAt) ?? nowMs,
    });
  });

  let effectiveStart = defaultStart;
  if (rangeKey === 'all') {
    const allTimestamps = [
      ...users.map((u) => u.createdAtMs ?? nowMs),
      ...purchases.map((p) => p.createdAtMs),
      ...ops.map((o) => o.createdAtMs),
      ...ledger.map((l) => l.createdAtMs),
    ];
    if (allTimestamps.length > 0) {
      effectiveStart = Math.min(...allTimestamps, defaultStart);
    }
  }

  const span = Math.max(60_000, nowMs - effectiveStart);
  const step = span / bucketCount;
  const activePerBucket = Array.from({ length: bucketCount }, () => new Set<string>());

  const buckets: AnalyticsBucket[] = Array.from({ length: bucketCount }, (_, idx) => {
    const bStart = effectiveStart + idx * step;
    const bEnd = idx === bucketCount - 1 ? nowMs : effectiveStart + (idx + 1) * step;
    return {
      key: `b_${idx}`,
      label: formatShortWibBucket(bStart, bEnd, rangeKey === '24h'),
      grossPaidIdr: 0,
      feeIdr: 0,
      netIdr: 0,
      completedOrders: 0,
      pendingOrders: 0,
      failedOrders: 0,
      creditsSold: 0,
      dailyCreditsConsumed: 0,
      purchasedCreditsConsumed: 0,
      refundCredits: 0,
      newUsers: 0,
      activeUsers: 0,
    };
  });

  const bucketIndexFor = (ts: number): number => {
    if (ts < effectiveStart) return -1;
    const idx = Math.floor((ts - effectiveStart) / step);
    return Math.max(0, Math.min(bucketCount - 1, idx));
  };

  let totalPaidIdr = 0;
  let totalFeesIdr = 0;
  let feesTracked = false;
  let completedOrders = 0;
  let pendingOrders = 0;
  let failedOrders = 0;
  let creditsSold = 0;
  let creditsConsumedDaily = 0;
  let creditsConsumedPurchased = 0;
  let refundsTotalCredits = 0;
  let newUsersInRange = 0;
  const activeSetGlobal = new Set<string>();

  for (const user of users) {
    const ts = user.createdAtMs ?? 0;
    const bIdx = bucketIndexFor(ts);
    if (bIdx >= 0) {
      buckets[bIdx].newUsers += 1;
      newUsersInRange += 1;
    }
  }

  for (const p of purchases) {
    const ts = p.paidAtMs ?? p.createdAtMs;
    const bIdx = bucketIndexFor(ts);
    if (bIdx < 0) continue;
    if (p.uid) {
      activeSetGlobal.add(p.uid);
      activePerBucket[bIdx].add(p.uid);
    }
    if (p.status === 'paid') {
      totalPaidIdr += p.amountIdr;
      creditsSold += p.creditsAdded;
      completedOrders += 1;
      buckets[bIdx].grossPaidIdr += p.amountIdr;
      buckets[bIdx].creditsSold += p.creditsAdded;
      buckets[bIdx].completedOrders += 1;
      if (p.feeAmountIdr !== undefined && Number.isFinite(p.feeAmountIdr)) {
        feesTracked = true;
        totalFeesIdr += p.feeAmountIdr;
        buckets[bIdx].feeIdr += p.feeAmountIdr;
      }
    } else if (p.status === 'pending') {
      pendingOrders += 1;
      buckets[bIdx].pendingOrders += 1;
    } else {
      failedOrders += 1;
      buckets[bIdx].failedOrders += 1;
    }
  }

  const toolUsageMap = new Map<string, AnalyticsToolUsageRow>();
  let totalToolRuns = 0;

  for (const op of ops) {
    const bIdx = bucketIndexFor(op.createdAtMs);
    if (bIdx < 0) continue;
    totalToolRuns += 1;
    if (op.uid) {
      activeSetGlobal.add(op.uid);
      activePerBucket[bIdx].add(op.uid);
    }
    const existing = toolUsageMap.get(op.toolId) ?? {
      toolId: op.toolId,
      toolName: op.toolName,
      category: op.category,
      totalRuns: 0,
      creditsUsed: 0,
      failedRuns: 0,
    };
    existing.totalRuns += 1;
    existing.creditsUsed += op.creditsUsed;
    if (op.status === 'failed') existing.failedRuns += 1;
    toolUsageMap.set(op.toolId, existing);
  }

  for (const entry of ledger) {
    const bIdx = bucketIndexFor(entry.createdAtMs);
    if (bIdx < 0) continue;
    if (entry.uid) {
      activeSetGlobal.add(entry.uid);
      activePerBucket[bIdx].add(entry.uid);
    }
    if (entry.type === 'spend') {
      const dailySpent = entry.dailyDelta !== undefined ? Math.max(0, -entry.dailyDelta) : entry.walletSource === 'daily' ? Math.max(0, -entry.amountDelta) : 0;
      const purchasedSpent =
        entry.purchasedDelta !== undefined
          ? Math.max(0, -entry.purchasedDelta)
          : entry.walletSource === 'purchased'
            ? Math.max(0, -entry.amountDelta)
            : 0;
      creditsConsumedDaily += dailySpent;
      creditsConsumedPurchased += purchasedSpent;
      buckets[bIdx].dailyCreditsConsumed += dailySpent;
      buckets[bIdx].purchasedCreditsConsumed += purchasedSpent;
    } else if (entry.type === 'refund') {
      const refunded = Math.max(0, entry.amountDelta);
      refundsTotalCredits += refunded;
      buckets[bIdx].refundCredits += refunded;
    }
  }

  buckets.forEach((b, idx) => {
    b.netIdr = Math.max(0, b.grossPaidIdr - b.feeIdr);
    b.activeUsers = activePerBucket[idx].size;
  });

  const toolUsage = Array.from(toolUsageMap.values()).sort((a, b) => b.totalRuns - a.totalRuns);

  return {
    rangeKey,
    rangeStartMs: effectiveStart,
    rangeEndMs: nowMs,
    totalPaidIdr,
    totalFeesIdr,
    netRevenueIdr: Math.max(0, totalPaidIdr - totalFeesIdr),
    completedOrders,
    pendingOrders,
    failedOrders,
    avgOrderValueIdr: completedOrders > 0 ? Math.round(totalPaidIdr / completedOrders) : 0,
    creditsSold,
    creditsConsumedDaily,
    creditsConsumedPurchased,
    creditsConsumedTotal: creditsConsumedDaily + creditsConsumedPurchased,
    refundsTotalCredits,
    newUsersInRange,
    activeUsersInRange: activeSetGlobal.size,
    totalRegisteredUsers: users.length,
    buckets,
    toolUsage,
    totalToolRuns,
    feesTracked,
  };
}

// ============================================================================
// 3. AUDIT LOG VIEWER
// ============================================================================

export function getAuditCategory(action: AdminActionType): string {
  switch (action) {
    case 'CREDIT_GRANT':
    case 'CREDIT_DEDUCT':
    case 'DAILY_RESET':
    case 'XP_ADJUST':
    case 'PRICING_PUBLISH':
    case 'RESET_CYCLE_RUN':
      return 'Credits & Wallet';
    case 'PAYMENT_RECONCILE':
    case 'WEBHOOK_RETRY':
      return 'Payments';
    case 'STATUS_SUSPEND':
    case 'STATUS_RESTORE':
    case 'STATUS_BAN':
    case 'STATUS_UNBAN':
    case 'MOD_NOTE':
      return 'Users & Access';
    case 'ROLE_UPDATE':
    case 'ADMIN_BOOTSTRAP':
      return 'Security';
    case 'TOOL_CONFIG_UPDATE':
    case 'TOOL_RUN_REFUND':
      return 'Tools';
    case 'ANNOUNCEMENT_PUBLISH':
    case 'CMS_PROJECT_SAVE':
    case 'CMS_MINI_SAVE':
    case 'CMS_CHANGELOG_SAVE':
      return 'Content & Engagement';
    case 'TIER_CONFIG_UPDATE':
    case 'SYSTEM_SETTINGS_UPDATE':
      return 'System';
    default:
      return 'System';
  }
}

export async function fetchFullAuditLogs(maxDocs = 400): Promise<AdminAuditLog[]> {
  return fetchAdminAuditLogs(maxDocs);
}

// ============================================================================
// 4. RANK & TIER CONFIGURATION (/app_config/tiers_config)
// ============================================================================

const TIER_ACCENT_META: Record<number, { hex: string; label: string; style: TierConfigItem['badgeStyle'] }> = {
  1: { hex: '#7E8692', label: 'Slate / Gray', style: 'Minimal Outline' },
  2: { hex: '#2DD4BF', label: 'Teal', style: 'Minimal Outline' },
  3: { hex: '#4F8CFF', label: 'Blue', style: 'Tinted Pill' },
  4: { hex: '#36D7E8', label: 'Cyan', style: 'Tinted Pill' },
  5: { hex: '#45D483', label: 'Green', style: 'Tinted Pill' },
  6: { hex: '#8B65FF', label: 'Violet', style: 'Editorial Mono' },
  7: { hex: '#A855F7', label: 'Purple', style: 'Editorial Mono' },
  8: { hex: '#FF2F9D', label: 'Magenta', style: 'Editorial Mono' },
  9: { hex: '#F6D64A', label: 'Gold', style: 'Editorial Mono' },
};

export const DEFAULT_XP_RULES: XpEarningRule[] = [
  {
    id: 'xp_qris_purchase',
    label: 'QRIS Credit Bundle Settlement',
    description: 'XP awarded automatically when a permanent credit purchase is verified as paid.',
    xpAmount: 1,
    unit: 'XP per Rp1.000',
    enabled: true,
  },
  {
    id: 'xp_tool_standard',
    label: 'Browser / Standard Tool Run',
    description: 'XP earned on completed Image, Document, or Developer utility executions.',
    xpAmount: 5,
    unit: 'XP per run',
    enabled: true,
  },
  {
    id: 'xp_tool_media',
    label: 'Heavy Media / Server Tool Run',
    description: 'XP earned on completed video/audio processing jobs.',
    xpAmount: 10,
    unit: 'XP per run',
    enabled: true,
  },
];

export const DEFAULT_TIERS_CONFIG: TiersConfigDocument = {
  version: 1,
  tiers: PUBLIC_TIERS.map((t) => ({
    level: t.level,
    name: t.name,
    minXp: t.minXp,
    dailyCap: t.dailyCap,
    accentHex: TIER_ACCENT_META[t.level]?.hex ?? '#36D7E8',
    accentLabel: TIER_ACCENT_META[t.level]?.label ?? 'Cyan',
    badgeStyle: TIER_ACCENT_META[t.level]?.style ?? 'Minimal Outline',
  })),
  xpRules: DEFAULT_XP_RULES,
};

export function validateTierProgression(tiers: TierConfigItem[]): string[] {
  const errors: string[] = [];
  if (tiers.length !== 9) {
    errors.push('Public progression must contain exactly 9 tiers (Level 1 through Level 9).');
    return errors;
  }
  const sorted = [...tiers].sort((a, b) => a.level - b.level);
  for (let i = 0; i < sorted.length; i += 1) {
    const t = sorted[i];
    if (t.level !== i + 1) errors.push(`Expected Level ${i + 1}, received Level ${t.level}.`);
    if (!t.name.trim()) errors.push(`Level ${t.level} requires a tier name.`);
    if (i === 0 && t.minXp !== 0) {
      errors.push('Level 1 (Starter) must require 0 XP.');
    }
    if (t.dailyCap < 100 || t.dailyCap > 100_000) {
      errors.push(`Level ${t.level} daily credit cap must be between 100 and 100,000 cr.`);
    }
    if (i > 0) {
      const prev = sorted[i - 1];
      if (t.minXp <= prev.minXp) {
        errors.push(`Level ${t.level} XP (${t.minXp}) must be strictly higher than Level ${prev.level} (${prev.minXp}).`);
      }
      if (t.dailyCap < prev.dailyCap) {
        errors.push(`Level ${t.level} daily cap (${t.dailyCap}) cannot be lower than Level ${prev.level} (${prev.dailyCap}).`);
      }
    }
  }
  return errors;
}

export async function fetchTiersConfig(): Promise<TiersConfigDocument> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'tiers_config'));
    if (!snap.exists()) return DEFAULT_TIERS_CONFIG;
    const data = snap.data();
    const parsed = JSON.parse(String(data.payloadJson ?? '{}')) as Partial<TiersConfigDocument>;
    const tiers = Array.isArray(parsed.tiers) && parsed.tiers.length === 9 ? parsed.tiers : DEFAULT_TIERS_CONFIG.tiers;
    const xpRules = Array.isArray(parsed.xpRules) && parsed.xpRules.length > 0 ? parsed.xpRules : DEFAULT_XP_RULES;
    return {
      version: Number(data.version ?? 1),
      tiers,
      xpRules,
      updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
      updatedByUid: data.updatedByUid ? String(data.updatedByUid) : undefined,
      updatedAtMs: toMillis(data.updatedAt),
    };
  } catch {
    return DEFAULT_TIERS_CONFIG;
  }
}

export async function saveTiersConfig(params: {
  adminProfile: AuthUser;
  nextVersion: number;
  tiers: TierConfigItem[];
  xpRules: XpEarningRule[];
  reason: string;
}): Promise<TiersConfigDocument> {
  const errors = validateTierProgression(params.tiers);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }
  const cleanTiers = [...params.tiers]
    .sort((a, b) => a.level - b.level)
    .map((t) => ({
      level: t.level,
      name: sanitizePlainText(t.name, 40) || `Tier ${t.level}`,
      minXp: Math.max(0, Math.round(Number(t.minXp) || 0)),
      dailyCap: Math.max(100, Math.min(100_000, Math.round(Number(t.dailyCap) || 1000))),
      accentHex: /^#[0-9a-fA-F]{6}$/.test(t.accentHex) ? t.accentHex : '#36D7E8',
      accentLabel: sanitizePlainText(t.accentLabel, 32) || 'Accent',
      badgeStyle: t.badgeStyle,
    }));

  const cleanXpRules = params.xpRules.map((r) => ({
    id: toFirestoreId(r.id, 'rule'),
    label: sanitizePlainText(r.label, 80),
    description: sanitizePlainText(r.description, 200),
    xpAmount: Math.max(0, Math.min(10_000, Math.round(Number(r.xpAmount) || 0))),
    unit: sanitizePlainText(r.unit, 40),
    enabled: Boolean(r.enabled),
  }));

  const payloadJson = JSON.stringify({ tiers: cleanTiers, xpRules: cleanXpRules });
  await setDoc(doc(db, 'app_config', 'tiers_config'), {
    id: 'tiers_config',
    version: params.nextVersion,
    payloadJson,
    updatedBy: sanitizePlainText(params.adminProfile.displayName || params.adminProfile.email || 'Admin', 120),
    updatedByUid: params.adminProfile.uid,
    updatedAt: serverTimestamp(),
  });

  await recordStage4Audit({
    actor: params.adminProfile,
    action: 'TIER_CONFIG_UPDATE',
    targetUid: 'tiers_config',
    targetLabel: `Rank & Tier Config v${params.nextVersion}`,
    summary: `Published rank & tier configuration v${params.nextVersion} (Levels 1–9 caps updated).`,
    reason: params.reason,
    referenceId: `tiers_config_v${params.nextVersion}`,
  });

  return {
    version: params.nextVersion,
    tiers: cleanTiers,
    xpRules: cleanXpRules,
    updatedBy: params.adminProfile.displayName || params.adminProfile.email,
    updatedByUid: params.adminProfile.uid,
    updatedAtMs: Date.now(),
  };
}

// ============================================================================
// 5. SYSTEM SETTINGS (/app_config/system_settings & safe env status check)
// ============================================================================

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsData = {
  studioName: 'NYRVEN',
  studioTagline: 'Production For Everything.',
  supportEmail: 'nyrven.project@gmail.com',
  timezone: 'Asia/Jakarta',
  displayTimezone: 'WIB (UTC+7)',
  guestStarterCredits: GUEST_STARTER_CREDITS,
  displayNameCooldownDays: DISPLAY_NAME_COOLDOWN_DAYS,
  otpCooldownMinutes: 20,
  otpExpiryMinutes: 5,
  maxOtpAttempts: 5,
  dailyResetHourWib: 7,
  dailyResetMinuteWib: 0,
  registrationEnabled: true,
  requireVerifiedEmailForTools: false,
  maintenanceMode: false,
  maintenanceMessage: 'Scheduled studio maintenance is in progress. Please check back shortly.',
  refundWindowHours: 72,
  auditRetentionDays: 365,
  sandboxOrdersExcluded: true,
  enforceStrictAscendingTiers: true,
};

export async function fetchSystemSettings(): Promise<SystemSettingsDocument> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'system_settings'));
    if (!snap.exists()) {
      return {
        version: 1,
        settings: DEFAULT_SYSTEM_SETTINGS,
      };
    }
    const data = snap.data();
    const parsed = JSON.parse(String(data.payloadJson ?? '{}')) as { settings?: Partial<SystemSettingsData> };
    return {
      version: Number(data.version ?? 1),
      settings: {
        ...DEFAULT_SYSTEM_SETTINGS,
        ...(parsed.settings ?? {}),
      },
      updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
      updatedByUid: data.updatedByUid ? String(data.updatedByUid) : undefined,
      updatedAtMs: toMillis(data.updatedAt),
    };
  } catch {
    return {
      version: 1,
      settings: DEFAULT_SYSTEM_SETTINGS,
    };
  }
}

export async function saveSystemSettings(params: {
  adminProfile: AuthUser;
  nextVersion: number;
  settings: SystemSettingsData;
  reason: string;
}): Promise<SystemSettingsDocument> {
  const s = params.settings;
  const cleanSettings: SystemSettingsData = {
    studioName: sanitizePlainText(s.studioName, 60) || 'NYRVEN',
    studioTagline: sanitizePlainText(s.studioTagline, 120) || 'Production For Everything.',
    supportEmail: sanitizePlainText(s.supportEmail, 120) || 'nyrven.project@gmail.com',
    timezone: 'Asia/Jakarta',
    displayTimezone: 'WIB (UTC+7)',
    guestStarterCredits: Math.max(0, Math.min(10_000, Math.round(Number(s.guestStarterCredits) || 0))),
    displayNameCooldownDays: Math.max(1, Math.min(90, Math.round(Number(s.displayNameCooldownDays) || 14))),
    otpCooldownMinutes: Math.max(1, Math.min(120, Math.round(Number(s.otpCooldownMinutes) || 20))),
    otpExpiryMinutes: Math.max(1, Math.min(30, Math.round(Number(s.otpExpiryMinutes) || 5))),
    maxOtpAttempts: Math.max(3, Math.min(10, Math.round(Number(s.maxOtpAttempts) || 5))),
    dailyResetHourWib: Math.max(0, Math.min(23, Math.round(Number(s.dailyResetHourWib) || 7))),
    dailyResetMinuteWib: Math.max(0, Math.min(59, Math.round(Number(s.dailyResetMinuteWib) || 0))),
    registrationEnabled: Boolean(s.registrationEnabled),
    requireVerifiedEmailForTools: Boolean(s.requireVerifiedEmailForTools),
    maintenanceMode: Boolean(s.maintenanceMode),
    maintenanceMessage: sanitizePlainText(s.maintenanceMessage, 300),
    refundWindowHours: Math.max(1, Math.min(720, Math.round(Number(s.refundWindowHours) || 72))),
    auditRetentionDays: Math.max(30, Math.min(3650, Math.round(Number(s.auditRetentionDays) || 365))),
    sandboxOrdersExcluded: Boolean(s.sandboxOrdersExcluded),
    enforceStrictAscendingTiers: Boolean(s.enforceStrictAscendingTiers),
  };

  const payloadJson = JSON.stringify({ settings: cleanSettings });
  await setDoc(doc(db, 'app_config', 'system_settings'), {
    id: 'system_settings',
    version: params.nextVersion,
    payloadJson,
    updatedBy: sanitizePlainText(params.adminProfile.displayName || params.adminProfile.email || 'Admin', 120),
    updatedByUid: params.adminProfile.uid,
    updatedAt: serverTimestamp(),
  });

  await recordStage4Audit({
    actor: params.adminProfile,
    action: 'SYSTEM_SETTINGS_UPDATE',
    targetUid: 'system_settings',
    targetLabel: `System Settings v${params.nextVersion}`,
    summary: `Published global system settings v${params.nextVersion}${cleanSettings.maintenanceMode ? ' (Maintenance Mode ON)' : ''}.`,
    reason: params.reason,
    referenceId: `system_settings_v${params.nextVersion}`,
  });

  return {
    version: params.nextVersion,
    settings: cleanSettings,
    updatedBy: params.adminProfile.displayName || params.adminProfile.email,
    updatedByUid: params.adminProfile.uid,
    updatedAtMs: Date.now(),
  };
}

export async function fetchSystemIntegrationStatus(): Promise<SystemIntegrationStatus | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/system-status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok?: boolean; status?: SystemIntegrationStatus };
    return body.ok && body.status ? body.status : null;
  } catch {
    return null;
  }
}
