import type { Env } from '../types/env';

export const AUTH_COOLDOWN_SECONDS = 1200; // 20 minutes strict cooldown
export const OTP_EXPIRY_SECONDS = 300; // 5 minutes validity
export const MAX_OTP_ATTEMPTS = 5;

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
}

export interface AuthChallengeRecord {
  id: string;
  kind: 'verify_email' | 'password_reset';
  uid?: string;
  emailHash: string;
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  createdAtMs: number;
  expiresAtMs: number;
  cooldownUntilMs: number;
  consumedAtMs?: number;
}

interface JwkCache {
  keys: JsonWebKey[];
  expiresAtMs: number;
}

let jwkCache: JwkCache | null = null;
const memoryChallengeStore = new Map<string, AuthChallengeRecord>();

const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function maskEmail(email?: string | null): string {
  if (!email) return 'your email';
  const atIndex = email.indexOf('@');
  if (atIndex <= 0) return 'your email';
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  const prefix = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
  return `${prefix}*****@${domain}`;
}

export function generateSixDigitOtp(): string {
  const limit = 4294000000; // Multiple of 1_000_000 below 2^32 for rejection sampling
  const buf = new Uint32Array(1);
  let value = limit;
  while (value >= limit) {
    crypto.getRandomValues(buf);
    value = buf[0];
  }
  return String(value % 1000000).padStart(6, '0');
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return uint8ArrayToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return uint8ArrayToHex(new Uint8Array(sig));
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

let ephemeralOtpSecret: string | null = null;

export function resolveOtpSecret(env: Env): string {
  if (env.OTP_HMAC_SECRET) return env.OTP_HMAC_SECRET;
  if (env.GUEST_SESSION_SECRET) return env.GUEST_SESSION_SECRET;
  if (!ephemeralOtpSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    ephemeralOtpSecret = uint8ArrayToHex(bytes);
  }
  return ephemeralOtpSecret;
}

async function fetchFirebaseJwks(forceRefresh = false): Promise<JsonWebKey[]> {
  const now = Date.now();
  if (!forceRefresh && jwkCache && jwkCache.expiresAtMs > now) {
    return jwkCache.keys;
  }

  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase public signing keys.');
  }

  const cacheControl = res.headers.get('Cache-Control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 300_000;
  const payload = (await res.json()) as { keys?: JsonWebKey[] };
  const keys = Array.isArray(payload.keys) ? payload.keys : [];
  jwkCache = {
    keys,
    expiresAtMs: now + Math.max(60_000, maxAgeMs),
  };
  return keys;
}

export async function verifyFirebaseIdToken(
  token: string,
  env: Env
): Promise<VerifiedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authorization token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const headerJson = JSON.parse(
    new TextDecoder().decode(base64UrlToUint8Array(headerB64))
  ) as { alg?: string; kid?: string };
  const claims = JSON.parse(
    new TextDecoder().decode(base64UrlToUint8Array(payloadB64))
  ) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (headerJson.alg !== 'RS256' || !headerJson.kid) {
    throw new Error('Unsupported token algorithm.');
  }

  const projectId = env.FIREBASE_PROJECT_ID;
  const nowSec = Math.floor(Date.now() / 1000);
  if (!claims.sub || typeof claims.sub !== 'string') {
    throw new Error('Token missing subject.');
  }
  if (!claims.exp || claims.exp <= nowSec) {
    throw new Error('Authorization token expired.');
  }
  if (claims.iat && claims.iat > nowSec + 300) {
    throw new Error('Authorization token issued in the future.');
  }
  if (!projectId) {
    throw new Error('Server auth audience is not configured.');
  }
  if (claims.aud !== projectId) {
    throw new Error('Authorization token audience mismatch.');
  }
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Authorization token issuer mismatch.');
  }

  let keys = await fetchFirebaseJwks();
  let matchingKey = keys.find(
    (k) => (k as JsonWebKey & { kid?: string }).kid === headerJson.kid
  );
  if (!matchingKey) {
    keys = await fetchFirebaseJwks(true);
    matchingKey = keys.find(
      (k) => (k as JsonWebKey & { kid?: string }).kid === headerJson.kid
    );
  }
  if (!matchingKey) {
    throw new Error('Signing key not found.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    matchingKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlToUint8Array(signatureB64);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signatureBytes.buffer as ArrayBuffer,
    signingInput
  );
  if (!valid) {
    throw new Error('Invalid authorization token signature.');
  }

  return {
    uid: claims.sub,
    email: claims.email || '',
    emailVerified: claims.email_verified === true,
    displayName: claims.name,
  };
}

export interface ServiceAccountJson {
  client_email: string;
  private_key: string;
  project_id?: string;
}

const googleTokenCache = new Map<string, { token: string; expiresAtMs: number }>();

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer as ArrayBuffer;
}

