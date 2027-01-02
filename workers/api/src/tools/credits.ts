import { TOOL_ERROR_CODES } from '@nyrven/tools-contract';
import { ToolsError } from './errors';
import type { CreditInfo, CreditLedgerDoc, UserProfileDoc, WalletSource } from './types';

export interface CreditDeduction {
  unlimited: boolean;
  cost: number;
  charged: number;
  walletSource: WalletSource | 'unlimited';
  dailyUsed: number;
  purchasedUsed: number;
  nextDaily: number;
  nextPurchased: number;
  ledgerEntry: CreditLedgerDoc | null;
}

export interface CreditRefund {
  amount: number;
  walletSource: WalletSource;
  dailyDelta: number;
  purchasedDelta: number;
  nextDaily: number;
  nextPurchased: number;
  ledgerEntry: CreditLedgerDoc;
}

function safeNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function safeNonNegativeInt(value: unknown, fallback: number): number {
  return Math.max(0, Math.floor(safeNumber(value, fallback)));
}

export function isUnlimitedUser(user: UserProfileDoc): boolean {
  const role = typeof user.role === 'string' ? user.role.toLowerCase() : '';
  if (role === 'admin' || role === 'moderator') return true;
  return safeNumber(user.tier, 0) >= 10;
}

export function assertUserCanProcess(user: UserProfileDoc | null): UserProfileDoc {
  if (!user) {
    throw new ToolsError(
      TOOL_ERROR_CODES.USER_PROFILE_NOT_FOUND,
      404,
      'Your NYRVEN account profile could not be found.'
    );
  }
  const status = typeof user.status === 'string' ? user.status : 'active';
  if (status !== 'active') {
    throw new ToolsError(
      TOOL_ERROR_CODES.ACCOUNT_RESTRICTED,
      403,
      'This account is restricted and cannot run server tools.'
    );
  }
  return user;
}

export function computeCreditDeduction(params: {
  uid: string;
  user: UserProfileDoc;
  cost: number;
  jobId: string;
  toolId: string;
  toolName: string;
  subtitle: string;
  nowMs: number;
}): CreditDeduction {
  const { uid, user, jobId, toolId, toolName, subtitle, nowMs } = params;
  const cost = Math.max(0, Math.floor(params.cost));
  const currentDaily = safeNonNegativeInt(user.dailyCredits, 0);
  const currentPurchased = safeNonNegativeInt(user.purchasedCredits, 0);

  if (isUnlimitedUser(user)) {
    return {
      unlimited: true,
      cost,
      charged: 0,
      walletSource: 'unlimited',
      dailyUsed: 0,
      purchasedUsed: 0,
      nextDaily: currentDaily,
      nextPurchased: currentPurchased,
      ledgerEntry: null,
    };
  }

  if (cost === 0) {
    return {
      unlimited: false,
      cost: 0,
      charged: 0,
      walletSource: 'daily',
      dailyUsed: 0,
      purchasedUsed: 0,
      nextDaily: currentDaily,
      nextPurchased: currentPurchased,
      ledgerEntry: null,
    };
  }

  if (currentDaily + currentPurchased < cost) {
    throw new ToolsError(
      TOOL_ERROR_CODES.INSUFFICIENT_CREDITS,
      402,
      `Not enough credits. This tool needs ${cost} credits, but your balance is ${
        currentDaily + currentPurchased
      }.`
    );
  }

  const dailyUsed = Math.min(currentDaily, cost);
  const purchasedUsed = cost - dailyUsed;
  const walletSource: WalletSource =
    dailyUsed > 0 && purchasedUsed > 0 ? 'mixed' : purchasedUsed > 0 ? 'purchased' : 'daily';
  const nextDaily = currentDaily - dailyUsed;
  const nextPurchased = currentPurchased - purchasedUsed;
  const ledgerId = `spend_${jobId}`;

  return {
    unlimited: false,
    cost,
    charged: cost,
    walletSource,
    dailyUsed,
    purchasedUsed,
    nextDaily,
    nextPurchased,
    ledgerEntry: {
      id: ledgerId,
      uid,
      type: 'spend',
      walletSource,
      title: `Tool Run: ${toolName}`.slice(0, 120),
      subtitle: subtitle.slice(0, 160),
      toolId,
      amountDelta: -cost,
      dailyDelta: dailyUsed > 0 ? -dailyUsed : 0,
      purchasedDelta: purchasedUsed > 0 ? -purchasedUsed : 0,
      balanceAfterDaily: nextDaily,
      balanceAfterPurchased: nextPurchased,
      referenceId: jobId,
      createdAt: new Date(nowMs),
    },
  };
}

/**
 * Mirrors the existing admin refund policy: daily wallet amounts are restored
 * up to the user's daily cap and any overflow goes to purchased credits.
 */
export type RefundableCreditJob = {
  id: string;
  uid: string;
  toolName: string;
  toolId: string;
  credit: Pick<CreditInfo, 'charged' | 'walletSource'>;
};

export function computeCreditRefund(params: {
  user: UserProfileDoc;
  job: RefundableCreditJob;
  reason: string;
  nowMs: number;
}): CreditRefund | null {
  const { user, job, reason, nowMs } = params;
  const amount = Math.max(0, Math.floor(job.credit.charged));
  if (amount <= 0) return null;

  const dailyCap = Math.max(0, Math.floor(safeNumber(user.dailyCap, 1000)));
  const currentDaily = safeNonNegativeInt(user.dailyCredits, 0);
  const currentPurchased = safeNonNegativeInt(user.purchasedCredits, 0);

  let dailyDelta = 0;
  let purchasedDelta = 0;
  let walletSource: WalletSource;

  if (job.credit.walletSource === 'daily') {
    const targetDaily = Math.min(dailyCap, currentDaily + amount);
    dailyDelta = Math.max(0, targetDaily - currentDaily);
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
  const ledgerId = `refund_${job.id}`;

  return {
    amount,
    walletSource,
    dailyDelta,
    purchasedDelta,
    nextDaily,
    nextPurchased,
    ledgerEntry: {
      id: ledgerId,
      uid: job.uid,
      type: 'refund',
      walletSource,
      title: `Refund: ${job.toolName}`.slice(0, 120),
      subtitle: 'Automatic refund after tool run failure',
      toolId: job.toolId,
      amountDelta: amount,
      dailyDelta,
      purchasedDelta,
      balanceAfterDaily: nextDaily,
      balanceAfterPurchased: nextPurchased,
      referenceId: job.id,
      note: reason.slice(0, 300),
      createdAt: new Date(nowMs),
    },
  };
}
