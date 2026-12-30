import type { ApiErrorPayload, ApiHealthResponse } from '@/types/ui';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;

  constructor(params: { status: number; code: string; message: string; requestId?: string }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
  bearerToken?: string | null;
}

export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL ?? '';
  return raw.trim().replace(/\/+$/, '');
}

function parseErrorPayload(errorBody: ApiErrorPayload): { code?: string; message?: string } {
  if (errorBody.error && typeof errorBody.error === 'object') {
    return {
      code: errorBody.error.code ?? errorBody.code,
      message: errorBody.error.message ?? errorBody.message,
    };
  }
  return {
    code: errorBody.code,
    message: errorBody.message ?? (typeof errorBody.error === 'string' ? errorBody.error : undefined),
  };
}

/**
 * Minimal HTTPS client for NYRVEN's Cloudflare Workers API.
 * Accepts both the current nested `{ ok: false, error: { code, message } }`
 * envelope and legacy flat error payloads.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  if (!baseUrl) {
    throw new ApiClientError({
      status: 0,
      code: 'API_BASE_URL_NOT_CONFIGURED',
      message: 'VITE_API_BASE_URL is not configured yet.',
    });
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };

  if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.bearerToken) {
    headers.Authorization = `Bearer ${options.bearerToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${normalizedPath}`, {
      ...options,
      headers,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiClientError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the NYRVEN API. Check your connection and try again.',
    });
  }

  const headerRequestId = response.headers.get('X-Request-Id') ?? undefined;
  const contentType = response.headers.get('Content-Type') ?? '';
  const isJson = contentType.includes('application/json');

  if (!response.ok) {
    const errorBody: ApiErrorPayload = isJson
      ? ((await response.json().catch(() => ({}))) as ApiErrorPayload)
      : {};
    const parsed = parseErrorPayload(errorBody);

    throw new ApiClientError({
      status: response.status,
      code: parsed.code ?? `HTTP_${response.status}`,
      message: parsed.message ?? (response.statusText || 'Request failed.'),
      requestId: errorBody.requestId ?? headerRequestId,
    });
  }

  if (!isJson) {
    throw new ApiClientError({
      status: response.status,
      code: 'INVALID_RESPONSE_FORMAT',
      message: 'Expected a JSON response from the API.',
      requestId: headerRequestId,
    });
  }

  return (await response.json()) as T;
}

export function checkApiHealth(): Promise<ApiHealthResponse> {
  return apiRequest<ApiHealthResponse>('/api/health', { method: 'GET' });
}
