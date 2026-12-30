import { vi } from 'vitest';
import { createApp } from '../src/app';
import { createToolsRuntime, type ToolsRuntime } from '../src/tools/runtime';
import { clearLocalObjectStorageForTests, LocalObjectStorage } from '../src/tools/storage/local';
import { MemoryDocStore } from '../src/tools/store/memory';
import type { UserProfileDoc } from '../src/tools/types';
import type { Env } from '../src/types/env';

export const TEST_ORIGIN = 'http://localhost:5173';
export const TEST_API_ORIGIN = 'http://localhost:8787';
export const TEST_PROJECT_ID = 'nyrven-test';
export const PROCESSOR_TOKEN = 'test-processor-token-1234567890';
export const LOCAL_STORAGE_SECRET = 'test-local-storage-secret-0123456789';

interface KeyMaterial {
  privateKey: CryptoKey;
  jwk: JsonWebKey;
}

let keyMaterial: KeyMaterial | null = null;

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function ensureKeyMaterial(): Promise<KeyMaterial> {
  if (keyMaterial) return keyMaterial;
  const pair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  keyMaterial = { privateKey: pair.privateKey, jwk };
  return keyMaterial;
}

/**
 * Replaces global fetch with a deterministic Firebase JWKS endpoint. All other
 * network calls fail loudly so tests never depend on the internet.
 */
export async function installFirebaseAuthMock(): Promise<void> {
  const material = await ensureKeyMaterial();
  const mockFetch = async (input: string | URL | Request): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) {
      return new Response(
        JSON.stringify({
          keys: [{ ...material.jwk, kid: 'test-key-1', alg: 'RS256', use: 'sig' }],
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=600',
          },
        }
      );
    }
    throw new Error(`Unexpected network fetch in Worker tests: ${url.slice(0, 120)}`);
  };
  vi.stubGlobal('fetch', mockFetch);
}

export async function signTestIdToken(
  uid: string,
  options: { email?: string; expiresInSec?: number } = {}
): Promise<string> {
  const material = await ensureKeyMaterial();
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT', kid: 'test-key-1' };
  const payload = {
    aud: TEST_PROJECT_ID,
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    sub: uid,
    user_id: uid,
    email: options.email ?? `${uid}@example.test`,
    email_verified: true,
    name: `Test ${uid}`,
    iat: nowSec,
    auth_time: nowSec,
    exp: nowSec + (options.expiresInSec ?? 3600),
  };
  const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    material.privateKey,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}

export interface HarnessRequestOptions {
  token?: string | null;
  /** Set to null to send a request without an Origin header. */
  origin?: string | null;
}

export interface Harness {
  env: Env;
  store: MemoryDocStore;
  storage: LocalObjectStorage;
  app: ReturnType<typeof createApp>;
  now: () => number;
  advance(ms: number): void;
  setNow(ms: number): void;
  request(path: string, init?: RequestInit, options?: HarnessRequestOptions): Promise<Response>;
  seedUser(uid: string, overrides?: Partial<UserProfileDoc>): Promise<void>;
  tokenFor(uid: string, options?: { email?: string; expiresInSec?: number }): Promise<string>;
  readJson<T = Record<string, unknown>>(res: Response): Promise<T>;
}

export interface HarnessOptions {
  env?: Partial<Env>;
  nowMs?: number;
  store?: MemoryDocStore;
}

export async function createHarness(options: HarnessOptions = {}): Promise<Harness> {
  await installFirebaseAuthMock();
  clearLocalObjectStorageForTests();

  let nowMs = options.nowMs ?? Date.parse('2026-12-29T12:00:00.000Z');
  const now = () => nowMs;
  const env: Env = {
    APP_ENV: 'development',
    ALLOWED_ORIGINS: TEST_ORIGIN,
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    TOOLS_STORAGE_MODE: 'local',
    TOOLS_STORE_MODE: 'memory',
    TOOLS_ALLOW_GUESTS: 'false',
    TOOLS_PROCESSOR_SERVICE_TOKEN: PROCESSOR_TOKEN,
    TOOLS_LOCAL_STORAGE_SECRET: LOCAL_STORAGE_SECRET,
    TOOLS_UPLOAD_TTL_SEC: '600',
    TOOLS_DOWNLOAD_TTL_SEC: '300',
    TOOLS_JOB_TTL_HOURS: '24',
    TOOLS_PROCESSOR_LEASE_SEC: '90',
    ...options.env,
  };

  const store = options.store ?? new MemoryDocStore();
  const storage = new LocalObjectStorage({
    secret: env.TOOLS_LOCAL_STORAGE_SECRET || LOCAL_STORAGE_SECRET,
    now,
  });
  const runtimeProvider = (requestEnv: Env): ToolsRuntime =>
    createToolsRuntime(requestEnv, { store, storage, now });
  const app = createApp({ runtimeProvider });

  const harness: Harness = {
    env,
    store,
    storage,
    app,
    now,
    advance(ms) {
      nowMs += ms;
    },
    setNow(ms) {
      nowMs = ms;
    },
    async request(path, init = {}, requestOptions = {}) {
      const headers = new Headers(init.headers);
      if (requestOptions.token) {
        headers.set('Authorization', `Bearer ${requestOptions.token}`);
      }
      const origin = requestOptions.origin === undefined ? TEST_ORIGIN : requestOptions.origin;
      if (origin) headers.set('Origin', origin);
      const url = path.startsWith('http://') || path.startsWith('https://') ? path : new URL(path, TEST_API_ORIGIN).toString();
      const normalizedInit: RequestInit = { ...init, headers };
      return app.fetch(new Request(url, normalizedInit), env);
    },
    async seedUser(uid, overrides = {}) {
      await store.setDoc(`users/${uid}`, {
        uid,
        email: `${uid}@example.test`,
        displayName: `Test ${uid}`,
        role: 'user',
        status: 'active',
        tier: 1,
        dailyCredits: 100,
        dailyCap: 1000,
        purchasedCredits: 0,
        ...overrides,
      });
    },
    tokenFor(uid, tokenOptions) {
      return signTestIdToken(uid, tokenOptions);
    },
    async readJson<T>(res: Response): Promise<T> {
      return (await res.json()) as T;
    },
  };
  return harness;
}

export function jsonRequest(body: unknown, extraHeaders: Record<string, string> = {}): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body),
  };
}

export function bytesBody(bytes: Uint8Array): BodyInit {
  return bytes as unknown as BodyInit;
}
