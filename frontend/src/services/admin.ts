import {
  Timestamp,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { OperationType, auth, db, handleFirestoreError } from '@/lib/firebase';
import {
  CREDIT_PACKAGES,
  CUSTOM_CREDIT_MAX,
  CUSTOM_CREDIT_MIN,
  CUSTOM_CREDIT_RATE_IDR,
  CUSTOM_CREDIT_STEP,
  computePurchaseXp,
} from '@/data/creditPackages';
import { getTierForXp } from '@/data/tiers';
import type {
  AdminActionType,
  AdminAuditLog,
  AdminGateGrant,
  AuthUser,
  CreditLedgerEntry,
  DailyResetCycleRecord,
  DailyResetWindowConfig,
  ModerationNote,
  PricingConfigDocument,
  PricingVersionRecord,
  PurchaseRecord,
  ToolActivityRecord,
  UserAnnouncement,
  WebhookEventRecord,
  WebhookMonitoringSettings,
} from '@/types/auth';

export const OWNER_ADMIN_EMAIL = 'nyrven.project@gmail.com';
const ADMIN_GATE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours session gate
const ADMIN_GATE_STORAGE_PREFIX = 'nyrven_admin_gate_';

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

export function makeFirestoreId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'id';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${Date.now()}_${rand}`;
}

export function resolveEffectiveStaffRole(
  profile: AuthUser | null,
  firebaseUser: FirebaseUser | null
): 'admin' | 'moderator' | null {
  if (!firebaseUser) return null;
  const email = (firebaseUser.email || profile?.email || '').toLowerCase();
  const isOwnerEmailVerified = email === OWNER_ADMIN_EMAIL && firebaseUser.emailVerified;
  if (profile?.status === 'suspended' || profile?.status === 'banned') {
    return null;
  }
  if (isOwnerEmailVerified || profile?.role === 'admin') {
    return 'admin';
  }
  if (profile?.role === 'moderator' && (profile.emailVerified || firebaseUser.emailVerified)) {
    return 'moderator';
  }
  return null;
}

export function getAdminGateGrant(uid: string | undefined): AdminGateGrant | null {
  if (!uid) return null;
  try {
    const raw = sessionStorage.getItem(`${ADMIN_GATE_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminGateGrant;
    if (!parsed || parsed.uid !== uid || typeof parsed.expiresAtMs !== 'number') return null;
    if (Date.now() > parsed.expiresAtMs) {
      sessionStorage.removeItem(`${ADMIN_GATE_STORAGE_PREFIX}${uid}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveAdminGateGrant(uid: string, role: 'admin' | 'moderator'): AdminGateGrant {
  const now = Date.now();
  const grant: AdminGateGrant = {
    uid,
    role,
    verifiedAtMs: now,
    expiresAtMs: now + ADMIN_GATE_TTL_MS,
  };
  try {
    sessionStorage.setItem(`${ADMIN_GATE_STORAGE_PREFIX}${uid}`, JSON.stringify(grant));
  } catch {
    // ignore sessionStorage failure
  }
  return grant;
}

export function clearAdminGateGrant(uid: string | undefined): void {
  if (!uid) return;
  try {
    sessionStorage.removeItem(`${ADMIN_GATE_STORAGE_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

function mapUserDoc(id: string, raw: Record<string, unknown>): AuthUser {
  return {
    uid: typeof raw.uid === 'string' ? raw.uid : id,
    email: typeof raw.email === 'string' ? raw.email : '',
    displayName: typeof raw.displayName === 'string' ? raw.displayName : 'Studio User',
    photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : undefined,
    bio: typeof raw.bio === 'string' ? raw.bio : '',
    xp: typeof raw.xp === 'number' ? raw.xp : 0,
    emailVerified: Boolean(raw.emailVerified),
    authProvider: raw.authProvider === 'google' ? 'google' : 'password',
    role: raw.role === 'admin' ? 'admin' : raw.role === 'moderator' ? 'moderator' : 'user',
    tier: typeof raw.tier === 'number' ? raw.tier : 1,
    status: raw.status === 'suspended' ? 'suspended' : raw.status === 'banned' ? 'banned' : 'active',
    dailyCredits: typeof raw.dailyCredits === 'number' ? raw.dailyCredits : 0,
    dailyCap: typeof raw.dailyCap === 'number' ? raw.dailyCap : 1000,
    purchasedCredits: typeof raw.purchasedCredits === 'number' ? raw.purchasedCredits : 0,
    statusReason: typeof raw.statusReason === 'string' ? raw.statusReason : undefined,
    suspendedUntil: typeof raw.suspendedUntil === 'string' ? raw.suspendedUntil : undefined,
    lastPurchaseId: typeof raw.lastPurchaseId === 'string' ? raw.lastPurchaseId : undefined,
    createdAtMs: toMillis(raw.createdAt),
    updatedAtMs: toMillis(raw.updatedAt),
    displayNameChangedAtMs: toMillis(raw.displayNameChangedAt),
  };
}

function mapLedgerDoc(id: string, d: Record<string, unknown>, fallbackUid = ''): CreditLedgerEntry {
  return {
    id: typeof d.id === 'string' ? d.id : id,
    uid: typeof d.uid === 'string' ? d.uid : fallbackUid,
    type: (d.type as CreditLedgerEntry['type']) || 'spend',
    walletSource: (d.walletSource as CreditLedgerEntry['walletSource']) || 'daily',
    title: typeof d.title === 'string' ? d.title : 'Credit Entry',
    subtitle: typeof d.subtitle === 'string' ? d.subtitle : undefined,
    toolId: typeof d.toolId === 'string' ? d.toolId : undefined,
    amountDelta: typeof d.amountDelta === 'number' ? d.amountDelta : 0,
    dailyDelta: typeof d.dailyDelta === 'number' ? d.dailyDelta : undefined,
    purchasedDelta: typeof d.purchasedDelta === 'number' ? d.purchasedDelta : undefined,
    balanceAfterDaily: typeof d.balanceAfterDaily === 'number' ? d.balanceAfterDaily : undefined,
    balanceAfterPurchased:
      typeof d.balanceAfterPurchased === 'number' ? d.balanceAfterPurchased : undefined,
    referenceId: typeof d.referenceId === 'string' ? d.referenceId : undefined,
    note: typeof d.note === 'string' ? d.note : undefined,
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
  };
}

function mapActivityDoc(id: string, d: Record<string, unknown>, fallbackUid = ''): ToolActivityRecord {
  return {
    id: typeof d.id === 'string' ? d.id : id,
    uid: typeof d.uid === 'string' ? d.uid : fallbackUid,
    toolId: typeof d.toolId === 'string' ? d.toolId : id,
    toolName: typeof d.toolName === 'string' ? d.toolName : 'Studio Tool',
    category: typeof d.category === 'string' ? d.category : 'Utility',
    status: (d.status as ToolActivityRecord['status']) || 'completed',
    creditsUsed: typeof d.creditsUsed === 'number' ? d.creditsUsed : 0,
    walletSource: (d.walletSource as ToolActivityRecord['walletSource']) || 'daily',
    xpEarned: typeof d.xpEarned === 'number' ? d.xpEarned : 0,
    summary: typeof d.summary === 'string' ? d.summary : undefined,
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
  };
}

function mapPurchaseDoc(id: string, d: Record<string, unknown>, fallbackUid = ''): PurchaseRecord {
  return {
    id: typeof d.id === 'string' ? d.id : id,
    uid: typeof d.uid === 'string' ? d.uid : fallbackUid,
    packageName: typeof d.packageName === 'string' ? d.packageName : 'Credit Pack',
    creditsAdded: typeof d.creditsAdded === 'number' ? d.creditsAdded : 0,
    amountIdr: typeof d.amountIdr === 'number' ? d.amountIdr : 0,
    paymentMethod: (d.paymentMethod as PurchaseRecord['paymentMethod']) || 'qris',
    status: (d.status as PurchaseRecord['status']) || 'paid',
    referenceCode: typeof d.referenceCode === 'string' ? d.referenceCode : undefined,
    transactionId: typeof d.transactionId === 'string' ? d.transactionId : undefined,
    invoiceId: typeof d.invoiceId === 'string' ? d.invoiceId : undefined,
    feeAmountIdr: typeof d.feeAmountIdr === 'number' ? d.feeAmountIdr : undefined,
    totalAmountIdr: typeof d.totalAmountIdr === 'number' ? d.totalAmountIdr : undefined,
    xpEarned: typeof d.xpEarned === 'number' ? d.xpEarned : undefined,
    expiresAtMs: toMillis(d.expiresAt),
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
    paidAtMs: toMillis(d.paidAt),
    reconciledAtMs: toMillis(d.reconciledAt),
    reconciledBy: typeof d.reconciledBy === 'string' ? d.reconciledBy : undefined,
    providerStatus: typeof d.providerStatus === 'string' ? d.providerStatus : undefined,
  };
}

function mapAnnouncementDoc(id: string, d: Record<string, unknown>, fallbackUid = ''): UserAnnouncement {
  return {
    id: typeof d.id === 'string' ? d.id : id,
    uid: typeof d.uid === 'string' ? d.uid : fallbackUid,
    priority: (d.priority as UserAnnouncement['priority']) || 'info',
    title: typeof d.title === 'string' ? d.title : 'Notice',
    message: typeof d.message === 'string' ? d.message : '',
    badgeLabel: typeof d.badgeLabel === 'string' ? d.badgeLabel : undefined,
    ctaLabel: typeof d.ctaLabel === 'string' ? d.ctaLabel : undefined,
    ctaHref: typeof d.ctaHref === 'string' ? d.ctaHref : undefined,
    read: Boolean(d.read),
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
  };
}

function mapAuditDoc(id: string, d: Record<string, unknown>): AdminAuditLog {
  return {
    id: typeof d.id === 'string' ? d.id : id,
    actorUid: typeof d.actorUid === 'string' ? d.actorUid : '',
    actorName: typeof d.actorName === 'string' ? d.actorName : 'Staff',
    actorRole: d.actorRole === 'moderator' ? 'moderator' : 'admin',
    action: (d.action as AdminActionType) || 'MOD_NOTE',
    targetUid: typeof d.targetUid === 'string' ? d.targetUid : '',
    targetLabel: typeof d.targetLabel === 'string' ? d.targetLabel : 'User',
    summary: typeof d.summary === 'string' ? d.summary : '',
    reason: typeof d.reason === 'string' ? d.reason : undefined,
    referenceId: typeof d.referenceId === 'string' ? d.referenceId : undefined,
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
  };
}

export async function fetchAdminUsers(maxDocs = 250): Promise<AuthUser[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(maxDocs)));
    const users = snap.docs.map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>));
    users.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
    return users;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
    return [];
  }
}

