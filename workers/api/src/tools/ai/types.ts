import type {
  AiEnhancementImageType,
  AiEnhancementOutputFormat,
  AiEnhancementScale,
  AiInputMimeType,
  AiOperationId,
} from '@nyrven/tools-contract';
import type { CreditInfo, JobError } from '../types';

export interface AiLogger {
  info(event: Record<string, unknown>): void;
  warn(event: Record<string, unknown>): void;
}

export const defaultAiLogger: AiLogger = {
  info(event) {
    console.info(JSON.stringify(event));
  },
  warn(event) {
    console.warn(JSON.stringify(event));
  },
};

export interface BackgroundRemovalProviderInput {
  bytes: Uint8Array;
  mime: AiInputMimeType;
  width: number;
  height: number;
  signal: AbortSignal;
}

export interface BackgroundRemovalProvider {
  readonly name: string;
  removeBackground(input: BackgroundRemovalProviderInput): Promise<{ bytes: Uint8Array }>;
}

export interface EnhanceProviderInput {
  bytes: Uint8Array;
  mime: AiInputMimeType;
  width: number;
  height: number;
  scale: AiEnhancementScale;
  imageType: AiEnhancementImageType;
  outputFormat: AiEnhancementOutputFormat;
  model: string;
  tileSize: number;
  tileOverlap: number;
  signal: AbortSignal;
}

export interface EnhanceProvider {
  readonly name: string;
  enhance(input: EnhanceProviderInput): Promise<{ bytes: Uint8Array }>;
}

export interface AiProviders {
  backgroundRemoval: BackgroundRemovalProvider | null;
  enhance: EnhanceProvider | null;
}

export interface AiOperationParams {
  outputFormat: AiEnhancementOutputFormat;
  scale: AiEnhancementScale | null;
  imageType: AiEnhancementImageType | null;
  tiled: boolean;
}

export interface AiOperationOutputDoc {
  objectKey: string;
  filename: string;
  mime: string;
  ext: string;
  format: AiEnhancementOutputFormat;
  size: number;
  width: number;
  height: number;
}

export interface AiProviderUsageDoc {
  /** Provider family/adapter name, never endpoint or token. */
  name: string;
  model: string;
  /** Number of provider inference calls attempted. */
  operations: number;
  /** Provider infrastructure cost estimate in USD, tracked separately from credits. */
  costUsd: number | null;
}

export interface AiOperationDoc {
  id: string;
  uid: string;
  operation: AiOperationId;
  toolId: string;
  toolName: string;
  model: string;
  requestFingerprint: string;
  status: 'processing' | 'completed' | 'failed';
  params: AiOperationParams;
  input: {
    mime: AiInputMimeType;
    width: number;
    height: number;
    bytes: number;
    sha256: string;
  };
  output: AiOperationOutputDoc | null;
  credit: CreditInfo;
  provider: AiProviderUsageDoc;
  error: JobError | null;
  refunded: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  completedAtMs: number | null;
  processingExpiresAtMs: number;
}

export interface AiIdempotencyDoc {
  uid: string;
  keyHash: string;
  operationId: string;
  operation: AiOperationId;
  requestFingerprint: string;
  createdAtMs: number;
}

export interface AiRateLimitDoc {
  uid: string;
  operation: AiOperationId;
  windowStartMs: number;
  count: number;
  updatedAtMs: number;
}
