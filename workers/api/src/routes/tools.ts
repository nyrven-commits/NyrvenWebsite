import { AI_MAX_INPUT_BYTES, TOOL_ERROR_CODES } from '@nyrven/tools-contract';
import { buildSecurityHeaders } from '../middleware/cors';
import { buildAiCapabilities } from '../tools/ai/capabilities';
import { AiService, buildAiResponseHeaders, type AiBinaryResult } from '../tools/ai/service';
import { ToolsError } from '../tools/errors';
import {
  getDefaultToolsRuntime,
  type ToolsRuntime,
} from '../tools/runtime';
import { ToolsService, type Caller } from '../tools/service';
import {
  LocalObjectStorage,
  decodeObjectKeyPath,
  type LocalStorageOperation,
  verifyLocalStorageRequest,
} from '../tools/storage/local';
import type { Env } from '../types/env';
import { constantTimeEqual, verifyFirebaseIdToken } from '../utils/authCrypto';
import {
  errorResponse,
  jsonResponse,
  methodNotAllowedResponse,
  notFoundResponse,
} from '../utils/response';
import { readJsonBody } from '../tools/validation';

type RuntimeProvider = (env: Env) => ToolsRuntime;

const MAX_LOCAL_PUT_BYTES = 50 * 1024 * 1024;
const LOCAL_STORAGE_PREFIX = '/api/tools/local-storage/';

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : '';
  return token || null;
}

async function authenticateUser(request: Request, env: Env): Promise<Caller> {
  const token = extractBearerToken(request);
  if (!token) {
    throw new ToolsError(
      TOOL_ERROR_CODES.SIGN_IN_REQUIRED,
      401,
      'Sign in to your NYRVEN account to use server tools.'
    );
  }
  try {
    const user = await verifyFirebaseIdToken(token, env);
    return {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      displayName: user.displayName,
    };
  } catch {
    throw new ToolsError(
      TOOL_ERROR_CODES.INVALID_TOKEN,
      401,
      'Your session has expired or is invalid. Sign in again.'
    );
  }
}

function authenticateProcessor(request: Request, runtime: ToolsRuntime): void {
  const expected = runtime.config.processorToken;
  if (!expected) {
    throw new ToolsError(
      TOOL_ERROR_CODES.PROCESSOR_AUTH_NOT_CONFIGURED,
      503,
      'Processor authentication is not configured.'
    );
  }
  const provided = extractBearerToken(request);
  if (!provided || !constantTimeEqual(provided, expected)) {
    throw new ToolsError(
      TOOL_ERROR_CODES.UNAUTHORIZED_PROCESSOR,
      401,
      'Processor authentication is required.'
    );
  }
}

function resolveBaseUrl(request: Request, runtime: ToolsRuntime): string {
  return runtime.config.publicBaseUrl || new URL(request.url).origin;
}

async function readBinaryBody(request: Request, maxBytes: number): Promise<Uint8Array> {
  const rawLength = request.headers.get('Content-Length');
  if (rawLength) {
    const declared = Number(rawLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new ToolsError(
        TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
        413,
        'The uploaded image exceeds the 25 MB limit.'
      );
    }
  }
  let buffer: ArrayBuffer;
  try {
    buffer = await request.arrayBuffer();
  } catch {
    throw new ToolsError(
      TOOL_ERROR_CODES.INVALID_INPUT,
      400,
      'The image body could not be read.'
    );
  }
  if (buffer.byteLength > maxBytes) {
    throw new ToolsError(
      TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
      413,
      'The uploaded image exceeds the 25 MB limit.'
    );
  }
  return new Uint8Array(buffer);
}

function binaryAiResponse(
  result: AiBinaryResult,
  requestId: string,
  allowedOrigin: string | null
): Response {
  const headers = buildSecurityHeaders(allowedOrigin);
  headers.set('Content-Type', result.mime);
  headers.set('Content-Length', String(result.bytes.byteLength));
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Request-Id', requestId);
  const safeName = result.filename.replace(/[^A-Za-z0-9._-]/g, '_') || 'download.bin';
  headers.set('Content-Disposition', `attachment; filename="${safeName}"`);
  for (const [key, value] of Object.entries(buildAiResponseHeaders(result.metadata))) {
    headers.set(key, value);
  }
  return new Response(result.bytes as unknown as BodyInit, { status: result.status, headers });
}

function localObjectStorage(runtime: ToolsRuntime): LocalObjectStorage | null {
  if (runtime.config.storageMode !== 'local') return null;
  const storage = runtime.storage;
  return storage instanceof LocalObjectStorage ? storage : null;
}