export async function fetchAdminAuditLogs(maxDocs = 80): Promise<AdminAuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admin_audit_logs'), limit(maxDocs)));
    const rows = snap.docs.map((d) => mapAuditDoc(d.id, d.data() as Record<string, unknown>));
    rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return rows;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_audit_logs');
    return [];
  }
}

export interface AdminOverviewBundle {
  users: AuthUser[];
  auditLogs: AdminAuditLog[];
  purchases: PurchaseRecord[];
  ledgerEntries: CreditLedgerEntry[];
  activities: ToolActivityRecord[];
}

export async function fetchAdminOverviewBundle(
  staffRole: 'admin' | 'moderator'
): Promise<AdminOverviewBundle> {
  const [users, auditLogs, ledgerSnap, activitySnap, purchaseSnap] = await Promise.all([
    fetchAdminUsers(250),
    fetchAdminAuditLogs(80),
    getDocs(query(collectionGroup(db, 'credit_ledger'), limit(250))).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'collectionGroup/credit_ledger');
      return null;
    }),
    getDocs(query(collectionGroup(db, 'tool_activity'), limit(250))).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'collectionGroup/tool_activity');
      return null;
    }),
    staffRole === 'admin'
      ? getDocs(query(collectionGroup(db, 'purchases'), limit(250))).catch((err) => {
          handleFirestoreError(err, OperationType.LIST, 'collectionGroup/purchases');
          return null;
        })
      : Promise.resolve(null),
  ]);

  const ledgerEntries = (ledgerSnap?.docs ?? [])
    .map((d) => mapLedgerDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const activities = (activitySnap?.docs ?? [])
    .map((d) => mapActivityDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const purchases = (purchaseSnap?.docs ?? [])
    .map((d) => mapPurchaseDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  return {
    users,
    auditLogs,
    purchases,
    ledgerEntries,
    activities,
  };
}

export interface UserDetailBundle {
  ledger: CreditLedgerEntry[];
  activities: ToolActivityRecord[];
  purchases: PurchaseRecord[];
  announcements: UserAnnouncement[];
  notes: ModerationNote[];
  auditLogs: AdminAuditLog[];
}

export async function fetchUserDetailBundle(
  targetUid: string,
  staffRole: 'admin' | 'moderator'
): Promise<UserDetailBundle> {
  const fetchSub = async <T extends { createdAtMs: number }>(
    subName: string,
    mapper: (id: string, d: Record<string, unknown>) => T
  ): Promise<T[]> => {
    try {
      const snap = await getDocs(
        query(collection(db, 'users', targetUid, subName), where('uid', '==', targetUid), limit(60))
      );
      return snap.docs
        .map((d) => mapper(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${targetUid}/${subName}`);
      return [];
    }
  };

  const fetchTargetAudit = async (): Promise<AdminAuditLog[]> => {
    try {
      const snap = await getDocs(
        query(collection(db, 'admin_audit_logs'), where('targetUid', '==', targetUid), limit(50))
      );
      return snap.docs
        .map((d) => mapAuditDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin_audit_logs');
      return [];
    }
  };

  const [ledger, activities, announcements, notes, auditLogs, purchases] = await Promise.all([
    fetchSub('credit_ledger', (id, d) => mapLedgerDoc(id, d, targetUid)),
    fetchSub('tool_activity', (id, d) => mapActivityDoc(id, d, targetUid)),
    fetchSub('announcements', (id, d) => mapAnnouncementDoc(id, d, targetUid)),
    fetchSub<ModerationNote>('moderation_notes', (id, d) => ({
      id: typeof d.id === 'string' ? d.id : id,
      uid: typeof d.uid === 'string' ? d.uid : targetUid,
      authorUid: typeof d.authorUid === 'string' ? d.authorUid : '',
      authorName: typeof d.authorName === 'string' ? d.authorName : 'Staff',
      authorRole: d.authorRole === 'moderator' ? 'moderator' : 'admin',
      category:
        d.category === 'Billing' || d.category === 'Abuse' || d.category === 'Verification'
          ? d.category
          : 'General',
      visibility: 'internal' as const,
      text: typeof d.text === 'string' ? d.text : '',
      createdAtMs: toMillis(d.createdAt) ?? Date.now(),
    })),
    fetchTargetAudit(),
    staffRole === 'admin'
      ? fetchSub('purchases', (id, d) => mapPurchaseDoc(id, d, targetUid))
      : Promise.resolve([]),
  ]);

  return {
    ledger,
    activities,
    purchases,
    announcements,
    notes,
    auditLogs,
  };
}

export async function adminBootstrapOwnerRole(actor: AuthUser): Promise<void> {
  const batch = writeBatch(db);
  const userRef = doc(db, 'users', actor.uid);
  const logId = makeFirestoreId('aud_boot');
  const logRef = doc(db, 'admin_audit_logs', logId);

  batch.update(userRef, {
    role: 'admin',
    tier: 10,
    dailyCap: 1000,
    updatedAt: serverTimestamp(),
  });

  batch.set(logRef, {
    id: logId,
    actorUid: actor.uid,
    actorName: actor.displayName.slice(0, 80),
    actorRole: 'admin',
    action: 'ADMIN_BOOTSTRAP',
    targetUid: actor.uid,
    targetLabel: `${actor.displayName} (${actor.email})`.slice(0, 120),
    summary: 'Synchronized verified owner account to Tier 10 Admin.',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${actor.uid}`);
  }
}

export interface AdjustCreditsInput {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  target: AuthUser;
  wallet: 'purchased' | 'daily';
  op: 'grant' | 'deduct';
  amount: number;
  reasonCategory: string;
  reason: string;
  referenceId?: string;
}

export async function adminAdjustUserCredits(input: AdjustCreditsInput): Promise<{
  ledgerId: string;
  auditId: string;
  nextDailyCredits: number;
  nextPurchasedCredits: number;
}> {
  if (input.actor.role !== 'admin') {
    throw new Error('Only Tier 10 Admin accounts may adjust credit balances.');
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('Adjustment amount must be a whole positive integer.');
  }
  const cleanReason = input.reason.trim().slice(0, 300);
  if (cleanReason.length < 10) {
    throw new Error('Adjustment reason must be at least 10 characters.');
  }

  const isPurchased = input.wallet === 'purchased';
  const isGrant = input.op === 'grant';

  let nextDaily = input.target.dailyCredits;
  let nextPurchased = input.target.purchasedCredits;
  let dailyDelta = 0;
  let purchasedDelta = 0;

  if (isPurchased) {
    if (isGrant) {
      purchasedDelta = input.amount;
      nextPurchased = input.target.purchasedCredits + input.amount;
    } else {
      if (input.amount > input.target.purchasedCredits) {
        throw new Error(
          `Cannot deduct ${input.amount.toLocaleString()} from ${input.target.purchasedCredits.toLocaleString()} purchased credits.`
        );
      }
      purchasedDelta = -input.amount;
      nextPurchased = input.target.purchasedCredits - input.amount;
    }
  } else {
    if (isGrant) {
      const headroom = Math.max(0, input.target.dailyCap - input.target.dailyCredits);
      if (input.amount > headroom) {
        throw new Error(
          `Daily credits follow refill-to-cap rules (Cap ${input.target.dailyCap.toLocaleString()}). Maximum grantable headroom is ${headroom.toLocaleString()} credits.`
        );
      }
      dailyDelta = input.amount;
      nextDaily = input.target.dailyCredits + input.amount;
    } else {
      if (input.amount > input.target.dailyCredits) {
        throw new Error(
          `Cannot deduct ${input.amount.toLocaleString()} from ${input.target.dailyCredits.toLocaleString()} daily credits.`
        );
      }
      dailyDelta = -input.amount;
      nextDaily = input.target.dailyCredits - input.amount;
    }
  }

  const ledgerId = makeFirestoreId('adj');
  const annId = makeFirestoreId('ann_adj');
  const auditId = makeFirestoreId('aud_cred');
  const cleanRef = (input.referenceId || '').trim().slice(0, 120) || auditId;
  const fullReason = `[${input.reasonCategory}] ${cleanReason}`.slice(0, 300);
  const deltaSigned = isGrant ? input.amount : -input.amount;

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.target.uid), {
    ...(isPurchased ? { purchasedCredits: nextPurchased } : { dailyCredits: nextDaily }),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', input.target.uid, 'credit_ledger', ledgerId), {
    id: ledgerId,
    uid: input.target.uid,
    type: 'adjustment',
    walletSource: isPurchased ? 'purchased' : 'daily',
    title: isPurchased
      ? `Admin ${isGrant ? 'Grant' : 'Deduction'} · Purchased`
      : `Admin ${isGrant ? 'Grant' : 'Deduction'} · Daily`,
    subtitle: `${input.reasonCategory} · by ${input.actor.name}`.slice(0, 160),
    amountDelta: deltaSigned,
    dailyDelta,
    purchasedDelta,
    balanceAfterDaily: nextDaily,
    balanceAfterPurchased: nextPurchased,
    referenceId: cleanRef,
    note: fullReason,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', input.target.uid, 'announcements', annId), {
    id: annId,
    uid: input.target.uid,
    priority: 'account',
    title: `${isGrant ? '+' : '−'}${input.amount.toLocaleString()} ${
      isPurchased ? 'Purchased' : 'Daily'
    } Credits ${isGrant ? 'Added' : 'Adjusted'}`.slice(0, 140),
    message: `${fullReason}. Updated ${
      isPurchased
        ? `Purchased balance: ${nextPurchased.toLocaleString()} credits.`
        : `Daily balance: ${nextDaily.toLocaleString()} / ${input.target.dailyCap.toLocaleString()} credits.`
    }`.slice(0, 600),
    badgeLabel: 'WALLET ADJUSTMENT',
    ctaLabel: 'Open Wallet',
    ctaHref: '/wallet',
    read: false,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: 'admin',
    action: isGrant ? 'CREDIT_GRANT' : 'CREDIT_DEDUCT',
    targetUid: input.target.uid,
    targetLabel: `${input.target.displayName} (${input.target.email})`.slice(0, 120),
    summary: `${isGrant ? 'Granted +' : 'Deducted −'}${input.amount.toLocaleString()} ${
      isPurchased ? 'Purchased' : 'Daily'
    } credits (${isPurchased ? input.target.purchasedCredits : input.target.dailyCredits} → ${
      isPurchased ? nextPurchased : nextDaily
    })`.slice(0, 300),
    reason: fullReason,
    referenceId: cleanRef,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${input.target.uid}/credit_ledger/${ledgerId}`);
  }

  return {
    ledgerId,
    auditId,
    nextDailyCredits: nextDaily,
    nextPurchasedCredits: nextPurchased,
  };
}

export async function adminTriggerManualDailyReset(
  actor: { uid: string; name: string; role: 'admin' | 'moderator' },
  target: AuthUser
): Promise<{ refillAmount: number; auditId: string }> {
  if (actor.role !== 'admin') {
    throw new Error('Only Admin accounts may execute manual daily resets.');
  }
  const refillAmount = Math.max(0, target.dailyCap - target.dailyCredits);
  const ledgerId = makeFirestoreId('rst');
  const auditId = makeFirestoreId('aud_rst');

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', target.uid), {
    dailyCredits: target.dailyCap,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', target.uid, 'credit_ledger', ledgerId), {
    id: ledgerId,
    uid: target.uid,
    type: 'refill',
    walletSource: 'daily',
    title: 'Manual Daily Refill-to-Cap',
    subtitle: `Triggered by ${actor.name}`.slice(0, 160),
    amountDelta: refillAmount,
    dailyDelta: refillAmount,
    purchasedDelta: 0,
    balanceAfterDaily: target.dailyCap,
    balanceAfterPurchased: target.purchasedCredits,
    referenceId: auditId,
    note: `Manual refill-to-cap executed (${target.dailyCredits} → ${target.dailyCap}).`,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: actor.uid,
    actorName: actor.name.slice(0, 80),
    actorRole: 'admin',
    action: 'DAILY_RESET',
    targetUid: target.uid,
    targetLabel: `${target.displayName} (${target.email})`.slice(0, 120),
    summary: `Manual daily refill-to-cap (+${refillAmount.toLocaleString()} → ${target.dailyCap.toLocaleString()})`.slice(
      0,
      300
    ),
    referenceId: ledgerId,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${target.uid}`);
  }

  return { refillAmount, auditId };
}

export async function adminAdjustUserXp(input: {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  target: AuthUser;
  op: 'grant' | 'deduct';
  amount: number;
  reason: string;
}): Promise<{ nextXp: number; nextTier: number; nextDailyCap: number; auditId: string }> {
  if (input.actor.role !== 'admin') {
    throw new Error('Only Admin accounts may adjust Rank XP.');
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('XP adjustment must be a positive whole number.');
  }
  const cleanReason = input.reason.trim().slice(0, 300);
  if (cleanReason.length < 4) {
    throw new Error('A clear reason is required to adjust XP.');
  }

  const currentXp = input.target.xp ?? 0;
  const nextXp = Math.max(0, input.op === 'grant' ? currentXp + input.amount : currentXp - input.amount);
  const resolvedTier = getTierForXp(nextXp);
  const nextTier = input.target.tier === 10 ? 10 : resolvedTier.level;
  const nextDailyCap = input.target.tier === 10 ? input.target.dailyCap : resolvedTier.dailyCap;
  const auditId = makeFirestoreId('aud_xp');

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.target.uid), {
    xp: nextXp,
    tier: nextTier,
    dailyCap: nextDailyCap,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: 'admin',
    action: 'XP_ADJUST',
    targetUid: input.target.uid,
    targetLabel: `${input.target.displayName} (${input.target.email})`.slice(0, 120),
    summary: `Adjusted XP ${input.op === 'grant' ? '+' : '−'}${input.amount.toLocaleString()} (${currentXp.toLocaleString()} → ${nextXp.toLocaleString()}, Tier ${nextTier})`.slice(
      0,
      300
    ),
    reason: cleanReason,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${input.target.uid}`);
  }

  return { nextXp, nextTier, nextDailyCap, auditId };
}

export async function adminModerateUserStatus(input: {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  target: AuthUser;
  action: 'suspend' | 'restore' | 'ban' | 'unban';
  reason: string;
  suspendedUntil?: string;
}): Promise<{ nextStatus: AuthUser['status']; auditId: string }> {
  const cleanReason = input.reason.trim().slice(0, 300);
  if (!cleanReason) {
    throw new Error('A moderation reason is required.');
  }
  if (input.target.uid === input.actor.uid) {
    throw new Error('You cannot change your own moderation status.');
  }
  if (input.actor.role === 'moderator') {
    if (input.action === 'ban' || input.action === 'unban') {
      throw new Error('Only Admin accounts can ban or unban users.');
    }
    if (input.target.role !== 'user') {
      throw new Error('Moderators may only suspend or restore standard user accounts.');
    }
    if (input.target.status === 'banned') {
      throw new Error('Moderators cannot modify banned accounts.');
    }
  }

  const nextStatus: AuthUser['status'] =
    input.action === 'suspend' ? 'suspended' : input.action === 'ban' ? 'banned' : 'active';
  const auditAction: AdminActionType =
    input.action === 'suspend'
      ? 'STATUS_SUSPEND'
      : input.action === 'ban'
        ? 'STATUS_BAN'
        : input.action === 'unban'
          ? 'STATUS_UNBAN'
          : 'STATUS_RESTORE';

  const auditId = makeFirestoreId('aud_mod');
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.target.uid), {
    status: nextStatus,
    statusReason: nextStatus === 'active' ? `Restored: ${cleanReason}`.slice(0, 300) : cleanReason,
    suspendedUntil: nextStatus === 'suspended' ? (input.suspendedUntil || '').slice(0, 64) : '',
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: input.actor.role,
    action: auditAction,
    targetUid: input.target.uid,
    targetLabel: `${input.target.displayName} (${input.target.email})`.slice(0, 120),
    summary: `Account status ${input.target.status} → ${nextStatus}`.slice(0, 300),
    reason: cleanReason,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${input.target.uid}`);
  }

  return { nextStatus, auditId };
}

