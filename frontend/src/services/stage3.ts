import {
  Timestamp,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { DEPRECATED_TOOL_SLUGS, TOOLS } from '@/data/tools';
import { PROJECTS } from '@/data/projects';
import { MINI_PROJECTS } from '@/data/miniProjects';
import { CHANGELOG_ENTRIES } from '@/data/changelog';
import { fetchAdminUsers, fetchDailyResetCycles } from '@/services/admin';
import { isServerToolId } from '@/services/tools';
import type {
  ChangelogCategory,
  ChangelogEntry,
  MiniProjectItem,
  ProjectItem,
  ToolCategory,
  WorkStatus,
} from '@/data/types';
import type {
  AdminActionType,
  AnnouncementAudience,
  AnnouncementSeverity,
  AuthUser,
  CmsPublishState,
  DailyResetCycleRecord,
  DocsCmsConfigDocument,
  PurchaseRecord,
  StudioAnnouncementRecord,
  ToolActivityRecord,
  ToolCatalogConfigDocument,
  ToolCatalogEntry,
  ToolProcessingMode,
  UserAnnouncement,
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

export function sanitizePlainText(input: string, maxLen = 2000): string {
  return String(input ?? '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSafeExternalUrl(raw: unknown, maxLen = 300): string | undefined {
  const trimmed = String(raw ?? '').trim().slice(0, maxLen);
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function sanitizeSafeCtaHref(raw: unknown, maxLen = 200): string | undefined {
  const trimmed = String(raw ?? '').trim().slice(0, maxLen);
  if (!trimmed) return undefined;
  if (trimmed === '/' || /^\/[^/]/.test(trimmed)) return trimmed;
  return sanitizeSafeExternalUrl(trimmed, maxLen);
}

export function toFirestoreId(input: string, fallbackPrefix = 'item'): string {
  const cleaned = String(input ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_\-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
  if (cleaned.length >= 1) return cleaned;
  return `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

async function recordStage3Audit(params: {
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
// 1. TOOLS CATALOG & OPERATION MONITORING
// ============================================================================

const CATEGORY_WORKSPACE_MAP: Record<ToolCategory, string> = {
  image: 'Canvas Workspace',
  document: 'Document Studio',
  media: 'FFmpeg / Media Runner',
  developer: 'Code & Formatter Pad',
};

const CATEGORY_DEFAULT_COST: Record<ToolCategory, number> = {
  image: 10,
  document: 15,
  media: 25,
  developer: 5,
};

/**
 * Tools whose real credit price is not the category placeholder:
 * - Background Eraser / Background Remover Local Color Key run browser-local
 *   and never charge credits.
 * - Image Enhancer runs as a cloud AI operation whose authoritative price comes
 *   from the Worker capability (`creditCost`), never from this catalog. An
 *   unset catalog cost must read as "Pricing Not Configured", not free.
 */
const NON_CATALOG_PRICED_TOOL_IDS = new Set([
  'background-eraser',
  'background-remover',
  'image-enhancer',
]);

function defaultProcessingModeForTool(processingNote: string, cat: ToolCategory): ToolProcessingMode {
  const lower = processingNote.toLowerCase();
  if (lower.includes('server') || lower.includes('worker') || lower.includes('ffmpeg')) {
    return 'Server';
  }
  if (cat === 'media') return 'Server';
  return 'Browser';
}

export const DEFAULT_TOOL_CATALOG: ToolCatalogEntry[] = TOOLS.map((tool) => {
  const isPhase1ServerTool = isServerToolId(tool.slug);
  return {
    slug: tool.slug,
    name: tool.name,
    category: tool.category,
    icon: tool.icon,
    description: tool.description,
    processingNote: tool.processingNote,
    availability: isPhase1ServerTool ? 'AVAILABLE' : 'COMING_SOON',
    processingMode: isPhase1ServerTool
      ? 'Server'
      : defaultProcessingModeForTool(tool.processingNote, tool.category),
    workspaceType: CATEGORY_WORKSPACE_MAP[tool.category],
    creditCost: isPhase1ServerTool
      ? 10
      : NON_CATALOG_PRICED_TOOL_IDS.has(tool.slug)
        ? 0
        : CATEGORY_DEFAULT_COST[tool.category],
    xpReward: isPhase1ServerTool ? 5 : tool.category === 'media' ? 10 : 5,
  };
});

export async function fetchToolCatalogConfig(): Promise<ToolCatalogConfigDocument> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'tools_catalog'));
    if (!snap.exists()) {
      return {
        version: 1,
        tools: DEFAULT_TOOL_CATALOG,
      };
    }
    const data = snap.data();
    const parsed = JSON.parse(String(data.payloadJson ?? '{}')) as {
      tools?: ToolCatalogEntry[];
    };
    const saved = Array.isArray(parsed.tools) ? parsed.tools : [];
    if (saved.length === 0) {
      return {
        version: Number(data.version ?? 1),
        tools: DEFAULT_TOOL_CATALOG,
        updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
        updatedByUid: data.updatedByUid ? String(data.updatedByUid) : undefined,
        updatedAtMs: toMillis(data.updatedAt),
      };
    }

    const overrideMap = new Map<string, ToolCatalogEntry>();
    for (const item of saved) {
      if (item && typeof item.slug === 'string' && !DEPRECATED_TOOL_SLUGS.has(item.slug)) {
        overrideMap.set(item.slug, item);
      }
    }

    const merged: ToolCatalogEntry[] = DEFAULT_TOOL_CATALOG.map((base) => {
      const override = overrideMap.get(base.slug);
      if (!override) return base;
      overrideMap.delete(base.slug);
      return {
        ...base,
        ...override,
        slug: base.slug,
      };
    });

    // Preserve any custom admin-created tools not in the default catalog
    overrideMap.forEach((customTool) => {
      merged.push(customTool);
    });

    return {
      version: Number(data.version ?? 1),
      tools: merged,
      updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
      updatedByUid: data.updatedByUid ? String(data.updatedByUid) : undefined,
      updatedAtMs: toMillis(data.updatedAt),
    };
  } catch {
    return {
      version: 1,
      tools: DEFAULT_TOOL_CATALOG,
    };
  }
}

export async function saveToolCatalogConfig(params: {
  adminProfile: AuthUser;
  nextVersion: number;
  tools: ToolCatalogEntry[];
  reason: string;
}): Promise<ToolCatalogConfigDocument> {
  const sanitizedTools = params.tools.map((tool) => ({
    slug: toFirestoreId(tool.slug, 'tool'),
    name: sanitizePlainText(tool.name, 100),
    category: tool.category,
    icon: sanitizePlainText(tool.icon || 'handyman', 60) || 'handyman',
    description: sanitizePlainText(tool.description, 260),
    processingNote: sanitizePlainText(tool.processingNote, 260),
    availability: tool.availability,
    processingMode: tool.processingMode,
    workspaceType: sanitizePlainText(tool.workspaceType || CATEGORY_WORKSPACE_MAP[tool.category], 80),
    creditCost: Math.max(0, Math.min(5000, Math.round(Number(tool.creditCost) || 0))),
    xpReward: Math.max(0, Math.min(500, Math.round(Number(tool.xpReward) || 0))),
  }));

  const payloadJson = JSON.stringify({ tools: sanitizedTools });
  await setDoc(doc(db, 'app_config', 'tools_catalog'), {
    id: 'tools_catalog',
    version: params.nextVersion,
    payloadJson,
    updatedBy: sanitizePlainText(params.adminProfile.displayName || params.adminProfile.email || 'Admin', 120),
    updatedByUid: params.adminProfile.uid,
    updatedAt: serverTimestamp(),
  });

  await recordStage3Audit({
    actor: params.adminProfile,
    action: 'TOOL_CONFIG_UPDATE',
    targetUid: 'tools_catalog',
    targetLabel: `Tools Catalog v${params.nextVersion}`,
    summary: `Published tools catalog (${sanitizedTools.length} tools configured).`,
    reason: params.reason,
    referenceId: `tools_catalog_v${params.nextVersion}`,
  });

  return {
    version: params.nextVersion,
    tools: sanitizedTools,
    updatedBy: params.adminProfile.displayName || params.adminProfile.email,
    updatedByUid: params.adminProfile.uid,
    updatedAtMs: Date.now(),
  };
}

export interface JoinedToolOperation extends ToolActivityRecord {
  userDisplayName?: string;
  userEmail?: string;
  userTier?: number;
}

export async function fetchToolOperationsJoined(limitCount = 200): Promise<JoinedToolOperation[]> {
  const [opsSnap, users] = await Promise.all([
    getDocs(query(collectionGroup(db, 'tool_activity'), limit(limitCount))),
    fetchAdminUsers(500),
  ]);
  const userMap = new Map<string, AuthUser>();
  users.forEach((u) => userMap.set(u.uid, u));

  const rows: JoinedToolOperation[] = [];
  opsSnap.forEach((docSnap) => {
    const d = docSnap.data();
    const uid = String(d.uid ?? '');
    const user = userMap.get(uid);
    rows.push({
      id: String(d.id ?? docSnap.id),
      uid,
      toolId: String(d.toolId ?? ''),
      toolName: String(d.toolName ?? 'Tool'),
      category: String(d.category ?? 'developer'),
      status: (d.status as ToolActivityRecord['status']) ?? 'completed',
      creditsUsed: Number(d.creditsUsed ?? 0),
      walletSource: (d.walletSource as ToolActivityRecord['walletSource']) ?? 'daily',
      xpEarned: Number(d.xpEarned ?? 0),
      summary: d.summary ? String(d.summary) : undefined,
      createdAtMs: toMillis(d.createdAt) ?? Date.now(),
      userDisplayName: user?.displayName,
      userEmail: user?.email,
      userTier: user?.tier,
    });
  });

  return rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function adminRefundToolOperation(params: {
  adminProfile: AuthUser;
  operation: JoinedToolOperation;
  reason: string;
}): Promise<void> {
  const { adminProfile, operation, reason } = params;
  if (operation.status === 'refunded') {
    throw new Error('This tool operation has already been refunded.');
  }
  if (operation.creditsUsed <= 0) {
    throw new Error('No credits were deducted for this operation.');
  }

  const userRef = doc(db, 'users', operation.uid);
  const opRef = doc(db, 'users', operation.uid, 'tool_activity', operation.id);
  const ledgerId = `refund_${operation.id}`.slice(0, 120);
  const ledgerRef = doc(db, 'users', operation.uid, 'credit_ledger', ledgerId);
  const annId = `ann_ref_${operation.id}`.slice(0, 120);
  const annRef = doc(db, 'users', operation.uid, 'announcements', annId);

  await runTransaction(db, async (tx) => {
    const [userSnap, opSnap] = await Promise.all([tx.get(userRef), tx.get(opRef)]);
    if (!userSnap.exists()) {
      throw new Error('Target account no longer exists.');
    }
    if (!opSnap.exists()) {
      throw new Error('Tool operation record not found.');
    }
    const opData = opSnap.data();
    if (opData.status === 'refunded') {
      throw new Error('Operation was already refunded.');
    }

    const u = userSnap.data();
    const dailyCap = Number(u.dailyCap ?? 1000);
    const currentDaily = Number(u.dailyCredits ?? 0);
    const currentPurchased = Number(u.purchasedCredits ?? 0);
    const amount = Number(opData.creditsUsed ?? operation.creditsUsed);
    const source = String(opData.walletSource ?? operation.walletSource);

    let dailyDelta = 0;
    let purchasedDelta = 0;
    let walletSource: 'daily' | 'purchased' | 'mixed' = 'purchased';

    if (source === 'daily') {
      const targetDaily = Math.min(dailyCap, currentDaily + amount);
      dailyDelta = targetDaily - currentDaily;
      const overflow = amount - dailyDelta;
      if (overflow > 0) {
        purchasedDelta = overflow;
        walletSource = 'mixed';
      } else {
        walletSource = 'daily';
      }
    } else {
      purchasedDelta = amount;
      walletSource = 'purchased';
    }

    const nextDaily = currentDaily + dailyDelta;
    const nextPurchased = currentPurchased + purchasedDelta;

    tx.update(userRef, {
      dailyCredits: nextDaily,
      purchasedCredits: nextPurchased,
      updatedAt: serverTimestamp(),
    });

    tx.update(opRef, {
      status: 'refunded',
      summary: sanitizePlainText(
        `${opData.summary ? `${String(opData.summary)} · ` : ''}Refunded by Admin (${reason})`,
        240
      ),
    });

    tx.set(ledgerRef, {
      id: ledgerId,
      uid: operation.uid,
      type: 'refund',
      walletSource,
      title: `Refund: ${sanitizePlainText(operation.toolName, 90)}`,
      subtitle: 'Admin Safe Refund after tool run failure',
      toolId: operation.toolId,
      amountDelta: amount,
      dailyDelta,
      purchasedDelta,
      balanceAfterDaily: nextDaily,
      balanceAfterPurchased: nextPurchased,
      referenceId: operation.id,
      note: sanitizePlainText(reason, 300),
      createdAt: serverTimestamp(),
    });

    tx.set(annRef, {
      id: annId,
      uid: operation.uid,
      priority: 'account',
      title: `Credits Refunded: +${amount.toLocaleString('en-US')} credits`,
      message: sanitizePlainText(
        `Your ${operation.toolName} operation (${operation.id}) was refunded ${amount} credits (${reason}).`,
        600
      ),
      badgeLabel: 'CREDIT REFUND',
      ctaLabel: 'Open My Wallet',
      ctaHref: '/wallet',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  await recordStage3Audit({
    actor: adminProfile,
    action: 'TOOL_RUN_REFUND',
    targetUid: operation.uid,
    targetLabel: operation.userDisplayName || operation.userEmail || operation.uid,
    summary: `Refunded +${operation.creditsUsed} credits for failed run ${operation.toolName}.`,
    reason,
    referenceId: operation.id,
  });
}

// ============================================================================
// 2. ANNOUNCEMENTS MANAGEMENT & SYSTEM EVENTS
// ============================================================================

export async function fetchStudioAnnouncements(): Promise<StudioAnnouncementRecord[]> {
  const snap = await getDocs(collection(db, 'studio_announcements'));
  const list: StudioAnnouncementRecord[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    list.push({
      id: String(d.id ?? docSnap.id),
      title: String(d.title ?? ''),
      message: String(d.message ?? ''),
      severity: (d.severity as AnnouncementSeverity) ?? 'info',
      priority: (d.priority as 'gold' | 'info' | 'account') ?? 'info',
      audience: (d.audience as AnnouncementAudience) ?? 'all_registered',
      tierMin: d.tierMin !== undefined ? Number(d.tierMin) : undefined,
      tierMax: d.tierMax !== undefined ? Number(d.tierMax) : undefined,
      targetUid: d.targetUid ? String(d.targetUid) : undefined,
      badgeLabel: d.badgeLabel ? String(d.badgeLabel) : undefined,
      ctaLabel: d.ctaLabel ? String(d.ctaLabel) : undefined,
      ctaHref: d.ctaHref ? String(d.ctaHref) : undefined,
      publishState: (d.publishState as CmsPublishState) ?? 'Draft',
      deliveryCount: Number(d.deliveryCount ?? 0),
      authorUid: String(d.authorUid ?? ''),
      authorName: String(d.authorName ?? 'Studio Admin'),
      createdAtMs: toMillis(d.createdAt) ?? Date.now(),
      updatedAtMs: toMillis(d.updatedAt) ?? Date.now(),
      publishedAtMs: toMillis(d.publishedAt),
    });
  });
  return list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export async function fetchPublicStudioAnnouncements(
  isSignedIn: boolean
): Promise<StudioAnnouncementRecord[]> {
  try {
    const q = isSignedIn
      ? query(
          collection(db, 'studio_announcements'),
          where('publishState', '==', 'Published'),
          where('audience', 'in', ['public_and_registered', 'all_registered'])
        )
      : query(
          collection(db, 'studio_announcements'),
          where('publishState', '==', 'Published'),
          where('audience', '==', 'public_and_registered')
        );

    const snap = await getDocs(q);
    const rows: StudioAnnouncementRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      rows.push({
        id: String(d.id ?? docSnap.id),
        title: String(d.title ?? ''),
        message: String(d.message ?? ''),
        severity: (d.severity as AnnouncementSeverity) ?? 'info',
        priority: (d.priority as 'gold' | 'info' | 'account') ?? 'info',
        audience: (d.audience as AnnouncementAudience) ?? 'public_and_registered',
        badgeLabel: d.badgeLabel ? String(d.badgeLabel) : undefined,
        ctaLabel: d.ctaLabel ? String(d.ctaLabel) : undefined,
        ctaHref: d.ctaHref ? String(d.ctaHref) : undefined,
        publishState: 'Published',
        deliveryCount: Number(d.deliveryCount ?? 0),
        authorUid: String(d.authorUid ?? ''),
        authorName: String(d.authorName ?? 'NYRVEN Studio'),
        createdAtMs: toMillis(d.createdAt) ?? Date.now(),
        updatedAtMs: toMillis(d.updatedAt) ?? Date.now(),
        publishedAtMs: toMillis(d.publishedAt),
      });
    });
    return rows.sort((a, b) => (b.publishedAtMs ?? b.updatedAtMs) - (a.publishedAtMs ?? a.updatedAtMs));
  } catch {
    return [];
  }
}

export async function saveAndBroadcastAnnouncement(params: {
  adminProfile: AuthUser;
  id?: string;
  title: string;
  message: string;
  severity: AnnouncementSeverity;
  priority: 'gold' | 'info' | 'account';
  audience: AnnouncementAudience;
  tierMin?: number;
  tierMax?: number;
  targetUid?: string;
  badgeLabel?: string;
  ctaLabel?: string;
  ctaHref?: string;
  publishState: CmsPublishState;
  deliverToInboxes: boolean;
  existingCreatedAtMs?: number;
}): Promise<{ record: StudioAnnouncementRecord; deliveredCount: number }> {
  const cleanTitle = sanitizePlainText(params.title, 140);
  const cleanMessage = sanitizePlainText(params.message, 1200);
  if (!cleanTitle || !cleanMessage) {
    throw new Error('Title and message body are required.');
  }

  const annId = params.id
    ? toFirestoreId(params.id, 'ann')
    : `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const docRef = doc(db, 'studio_announcements', annId);
  const existingSnap = await getDoc(docRef);

  let deliveredCount = 0;
  if (params.publishState === 'Published' && params.deliverToInboxes) {
    const allUsers = await fetchAdminUsers(500);
    const activeUsers = allUsers.filter((u) => u.status === 'active');
    let targets: AuthUser[] = [];

    if (params.audience === 'specific_user') {
      const key = (params.targetUid ?? '').trim().toLowerCase();
      targets = activeUsers.filter(
        (u) => u.uid.toLowerCase() === key || u.email.toLowerCase() === key
      );
      if (targets.length === 0) {
        throw new Error('Target registered account not found or is not active.');
      }
    } else if (params.audience === 'tier_range') {
      const minT = Math.max(1, params.tierMin ?? 1);
      const maxT = Math.min(10, params.tierMax ?? 9);
      targets = activeUsers.filter((u) => u.tier >= minT && u.tier <= maxT);
    } else {
      targets = activeUsers;
    }

    const CHUNK = 380;
    for (let i = 0; i < targets.length; i += CHUNK) {
      const batch = writeBatch(db);
      const slice = targets.slice(i, i + CHUNK);
      slice.forEach((user) => {
        const inboxRef = doc(db, 'users', user.uid, 'announcements', annId);
        batch.set(inboxRef, {
          id: annId,
          uid: user.uid,
          priority: params.priority,
          title: cleanTitle,
          message: cleanMessage.slice(0, 600),
          ...(params.badgeLabel ? { badgeLabel: sanitizePlainText(params.badgeLabel, 40) } : {}),
          ...(params.ctaLabel ? { ctaLabel: sanitizePlainText(params.ctaLabel, 40) } : {}),
          ...(sanitizeSafeCtaHref(params.ctaHref) ? { ctaHref: sanitizeSafeCtaHref(params.ctaHref) } : {}),
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      deliveredCount += slice.length;
    }
  }

  const prevDeliveryCount = existingSnap.exists() ? Number(existingSnap.data().deliveryCount ?? 0) : 0;
  const finalDeliveryCount = Math.max(prevDeliveryCount, deliveredCount);

  const payload: Record<string, unknown> = {
    id: annId,
    title: cleanTitle,
    message: cleanMessage,
    severity: params.severity,
    priority: params.priority,
    audience: params.audience,
    ...(params.audience === 'tier_range'
      ? { tierMin: Math.max(1, params.tierMin ?? 1), tierMax: Math.min(10, params.tierMax ?? 9) }
      : {}),
    ...(params.audience === 'specific_user' && params.targetUid
      ? { targetUid: sanitizePlainText(params.targetUid, 128) }
      : {}),
    ...(params.badgeLabel ? { badgeLabel: sanitizePlainText(params.badgeLabel, 40) } : {}),
    ...(params.ctaLabel ? { ctaLabel: sanitizePlainText(params.ctaLabel, 40) } : {}),
    ...(sanitizeSafeCtaHref(params.ctaHref) ? { ctaHref: sanitizeSafeCtaHref(params.ctaHref) } : {}),
    publishState: params.publishState,
    deliveryCount: finalDeliveryCount,
    authorUid: existingSnap.exists() ? String(existingSnap.data().authorUid) : params.adminProfile.uid,
    authorName: existingSnap.exists()
      ? String(existingSnap.data().authorName)
      : sanitizePlainText(params.adminProfile.displayName || 'Studio Admin', 80),
    createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(params.publishState === 'Published'
      ? {
          publishedAt: existingSnap.exists() && existingSnap.data().publishedAt
            ? existingSnap.data().publishedAt
            : serverTimestamp(),
        }
      : {}),
  };

  await setDoc(docRef, payload);

  await recordStage3Audit({
    actor: params.adminProfile,
    action: 'ANNOUNCEMENT_PUBLISH',
    targetUid: annId,
    targetLabel: cleanTitle,
    summary: `Saved studio announcement "${cleanTitle}" (${params.publishState}, ${params.audience}${deliveredCount > 0 ? `, delivered to ${deliveredCount} inbox(es)` : ''}).`,
    referenceId: annId,
  });

  return {
    record: {
      id: annId,
      title: cleanTitle,
      message: cleanMessage,
      severity: params.severity,
      priority: params.priority,
      audience: params.audience,
      tierMin: params.tierMin,
      tierMax: params.tierMax,
      targetUid: params.targetUid,
      badgeLabel: params.badgeLabel,
      ctaLabel: params.ctaLabel,
      ctaHref: params.ctaHref,
      publishState: params.publishState,
      deliveryCount: finalDeliveryCount,
      authorUid: params.adminProfile.uid,
      authorName: params.adminProfile.displayName || 'Studio Admin',
      createdAtMs: existingSnap.exists() ? toMillis(existingSnap.data().createdAt) ?? Date.now() : Date.now(),
      updatedAtMs: Date.now(),
      publishedAtMs: params.publishState === 'Published' ? Date.now() : undefined,
    },
    deliveredCount,
  };
}

export async function fetchSystemEventsMonitor(): Promise<{
  resetCycles: DailyResetCycleRecord[];
  purchases: PurchaseRecord[];
  inboxAlerts: UserAnnouncement[];
}> {
  const [resetCycles, purchasesSnap, annSnap] = await Promise.all([
    fetchDailyResetCycles(25).catch(() => []),
    getDocs(query(collectionGroup(db, 'purchases'), limit(30))).catch(() => null),
    getDocs(query(collectionGroup(db, 'announcements'), limit(40))).catch(() => null),
  ]);

  const purchases: PurchaseRecord[] = [];
  if (purchasesSnap) {
    purchasesSnap.forEach((docSnap) => {
      const d = docSnap.data();
      purchases.push({
        id: String(d.id ?? docSnap.id),
        uid: String(d.uid ?? ''),
        packageName: String(d.packageName ?? 'Credit Pack'),
        creditsAdded: Number(d.creditsAdded ?? 0),
        amountIdr: Number(d.amountIdr ?? 0),
        paymentMethod: (d.paymentMethod as PurchaseRecord['paymentMethod']) ?? 'qris',
        status: (d.status as PurchaseRecord['status']) ?? 'paid',
        referenceCode: d.referenceCode ? String(d.referenceCode) : undefined,
        transactionId: d.transactionId ? String(d.transactionId) : undefined,
        invoiceId: d.invoiceId ? String(d.invoiceId) : undefined,
        createdAtMs: toMillis(d.createdAt) ?? Date.now(),
        paidAtMs: toMillis(d.paidAt),
      });
    });
  }

  const inboxAlerts: UserAnnouncement[] = [];
  if (annSnap) {
    annSnap.forEach((dSnap) => {
      const d = dSnap.data();
      inboxAlerts.push({
        id: String(d.id ?? dSnap.id),
        uid: String(d.uid ?? ''),
        priority: (d.priority as 'gold' | 'info' | 'account') ?? 'info',
        title: String(d.title ?? ''),
        message: String(d.message ?? ''),
        badgeLabel: d.badgeLabel ? String(d.badgeLabel) : undefined,
        ctaLabel: d.ctaLabel ? String(d.ctaLabel) : undefined,
        ctaHref: d.ctaHref ? String(d.ctaHref) : undefined,
        read: Boolean(d.read),
        createdAtMs: toMillis(d.createdAt) ?? Date.now(),
      });
    });
  }

  return {
    resetCycles,
    purchases: purchases.sort((a, b) => b.createdAtMs - a.createdAtMs),
    inboxAlerts: inboxAlerts.sort((a, b) => b.createdAtMs - a.createdAtMs),
  };
}

// ============================================================================
// 3. PROJECTS CMS (/cms_projects)
// ============================================================================

export interface CmsProjectRecord extends ProjectItem {
  publishState: CmsPublishState;
  sortOrder: number;
  updatedBy: string;
  updatedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
  publishedAtMs?: number;
}

function hydrateCmsProject(docId: string, d: Record<string, unknown>): CmsProjectRecord {
  let extra: Partial<ProjectItem> = {};
  try {
    extra = JSON.parse(String(d.payloadJson ?? '{}')) as Partial<ProjectItem>;
  } catch {
    extra = {};
  }
  return {
    slug: String(d.slug ?? docId),
    name: String(d.name ?? 'Untitled Project'),
    version: String(d.version ?? 'v1.0.0'),
    status: (d.status as WorkStatus) ?? 'ACTIVE',
    publishState: (d.publishState as CmsPublishState) ?? 'Draft',
    category: String(d.category ?? 'Web Platform'),
    summary: String(d.summary ?? ''),
    overview: String(extra.overview ?? d.summary ?? ''),
    problems: Array.isArray(extra.problems) ? extra.problems.map(String) : [],
    features: Array.isArray(extra.features) ? extra.features.map(String) : [],
    stack: Array.isArray(extra.stack) ? extra.stack.map(String) : [],
    usageSteps: Array.isArray(extra.usageSteps) ? extra.usageSteps : [],
    externalUrl: sanitizeSafeExternalUrl(d.externalUrl) ?? null,
    icon: String(d.icon ?? 'deployed_code'),
    accent: (d.accent as ProjectItem['accent']) ?? 'cyan',
    updatedAt: String(d.updatedAtLabel ?? 'Dec 2026'),
    platforms: Array.isArray(extra.platforms) ? extra.platforms.map(String) : ['Web'],
    sortOrder: Number(d.sortOrder ?? 100),
    updatedBy: String(d.updatedBy ?? 'Studio Admin'),
    updatedByUid: String(d.updatedByUid ?? ''),
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
    updatedAtMs: toMillis(d.updatedAt) ?? Date.now(),
    publishedAtMs: toMillis(d.publishedAt),
  };
}

export async function fetchCmsProjects(includeAllForStaff: boolean): Promise<CmsProjectRecord[]> {
  const q = includeAllForStaff
    ? collection(db, 'cms_projects')
    : query(collection(db, 'cms_projects'), where('publishState', '==', 'Published'));
  const snap = await getDocs(q);
  const rows: CmsProjectRecord[] = [];
  snap.forEach((docSnap) => {
    rows.push(hydrateCmsProject(docSnap.id, docSnap.data()));
  });
  return rows.sort((a, b) => a.sortOrder - b.sortOrder || b.updatedAtMs - a.updatedAtMs);
}

export async function fetchPublicProjects(): Promise<ProjectItem[]> {
  try {
    const published = await fetchCmsProjects(false);
    if (published.length === 0) return PROJECTS;
    const map = new Map<string, ProjectItem>();
    PROJECTS.forEach((p) => map.set(p.slug, p));
    published.forEach((p) => map.set(p.slug, p));
    return Array.from(map.values());
  } catch {
    return PROJECTS;
  }
}

export async function saveCmsProject(params: {
  adminProfile: AuthUser;
  project: ProjectItem;
  publishState: CmsPublishState;
  sortOrder?: number;
  reason?: string;
}): Promise<CmsProjectRecord> {
  const slug = toFirestoreId(params.project.slug || params.project.name, 'project');
  const docRef = doc(db, 'cms_projects', slug);
  const existingSnap = await getDoc(docRef);

  const cleanPayload = {
    overview: sanitizePlainText(params.project.overview, 4000),
    problems: (params.project.problems ?? []).map((x) => sanitizePlainText(x, 300)).filter(Boolean),
    features: (params.project.features ?? []).map((x) => sanitizePlainText(x, 300)).filter(Boolean),
    stack: (params.project.stack ?? []).map((x) => sanitizePlainText(x, 60)).filter(Boolean),
    usageSteps: (params.project.usageSteps ?? []).map((s) => ({
      title: sanitizePlainText(s.title, 120),
      ...(s.command ? { command: sanitizePlainText(s.command, 200) } : {}),
      note: sanitizePlainText(s.note, 300),
    })),
    platforms: (params.project.platforms ?? ['Web']).map((x) => sanitizePlainText(x, 40)).filter(Boolean),
  };

  const payloadJson = JSON.stringify(cleanPayload);
  const cleanName = sanitizePlainText(params.project.name, 120) || 'Untitled Project';
  const docData: Record<string, unknown> = {
    slug,
    name: cleanName,
    version: sanitizePlainText(params.project.version || 'v1.0.0', 40) || 'v1.0.0',
    status: params.project.status || 'ACTIVE',
    publishState: params.publishState,
    category: sanitizePlainText(params.project.category || 'Web Platform', 80) || 'Web Platform',
    summary: sanitizePlainText(params.project.summary || cleanName, 400) || cleanName,
    icon: sanitizePlainText(params.project.icon || 'deployed_code', 64) || 'deployed_code',
    accent: params.project.accent || 'cyan',
    ...(sanitizeSafeExternalUrl(params.project.externalUrl)
      ? { externalUrl: sanitizeSafeExternalUrl(params.project.externalUrl) }
      : {}),
    updatedAtLabel: sanitizePlainText(params.project.updatedAt || 'Dec 2026', 40) || 'Dec 2026',
    sortOrder: Math.max(0, Math.min(10000, Math.round(params.sortOrder ?? 100))),
    payloadJson,
    updatedBy: sanitizePlainText(params.adminProfile.displayName || params.adminProfile.email || 'Admin', 80),
    updatedByUid: params.adminProfile.uid,
    createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(params.publishState === 'Published'
      ? {
          publishedAt:
            existingSnap.exists() && existingSnap.data().publishedAt
              ? existingSnap.data().publishedAt
              : serverTimestamp(),
        }
      : {}),
  };

  await setDoc(docRef, docData);

  await recordStage3Audit({
    actor: params.adminProfile,
    action: 'CMS_PROJECT_SAVE',
    targetUid: slug,
    targetLabel: cleanName,
    summary: `Saved project "${cleanName}" (${params.publishState}, status: ${params.project.status}).`,
    reason: params.reason,
    referenceId: slug,
  });

  return hydrateCmsProject(slug, {
    ...docData,
    createdAt: existingSnap.exists() ? existingSnap.data().createdAt : Timestamp.now(),
    updatedAt: Timestamp.now(),
    publishedAt: params.publishState === 'Published' ? Timestamp.now() : undefined,
  });
}

export async function seedDefaultCmsProjects(adminProfile: AuthUser): Promise<number> {
  const existing = await fetchCmsProjects(true);
  const existingSlugs = new Set(existing.map((p) => p.slug));
  let seeded = 0;

  for (let i = 0; i < PROJECTS.length; i += 1) {
    const project = PROJECTS[i];
    if (existingSlugs.has(project.slug)) continue;
    await saveCmsProject({
      adminProfile,
      project,
      publishState: 'Published',
      sortOrder: (i + 1) * 10,
      reason: 'Seed baseline NYRVEN projects into Firestore CMS',
    });
    seeded += 1;
  }
  return seeded;
}

export function parseProjectPublishingScript(rawJson: string): {
  valid: boolean;
  errors: string[];
  mapped?: ProjectItem;
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const payload =
      parsed.payload && typeof parsed.payload === 'object'
        ? (parsed.payload as Record<string, unknown>)
        : parsed;

    const name = sanitizePlainText(String(payload.name ?? ''), 120);
    const slug = toFirestoreId(String(payload.slug ?? name), 'project');
    const summary = sanitizePlainText(String(payload.summary ?? ''), 400);
    if (!name) errors.push('Missing required field: name');
    if (!summary) errors.push('Missing required field: summary');

    if (
      parsed.scriptType &&
      parsed.scriptType !== 'nyrven.project.publishing-script'
    ) {
      warnings.push(`Unexpected scriptType "${String(parsed.scriptType)}", parsed with Section 11.1 fallback.`);
    }

    const allowedStatuses: WorkStatus[] = ['ACTIVE', 'BETA', 'ARCHIVED', 'CONCEPT', 'ENDED'];
    const rawStatus = String(payload.status ?? 'ACTIVE').toUpperCase() as WorkStatus;
    const status = allowedStatuses.includes(rawStatus) ? rawStatus : 'ACTIVE';
    if (!allowedStatuses.includes(rawStatus)) {
      warnings.push(`Unknown status "${rawStatus}", normalized to ACTIVE.`);
    }

    const allowedAccents: ProjectItem['accent'][] = ['cyan', 'magenta', 'purple', 'green', 'blue', 'orange'];
    const rawAccent = String(payload.accent ?? 'cyan').toLowerCase() as ProjectItem['accent'];
    const accent = allowedAccents.includes(rawAccent) ? rawAccent : 'cyan';

    const usageSteps = Array.isArray(payload.usageSteps)
      ? payload.usageSteps.map((item) => {
          const obj = (item ?? {}) as Record<string, unknown>;
          return {
            title: sanitizePlainText(String(obj.title ?? 'Step'), 120),
            ...(obj.command ? { command: sanitizePlainText(String(obj.command), 200) } : {}),
            note: sanitizePlainText(String(obj.note ?? ''), 300),
          };
        })
      : [];

    const mapped: ProjectItem = {
      slug,
      name: name || 'Untitled Project',
      version: sanitizePlainText(String(payload.version ?? 'v1.0.0'), 40) || 'v1.0.0',
      status,
      category: sanitizePlainText(String(payload.category ?? 'Web Platform'), 80) || 'Web Platform',
      summary: summary || 'Studio software project.',
      overview: sanitizePlainText(String(payload.overview ?? summary), 4000),
      problems: Array.isArray(payload.problems)
        ? payload.problems.map((x) => sanitizePlainText(String(x), 300)).filter(Boolean)
        : [],
      features: Array.isArray(payload.features)
        ? payload.features.map((x) => sanitizePlainText(String(x), 300)).filter(Boolean)
        : [],
      stack: Array.isArray(payload.stack)
        ? payload.stack.map((x) => sanitizePlainText(String(x), 60)).filter(Boolean)
        : ['TypeScript'],
      usageSteps,
      externalUrl: payload.externalUrl ? sanitizePlainText(String(payload.externalUrl), 300) : null,
      icon: sanitizePlainText(String(payload.icon ?? 'deployed_code'), 64) || 'deployed_code',
      accent,
      updatedAt: sanitizePlainText(String(payload.updatedAt ?? 'Dec 2026'), 40) || 'Dec 2026',
      platforms: Array.isArray(payload.platforms)
        ? payload.platforms.map((x) => sanitizePlainText(String(x), 40)).filter(Boolean)
        : ['Web'],
    };

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      mapped,
    };
  } catch (err) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse'}`],
      warnings: [],
    };
  }
}

// ============================================================================
// 4. MINI PROJECTS CMS (/cms_mini_projects) — NO VERSION FIELD (Section 11.2)
// ============================================================================

export interface CmsMiniProjectRecord extends MiniProjectItem {
  publishState: CmsPublishState;
  sortOrder: number;
  updatedBy: string;
  updatedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
  publishedAtMs?: number;
}

function hydrateCmsMiniProject(docId: string, d: Record<string, unknown>): CmsMiniProjectRecord {
  let extra: Partial<MiniProjectItem> = {};
  try {
    extra = JSON.parse(String(d.payloadJson ?? '{}')) as Partial<MiniProjectItem>;
  } catch {
    extra = {};
  }
  return {
    slug: String(d.slug ?? docId),
    name: String(d.name ?? 'Untitled Mini Project'),
    tag: String(d.tag ?? 'Experiment'),
    status: (d.status as WorkStatus) ?? 'ACTIVE',
    publishState: (d.publishState as CmsPublishState) ?? 'Draft',
    summary: String(d.summary ?? ''),
    whyItExists: String(extra.whyItExists ?? d.summary ?? ''),
    howToUse: Array.isArray(extra.howToUse) ? extra.howToUse.map(String) : [],
    stack: Array.isArray(extra.stack) ? extra.stack.map(String) : [],
    externalUrl: sanitizeSafeExternalUrl(d.externalUrl) ?? null,
    icon: String(d.icon ?? 'science'),
    updatedAt: String(d.updatedAtLabel ?? 'Dec 2026'),
    sortOrder: Number(d.sortOrder ?? 100),
    updatedBy: String(d.updatedBy ?? 'Studio Admin'),
    updatedByUid: String(d.updatedByUid ?? ''),
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
    updatedAtMs: toMillis(d.updatedAt) ?? Date.now(),
    publishedAtMs: toMillis(d.publishedAt),
  };
}

export async function fetchCmsMiniProjects(
  includeAllForStaff: boolean
): Promise<CmsMiniProjectRecord[]> {
  const q = includeAllForStaff
    ? collection(db, 'cms_mini_projects')
    : query(collection(db, 'cms_mini_projects'), where('publishState', '==', 'Published'));
  const snap = await getDocs(q);
  const rows: CmsMiniProjectRecord[] = [];
  snap.forEach((docSnap) => {
    rows.push(hydrateCmsMiniProject(docSnap.id, docSnap.data()));
  });
  return rows.sort((a, b) => a.sortOrder - b.sortOrder || b.updatedAtMs - a.updatedAtMs);
}

export async function fetchPublicMiniProjects(): Promise<MiniProjectItem[]> {
  try {
    const published = await fetchCmsMiniProjects(false);
    if (published.length === 0) return MINI_PROJECTS;
    const map = new Map<string, MiniProjectItem>();
    MINI_PROJECTS.forEach((m) => map.set(m.slug, m));
    published.forEach((m) => map.set(m.slug, m));
    return Array.from(map.values());
  } catch {
    return MINI_PROJECTS;
  }
}

export async function saveCmsMiniProject(params: {
  adminProfile: AuthUser;
  mini: MiniProjectItem;
  publishState: CmsPublishState;
  sortOrder?: number;
  reason?: string;
}): Promise<CmsMiniProjectRecord> {
  const slug = toFirestoreId(params.mini.slug || params.mini.name, 'mini');
  const docRef = doc(db, 'cms_mini_projects', slug);
  const existingSnap = await getDoc(docRef);

  const cleanPayload = {
    whyItExists: sanitizePlainText(params.mini.whyItExists, 3000),
    howToUse: (params.mini.howToUse ?? []).map((x) => sanitizePlainText(x, 300)).filter(Boolean),
    stack: (params.mini.stack ?? []).map((x) => sanitizePlainText(x, 60)).filter(Boolean),
  };

  const payloadJson = JSON.stringify(cleanPayload);
  const cleanName = sanitizePlainText(params.mini.name, 120) || 'Untitled Mini Project';
  const docData: Record<string, unknown> = {
    slug,
    name: cleanName,
    tag: sanitizePlainText(params.mini.tag || 'Experiment', 60) || 'Experiment',
    status: params.mini.status || 'ACTIVE',
    publishState: params.publishState,
    summary: sanitizePlainText(params.mini.summary || cleanName, 400) || cleanName,
    icon: sanitizePlainText(params.mini.icon || 'science', 64) || 'science',
    ...(sanitizeSafeExternalUrl(params.mini.externalUrl)
      ? { externalUrl: sanitizeSafeExternalUrl(params.mini.externalUrl) }
      : {}),
    updatedAtLabel: sanitizePlainText(params.mini.updatedAt || 'Dec 2026', 40) || 'Dec 2026',
    sortOrder: Math.max(0, Math.min(10000, Math.round(params.sortOrder ?? 100))),
    payloadJson,
    updatedBy: sanitizePlainText(params.adminProfile.displayName || params.adminProfile.email || 'Admin', 80),
    updatedByUid: params.adminProfile.uid,
    createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(params.publishState === 'Published'
      ? {
          publishedAt:
            existingSnap.exists() && existingSnap.data().publishedAt
              ? existingSnap.data().publishedAt
              : serverTimestamp(),
        }
      : {}),
  };

  await setDoc(docRef, docData);

  await recordStage3Audit({
    actor: params.adminProfile,
    action: 'CMS_MINI_SAVE',
    targetUid: slug,
    targetLabel: cleanName,
    summary: `Saved mini project "${cleanName}" (${params.publishState}, status: ${params.mini.status}).`,
    reason: params.reason,
    referenceId: slug,
  });

  return hydrateCmsMiniProject(slug, {
    ...docData,
    createdAt: existingSnap.exists() ? existingSnap.data().createdAt : Timestamp.now(),
    updatedAt: Timestamp.now(),
    publishedAt: params.publishState === 'Published' ? Timestamp.now() : undefined,
  });
}

export async function seedDefaultCmsMiniProjects(adminProfile: AuthUser): Promise<number> {
  const existing = await fetchCmsMiniProjects(true);
  const existingSlugs = new Set(existing.map((m) => m.slug));
  let seeded = 0;

  for (let i = 0; i < MINI_PROJECTS.length; i += 1) {
    const mini = MINI_PROJECTS[i];
    if (existingSlugs.has(mini.slug)) continue;
    await saveCmsMiniProject({
      adminProfile,
      mini,
      publishState: 'Published',
      sortOrder: (i + 1) * 10,
      reason: 'Seed baseline NYRVEN mini projects into Firestore CMS',
    });
    seeded += 1;
  }
  return seeded;
}

export function parseMiniProjectPublishingScript(rawJson: string): {
  valid: boolean;
  errors: string[];
  warnings: string[];
  mapped?: MiniProjectItem;
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const payload =
      parsed.payload && typeof parsed.payload === 'object'
        ? (parsed.payload as Record<string, unknown>)
        : parsed;

    const name = sanitizePlainText(String(payload.name ?? ''), 120);
    const slug = toFirestoreId(String(payload.slug ?? name), 'mini');
    const summary = sanitizePlainText(String(payload.summary ?? ''), 400);
    if (!name) errors.push('Missing required field: name');
    if (!summary) errors.push('Missing required field: summary');
    if ('version' in payload) {
      warnings.push('Ignored "version" field: Section 11.2 Mini Projects intentionally omit version labels.');
    }

    const allowedStatuses: WorkStatus[] = ['ACTIVE', 'BETA', 'ARCHIVED', 'CONCEPT', 'ENDED'];
    const rawStatus = String(payload.status ?? 'ACTIVE').toUpperCase() as WorkStatus;
    const status = allowedStatuses.includes(rawStatus) ? rawStatus : 'ACTIVE';

    const mapped: MiniProjectItem = {
      slug,
      name: name || 'Untitled Mini Project',
      tag: sanitizePlainText(String(payload.tag ?? 'Experiment'), 60) || 'Experiment',
      status,
      summary: summary || 'Focused mini experiment.',
      whyItExists: sanitizePlainText(String(payload.whyItExists ?? summary), 3000),
      howToUse: Array.isArray(payload.howToUse)
        ? payload.howToUse.map((x) => sanitizePlainText(String(x), 300)).filter(Boolean)
        : [],
      stack: Array.isArray(payload.stack)
        ? payload.stack.map((x) => sanitizePlainText(String(x), 60)).filter(Boolean)
        : ['TypeScript'],
      externalUrl: payload.externalUrl ? sanitizePlainText(String(payload.externalUrl), 300) : null,
      icon: sanitizePlainText(String(payload.icon ?? 'science'), 64) || 'science',
      updatedAt: sanitizePlainText(String(payload.updatedAt ?? 'Dec 2026'), 40) || 'Dec 2026',
    };

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      mapped,
    };
  } catch (err) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse'}`],
      warnings: [],
    };
  }
}

// ============================================================================
// 5. CHANGELOG & DOCS CMS (/cms_changelog & /app_config/docs_cms)
// ============================================================================

export interface CmsChangelogRecord extends ChangelogEntry {
  publishState: CmsPublishState;
  sortOrder: number;
  updatedBy: string;
  updatedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
  publishedAtMs?: number;
}

function hydrateCmsChangelog(docId: string, d: Record<string, unknown>): CmsChangelogRecord {
  let extra: Partial<ChangelogEntry> = {};
  try {
    extra = JSON.parse(String(d.payloadJson ?? '{}')) as Partial<ChangelogEntry>;
  } catch {
    extra = {};
  }
  return {
    id: String(d.id ?? docId),
    version: String(d.version ?? 'v1.0.0'),
    date: String(d.date ?? 'December 2026'),
    title: String(d.title ?? 'Studio Release'),
    category: (d.category as ChangelogCategory) ?? 'Release',
    tag: d.tag ? String(d.tag) : undefined,
    highlight: Boolean(d.highlight),
    publishState: (d.publishState as CmsPublishState) ?? 'Draft',
    summary: String(d.summary ?? ''),
    changes: Array.isArray(extra.changes) ? extra.changes.map(String) : [],
    added: Array.isArray(extra.added) ? extra.added.map(String) : [],
    changed: Array.isArray(extra.changed) ? extra.changed.map(String) : [],
    fixed: Array.isArray(extra.fixed) ? extra.fixed.map(String) : [],
    relatedLinks: Array.isArray(extra.relatedLinks) ? extra.relatedLinks : [],
    notes: extra.notes ? String(extra.notes) : undefined,
    sortOrder: Number(d.sortOrder ?? 100),
    updatedBy: String(d.updatedBy ?? 'Studio Admin'),
    updatedByUid: String(d.updatedByUid ?? ''),
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
    updatedAtMs: toMillis(d.updatedAt) ?? Date.now(),
    publishedAtMs: toMillis(d.publishedAt),
  };
}

export async function fetchCmsChangelog(
  includeAllForStaff: boolean
): Promise<CmsChangelogRecord[]> {
  const q = includeAllForStaff
    ? collection(db, 'cms_changelog')
    : query(collection(db, 'cms_changelog'), where('publishState', '==', 'Published'));
  const snap = await getDocs(q);
  const rows: CmsChangelogRecord[] = [];
  snap.forEach((docSnap) => {
    rows.push(hydrateCmsChangelog(docSnap.id, docSnap.data()));
  });
  return rows.sort((a, b) => a.sortOrder - b.sortOrder || b.updatedAtMs - a.updatedAtMs);
}

export async function fetchPublicChangelog(): Promise<ChangelogEntry[]> {
  try {
    const published = await fetchCmsChangelog(false);
    if (published.length === 0) return CHANGELOG_ENTRIES;
    const map = new Map<string, ChangelogEntry>();
    published.forEach((entry) => map.set(entry.id, entry));
    CHANGELOG_ENTRIES.forEach((entry) => {
      if (!map.has(entry.id)) map.set(entry.id, entry);
    });
    return Array.from(map.values());
  } catch {
    return CHANGELOG_ENTRIES;
  }
}

export async function saveCmsChangelog(params: {
  adminProfile: AuthUser;
  entry: ChangelogEntry;
  publishState: CmsPublishState;
  sortOrder?: number;
  reason?: string;
}): Promise<CmsChangelogRecord> {
  const id = toFirestoreId(params.entry.id || `${params.entry.version}-${params.entry.title}`, 'rel');
  const docRef = doc(db, 'cms_changelog', id);
  const existingSnap = await getDoc(docRef);

  const added = (params.entry.added ?? []).map((x) => sanitizePlainText(x, 300)).filter(Boolean);
  const changed = (params.entry.changed ?? []).map((x) => sanitizePlainText(x, 300)).filter(Boolean);
  const fixed = (params.entry.fixed ?? []).map((x) => sanitizePlainText(x, 300)).filter(Boolean);
  const changes =
    params.entry.changes && params.entry.changes.length > 0
      ? params.entry.changes.map((x) => sanitizePlainText(x, 300)).filter(Boolean)
      : [...added, ...changed, ...fixed];

  const payloadJson = JSON.stringify({
    changes,
    added,
    changed,
    fixed,
    relatedLinks: (params.entry.relatedLinks ?? []).map((link) => ({
      label: sanitizePlainText(link.label, 80),
      to: sanitizePlainText(link.to, 200),
    })),
    ...(params.entry.notes ? { notes: sanitizePlainText(params.entry.notes, 800) } : {}),
  });

  const cleanTitle = sanitizePlainText(params.entry.title, 160) || 'Studio Release';
  const docData: Record<string, unknown> = {
    id,
    version: sanitizePlainText(params.entry.version || 'v1.0.0', 40) || 'v1.0.0',
    date: sanitizePlainText(params.entry.date || 'December 2026', 40) || 'December 2026',
    title: cleanTitle,
    category: params.entry.category || 'Release',
    ...(params.entry.tag ? { tag: sanitizePlainText(params.entry.tag, 60) } : {}),
    highlight: Boolean(params.entry.highlight),
    publishState: params.publishState,
    summary: sanitizePlainText(params.entry.summary || cleanTitle, 500) || cleanTitle,
    sortOrder: Math.max(0, Math.min(10000, Math.round(params.sortOrder ?? 10))),
    payloadJson,
    updatedBy: sanitizePlainText(params.adminProfile.displayName || params.adminProfile.email || 'Admin', 80),
    updatedByUid: params.adminProfile.uid,
    createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(params.publishState === 'Published'
      ? {
          publishedAt:
            existingSnap.exists() && existingSnap.data().publishedAt
              ? existingSnap.data().publishedAt
              : serverTimestamp(),
        }
      : {}),
  };

  await setDoc(docRef, docData);

  await recordStage3Audit({
    actor: params.adminProfile,
    action: 'CMS_CHANGELOG_SAVE',
    targetUid: id,
    targetLabel: `${docData.version} · ${cleanTitle}`,
    summary: `Saved changelog "${String(docData.version)} — ${cleanTitle}" (${params.publishState}).`,
    reason: params.reason,
    referenceId: id,
  });

  return hydrateCmsChangelog(id, {
    ...docData,
    createdAt: existingSnap.exists() ? existingSnap.data().createdAt : Timestamp.now(),
    updatedAt: Timestamp.now(),
    publishedAt: params.publishState === 'Published' ? Timestamp.now() : undefined,
  });
}

export async function seedDefaultCmsChangelog(adminProfile: AuthUser): Promise<number> {
  const existing = await fetchCmsChangelog(true);
  const existingIds = new Set(existing.map((c) => c.id));
  let seeded = 0;

  for (let i = 0; i < CHANGELOG_ENTRIES.length; i += 1) {
    const entry = CHANGELOG_ENTRIES[i];
    if (existingIds.has(entry.id)) continue;
    await saveCmsChangelog({
      adminProfile,
      entry,
      publishState: 'Published',
      sortOrder: (i + 1) * 10,
      reason: 'Seed baseline NYRVEN changelog releases into Firestore CMS',
    });
    seeded += 1;
  }
  return seeded;
}

export function parseChangelogPublishingScript(rawJson: string): {
  valid: boolean;
  errors: string[];
  warnings: string[];
  mapped?: ChangelogEntry;
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const payload =
      parsed.payload && typeof parsed.payload === 'object'
        ? (parsed.payload as Record<string, unknown>)
        : parsed;

    const version = sanitizePlainText(String(payload.version ?? ''), 40);
    const title = sanitizePlainText(String(payload.title ?? ''), 160);
    const summary = sanitizePlainText(String(payload.summary ?? ''), 500);
    if (!version) errors.push('Missing required field: version');
    if (!title) errors.push('Missing required field: title');
    if (!summary) errors.push('Missing required field: summary');

    const allowedCats: ChangelogCategory[] = ['Release', 'Improvement', 'Fix', 'Design', 'Infrastructure'];
    const rawCat = String(payload.category ?? 'Release') as ChangelogCategory;
    const category = allowedCats.includes(rawCat) ? rawCat : 'Release';
    if (!allowedCats.includes(rawCat)) {
      warnings.push(`Unknown category "${rawCat}", normalized to Release.`);
    }

    const added = Array.isArray(payload.added)
      ? payload.added.map((x) => sanitizePlainText(String(x), 300)).filter(Boolean)
      : [];
    const changed = Array.isArray(payload.changed)
      ? payload.changed.map((x) => sanitizePlainText(String(x), 300)).filter(Boolean)
      : [];
    const fixed = Array.isArray(payload.fixed)
      ? payload.fixed.map((x) => sanitizePlainText(String(x), 300)).filter(Boolean)
      : [];
    const changes = Array.isArray(payload.changes)
      ? payload.changes.map((x) => sanitizePlainText(String(x), 300)).filter(Boolean)
      : [...added, ...changed, ...fixed];

    const id = toFirestoreId(String(payload.id ?? `${version}-${title}`), 'rel');
    const mapped: ChangelogEntry = {
      id,
      version: version || 'v1.0.0',
      date: sanitizePlainText(String(payload.date ?? 'December 2026'), 40) || 'December 2026',
      title: title || 'Studio Update',
      category,
      tag: payload.tag ? sanitizePlainText(String(payload.tag), 60) : undefined,
      highlight: Boolean(payload.highlight),
      summary: summary || 'Release update.',
      changes,
      added,
      changed,
      fixed,
      notes: payload.notes ? sanitizePlainText(String(payload.notes), 800) : undefined,
      relatedLinks: Array.isArray(payload.relatedLinks)
        ? payload.relatedLinks.map((item) => {
            const l = (item ?? {}) as Record<string, unknown>;
            return {
              label: sanitizePlainText(String(l.label ?? 'Docs'), 80),
              to: sanitizePlainText(String(l.to ?? '/docs'), 200),
            };
          })
        : [],
    };

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      mapped,
    };
  } catch (err) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse'}`],
      warnings: [],
    };
  }
}

