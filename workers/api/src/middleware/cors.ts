import { AI_EXPOSED_HEADERS } from '@nyrven/tools-contract';
import type { Env } from '../types/env';

const ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type, Authorization, X-Request-Id, Idempotency-Key';
const MAX_AGE_SECONDS = '86400';

export function parseAllowedOrigins(raw?: string): Set<string> {
  if (!raw) return new Set();
  const entries = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
  return new Set(entries);
}

export function resolveCorsOrigin(request: Request, env: Env): {
  origin: string | null;
  allowedOrigin: string | null;
  isAllowed: boolean;
} {
  const origin = request.headers.get('Origin');
  if (!origin) {
    return { origin: null, allowedOrigin: null, isAllowed: true };
  }

  const allowlist = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  if (allowlist.has(origin)) {
    return { origin, allowedOrigin: origin, isAllowed: true };
  }

  return { origin, allowedOrigin: null, isAllowed: false };
}

export function buildSecurityHeaders(allowedOrigin: string | null): Headers {
  const headers = new Headers();
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Vary', 'Origin');

  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Access-Control-Allow-Methods', ALLOWED_METHODS);
    headers.set('Access-Control-Allow-Headers', ALLOWED_HEADERS);
    headers.set('Access-Control-Expose-Headers', AI_EXPOSED_HEADERS.join(', '));
    headers.set('Access-Control-Max-Age', MAX_AGE_SECONDS);
  }

  return headers;
}

export function handlePreflight(
  request: Request,
  env: Env,
  requestId: string
): Response | null {
  if (request.method !== 'OPTIONS') {
    return null;
  }

  const { allowedOrigin, isAllowed } = resolveCorsOrigin(request, env);
  const headers = buildSecurityHeaders(allowedOrigin);
  headers.set('X-Request-Id', requestId);

  if (!isAllowed) {
    headers.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(
      JSON.stringify({
        ok: false,
        error: {
          code: 'CORS_ORIGIN_DENIED',
          message: 'Origin is not permitted by ALLOWED_ORIGINS.',
        },
        requestId,
      }),
      { status: 403, headers }
    );
  }

  return new Response(null, { status: 204, headers });
}