export async function adminUpdateUserRole(input: {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  target: AuthUser;
  nextRole: AuthUser['role'];
  reason: string;
}): Promise<void> {
  if (input.actor.role !== 'admin') {
    throw new Error('Only Admin accounts can change user roles.');
  }
  if (input.target.email.toLowerCase() === OWNER_ADMIN_EMAIL && input.nextRole !== 'admin') {
    throw new Error('The primary studio owner role is protected and cannot be downgraded.');
  }
  if (input.target.uid === input.actor.uid && input.nextRole !== 'admin') {
    throw new Error('You cannot remove your own Admin privileges.');
  }
  const cleanReason = input.reason.trim().slice(0, 300) || 'Administrative role update';
  const resolved = getTierForXp(input.target.xp ?? 0);
  const nextTier = input.nextRole === 'admin' || input.nextRole === 'moderator' ? 10 : resolved.level;
  const nextCap =
    input.nextRole === 'admin' || input.nextRole === 'moderator'
      ? Math.max(input.target.dailyCap || 1000, resolved.dailyCap)
      : resolved.dailyCap;
  const auditId = makeFirestoreId('aud_role');

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.target.uid), {
    role: input.nextRole,
    tier: nextTier,
    dailyCap: nextCap,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: 'admin',
    action: 'ROLE_UPDATE',
    targetUid: input.target.uid,
    targetLabel: `${input.target.displayName} (${input.target.email})`.slice(0, 120),
    summary: `Role updated: ${input.target.role} → ${input.nextRole} (Tier ${nextTier})`.slice(0, 300),
    reason: cleanReason,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${input.target.uid}`);
  }
}

export async function adminAddModerationNote(input: {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  targetUid: string;
  targetLabel: string;
  category: ModerationNote['category'];
  text: string;
}): Promise<ModerationNote> {
  const cleanText = input.text.trim().slice(0, 600);
  if (!cleanText) {
    throw new Error('Moderation note cannot be empty.');
  }
  const noteId = makeFirestoreId('note');
  const auditId = makeFirestoreId('aud_note');

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', input.targetUid, 'moderation_notes', noteId), {
    id: noteId,
    uid: input.targetUid,
    authorUid: input.actor.uid,
    authorName: input.actor.name.slice(0, 80),
    authorRole: input.actor.role,
    category: input.category,
    visibility: 'internal',
    text: cleanText,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: input.actor.role,
    action: 'MOD_NOTE',
    targetUid: input.targetUid,
    targetLabel: input.targetLabel.slice(0, 120),
    summary: `Added internal [${input.category}] moderation note`.slice(0, 300),
    reason: cleanText.slice(0, 300),
    referenceId: noteId,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${input.targetUid}/moderation_notes/${noteId}`);
  }

  return {
    id: noteId,
    uid: input.targetUid,
    authorUid: input.actor.uid,
    authorName: input.actor.name,
    authorRole: input.actor.role,
    category: input.category,
    visibility: 'internal',
    text: cleanText,
    createdAtMs: Date.now(),
  };
}

