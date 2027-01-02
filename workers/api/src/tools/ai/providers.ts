import {
  AI_BACKGROUND_REMOVAL_MODEL,
  AI_LIMITS,
  TOOL_ERROR_CODES,
} from '@nyrven/tools-contract';
import type { WorkersAiBinding } from '../../types/env';
import { ToolsError } from '../errors';
import { base64ToBytes, bytesToBase64, parseDataImageUri } from './image';
import type {
  BackgroundRemovalProvider,
  BackgroundRemovalProviderInput,
  EnhanceProvider,
  EnhanceProviderInput,
} from './types';

function isForbiddenHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (!host || host.includes(':')) return true;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa')) {
    return true;
  }
  // Reject IPv4/IPv6 literals outright to avoid SSRF via literal addresses.
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true;
  if (!host.includes('.')) return true;
  return false;
}

/**
 * Validates the temporary provider output URL before the Worker fetches it.
 * Only public HTTPS hosts on the default port are accepted; redirects,
 * credentials, private hosts, and literal IP addresses are rejected.
 */
export function validateProviderOutputUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ToolsError(
      TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
      502,
      'The AI provider returned an invalid output reference.'
    );
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw new ToolsError(
      TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
      502,
      'The AI provider returned an invalid output reference.'
    );
  }
  if (isForbiddenHost(url.hostname)) {
    throw new ToolsError(
      TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
      502,
      'The AI provider returned an invalid output reference.'
    );
  }
  return url;
}

function findImageString(payload: unknown, depth = 0): string | null {
  if (typeof payload === 'string') return payload;
  if (depth > 3 || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const record = payload as Record<string, unknown>;
  for (const key of ['image', 'result', 'output', 'data']) {
    if (Object.prototype.hasOwnProperty.call(record, key)) {
      const found = findImageString(record[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

async function readLimitedResponseBytes(
  response: Response,
  maxBytes: number,
  invalidStatus: number
): Promise<Uint8Array> {
  const rawLength = response.headers.get('Content-Length');
  if (rawLength) {
    const parsed = Number(rawLength);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
        invalidStatus,
        'The AI provider returned an oversized image.'
      );
    }
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength <= 0 || buffer.byteLength > maxBytes) {
    throw new ToolsError(
      TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
      invalidStatus,
      'The AI provider returned an invalid image.'
    );
  }
  return new Uint8Array(buffer);
}

export class CloudflareRmbgProvider implements BackgroundRemovalProvider {
  readonly name = 'cloudflare-workers-ai';
  private readonly ai: WorkersAiBinding;
  private readonly fetchImpl?: typeof fetch;

  constructor(ai: WorkersAiBinding, fetchImpl?: typeof fetch) {
    this.ai = ai;
    this.fetchImpl = fetchImpl;
  }

  private async fetchProviderUrl(url: URL, signal: AbortSignal): Promise<Uint8Array> {
    const fetchFn = this.fetchImpl ?? globalThis.fetch.bind(globalThis);
    const response = await fetchFn(url.toString(), {
      method: 'GET',
      redirect: 'error',
      signal,
    });
    if (!response.ok) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_FAILED,
        502,
        'The AI provider output could not be retrieved.',
        true
      );
    }
    return readLimitedResponseBytes(response, AI_LIMITS.maxOutputBytes, 502);
  }

  async removeBackground(input: BackgroundRemovalProviderInput): Promise<{ bytes: Uint8Array }> {
    const dataUri = `data:${input.mime};base64,${bytesToBase64(input.bytes)}`;
    let payload: unknown = await this.ai.run(AI_BACKGROUND_REMOVAL_MODEL, {
      image: dataUri,
      preserve_alpha: true,
    });
    if (typeof Response !== 'undefined' && payload instanceof Response) {
      payload = await payload.json().catch(() => null);
    }
    const imageValue = findImageString(payload);
    if (!imageValue) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
        502,
        'The AI provider did not return an image.'
      );
    }
    const trimmed = imageValue.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      const url = validateProviderOutputUrl(trimmed);
      const bytes = await this.fetchProviderUrl(url, input.signal);
      return { bytes };
    }
    if (trimmed.startsWith('data:')) {
      const decoded = parseDataImageUri(trimmed);
      if (!decoded) {
        throw new ToolsError(
          TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
          502,
          'The AI provider returned an invalid image payload.'
        );
      }
      return { bytes: decoded };
    }
    const decoded = base64ToBytes(trimmed);
    if (!decoded) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
        502,
        'The AI provider returned an invalid image payload.'
      );
    }
    return { bytes: decoded };
  }
}