async function handleLocalStorageRoute(
  request: Request,
  runtime: ToolsRuntime,
  pathname: string,
  requestId: string,
  allowedOrigin: string | null
): Promise<Response> {
  const storage = localObjectStorage(runtime);
  if (!storage) {
    return notFoundResponse(requestId, allowedOrigin);
  }
  const encodedKeyPath = pathname.slice(LOCAL_STORAGE_PREFIX.length);
  const key = decodeObjectKeyPath(encodedKeyPath);
  if (!key) {
    return errorResponse(
      'INVALID_STORAGE_URL',
      'Storage object path is invalid.',
      400,
      requestId,
      allowedOrigin
    );
  }

  const url = new URL(request.url);
  const opRaw = url.searchParams.get('op');
  const op: LocalStorageOperation | null =
    opRaw === 'put' || opRaw === 'get' || opRaw === 'head' ? opRaw : null;
  const expiresAtSec = Number(url.searchParams.get('exp'));
  const signature = url.searchParams.get('sig') || '';
  const filename = op === 'get' ? url.searchParams.get('fn') || '' : '';

  if (!op || !signature) {
    return errorResponse(
      'INVALID_STORAGE_URL',
      'Storage URL is missing its signature.',
      403,
      requestId,
      allowedOrigin
    );
  }

  const methodAllowed =
    (op === 'put' && request.method === 'PUT') ||
    (op === 'get' && (request.method === 'GET' || request.method === 'HEAD'));
  if (!methodAllowed) {
    return methodNotAllowedResponse(
      requestId,
      allowedOrigin,
      op === 'put' ? 'PUT, OPTIONS' : 'GET, HEAD, OPTIONS'
    );
  }

  const valid = await verifyLocalStorageRequest({
    secret: runtime.config.localStorageSecret,
    op,
    key,
    expiresAtSec,
    filename: filename || undefined,
    signature,
    nowMs: runtime.now(),
  });
  if (!valid) {
    return errorResponse(
      'INVALID_STORAGE_URL',
      'Storage URL is invalid or has expired.',
      403,
      requestId,
      allowedOrigin
    );
  }

  if (op === 'put') {
    const declaredLength = Number(request.headers.get('Content-Length') || '0');
    if (Number.isFinite(declaredLength) && declaredLength > MAX_LOCAL_PUT_BYTES) {
      return errorResponse(
        TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
        'Uploaded object exceeds the size limit.',
        413,
        requestId,
        allowedOrigin
      );
    }
    const body = new Uint8Array(await request.arrayBuffer());
    if (body.byteLength <= 0) {
      return errorResponse(
        TOOL_ERROR_CODES.INVALID_INPUT,
        'Uploaded file is empty.',
        400,
        requestId,
        allowedOrigin
      );
    }
    if (body.byteLength > MAX_LOCAL_PUT_BYTES) {
      return errorResponse(
        TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
        'Uploaded object exceeds the size limit.',
        413,
        requestId,
        allowedOrigin
      );
    }
    storage.putLocalObject(key, body, request.headers.get('Content-Type') || undefined);
    const headers = buildSecurityHeaders(allowedOrigin);
    headers.set('X-Request-Id', requestId);
    headers.set('Cache-Control', 'no-store');
    return new Response(null, { status: 200, headers });
  }

  const record = storage.getLocalObject(key);
  if (!record) {
    return errorResponse(
      'OBJECT_NOT_FOUND',
      'Storage object was not found.',
      404,
      requestId,
      allowedOrigin
    );
  }
  const headers = buildSecurityHeaders(allowedOrigin);
  headers.set('X-Request-Id', requestId);
  headers.set('Content-Type', record.contentType);
  headers.set('Content-Length', String(record.bytes.byteLength));
  headers.set('Cache-Control', 'no-store');
  const safeName = (filename || 'download.bin').replace(/[^A-Za-z0-9._-]/g, '_');
  headers.set('Content-Disposition', `attachment; filename="${safeName}"`);

  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers });
  }
  return new Response(record.bytes, { status: 200, headers });
}