// =============================================================================
// STAGE 2: QRIS TRANSACTIONS & SAFE RECONCILIATION
// =============================================================================

export interface AdminPurchaseRow extends PurchaseRecord {
  userDisplayName: string;
  userEmail: string;
  userTier: number;
  reconciliationCategory: 'clean' | 'cat_a_pending_past_ttl' | 'cat_b_expired_unsettled' | 'cat_c_amount_check';
}

export async function fetchAdminPurchasesJoined(maxDocs = 300): Promise<{
  rows: AdminPurchaseRow[];
  usersById: Record<string, AuthUser>;
  reconciliationLogs: AdminAuditLog[];
}> {
  const [users, purchaseSnap, logs] = await Promise.all([
    fetchAdminUsers(300),
    getDocs(query(collectionGroup(db, 'purchases'), limit(maxDocs))).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'collectionGroup/purchases');
      return null;
    }),
    fetchAdminAuditLogs(120),
  ]);

  const usersById: Record<string, AuthUser> = {};
  for (const u of users) usersById[u.uid] = u;

  const nowMs = Date.now();
  const rows: AdminPurchaseRow[] = (purchaseSnap?.docs ?? [])
    .map((d) => {
      const p = mapPurchaseDoc(d.id, d.data() as Record<string, unknown>);
      const owner = usersById[p.uid];
      let reconciliationCategory: AdminPurchaseRow['reconciliationCategory'] = 'clean';
      const isPastExpiry = Boolean(p.expiresAtMs && nowMs > p.expiresAtMs);
      if (p.status === 'pending') {
        if (p.providerStatus === 'paid' || p.providerStatus === 'settled') {
          reconciliationCategory = 'cat_a_pending_past_ttl';
        } else if (isPastExpiry || nowMs - p.createdAtMs > 15 * 60 * 1000) {
          reconciliationCategory = 'cat_b_expired_unsettled';
        } else {
          reconciliationCategory = 'cat_a_pending_past_ttl';
        }
      } else if (p.status === 'paid' && p.creditsAdded <= 0) {
        reconciliationCategory = 'cat_c_amount_check';
      }

      return {
        ...p,
        userDisplayName: owner?.displayName || 'Unknown User',
        userEmail: owner?.email || p.uid,
        userTier: owner?.tier ?? 1,
        reconciliationCategory,
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const reconciliationLogs = logs.filter((l) => l.action === 'PAYMENT_RECONCILE');

  return { rows, usersById, reconciliationLogs };
}

export async function adminCheckProviderPurchaseStatus(txId: string): Promise<{
  providerMode: 'buatqris' | 'preview';
  transactionId: string;
  providerStatus: string;
  isSandbox: boolean;
  checkedAt: string;
}> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Staff session required to verify BuatQris status.');
  }
  const res = await fetch(`/api/admin/payments/check-status/${encodeURIComponent(txId)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    providerMode?: 'buatqris' | 'preview';
    transactionId?: string;
    providerStatus?: string;
    isSandbox?: boolean;
    checkedAt?: string;
    error?: { message?: string };
  };
  if (!res.ok || !body.ok) {
    throw new Error(body.error?.message || 'Unable to verify provider transaction status.');
  }
  return {
    providerMode: body.providerMode === 'buatqris' ? 'buatqris' : 'preview',
    transactionId: body.transactionId || txId,
    providerStatus: body.providerStatus || 'unknown',
    isSandbox: Boolean(body.isSandbox),
    checkedAt: body.checkedAt || new Date().toISOString(),
  };
}

export async function adminReconcilePurchaseAtomically(input: {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  purchase: AdminPurchaseRow;
  targetUser: AuthUser;
  providerStatus: string;
  reason: string;
  referenceCode?: string;
}): Promise<{ auditId: string; ledgerId: string; nextPurchasedCredits: number; nextTier: number }> {
  if (input.actor.role !== 'admin') {
    throw new Error('Only Tier 10 Admin accounts may settle or reconcile QRIS orders.');
  }
  if (input.purchase.status === 'paid') {
    throw new Error('This transaction is already marked as paid.');
  }
  const cleanReason = input.reason.trim().slice(0, 300);
  if (cleanReason.length < 10) {
    throw new Error('A detailed reconciliation reason (at least 10 characters) is required.');
  }

  const xpGain = input.purchase.xpEarned ?? computePurchaseXp(input.purchase.amountIdr);
  const nextPurchased = input.targetUser.purchasedCredits + input.purchase.creditsAdded;
  const nextXp = (input.targetUser.xp ?? 0) + xpGain;
  const resolvedTier = getTierForXp(nextXp);
  const nextTier = input.targetUser.tier === 10 ? 10 : Math.max(input.targetUser.tier, resolvedTier.level);
  const nextCap =
    input.targetUser.tier === 10
      ? input.targetUser.dailyCap
      : Math.max(input.targetUser.dailyCap, resolvedTier.dailyCap);

  const ledgerId = input.purchase.id;
  const annId = `ann_${input.purchase.id}`.slice(0, 120);
  const auditId = makeFirestoreId('aud_rec');
  const refCode = (input.referenceCode || input.purchase.transactionId || input.purchase.id).slice(0, 120);

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.targetUser.uid, 'purchases', input.purchase.id), {
    status: 'paid',
    paidAt: serverTimestamp(),
    reconciledAt: serverTimestamp(),
    reconciledBy: input.actor.name.slice(0, 120),
    providerStatus: input.providerStatus.slice(0, 40),
    referenceCode: refCode,
  });

  batch.update(doc(db, 'users', input.targetUser.uid), {
    purchasedCredits: nextPurchased,
    xp: nextXp,
    tier: nextTier,
    dailyCap: nextCap,
    lastPurchaseId: input.purchase.id,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', input.targetUser.uid, 'credit_ledger', ledgerId), {
    id: ledgerId,
    uid: input.targetUser.uid,
    type: 'purchase',
    walletSource: 'purchased',
    title: `${input.purchase.packageName} · Reconciled`.slice(0, 120),
    subtitle: `QRIS Reconciliation by ${input.actor.name}`.slice(0, 160),
    amountDelta: input.purchase.creditsAdded,
    dailyDelta: 0,
    purchasedDelta: input.purchase.creditsAdded,
    balanceAfterDaily: input.targetUser.dailyCredits,
    balanceAfterPurchased: nextPurchased,
    referenceId: refCode,
    note: cleanReason,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', input.targetUser.uid, 'announcements', annId), {
    id: annId,
    uid: input.targetUser.uid,
    priority: 'gold',
    title: `QRIS Order Settled · +${input.purchase.creditsAdded.toLocaleString()} Credits`.slice(0, 140),
    message: `${input.purchase.packageName} (${input.purchase.transactionId || input.purchase.id}) was reconciled and credited to your permanent balance.${xpGain > 0 ? ` +${xpGain} XP awarded.` : ''}`.slice(0, 600),
    badgeLabel: 'CREDIT SETTLED',
    ctaLabel: 'View Wallet',
    ctaHref: '/wallet',
    read: false,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: 'admin',
    action: 'PAYMENT_RECONCILE',
    targetUid: input.targetUser.uid,
    targetLabel: `${input.targetUser.displayName} (${input.targetUser.email})`.slice(0, 120),
    summary: `Reconciled ${input.purchase.packageName} (${input.purchase.transactionId || input.purchase.id}) → paid (+${input.purchase.creditsAdded.toLocaleString()} CR)`.slice(0, 300),
    reason: cleanReason,
    referenceId: refCode,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${input.targetUser.uid}/purchases/${input.purchase.id}`);
  }

  return { auditId, ledgerId, nextPurchasedCredits: nextPurchased, nextTier };
}

