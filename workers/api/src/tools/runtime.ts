import type { Env } from '../types/env';
import { parseServiceAccount } from '../utils/authCrypto';
import { CloudflareRmbgProvider, PrivateGpuEnhanceProvider } from './ai/providers';
import { defaultAiLogger, type AiLogger, type AiProviders } from './ai/types';
import { loadToolsConfig, type ToolsConfig } from './config';
import { TOOL_ERROR_CODES, ToolsError } from './errors';
import { LocalObjectStorage } from './storage/local';
import { R2ObjectStorage } from './storage/r2';
import type { ObjectStorage } from './storage/types';
import { FirestoreRestStore } from './store/firestoreRest';
import { MemoryDocStore } from './store/memory';
import type { DocStore } from './store/types';

export interface ToolsRuntime {
  config: ToolsConfig;
  store: DocStore;
  storage: ObjectStorage;
  now: () => number;
  aiProviders: AiProviders;
  logger: AiLogger;
}

export interface ToolsRuntimeOverrides {
  now?: () => number;
  store?: DocStore;
  storage?: ObjectStorage;
  aiProviders?: Partial<AiProviders>;
  logger?: AiLogger;
}

export function createToolsRuntime(env: Env, overrides: ToolsRuntimeOverrides = {}): ToolsRuntime {
  const config = loadToolsConfig(env);
  const now = overrides.now ?? (() => Date.now());

  let store = overrides.store;
  if (!store) {
    if (config.storeMode === 'memory') {
      store = new MemoryDocStore();
    } else {
      const serviceAccount = parseServiceAccount(env);
      if (!serviceAccount) {
        throw new ToolsError(
          TOOL_ERROR_CODES.TOOLS_MISCONFIGURED,
          503,
          'Firebase service account credentials are invalid or missing.'
        );
      }
      if (!config.firebaseProjectId) {
        throw new ToolsError(
          TOOL_ERROR_CODES.TOOLS_MISCONFIGURED,
          503,
          'FIREBASE_PROJECT_ID is required for the tools store.'
        );
      }
      store = new FirestoreRestStore({
        projectId: config.firebaseProjectId,
        databaseId: config.firebaseDatabaseId,
        serviceAccount,
      });
    }
  }

  let storage = overrides.storage;
  if (!storage) {
    if (config.storageMode === 'local') {
      storage = new LocalObjectStorage({ secret: config.localStorageSecret, now });
    } else {
      if (!config.r2) {
        throw new ToolsError(
          TOOL_ERROR_CODES.TOOLS_MISCONFIGURED,
          503,
          'R2 storage is not configured for the tools platform.'
        );
      }
      storage = new R2ObjectStorage(config.r2, now);
    }
  }

  const defaultRmbg =
    config.ai.backgroundRemoval.providerConfigured && env.AI
      ? new CloudflareRmbgProvider(env.AI)
      : null;
  const defaultEnhance =
    config.ai.enhance.providerConfigured && config.ai.enhanceEndpoint && config.ai.enhanceToken
      ? new PrivateGpuEnhanceProvider({
          endpoint: config.ai.enhanceEndpoint,
          token: config.ai.enhanceToken,
        })
      : null;
  const aiProviders: AiProviders = {
    backgroundRemoval:
      overrides.aiProviders && overrides.aiProviders.backgroundRemoval !== undefined
        ? overrides.aiProviders.backgroundRemoval
        : defaultRmbg,
    enhance:
      overrides.aiProviders && overrides.aiProviders.enhance !== undefined
        ? overrides.aiProviders.enhance
        : defaultEnhance,
  };

  return {
    config,
    store,
    storage,
    now,
    aiProviders,
    logger: overrides.logger ?? defaultAiLogger,
  };
}

const RUNTIME_CACHE_KEY = '__nyrvenToolsRuntimeCache';

function runtimeCache(): Map<string, ToolsRuntime> {
  const root = globalThis as typeof globalThis & {
    [RUNTIME_CACHE_KEY]?: Map<string, ToolsRuntime>;
  };
  if (!root[RUNTIME_CACHE_KEY]) {
    root[RUNTIME_CACHE_KEY] = new Map<string, ToolsRuntime>();
  }
  return root[RUNTIME_CACHE_KEY];
}

function envSignature(env: Env): string {
  const record = env as unknown as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return JSON.stringify(keys.map((key) => [key, record[key] ?? null]));
}

export function getDefaultToolsRuntime(env: Env): ToolsRuntime {
  const cache = runtimeCache();
  const key = envSignature(env);
  const cached = cache.get(key);
  if (cached) return cached;
  const runtime = createToolsRuntime(env);
  if (cache.size >= 4) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, runtime);
  return runtime;
}

export function clearDefaultToolsRuntimeCache(): void {
  runtimeCache().clear();
}