export async function handleToolsRoutes(
  request: Request,
  env: Env,
  pathname: string,
  requestId: string,
  allowedOrigin: string | null,
  runtimeProvider: RuntimeProvider = getDefaultToolsRuntime
): Promise<Response | null> {
  const isPublicTools = pathname === '/api/tools' || pathname.startsWith('/api/tools/');
  const isInternalTools = pathname === '/internal/tools' || pathname.startsWith('/internal/tools/');
  if (!isPublicTools && !isInternalTools) {
    return null;
  }

  const runtime = runtimeProvider(env);
  const service = new ToolsService(runtime);

  if (pathname.startsWith(LOCAL_STORAGE_PREFIX)) {
    return handleLocalStorageRoute(request, runtime, pathname, requestId, allowedOrigin);
  }

  // ---- Public capability routes -------------------------------------------------
  if (pathname === '/api/tools') {
    if (request.method !== 'GET') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
    }
    const data = await service.listTools();
    return jsonResponse(data, 200, requestId, allowedOrigin);
  }

  if (pathname === '/api/tools/ai/capabilities') {
    if (request.method !== 'GET') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
    }
    return jsonResponse(buildAiCapabilities(runtime.config), 200, requestId, allowedOrigin);
  }

  if (
    pathname === '/api/tools/ai/background-removal' ||
    pathname === '/api/tools/ai/enhance'
  ) {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'POST, OPTIONS');
    }
    const caller = await authenticateUser(request, env);
    const aiService = new AiService(runtime);
    const idempotencyKey = request.headers.get('Idempotency-Key');
    const bytes = await readBinaryBody(request, AI_MAX_INPUT_BYTES);
    const declaredMime = request.headers.get('Content-Type');

    if (pathname === '/api/tools/ai/background-removal') {
      const result = await aiService.backgroundRemoval(caller, {
        bytes,
        declaredMime,
        idempotencyKey,
      });
      return binaryAiResponse(result, requestId, allowedOrigin);
    }

    const url = new URL(request.url);
    const result = await aiService.enhance(caller, {
      bytes,
      declaredMime,
      idempotencyKey,
      scale: url.searchParams.get('scale'),
      imageType: url.searchParams.get('imageType'),
      outputFormat: url.searchParams.get('outputFormat'),
    });
    return binaryAiResponse(result, requestId, allowedOrigin);
  }

  if (pathname === '/api/tools/uploads') {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'POST, OPTIONS');
    }
    const caller = await authenticateUser(request, env);
    const body = await readJsonBody(request);
    const data = await service.createUploads(caller, body, resolveBaseUrl(request, runtime));
    return jsonResponse(data, 201, requestId, allowedOrigin);
  }

  if (pathname === '/api/tools/jobs') {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'POST, OPTIONS');
    }
    const caller = await authenticateUser(request, env);
    const body = await readJsonBody(request);
    const idempotencyKey = request.headers.get('Idempotency-Key');
    const result = await service.createJob(
      caller,
      body,
      idempotencyKey,
      resolveBaseUrl(request, runtime)
    );
    return jsonResponse(
      { ok: true, job: result.job, replayed: result.replay },
      result.created ? 202 : 200,
      requestId,
      allowedOrigin
    );
  }

  const jobDownloadMatch = pathname.match(/^\/api\/tools\/jobs\/([^/]+)\/download$/);
  if (jobDownloadMatch) {
    if (request.method !== 'GET') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
    }
    const caller = await authenticateUser(request, env);
    const data = await service.getDownload(
      caller,
      decodeURIComponent(jobDownloadMatch[1]),
      resolveBaseUrl(request, runtime)
    );
    return jsonResponse(data, 200, requestId, allowedOrigin);
  }

  const jobCancelMatch = pathname.match(/^\/api\/tools\/jobs\/([^/]+)\/cancel$/);
  if (jobCancelMatch) {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'POST, OPTIONS');
    }
    const caller = await authenticateUser(request, env);
    await readJsonBody(request, 8 * 1024).catch(() => null);
    const data = await service.cancelJob(caller, decodeURIComponent(jobCancelMatch[1]));
    return jsonResponse(data, 200, requestId, allowedOrigin);
  }

  const jobMatch = pathname.match(/^\/api\/tools\/jobs\/([^/]+)$/);
  if (jobMatch) {
    if (request.method !== 'GET') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
    }
    const caller = await authenticateUser(request, env);
    const data = await service.getJob(caller, decodeURIComponent(jobMatch[1]));
    return jsonResponse(data, 200, requestId, allowedOrigin);
  }

  const toolMatch = pathname.match(/^\/api\/tools\/([^/]+)$/);
  if (toolMatch) {
    if (request.method !== 'GET') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
    }
    const data = await service.getTool(decodeURIComponent(toolMatch[1]));
    return jsonResponse(data, 200, requestId, allowedOrigin);
  }

  // ---- Internal processor routes ------------------------------------------------
  if (pathname === '/internal/tools/claim') {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, null, 'POST, OPTIONS');
    }
    authenticateProcessor(request, runtime);
    const body = await readJsonBody(request, 8 * 1024).catch(() => ({}));
    const data = await service.claim(body, resolveBaseUrl(request, runtime));
    return jsonResponse(data, 200, requestId, null);
  }

  const internalJobMatch = pathname.match(/^\/internal\/tools\/jobs\/([^/]+)\/(progress|complete|fail)$/);
  if (internalJobMatch) {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, null, 'POST, OPTIONS');
    }
    authenticateProcessor(request, runtime);
    const jobId = decodeURIComponent(internalJobMatch[1]);
    const action = internalJobMatch[2];
    const body = await readJsonBody(request, 16 * 1024);
    if (action === 'progress') {
      const data = await service.progress(jobId, body);
      return jsonResponse(data, 200, requestId, null);
    }
    if (action === 'complete') {
      const data = await service.complete(jobId, body, resolveBaseUrl(request, runtime));
      return jsonResponse(data, 200, requestId, null);
    }
    const data = await service.fail(jobId, body);
    return jsonResponse(data, 200, requestId, null);
  }

  // Unknown paths under /api/tools or /internal/tools.
  return notFoundResponse(requestId, allowedOrigin);
}