export async function getGoogleAccessToken(sa: ServiceAccountJson, scope: string): Promise<string> {
  const cacheKey = `${sa.client_email}|${scope}`;
  const cached = googleTokenCache.get(cacheKey);
  if (cached && cached.expiresAtMs > Date.now() + 30_000) {
    return cached.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const header = uint8ArrayToBase64Url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = uint8ArrayToBase64Url(
    enc.encode(
      JSON.stringify({
        iss: sa.client_email,
        scope,
        aud: 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600,
      })
    )
  );
  const unsigned = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned));
  const jwt = `${unsigned}.${uint8ArrayToBase64Url(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error('Failed to obtain Google OAuth access token.');
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) {
    throw new Error('Missing access_token from Google OAuth.');
  }
  const lifetimeMs = Math.max(60, Number(tokenJson.expires_in || 3600) - 60) * 1000;
  googleTokenCache.set(cacheKey, {
    token: tokenJson.access_token,
    expiresAtMs: Date.now() + lifetimeMs,
  });
  return tokenJson.access_token;
}

function getFirestoreDocUrl(env: Env, sa: ServiceAccountJson | null, challengeId: string): string | null {
  const projectId = env.FIREBASE_PROJECT_ID || sa?.project_id;
  if (!projectId) return null;
  const databaseId = env.FIREBASE_DATABASE_ID || '(default)';
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/auth_challenges/${encodeURIComponent(challengeId)}`;
}

export function parseServiceAccount(env: Env): ServiceAccountJson | null {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) return null;
  try {
    const parsed = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as ServiceAccountJson;
    if (parsed.client_email && parsed.private_key) return parsed;
    return null;
  } catch {
    return null;
  }
}

export async function readAuthChallenge(
  env: Env,
  challengeId: string
): Promise<AuthChallengeRecord | null> {
  const sa = parseServiceAccount(env);
  const url = getFirestoreDocUrl(env, sa, challengeId);
  if (sa && url) {
    try {
      const token = await getGoogleAccessToken(
        sa,
        'https://www.googleapis.com/auth/datastore'
      );
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 404) {
        return memoryChallengeStore.get(challengeId) ?? null;
      }
      if (res.ok) {
        const doc = (await res.json()) as {
          fields?: Record<string, { stringValue?: string; integerValue?: string }>;
        };
        const f = doc.fields;
        if (f) {
          return {
            id: challengeId,
            kind: (f.kind?.stringValue as AuthChallengeRecord['kind']) || 'verify_email',
            uid: f.uid?.stringValue,
            emailHash: f.emailHash?.stringValue || '',
            otpHash: f.otpHash?.stringValue || '',
            attempts: Number(f.attempts?.integerValue || '0'),
            maxAttempts: Number(f.maxAttempts?.integerValue || String(MAX_OTP_ATTEMPTS)),
            createdAtMs: Number(f.createdAtMs?.integerValue || '0'),
            expiresAtMs: Number(f.expiresAtMs?.integerValue || '0'),
            cooldownUntilMs: Number(f.cooldownUntilMs?.integerValue || '0'),
            consumedAtMs: f.consumedAtMs?.integerValue
              ? Number(f.consumedAtMs.integerValue)
              : undefined,
          };
        }
      }
    } catch {
      // Fall back to isolate store if Firestore REST is unavailable
    }
  }
  return memoryChallengeStore.get(challengeId) ?? null;
}

export async function writeAuthChallenge(
  env: Env,
  record: AuthChallengeRecord
): Promise<void> {
  memoryChallengeStore.set(record.id, record);

  const sa = parseServiceAccount(env);
  const url = getFirestoreDocUrl(env, sa, record.id);
  if (sa && url) {
    try {
      const token = await getGoogleAccessToken(
        sa,
        'https://www.googleapis.com/auth/datastore'
      );
      const fields: Record<string, { stringValue?: string; integerValue?: string }> = {
        kind: { stringValue: record.kind },
        emailHash: { stringValue: record.emailHash },
        otpHash: { stringValue: record.otpHash },
        attempts: { integerValue: String(record.attempts) },
        maxAttempts: { integerValue: String(record.maxAttempts) },
        createdAtMs: { integerValue: String(record.createdAtMs) },
        expiresAtMs: { integerValue: String(record.expiresAtMs) },
        cooldownUntilMs: { integerValue: String(record.cooldownUntilMs) },
      };
      if (record.uid) fields.uid = { stringValue: record.uid };
      if (typeof record.consumedAtMs === 'number') {
        fields.consumedAtMs = { integerValue: String(record.consumedAtMs) };
      }

      await fetch(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields }),
      });
    } catch {
      // Isolate store already updated
    }
  }
}

export async function markFirebaseUserEmailVerified(
  env: Env,
  uid: string
): Promise<boolean> {
  const sa = parseServiceAccount(env);
  if (!sa) return false;
  try {
    const token = await getGoogleAccessToken(
      sa,
      'https://www.googleapis.com/auth/identitytoolkit'
    );
    const projectId = env.FIREBASE_PROJECT_ID || sa.project_id;
    if (!projectId) return false;
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/accounts:update`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          localId: uid,
          emailVerified: true,
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}
