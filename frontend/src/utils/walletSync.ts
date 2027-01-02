import type { AuthUser } from '@/types/auth';

/**
 * Merges the authoritative `users/{uid}` wallet fields into the cached profile.
 *
 * Credit charges and refunds are written by the Worker, so the client must re-read the
 * user document instead of guessing a new balance from the AI metadata.
 */

type WalletSnapshotKey =
  | 'dailyCredits'
  | 'purchasedCredits'
  | 'dailyCap'
  | 'tier'
  | 'xp';

function readNonNegativeNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  return Math.floor(value);
}

export function readWalletSnapshot(
  raw: Record<string, unknown>
): Partial<Pick<AuthUser, WalletSnapshotKey>> {
  const snapshot: Partial<Pick<AuthUser, WalletSnapshotKey>> = {};
  for (const key of [
    'dailyCredits',
    'purchasedCredits',
    'dailyCap',
    'tier',
    'xp',
  ] as const) {
    const value = readNonNegativeNumber(raw[key]);
    if (value !== undefined) snapshot[key] = value;
  }
  return snapshot;
}

export function mergeAuthoritativeWallet(
  profile: AuthUser,
  raw: Record<string, unknown>
): AuthUser {
  const snapshot = readWalletSnapshot(raw);
  let changed = false;

  for (const key of Object.keys(snapshot) as WalletSnapshotKey[]) {
    if (profile[key] !== snapshot[key]) {
      changed = true;
      break;
    }
  }

  if (!changed) return profile;
  return { ...profile, ...snapshot };
}
