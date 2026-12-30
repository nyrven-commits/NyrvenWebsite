import type { ImageSettings, ServerToolId } from '@nyrven/tools-contract';

export type WalletSource = 'daily' | 'purchased' | 'mixed';
export type CreditState = 'reserved' | 'settled' | 'refunded' | 'none';

export type JobStatus =
  | 'queued'
  | 'claimed'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface UserProfileDoc {
  uid?: string;
  email?: string;
  displayName?: string;
  role?: string;
  tier?: number;
  status?: string;
  dailyCredits?: number;
  dailyCap?: number;
  purchasedCredits?: number;
  updatedAt?: Date;
  [key: string]: unknown;
}

export interface UserToolsStateDoc {
  uid: string;
  activeUploads: Array<{ uploadId: string; expiresAtMs: number }>;
  activeJobs: string[];
  updatedAtMs: number;
}

export interface UploadDoc {
  id: string;
  uid: string;
  toolId: ServerToolId;
  slot: number;
  objectKey: string;
  originalName: string;
  declaredMime: string;
  declaredSize: number;
  contentType: string;
  status: 'created' | 'consumed';
  createdAtMs: number;
  expiresAtMs: number;
  consumedAtMs?: number | null;
  jobId?: string | null;
}

export interface CreditInfo {
  cost: number;
  charged: number;
  walletSource: WalletSource | 'unlimited';
  dailyUsed: number;
  purchasedUsed: number;
  ledgerId: string | null;
  state: CreditState;
}

export interface JobOutputDoc {
  objectKey: string;
  filename: string;
  ext: string;
  mime: string;
  size: number;
  width: number;
  height: number;
}

export interface JobError {
  code: string;
  message: string;
  retryable?: boolean;
}

export interface ToolJobDoc {
  id: string;
  uid: string;
  toolId: ServerToolId;
  toolName: string;
  module: 'image';
  sourceFormat: string;
  outputFormat: string;
  status: JobStatus;
  progress: number;
  stage: string;
  attempts: number;
  maxAttempts: number;
  timeoutMs: number;
  settings: ImageSettings;
  input: {
    uploadId: string;
    objectKey: string;
    originalName: string;
    size: number;
    mimeHint: string;
  };
  outputObjectKey: string;
  outputFilename: string;
  output: JobOutputDoc | null;
  credit: CreditInfo;
  xpReward: number;
  claimedBy: string | null;
  leaseId: string | null;
  leaseExpiresAtMs: number | null;
  lastError: JobError | null;
  error: JobError | null;
  refunded: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  completedAtMs: number | null;
  expiresAtMs: number;
}

export interface QueueDoc {
  jobId: string;
  toolId: string;
  uid: string;
  availableAtMs: number;
  createdAtMs: number;
}

export interface IdempotencyDoc {
  uid: string;
  keyHash: string;
  jobId: string;
  toolId: string;
  requestFingerprint: string;
  createdAtMs: number;
}

export interface ToolActivityDoc {
  id: string;
  uid: string;
  toolId: string;
  toolName: string;
  category: string;
  status: 'completed' | 'failed' | 'refunded';
  creditsUsed: number;
  walletSource: WalletSource | 'unlimited';
  xpEarned: number;
  summary?: string;
  createdAt: Date;
}

export interface CreditLedgerDoc {
  id: string;
  uid: string;
  type: 'spend' | 'refund';
  walletSource: WalletSource;
  title: string;
  subtitle?: string;
  toolId?: string;
  amountDelta: number;
  dailyDelta: number;
  purchasedDelta: number;
  balanceAfterDaily: number;
  balanceAfterPurchased: number;
  referenceId: string;
  note?: string;
  createdAt: Date;
}

export interface PublicToolJobView {
  id: string;
  toolId: string;
  toolName: string;
  status: JobStatus;
  progress: number;
  stage: string;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  createdAtMs: number;
  updatedAtMs: number;
  expiresAtMs: number;
  input: {
    name: string;
    size: number;
  };
  output: {
    filename: string;
    ext: string;
    mime: string;
    size: number;
    width: number;
    height: number;
  } | null;
  error: JobError | null;
  credits: {
    cost: number;
    charged: number;
    walletSource: WalletSource | 'unlimited';
    state: CreditState;
    refunded: boolean;
  };
}