export const DEFAULT_DOCS_CMS: DocsCmsConfigDocument = {
  version: 1,
  introBannerNote:
    'NYRVEN documentation stays aligned with published projects, mini projects, and active credit rate cards.',
  processingNotice:
    'Browser-local tools process files directly inside your browser whenever possible. Server-assisted tools keep temporary data strictly for the active job.',
  supportNote:
    'Independent development is sustained via QRIS, Sociabuzz, PayPal, and permanent credit pack purchases.',
  customNotes: [],
};

export async function fetchDocsCmsConfig(): Promise<DocsCmsConfigDocument> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'docs_cms'));
    if (!snap.exists()) return DEFAULT_DOCS_CMS;
    const d = snap.data();
    const parsed = JSON.parse(String(d.payloadJson ?? '{}')) as Partial<DocsCmsConfigDocument>;
    return {
      version: Number(d.version ?? 1),
      introBannerNote: parsed.introBannerNote || DEFAULT_DOCS_CMS.introBannerNote,
      processingNotice: parsed.processingNotice || DEFAULT_DOCS_CMS.processingNotice,
      supportNote: parsed.supportNote || DEFAULT_DOCS_CMS.supportNote,
      customNotes: Array.isArray(parsed.customNotes) ? parsed.customNotes : [],
      updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
      updatedByUid: d.updatedByUid ? String(d.updatedByUid) : undefined,
      updatedAtMs: toMillis(d.updatedAt),
    };
  } catch {
    return DEFAULT_DOCS_CMS;
  }
}