export interface PrivateGpuEnhanceProviderOptions {
  endpoint: string;
  token: string;
  fetchImpl?: typeof fetch;
}

export class PrivateGpuEnhanceProvider implements EnhanceProvider {
  readonly name = 'private-gpu';
  private readonly endpoint: string;
  private readonly token: string;
  private readonly fetchImpl?: typeof fetch;

  constructor(options: PrivateGpuEnhanceProviderOptions) {
    this.endpoint = options.endpoint;
    this.token = options.token;
    this.fetchImpl = options.fetchImpl;
  }

  async enhance(input: EnhanceProviderInput): Promise<{ bytes: Uint8Array }> {
    const fetchFn = this.fetchImpl ?? globalThis.fetch.bind(globalThis);
    const extension = input.mime === 'image/png' ? 'png' : input.mime === 'image/webp' ? 'webp' : 'jpg';
    const form = new FormData();
    form.append(
      'image',
      new Blob([input.bytes.slice().buffer], { type: input.mime }),
      `input.${extension}`
    );
    form.append('scale', String(input.scale));
    form.append('imageType', input.imageType);
    form.append('model', input.model);
    form.append('outputFormat', input.outputFormat);
    form.append('tiled', 'true');
    form.append('tileSize', String(input.tileSize));
    form.append('tileOverlap', String(input.tileOverlap));

    const response = await fetchFn(this.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'image/png, image/webp, application/json',
      },
      body: form,
      redirect: 'error',
      signal: input.signal,
    });

    if (!response.ok) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_FAILED,
        502,
        'The enhancement provider could not complete this request.',
        true
      );
    }

    const contentType = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (contentType === 'application/json') {
      const rawLength = response.headers.get('Content-Length');
      if (rawLength && Number(rawLength) > AI_LIMITS.maxOutputBytes) {
        throw new ToolsError(
          TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
          502,
          'The enhancement provider returned an oversized image.'
        );
      }
      const payload = (await response.json().catch(() => null)) as unknown;
      const imageValue =
        payload && typeof payload === 'object' && !Array.isArray(payload)
          ? findImageString(payload)
          : null;
      if (!imageValue) {
        throw new ToolsError(
          TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
          502,
          'The enhancement provider did not return an image.'
        );
      }
      const trimmed = imageValue.trim();
      if (/^https?:\/\//i.test(trimmed)) {
        throw new ToolsError(
          TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
          502,
          'The enhancement provider returned an unexpected output reference.'
        );
      }
      const decoded = trimmed.startsWith('data:')
        ? parseDataImageUri(trimmed)
        : base64ToBytes(trimmed);
      if (!decoded || decoded.byteLength > AI_LIMITS.maxOutputBytes) {
        throw new ToolsError(
          TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
          502,
          'The enhancement provider returned an invalid image payload.'
        );
      }
      return { bytes: decoded };
    }

    if (
      contentType &&
      !contentType.startsWith('image/') &&
      contentType !== 'application/octet-stream'
    ) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
        502,
        'The enhancement provider returned an unsupported response format.'
      );
    }
    const bytes = await readLimitedResponseBytes(response, AI_LIMITS.maxOutputBytes, 502);
    return { bytes };
  }
}