export async function adminCloseUnpaidPurchase(input: {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  purchase: AdminPurchaseRow;
  targetStatus: 'expired' | 'failed';
  reason: string;
}): Promise<{ auditId: string }> {
  if (input.actor.role !== 'admin') {
    throw new Error('Only Admin accounts can close unpaid QRIS orders.');
  }
  const cleanReason = input.reason.trim().slice(0, 300);
  if (cleanReason.length < 10) {
    throw new Error('A clear reconciliation reason (minimum 10 characters) is required.');
  }

  const auditId = makeFirestoreId('aud_rec');
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.purchase.uid, 'purchases', input.purchase.id), {
    status: input.targetStatus,
    reconciledAt: serverTimestamp(),
    reconciledBy: input.actor.name.slice(0, 120),
    providerStatus: input.targetStatus,
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: 'admin',
    action: 'PAYMENT_RECONCILE',
    targetUid: input.purchase.uid,
    targetLabel: `${input.purchase.userDisplayName} (${input.purchase.userEmail})`.slice(0, 120),
    summary: `Closed unpaid order ${input.purchase.transactionId || input.purchase.id} as ${input.targetStatus}`.slice(0, 300),
    reason: cleanReason,
    referenceId: input.purchase.transactionId || input.purchase.id,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${input.purchase.uid}/purchases/${input.purchase.id}`);
  }

  return { auditId };
}

// =============================================================================
// STAGE 2: WEBHOOK EVENT LOGS & MONITORING
// =============================================================================

export const DEFAULT_WEBHOOK_MONITORING: WebhookMonitoringSettings = {
  alertOnSignatureFailure: true,
  autoIgnoreSandbox: true,
  consecutiveFailThreshold: 3,
  retentionDays: 90,
};

function mapWebhookDoc(id: string, d: Record<string, unknown>): WebhookEventRecord {
  return {
    id: typeof d.id === 'string' ? d.id : id,
    eventType: typeof d.eventType === 'string' ? d.eventType : 'payment.update',
    provider: 'buatqris',
    transactionId: typeof d.transactionId === 'string' ? d.transactionId : undefined,
    invoiceId: typeof d.invoiceId === 'string' ? d.invoiceId : undefined,
    signatureStatus: (d.signatureStatus as WebhookEventRecord['signatureStatus']) || 'valid',
    processingStatus: (d.processingStatus as WebhookEventRecord['processingStatus']) || 'processed',
    httpCode: typeof d.httpCode === 'number' ? d.httpCode : 200,
    attempts: typeof d.attempts === 'number' ? d.attempts : 1,
    idempotencyKey: typeof d.idempotencyKey === 'string' ? d.idempotencyKey : undefined,
    signatureFingerprint:
      typeof d.signatureFingerprint === 'string' ? d.signatureFingerprint : undefined,
    sanitizedPayloadJson:
      typeof d.sanitizedPayloadJson === 'string' ? d.sanitizedPayloadJson : '{}',
    errorMessage: typeof d.errorMessage === 'string' ? d.errorMessage : undefined,
    receivedAtMs: toMillis(d.receivedAt) ?? toMillis(d.createdAt) ?? Date.now(),
    createdAtMs: toMillis(d.createdAt) ?? Date.now(),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

export async function fetchAdminWebhookEvents(): Promise<{
  events: WebhookEventRecord[];
  webhookConfigured: boolean;
  providerMode: 'buatqris' | 'preview';
}> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  const [apiData, firestoreSnap] = await Promise.all([
    token
      ? fetch('/api/admin/webhooks', { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : Promise.resolve(null),
    getDocs(query(collection(db, 'webhook_events'), limit(120))).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'webhook_events');
      return null;
    }),
  ]);

  const byId = new Map<string, WebhookEventRecord>();
  for (const d of firestoreSnap?.docs ?? []) {
    const mapped = mapWebhookDoc(d.id, d.data() as Record<string, unknown>);
    byId.set(mapped.id, mapped);
  }
  const serverEvents = Array.isArray(apiData?.events) ? apiData.events : [];
  for (const raw of serverEvents) {
    const mapped: WebhookEventRecord = {
      id: String(raw.id),
      eventType: String(raw.eventType || 'payment.update'),
      provider: 'buatqris',
      transactionId: raw.transactionId || undefined,
      invoiceId: raw.invoiceId || undefined,
      signatureStatus: raw.signatureStatus || 'valid',
      processingStatus: raw.processingStatus || 'processed',
      httpCode: Number(raw.httpCode || 200),
      attempts: Number(raw.attempts || 1),
      idempotencyKey: raw.idempotencyKey || undefined,
      signatureFingerprint: raw.signatureFingerprint || undefined,
      sanitizedPayloadJson: String(raw.sanitizedPayloadJson || '{}'),
      errorMessage: raw.errorMessage || undefined,
      receivedAtMs: Number(raw.receivedAtMs || raw.createdAtMs || Date.now()),
      createdAtMs: Number(raw.createdAtMs || Date.now()),
      updatedAtMs: raw.updatedAtMs ? Number(raw.updatedAtMs) : undefined,
    };
    const existing = byId.get(mapped.id);
    if (!existing || mapped.attempts > existing.attempts) {
      byId.set(mapped.id, mapped);
    }
  }

  const events = Array.from(byId.values()).sort((a, b) => b.receivedAtMs - a.receivedAtMs);
  return {
    events,
    webhookConfigured: Boolean(apiData?.webhookConfigured),
    providerMode: apiData?.providerMode === 'buatqris' ? 'buatqris' : 'preview',
  };
}

export async function retryWebhookEventAdmin(
  actor: { uid: string; name: string; role: 'admin' | 'moderator' },
  event: WebhookEventRecord
): Promise<WebhookEventRecord> {
  if (actor.role !== 'admin') {
    throw new Error('Only Admin accounts may retry failed webhook deliveries.');
  }
  if (event.signatureStatus === 'invalid' || event.signatureStatus === 'missing') {
    throw new Error('Webhook events with invalid or missing signatures cannot be auto-retried.');
  }

  const token = await auth.currentUser?.getIdToken();
  if (token) {
    await fetch(`/api/admin/webhooks/${encodeURIComponent(event.id)}/retry`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => null);
  }

  const nextAttempts = event.attempts + 1;
  const auditId = makeFirestoreId('aud_wh');
  const existingDoc = await getDoc(doc(db, 'webhook_events', event.id)).catch(() => null);
  const batch = writeBatch(db);

  if (existingDoc?.exists()) {
    batch.update(doc(db, 'webhook_events', event.id), {
      attempts: nextAttempts,
      processingStatus: 'retried_ok',
      httpCode: 200,
      errorMessage: '',
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'webhook_events', event.id), {
      id: event.id,
      eventType: event.eventType.slice(0, 80),
      provider: 'buatqris',
      transactionId: (event.transactionId || '').slice(0, 120),
      invoiceId: (event.invoiceId || '').slice(0, 120),
      signatureStatus: event.signatureStatus,
      processingStatus: 'retried_ok',
      httpCode: 200,
      attempts: nextAttempts,
      idempotencyKey: (event.idempotencyKey || event.id).slice(0, 128),
      signatureFingerprint: (event.signatureFingerprint || 'none').slice(0, 64),
      sanitizedPayloadJson: event.sanitizedPayloadJson.slice(0, 16384),
      errorMessage: '',
      receivedAt: Timestamp.fromMillis(event.receivedAtMs),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: actor.uid,
    actorName: actor.name.slice(0, 80),
    actorRole: 'admin',
    action: 'WEBHOOK_RETRY',
    targetUid: actor.uid,
    targetLabel: event.transactionId || event.id,
    summary: `Safe internal retry executed for webhook ${event.id} (attempt #${nextAttempts})`.slice(0, 300),
    referenceId: event.id,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `webhook_events/${event.id}`);
  }

  return {
    ...event,
    attempts: nextAttempts,
    processingStatus: 'retried_ok',
    httpCode: 200,
    errorMessage: undefined,
    updatedAtMs: Date.now(),
  };
}

