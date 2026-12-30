import type { Env } from '../types/env';
import { verifyFirebaseIdToken } from '../utils/authCrypto';
import { errorResponse, jsonResponse, methodNotAllowedResponse } from '../utils/response';

const OWNER_ADMIN_EMAIL = 'nyrven.project@gmail.com';
const IMAGEKIT_UPLOAD_TTL_SEC = 300; // 5 minutes
const IMAGEKIT_PRIVATE_URL_TTL_SEC = 600; // 10 minutes

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function uint8ToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmacSha1Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return uint8ToHex(new Uint8Array(sig));
}

function isImageKitConfigured(env: Env): boolean {
  return Boolean(
    env.IMAGEKIT_PRIVATE_KEY &&
      env.IMAGEKIT_PUBLIC_KEY &&
      env.IMAGEKIT_URL_ENDPOINT
  );
}

function normalizeEndpoint(raw?: string): string {
  return (raw || '').trim().replace(/\/+$/, '');
}

async function isAdminCaller(
  token: string,
  env: Env,
  user: { uid: string; email: string; emailVerified: boolean }
): Promise<boolean> {
  if (user.email.toLowerCase() === OWNER_ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  const projectId = env.FIREBASE_PROJECT_ID;
  const databaseId = env.FIREBASE_DATABASE_ID || '(default)';
  if (!projectId) return false;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(user.uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return false;
    const docJson = (await res.json()) as {
      fields?: { role?: { stringValue?: string }; status?: { stringValue?: string } };
    };
    return docJson?.fields?.role?.stringValue === 'admin' && docJson?.fields?.status?.stringValue === 'active';
  } catch {
    return false;
  }
}

export async function handleMediaRoutes(
  request: Request,
  env: Env,
  pathname: string,
  requestId: string,
  allowedOrigin: string | null
): Promise<Response | null> {
  if (pathname === '/api/media/imagekit-auth') {
    if (request.method !== 'GET') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
    }

    const token = extractBearerToken(request);
    if (!token) {
      return errorResponse('UNAUTHORIZED', 'Authentication required for upload signing.', 401, requestId, allowedOrigin);
    }

    try {
      await verifyFirebaseIdToken(token, env);
    } catch {
      return errorResponse('UNAUTHORIZED', 'Invalid or expired authorization token.', 401, requestId, allowedOrigin);
    }

    const reqUrl = new URL(request.url);
    const purpose = reqUrl.searchParams.get('purpose') === 'reportbug' ? 'reportbug' : 'avatar';
    const folder = purpose === 'reportbug' ? '/nyrven/reportbug' : '/nyrven/avatar';
    const isPrivateFile = purpose === 'reportbug';

    if (!isImageKitConfigured(env)) {
      return jsonResponse(
        {
          ok: true,
          configured: false,
          mode: 'local_fallback',
          folder,
          isPrivateFile,
        },
        200,
        requestId,
        allowedOrigin
      );
    }

    const ikToken = crypto.randomUUID();
    const expire = Math.floor(Date.now() / 1000) + IMAGEKIT_UPLOAD_TTL_SEC;
    const signature = await hmacSha1Hex(env.IMAGEKIT_PRIVATE_KEY!, `${ikToken}${expire}`);

    return jsonResponse(
      {
        ok: true,
        configured: true,
        mode: 'imagekit',
        publicKey: env.IMAGEKIT_PUBLIC_KEY,
        urlEndpoint: normalizeEndpoint(env.IMAGEKIT_URL_ENDPOINT),
        folder,
        isPrivateFile,
        token: ikToken,
        expire,
        signature,
      },
      200,
      requestId,
      allowedOrigin
    );
  }

  if (pathname === '/api/media/sign-private') {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'POST, OPTIONS');
    }

    const token = extractBearerToken(request);
    if (!token) {
      return errorResponse('UNAUTHORIZED', 'Authentication required.', 401, requestId, allowedOrigin);
    }

    let user;
    try {
      user = await verifyFirebaseIdToken(token, env);
    } catch {
      return errorResponse('UNAUTHORIZED', 'Invalid or expired authorization token.', 401, requestId, allowedOrigin);
    }

    if (!(await isAdminCaller(token, env, user))) {
      return errorResponse('FORBIDDEN', 'Admin access required to sign private media URLs.', 403, requestId, allowedOrigin);
    }

    if (!isImageKitConfigured(env)) {
      return errorResponse('MEDIA_NOT_CONFIGURED', 'ImageKit is not configured on the server.', 503, requestId, allowedOrigin);
    }

    let body: { filePath?: unknown };
    try {
      body = (await request.json()) as { filePath?: unknown };
    } catch {
      return errorResponse('INVALID_JSON', 'Request body must be valid JSON.', 400, requestId, allowedOrigin);
    }

    const filePath = typeof body.filePath === 'string' ? body.filePath.trim() : '';
    if (!filePath.startsWith('/nyrven/reportbug/') || filePath.includes('..')) {
      return errorResponse('INVALID_FILE_PATH', 'Only authorized reportbug media paths can be signed.', 400, requestId, allowedOrigin);
    }

    const endpoint = normalizeEndpoint(env.IMAGEKIT_URL_ENDPOINT);
    const expire = Math.floor(Date.now() / 1000) + IMAGEKIT_PRIVATE_URL_TTL_SEC;
    const toSign = `${filePath}${expire}`;
    const ikS = await hmacSha1Hex(env.IMAGEKIT_PRIVATE_KEY!, toSign);
    const signedUrl = `${endpoint}${filePath}?ik-t=${expire}&ik-s=${ikS}`;

    return jsonResponse(
      {
        ok: true,
        signedUrl,
        expiresAt: new Date(expire * 1000).toISOString(),
      },
      200,
      requestId,
      allowedOrigin
    );
  }

  return null;
}
