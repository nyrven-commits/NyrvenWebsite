import { buildSecurityHeaders } from '../middleware/cors';

export interface ApiErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
  };
  requestId: string;
}

export function getRequestId(request: Request): string {
  const incoming = request.headers.get('X-Request-Id')?.trim();
  if (incoming && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

export function jsonResponse<T>(
  data: T,
  status: number,
  requestId: string,
  allowedOrigin: string | null,
  extraHeaders?: Record<string, string>
): Response {
  const headers = buildSecurityHeaders(allowedOrigin);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Request-Id', requestId);

  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      headers.set(key, value);
    }
  }

  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(
  code: string,
  message: string,
  status: number,
  requestId: string,
  allowedOrigin: string | null,
  extraHeaders?: Record<string, string>
): Response {
  const body: ApiErrorBody = {
    ok: false,
    error: { code, message },
    requestId,
  };
  return jsonResponse(body, status, requestId, allowedOrigin, extraHeaders);
}

export function notFoundResponse(
  requestId: string,
  allowedOrigin: string | null
): Response {
  return errorResponse(
    'NOT_FOUND',
    'The requested endpoint does not exist.',
    404,
    requestId,
    allowedOrigin
  );
}

export function methodNotAllowedResponse(
  requestId: string,
  allowedOrigin: string | null,
  allow: string
): Response {
  return errorResponse(
    'METHOD_NOT_ALLOWED',
    'HTTP method is not allowed for this endpoint.',
    405,
    requestId,
    allowedOrigin,
    { Allow: allow }
  );
}

export function internalErrorResponse(
  requestId: string,
  allowedOrigin: string | null
): Response {
  return errorResponse(
    'INTERNAL_ERROR',
    'An unexpected server error occurred.',
    500,
    requestId,
    allowedOrigin
  );
}