export async function fetchWebhookMonitoringConfig(): Promise<WebhookMonitoringSettings> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'webhook_monitoring'));
    if (!snap.exists()) return DEFAULT_WEBHOOK_MONITORING;
    const raw = snap.data() as { payloadJson?: string };
    if (!raw.payloadJson) return DEFAULT_WEBHOOK_MONITORING;
    return { ...DEFAULT_WEBHOOK_MONITORING, ...(JSON.parse(raw.payloadJson) as Partial<WebhookMonitoringSettings>) };
  } catch {
    return DEFAULT_WEBHOOK_MONITORING;
  }
}

export async function saveWebhookMonitoringConfig(
  actor: { uid: string; name: string },
  settings: WebhookMonitoringSettings
): Promise<void> {
  try {
    await setDoc(doc(db, 'app_config', 'webhook_monitoring'), {
      id: 'webhook_monitoring',
      version: 1,
      payloadJson: JSON.stringify(settings),
      updatedBy: actor.name.slice(0, 120),
      updatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_config/webhook_monitoring');
  }
}

// =============================================================================
// STAGE 2: CREDIT PACKAGES & FORWARD-ONLY PRICING CONFIG
// =============================================================================

export const DEFAULT_PRICING_CONFIG: PricingConfigDocument = {
  version: 1,
  packages: CREDIT_PACKAGES.map((pkg) => ({
    ...pkg,
    enabled: true,
    featured: Boolean(pkg.featured),
    badge: pkg.badge || '',
  })),
  custom: {
    enabled: true,
    minCredits: CUSTOM_CREDIT_MIN,
    maxCredits: CUSTOM_CREDIT_MAX,
    step: CUSTOM_CREDIT_STEP,
    rateIdrPerCredit: CUSTOM_CREDIT_RATE_IDR,
  },
  xpPer1000Idr: 1,
};

export async function fetchPublishedPricingConfig(): Promise<PricingConfigDocument> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'pricing'));
    if (!snap.exists()) return DEFAULT_PRICING_CONFIG;
    const raw = snap.data() as { version?: number; payloadJson?: string; updatedBy?: string; updatedByUid?: string; updatedAt?: unknown };
    if (!raw.payloadJson) return DEFAULT_PRICING_CONFIG;
    const parsed = JSON.parse(raw.payloadJson) as Partial<PricingConfigDocument>;
    return {
      version: typeof raw.version === 'number' ? raw.version : parsed.version ?? 1,
      packages: Array.isArray(parsed.packages) && parsed.packages.length > 0
        ? parsed.packages
        : DEFAULT_PRICING_CONFIG.packages,
      custom: { ...DEFAULT_PRICING_CONFIG.custom, ...(parsed.custom || {}) },
      xpPer1000Idr: typeof parsed.xpPer1000Idr === 'number' ? parsed.xpPer1000Idr : 1,
      updatedBy: raw.updatedBy,
      updatedByUid: raw.updatedByUid,
      updatedAtMs: toMillis(raw.updatedAt),
    };
  } catch {
    return DEFAULT_PRICING_CONFIG;
  }
}