export async function saveDocsCmsConfig(params: {
  adminProfile: AuthUser;
  nextVersion: number;
  config: DocsCmsConfigDocument;
  reason: string;
}): Promise<DocsCmsConfigDocument> {
  const cleanPayload = {
    introBannerNote: sanitizePlainText(params.config.introBannerNote, 500),
    processingNotice: sanitizePlainText(params.config.processingNotice, 500),
    supportNote: sanitizePlainText(params.config.supportNote, 500),
    customNotes: (params.config.customNotes ?? []).map((n) => ({
      id: toFirestoreId(n.id || n.label, 'note'),
      sectionId: sanitizePlainText(n.sectionId || 'doc-introduction', 60),
      label: sanitizePlainText(n.label, 80),
      content: sanitizePlainText(n.content, 600),
    })),
  };

  await setDoc(doc(db, 'app_config', 'docs_cms'), {
    id: 'docs_cms',
    version: params.nextVersion,
    payloadJson: JSON.stringify(cleanPayload),
    updatedBy: sanitizePlainText(params.adminProfile.displayName || params.adminProfile.email || 'Admin', 120),
    updatedByUid: params.adminProfile.uid,
    updatedAt: serverTimestamp(),
  });

  await recordStage3Audit({
    actor: params.adminProfile,
    action: 'CMS_CHANGELOG_SAVE',
    targetUid: 'docs_cms',
    targetLabel: `Documentation Notes v${params.nextVersion}`,
    summary: `Updated public Documentation CMS notes (v${params.nextVersion}).`,
    reason: params.reason,
    referenceId: `docs_cms_v${params.nextVersion}`,
  });

  return {
    version: params.nextVersion,
    ...cleanPayload,
    updatedBy: params.adminProfile.displayName || params.adminProfile.email,
    updatedByUid: params.adminProfile.uid,
    updatedAtMs: Date.now(),
  };
}
