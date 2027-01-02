import type { Env } from '../types/env';
import { TOOL_ERROR_CODES, ToolsError } from './errors';

export interface R2StorageConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

export interface AiOperationConfig {
  enabled: boolean;
  /** Positive integer customer credit price, or null when not configured. */
  creditCost: number | null;
  /** Optional provider infrastructure cost estimate in USD, tracked separately from credits. */
  providerCostUsd: number | null;
  providerConfigured: boolean;
}

export interface AiConfig {
  backgroundRemoval: AiOperationConfig;
  enhance: AiOperationConfig;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  providerTimeoutMs: number;
  enhanceEndpoint: string | null;
  enhanceToken: string | null;
  enhanceTileSize: number;
  enhanceTileOverlap: number;
}

export interface ToolsConfig {
  appEnv: string;
  storageMode: 'r2' | 'local';
  storeMode: 'firestore' | 'memory';
  uploadTtlSec: number;
  downloadTtlSec: number;
  jobTtlMs: number;
  leaseMs: number;
  allowGuests: boolean;
  processorToken: string | null;
  localStorageSecret: string;
  publicBaseUrl: string | null;
  firebaseProjectId: string;
  firebaseDatabaseId: string;
  r2: R2StorageConfig | null;
  ai: AiConfig;
}

function readInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function readBool(raw: string | undefined, fallback: boolean): boolean {
  if (!raw) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

/** Reads a strictly positive integer; anything else means "not configured". */
function readPositiveIntOrNull(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return null;
  const value = Number(raw.trim());
  if (!Number.isInteger(value) || value <= 0) return null;
  return value;
}

function readNonNegativeNumberOrNull(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return null;
  const value = Number(raw.trim());
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

function normalizePrivateHttpsUrl(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.localhost')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeBaseUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function loadToolsConfig(env: Env): ToolsConfig {
  const appEnv = (env.APP_ENV || 'development').trim();
  const isProduction = appEnv === 'production';
  const storageModeRaw = (env.TOOLS_STORAGE_MODE || 'r2').trim().toLowerCase();
  const storageMode: 'r2' | 'local' = storageModeRaw === 'local' ? 'local' : 'r2';

  if (isProduction && storageMode === 'local') {
    throw new ToolsError(
      TOOL_ERROR_CODES.TOOLS_MISCONFIGURED,
      503,
      'Local tools storage is disabled in production.'
    );
  }

  const hasServiceAccount = Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON && env.FIREBASE_SERVICE_ACCOUNT_JSON.trim());
  const storeModeRaw = (env.TOOLS_STORE_MODE || '').trim().toLowerCase();
  let storeMode: 'firestore' | 'memory';
  if (storeModeRaw === 'memory') {
    if (isProduction) {
      throw new ToolsError(
        TOOL_ERROR_CODES.TOOLS_MISCONFIGURED,
        503,
        'In-memory tools storage is disabled in production.'
      );
    }
    storeMode = 'memory';
  } else if (storeModeRaw === 'firestore') {
    storeMode = 'firestore';
  } else {
    storeMode = hasServiceAccount || isProduction ? 'firestore' : 'memory';
  }

  if (storeMode === 'firestore' && !hasServiceAccount) {
    throw new ToolsError(
      TOOL_ERROR_CODES.TOOLS_MISCONFIGURED,
      503,
      'Firebase service account credentials are required for tools storage.'
    );
  }

  const processorToken = env.TOOLS_PROCESSOR_SERVICE_TOKEN?.trim() || null;
  let r2: R2StorageConfig | null = null;
  if (storageMode === 'r2') {
    const endpoint = env.TOOLS_R2_ENDPOINT?.trim().replace(/\/+$/, '') || '';
    const bucket = env.TOOLS_R2_BUCKET?.trim() || '';
    const accessKeyId = env.TOOLS_R2_ACCESS_KEY_ID?.trim() || '';
    const secretAccessKey = env.TOOLS_R2_SECRET_ACCESS_KEY?.trim() || '';
    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      throw new ToolsError(
        TOOL_ERROR_CODES.TOOLS_MISCONFIGURED,
        503,
        'R2 storage is not configured for the tools platform.'
      );
    }
    r2 = {
      endpoint,
      bucket,
      accessKeyId,
      secretAccessKey,
      region: env.TOOLS_R2_REGION?.trim() || 'auto',
    };
  }

  const enhanceEndpoint = normalizePrivateHttpsUrl(env.TOOLS_AI_ENHANCE_ENDPOINT);
  const enhanceToken = env.TOOLS_AI_ENHANCE_TOKEN?.trim() || null;
  const hasRmbgBinding = Boolean(env.AI && typeof env.AI.run === 'function');

  const ai: AiConfig = {
    backgroundRemoval: {
      enabled: readBool(env.TOOLS_AI_BG_REMOVAL_ENABLED, false),
      creditCost: readPositiveIntOrNull(env.TOOLS_AI_BG_REMOVAL_CREDIT_COST),
      providerCostUsd: readNonNegativeNumberOrNull(env.TOOLS_AI_BG_REMOVAL_PROVIDER_COST_USD) ?? 0.018,
      providerConfigured: hasRmbgBinding,
    },
    enhance: {
      enabled: readBool(env.TOOLS_AI_ENHANCE_ENABLED, false),
      creditCost: readPositiveIntOrNull(env.TOOLS_AI_ENHANCE_CREDIT_COST),
      providerCostUsd: readNonNegativeNumberOrNull(env.TOOLS_AI_ENHANCE_PROVIDER_COST_USD),
      providerConfigured: Boolean(enhanceEndpoint && enhanceToken),
    },
    rateLimitMax: readInt(env.TOOLS_AI_RATE_LIMIT_MAX, 10, 1, 500),
    rateLimitWindowMs: readInt(env.TOOLS_AI_RATE_LIMIT_WINDOW_SEC, 60, 5, 3600) * 1000,
    providerTimeoutMs: readInt(env.TOOLS_AI_PROVIDER_TIMEOUT_SEC, 60, 5, 180) * 1000,
    enhanceEndpoint,
    enhanceToken,
    enhanceTileSize: readInt(env.TOOLS_AI_ENHANCE_TILE_SIZE, 512, 128, 2048),
    enhanceTileOverlap: readInt(env.TOOLS_AI_ENHANCE_TILE_OVERLAP, 32, 0, 256),
  };

  return {
    appEnv,
    storageMode,
    storeMode,
    uploadTtlSec: readInt(env.TOOLS_UPLOAD_TTL_SEC, 600, 60, 3600),
    downloadTtlSec: readInt(env.TOOLS_DOWNLOAD_TTL_SEC, 300, 30, 3600),
    jobTtlMs: readInt(env.TOOLS_JOB_TTL_HOURS, 24, 1, 168) * 60 * 60 * 1000,
    leaseMs: readInt(env.TOOLS_PROCESSOR_LEASE_SEC, 90, 30, 3600) * 1000,
    allowGuests: readBool(env.TOOLS_ALLOW_GUESTS, false),
    processorToken,
    localStorageSecret:
      env.TOOLS_LOCAL_STORAGE_SECRET?.trim() ||
      processorToken ||
      'nyrven-local-dev-storage-only-not-for-production',
    publicBaseUrl: normalizeBaseUrl(env.TOOLS_PUBLIC_BASE_URL),
    firebaseProjectId: env.FIREBASE_PROJECT_ID?.trim() || '',
    firebaseDatabaseId: env.FIREBASE_DATABASE_ID?.trim() || '(default)',
    r2,
    ai,
  };
}