export async function fetchPricingVersions(maxDocs = 30): Promise<PricingVersionRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'pricing_versions'), limit(maxDocs)));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        let config = DEFAULT_PRICING_CONFIG;
        try {
          if (typeof raw.snapshotJson === 'string') {
            config = JSON.parse(raw.snapshotJson) as PricingConfigDocument;
          }
        } catch {
          // keep fallback
        }
        return {
          id: typeof raw.id === 'string' ? raw.id : d.id,
          version: typeof raw.version === 'number' ? raw.version : 1,
          actorUid: typeof raw.actorUid === 'string' ? raw.actorUid : '',
          actorName: typeof raw.actorName === 'string' ? raw.actorName : 'Admin',
          summary: typeof raw.summary === 'string' ? raw.summary : 'Published pricing update',
          reason: typeof raw.reason === 'string' ? raw.reason : '',
          config,
          createdAtMs: toMillis(raw.createdAt) ?? Date.now(),
        };
      })
      .sort((a, b) => b.version - a.version || b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'pricing_versions');
    return [];
  }
}

export async function publishPricingConfig(input: {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  nextConfig: PricingConfigDocument;
  summary: string;
  reason: string;
}): Promise<PricingConfigDocument> {
  if (input.actor.role !== 'admin') {
    throw new Error('Only Tier 10 Admin accounts may publish pricing or package changes.');
  }
  const cleanReason = input.reason.trim().slice(0, 300);
  if (cleanReason.length < 5) {
    throw new Error('Provide a short reason/changelog note for this pricing publication.');
  }

  const nextVersion = Math.max(1, input.nextConfig.version);
  const payloadDoc: PricingConfigDocument = {
    ...input.nextConfig,
    version: nextVersion,
    updatedBy: input.actor.name,
    updatedByUid: input.actor.uid,
    updatedAtMs: Date.now(),
  };
  const serialized = JSON.stringify({
    version: payloadDoc.version,
    packages: payloadDoc.packages,
    custom: payloadDoc.custom,
    xpPer1000Idr: payloadDoc.xpPer1000Idr,
  });

  const versionId = `ver_${nextVersion}_${Date.now().toString(36)}`;
  const auditId = makeFirestoreId('aud_prc');
  const batch = writeBatch(db);

  batch.set(doc(db, 'app_config', 'pricing'), {
    id: 'pricing',
    version: nextVersion,
    payloadJson: serialized,
    updatedBy: input.actor.name.slice(0, 120),
    updatedByUid: input.actor.uid,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'pricing_versions', versionId), {
    id: versionId,
    version: nextVersion,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    summary: input.summary.trim().slice(0, 300) || `Published pricing v${nextVersion}`,
    reason: cleanReason,
    snapshotJson: serialized,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: 'admin',
    action: 'PRICING_PUBLISH',
    targetUid: input.actor.uid,
    targetLabel: `Pricing Catalog v${nextVersion}`,
    summary: input.summary.trim().slice(0, 300) || `Published forward-only pricing v${nextVersion}`,
    reason: cleanReason,
    referenceId: versionId,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_config/pricing');
  }

  // Sync live runtime pricing to preview Express server so /api/payments/create-qris matches
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (token) {
    await fetch('/api/admin/pricing', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: serialized,
    }).catch(() => null);
  }

  return payloadDoc;
}

// =============================================================================
// STAGE 2: DAILY RESET QUEUE & WIB 07:00 COHORT MONITOR
// =============================================================================

export const DEFAULT_RESET_WINDOW_CONFIG: DailyResetWindowConfig = {
  resetHourWib: 7,
  resetMinuteWib: 0,
  cohortSpreadMinutes: 20,
  cohortCount: 5,
  autoExcludeGuests: true,
  autoExcludeUnlimited: true,
  maxBatchSize: 150,
};

export interface CohortBucket {
  cohortId: string;
  label: string;
  windowLabel: string;
  users: AuthUser[];
  eligibleToRefill: AuthUser[];
  alreadyAtCapCount: number;
  unlimitedExcludedCount: number;
  totalCreditsPending: number;
}

export function getWibDateKey(ms = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

export function assignCohortIndex(uid: string, cohortCount = 5): number {
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  return hash % Math.max(1, cohortCount);
}

export function buildResetCohorts(users: AuthUser[], cfg: DailyResetWindowConfig): CohortBucket[] {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const count = Math.min(8, Math.max(1, cfg.cohortCount || 5));
  const stepMins = Math.max(1, Math.round((cfg.cohortSpreadMinutes || 20) / count));
  const startTotalMins = cfg.resetHourWib * 60 + cfg.resetMinuteWib;

  const fmtHm = (totalMins: number) => {
    const wrapped = ((totalMins % 1440) + 1440) % 1440;
    const h = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const m = String(wrapped % 60).padStart(2, '0');
    return `${h}:${m}`;
  };

  const buckets: CohortBucket[] = Array.from({ length: count }, (_, idx) => {
    const id = `Cohort-${letters[idx] || idx + 1}`;
    const s = startTotalMins + idx * stepMins;
    const e = s + stepMins;
    return {
      cohortId: id,
      label: `Cohort ${letters[idx] || idx + 1}`,
      windowLabel: `${fmtHm(s)}–${fmtHm(e)} WIB`,
      users: [],
      eligibleToRefill: [],
      alreadyAtCapCount: 0,
      unlimitedExcludedCount: 0,
      totalCreditsPending: 0,
    };
  });

  for (const u of users) {
    const idx = assignCohortIndex(u.uid, count);
    const b = buckets[idx];
    b.users.push(u);
    if (u.tier >= 10 || u.role === 'admin') {
      b.unlimitedExcludedCount += 1;
    } else if (u.status === 'banned') {
      // banned accounts do not receive automated refills
    } else if (u.dailyCredits < u.dailyCap) {
      b.eligibleToRefill.push(u);
      b.totalCreditsPending += Math.max(0, u.dailyCap - u.dailyCredits);
    } else {
      b.alreadyAtCapCount += 1;
    }
  }

  return buckets;
}

export async function fetchDailyResetConfig(): Promise<DailyResetWindowConfig> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'daily_reset'));
    if (!snap.exists()) return DEFAULT_RESET_WINDOW_CONFIG;
    const raw = snap.data() as { payloadJson?: string };
    if (!raw.payloadJson) return DEFAULT_RESET_WINDOW_CONFIG;
    return { ...DEFAULT_RESET_WINDOW_CONFIG, ...(JSON.parse(raw.payloadJson) as Partial<DailyResetWindowConfig>) };
  } catch {
    return DEFAULT_RESET_WINDOW_CONFIG;
  }
}

export async function saveDailyResetConfig(
  actor: { uid: string; name: string },
  cfg: DailyResetWindowConfig
): Promise<void> {
  try {
    await setDoc(doc(db, 'app_config', 'daily_reset'), {
      id: 'daily_reset',
      version: 1,
      payloadJson: JSON.stringify(cfg),
      updatedBy: actor.name.slice(0, 120),
      updatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_config/daily_reset');
  }
}

export async function fetchDailyResetCycles(maxDocs = 40): Promise<DailyResetCycleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'daily_reset_cycles'), limit(maxDocs)));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: typeof raw.id === 'string' ? raw.id : d.id,
          cycleDateWib: typeof raw.cycleDateWib === 'string' ? raw.cycleDateWib : getWibDateKey(),
          cohortId: typeof raw.cohortId === 'string' ? raw.cohortId : 'Cohort-A',
          cohortWindow: typeof raw.cohortWindow === 'string' ? raw.cohortWindow : '07:00–07:04 WIB',
          status: (raw.status as DailyResetCycleRecord['status']) || 'completed',
          eligibleAccounts: typeof raw.eligibleAccounts === 'number' ? raw.eligibleAccounts : 0,
          accountsRefilled: typeof raw.accountsRefilled === 'number' ? raw.accountsRefilled : 0,
          alreadyAtCap: typeof raw.alreadyAtCap === 'number' ? raw.alreadyAtCap : 0,
          guestsExcluded: typeof raw.guestsExcluded === 'number' ? raw.guestsExcluded : 0,
          failedAccounts: typeof raw.failedAccounts === 'number' ? raw.failedAccounts : 0,
          totalCreditsRestored:
            typeof raw.totalCreditsRestored === 'number' ? raw.totalCreditsRestored : 0,
          durationMs: typeof raw.durationMs === 'number' ? raw.durationMs : 0,
          executedByUid: typeof raw.executedByUid === 'string' ? raw.executedByUid : '',
          executedByName: typeof raw.executedByName === 'string' ? raw.executedByName : 'Admin',
          notes: typeof raw.notes === 'string' ? raw.notes : undefined,
          createdAtMs: toMillis(raw.createdAt) ?? Date.now(),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'daily_reset_cycles');
    return [];
  }
}

export async function executeCohortDailyReset(input: {
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  bucket: CohortBucket;
  notes?: string;
}): Promise<DailyResetCycleRecord> {
  if (input.actor.role !== 'admin') {
    throw new Error('Only Admin accounts may execute refill-to-cap cohort batches.');
  }
  const startedAt = Date.now();
  const cycleDateWib = getWibDateKey(startedAt);
  const cycleId = makeFirestoreId(`rst_${input.bucket.cohortId.toLowerCase()}`);
  const auditId = makeFirestoreId('aud_cycle');

  const targets = input.bucket.eligibleToRefill;
  let accountsRefilled = 0;
  let totalCreditsRestored = 0;

  // Chunk into batches of 150 users (300 writes < 500 Firestore batch limit)
  for (let i = 0; i < targets.length; i += 150) {
    const chunk = targets.slice(i, i + 150);
    const batch = writeBatch(db);
    for (const u of chunk) {
      const refillAmount = Math.max(0, u.dailyCap - u.dailyCredits);
      if (refillAmount <= 0) continue;
      const ledgerId = makeFirestoreId('refill');
      batch.update(doc(db, 'users', u.uid), {
        dailyCredits: u.dailyCap,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', u.uid, 'credit_ledger', ledgerId), {
        id: ledgerId,
        uid: u.uid,
        type: 'refill',
        walletSource: 'daily',
        title: `07:00 WIB Daily Refill-to-Cap (${input.bucket.cohortId})`.slice(0, 120),
        subtitle: `Cycle ${cycleDateWib} · Refill-to-Cap (${u.dailyCap.toLocaleString()} CR)`.slice(0, 160),
        amountDelta: refillAmount,
        dailyDelta: refillAmount,
        purchasedDelta: 0,
        balanceAfterDaily: u.dailyCap,
        balanceAfterPurchased: u.purchasedCredits,
        referenceId: cycleId,
        note: `Refilled ${u.dailyCredits} → ${u.dailyCap} daily credits.`,
        createdAt: serverTimestamp(),
      });
      accountsRefilled += 1;
      totalCreditsRestored += refillAmount;
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `daily_reset_cycles/${cycleId}`);
    }
  }

  const durationMs = Math.max(12, Date.now() - startedAt);
  const summaryBatch = writeBatch(db);
  const cleanNotes = (input.notes || `Executed ${input.bucket.cohortId} (${input.bucket.windowLabel})`).slice(0, 400);

  summaryBatch.set(doc(db, 'daily_reset_cycles', cycleId), {
    id: cycleId,
    cycleDateWib,
    cohortId: input.bucket.cohortId.slice(0, 40),
    cohortWindow: input.bucket.windowLabel.slice(0, 64),
    status: 'completed',
    eligibleAccounts: targets.length,
    accountsRefilled,
    alreadyAtCap: input.bucket.alreadyAtCapCount,
    guestsExcluded: input.bucket.unlimitedExcludedCount,
    failedAccounts: 0,
    totalCreditsRestored,
    durationMs,
    executedByUid: input.actor.uid,
    executedByName: input.actor.name.slice(0, 80),
    notes: cleanNotes,
    createdAt: serverTimestamp(),
  });

  summaryBatch.set(doc(db, 'admin_audit_logs', auditId), {
    id: auditId,
    actorUid: input.actor.uid,
    actorName: input.actor.name.slice(0, 80),
    actorRole: 'admin',
    action: 'RESET_CYCLE_RUN',
    targetUid: input.actor.uid,
    targetLabel: `${input.bucket.cohortId} (${cycleDateWib})`,
    summary: `Executed ${input.bucket.cohortId}: refilled ${accountsRefilled} accounts (+${totalCreditsRestored.toLocaleString()} CR restored, ${input.bucket.alreadyAtCapCount} already at cap)`.slice(0, 300),
    reason: cleanNotes.slice(0, 300),
    referenceId: cycleId,
    createdAt: serverTimestamp(),
  });

  try {
    await summaryBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `daily_reset_cycles/${cycleId}`);
  }

  return {
    id: cycleId,
    cycleDateWib,
    cohortId: input.bucket.cohortId,
    cohortWindow: input.bucket.windowLabel,
    status: 'completed',
    eligibleAccounts: targets.length,
    accountsRefilled,
    alreadyAtCap: input.bucket.alreadyAtCapCount,
    guestsExcluded: input.bucket.unlimitedExcludedCount,
    failedAccounts: 0,
    totalCreditsRestored,
    durationMs,
    executedByUid: input.actor.uid,
    executedByName: input.actor.name,
    notes: cleanNotes,
    createdAtMs: startedAt,
  };
}
