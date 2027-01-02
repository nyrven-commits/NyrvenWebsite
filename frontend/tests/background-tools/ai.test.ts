import { describe, expect, it } from 'vitest';
import {
  AI_CONSENT_STORAGE_KEY,
  AI_HEADER_NAMES,
  AiClientError,
  getAiCapabilities,
  grantAiConsent,
  inspectPngDimensions,
  isWebpBytes,
  parseAiCapabilities,
  parseAiErrorPayload,
  parseAiResponseMetadata,
  planAiRequestKey,
  readAiConsent,
  requestBackgroundRemoval,
  requestEnhance,
  resolveBackgroundRemovalGate,
  resolveDeclaredAiMime,
  revokeAiConsent,
  validateAiInput,
  type AiBackgroundRemovalCapability,
  type AiCapabilitiesResponse,
  type AiConsentStorage,
  type AiResponseMetadata,
} from '@/services/ai';
import {
  applyAiCutoutBrush,
  buildAiCutoutPreview,
  composeAiCutout,
  createAiCutoutState,
  isAiCutoutEmpty,
  resetAiCutout,
  summarizeAiCutout,
  trimAiCutoutToSubject,
} from '@/utils/aiCutout';
import {
  createRgbaImage,
  readColor,
  type RgbaImage,
} from '@/utils/backgroundCutout';
import { mergeAuthoritativeWallet } from '@/utils/walletSync';
import type { AuthUser } from '@/types/auth';

/* ── Fixtures ─────────────────────────────────────────────────────────────── */

const LIMITS = {
  maxEdge: 4096,
  maxPixels: 16_000_000,
  maxInputBytes: 25 * 1024 * 1024,
  maxOutputBytes: 50 * 1024 * 1024,
};

const BG_CAPABILITY: AiBackgroundRemovalCapability = {
  operation: 'background-removal',
  toolId: 'background-remover',
  available: true,
  reason: 'available',
  creditCost: 5,
  model: 'bria/rmbg-3.0',
  inputMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  outputMimeTypes: ['image/png'],
  limits: LIMITS,
};

function capabilitiesPayload(): AiCapabilitiesResponse {
  return {
    ok: true,
    contractVersion: 1,
    limits: LIMITS,
    operations: {
      backgroundRemoval: { ...BG_CAPABILITY, limits: { ...BG_CAPABILITY.limits } },
      enhance: {
        operation: 'enhance',
        toolId: 'image-enhancer',
        available: true,
        reason: 'available',
        creditCost: 8,
        model: 'Real-ESRGAN',
        inputMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
        outputMimeTypes: ['image/png', 'image/webp'],
        limits: LIMITS,
        models: {
          scale2: 'RealESRGAN_x2plus',
          photo4x: 'RealESRGAN_x4plus',
          illustration4x: 'RealESRGAN_x4plus_anime_6B',
        },
        scales: [2, 4],
        imageTypes: ['photo', 'illustration'],
        outputFormats: ['png', 'webp'],
      },
    },
  };
}

function capability(overrides: Partial<AiBackgroundRemovalCapability> = {}): AiBackgroundRemovalCapability {
  return { ...BG_CAPABILITY, ...overrides };
}

function writeUint32(bytes: Uint8Array, offset: number, value: number) {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

/** Minimal PNG header + IHDR chunk; enough for signature and dimension inspection. */
function pngBytes(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  writeUint32(bytes, 8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  writeUint32(bytes, 16, width);
  writeUint32(bytes, 20, height);
  bytes[24] = 8;
  bytes[25] = 6;
  return bytes;
}

/** Valid minimal VP8X WebP container; 30 bytes, default 4×4. */
function webpBytes(width = 4, height = 4): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  bytes.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  bytes.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
  bytes.set([0x0a, 0x00, 0x00, 0x00], 16); // chunk size 10
  const w = width - 1;
  const h = height - 1;
  bytes[24] = w & 0xff;
  bytes[25] = (w >> 8) & 0xff;
  bytes[26] = (w >> 16) & 0xff;
  bytes[27] = h & 0xff;
  bytes[28] = (h >> 8) & 0xff;
  bytes[29] = (h >> 16) & 0xff;
  return bytes;
}

function successHeaders(overrides: Record<string, string> = {}): HeadersInit {
  return {
    'Content-Type': 'image/png',
    'X-Request-Id': 'req-abc',
    [AI_HEADER_NAMES.operation]: 'background-removal',
    [AI_HEADER_NAMES.model]: 'bria/rmbg-3.0',
    [AI_HEADER_NAMES.inputWidth]: '4',
    [AI_HEADER_NAMES.inputHeight]: '4',
    [AI_HEADER_NAMES.outputWidth]: '4',
    [AI_HEADER_NAMES.outputHeight]: '4',
    [AI_HEADER_NAMES.outputFormat]: 'png',
    [AI_HEADER_NAMES.creditCost]: '5',
    [AI_HEADER_NAMES.creditsCharged]: '5',
    [AI_HEADER_NAMES.walletSource]: 'daily',
    [AI_HEADER_NAMES.creditState]: 'charged',
    [AI_HEADER_NAMES.operationId]: 'op-1',
    [AI_HEADER_NAMES.replayed]: 'false',
    [AI_HEADER_NAMES.tiled]: 'false',
    ...overrides,
  };
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/* ── Capability parsing ───────────────────────────────────────────────────── */

describe('AI capability contract', () => {
  it('parses the published capabilities payload', () => {
    const parsed = parseAiCapabilities(capabilitiesPayload());
    expect(parsed.contractVersion).toBe(1);
    expect(parsed.operations.backgroundRemoval.reason).toBe('available');
    expect(parsed.operations.backgroundRemoval.creditCost).toBe(5);
    expect(parsed.operations.enhance.scales).toEqual([2, 4]);
    expect(parsed.operations.enhance.outputFormats).toEqual(['png', 'webp']);
    expect(parsed.limits.maxEdge).toBe(4096);
  });

  it('keeps non-available reasons instead of inventing availability', () => {
    const payload = capabilitiesPayload();
    payload.operations.backgroundRemoval = {
      ...payload.operations.backgroundRemoval,
      available: false,
      reason: 'pricing_not_configured',
      creditCost: null,
    };
    const parsed = parseAiCapabilities(payload);
    expect(parsed.operations.backgroundRemoval.available).toBe(false);
    expect(parsed.operations.backgroundRemoval.reason).toBe('pricing_not_configured');
    expect(parsed.operations.backgroundRemoval.creditCost).toBeNull();
  });

  it('rejects malformed payloads', () => {
    expect(() => parseAiCapabilities({ ok: false })).toThrow();
    const badReason = capabilitiesPayload() as unknown as {
      operations: { backgroundRemoval: Record<string, unknown> };
    };
    badReason.operations.backgroundRemoval.reason = 'maybe';
    expect(() => parseAiCapabilities(badReason)).toThrow();
    expect(() => parseAiCapabilities({ ...capabilitiesPayload(), limits: {} })).toThrow();
  });
});

/* ── API client ───────────────────────────────────────────────────────────── */

describe('AI API client', () => {
  it('GETs the capabilities endpoint and parses the response', async () => {
    let seenUrl = '';
    let seenMethod = '';
    const fetchImpl: typeof fetch = async (input, init) => {
      seenUrl = String(input);
      seenMethod = init?.method ?? 'GET';
      return new Response(JSON.stringify(capabilitiesPayload()), {
        status: 200,
        headers: JSON_HEADERS,
      });
    };
    const result = await getAiCapabilities({
      fetchImpl,
      baseUrl: 'https://nyrven.test/',
    });
    expect(seenUrl).toBe('https://nyrven.test/api/tools/ai/capabilities');
    expect(seenMethod).toBe('GET');
    expect(result.operations.backgroundRemoval.available).toBe(true);
  });

  it('turns an error response into a structured AiClientError', async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          ok: false,
          error: { code: 'INTERNAL_ERROR', message: 'AI service unavailable' },
          requestId: 'req-9',
        }),
        { status: 503, headers: JSON_HEADERS },
      );
    await expect(getAiCapabilities({ fetchImpl, baseUrl: 'https://nyrven.test' })).rejects.toMatchObject({
      name: 'AiClientError',
      code: 'INTERNAL_ERROR',
      status: 503,
      message: 'AI service unavailable',
      requestId: 'req-9',
      retryable: true,
    });
  });

  it('sends the bearer token and idempotency key with the binary body', async () => {
    let seenHeaders: Headers | null = null;
    const fetchImpl: typeof fetch = async (_input, init) => {
      seenHeaders = new Headers(init?.headers);
      return new Response(pngBytes(4, 4), { status: 200, headers: successHeaders() });
    };
    const body = new Blob([pngBytes(4, 4)], { type: 'image/png' });
    const result = await requestBackgroundRemoval({
      body,
      bearerToken: 'firebase-token',
      idempotencyKey: 'idem-1',
      inputWidth: 4,
      inputHeight: 4,
      fetchImpl,
      baseUrl: 'https://nyrven.test',
    });
    expect(seenHeaders).not.toBeNull();
    const headers = seenHeaders as unknown as Headers;
    expect(headers.get('Authorization')).toBe('Bearer firebase-token');
    expect(headers.get('Content-Type')).toBe('image/png');
    expect(headers.get('Idempotency-Key')).toBe('idem-1');
    expect(result.mime).toBe('image/png');
    expect(result.requestId).toBe('req-abc');
    expect(result.bytes.byteLength).toBe(33);
  });
});

/* ── Binary response + metadata headers ───────────────────────────────────── */

describe('AI binary responses', () => {
  it('parses every X-Nyrven metadata header', () => {
    const metadata = parseAiResponseMetadata(
      new Headers(
        successHeaders({
          [AI_HEADER_NAMES.creditsCharged]: '3',
          [AI_HEADER_NAMES.walletSource]: 'mixed',
          [AI_HEADER_NAMES.creditState]: 'replayed',
          [AI_HEADER_NAMES.replayed]: 'true',
          [AI_HEADER_NAMES.tiled]: 'true',
        }),
      ),
    );
    expect(metadata).toEqual<AiResponseMetadata>({
      operation: 'background-removal',
      model: 'bria/rmbg-3.0',
      inputWidth: 4,
      inputHeight: 4,
      outputWidth: 4,
      outputHeight: 4,
      outputFormat: 'png',
      creditCost: 5,
      creditsCharged: 3,
      walletSource: 'mixed',
      creditState: 'replayed',
      operationId: 'op-1',
      replayed: true,
      tiled: true,
    });
  });

  it('rejects missing or malformed metadata headers', () => {
    const missing = new Headers(successHeaders());
    missing.delete(AI_HEADER_NAMES.model);
    expect(() => parseAiResponseMetadata(missing)).toThrow(/X-Nyrven-Model/);

    const badWidth = new Headers(successHeaders({ [AI_HEADER_NAMES.outputWidth]: 'wide' }));
    expect(() => parseAiResponseMetadata(badWidth)).toThrow();
  });

  it('accepts a real PNG response with matching dimensions', async () => {
    const bytes = pngBytes(4, 4);
    const fetchImpl: typeof fetch = async () =>
      new Response(bytes, { status: 200, headers: successHeaders() });
    const result = await requestBackgroundRemoval({
      body: new Blob([bytes], { type: 'image/png' }),
      bearerToken: 'token',
      inputWidth: 4,
      inputHeight: 4,
      fetchImpl,
      baseUrl: 'https://nyrven.test',
    });
    expect(inspectPngDimensions(result.bytes)).toEqual({ width: 4, height: 4 });
    expect(result.metadata.creditsCharged).toBe(5);
  });

  it('rejects a body that is not a valid PNG', async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: successHeaders() });
    await expect(
      requestBackgroundRemoval({
        body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
        bearerToken: 'token',
        inputWidth: 4,
        inputHeight: 4,
        fetchImpl,
        baseUrl: 'https://nyrven.test',
      }),
    ).rejects.toMatchObject({
      code: 'AI_INVALID_BINARY',
      retryable: true,
      reuseIdempotencyKey: true,
    });
  });

  it('rejects mismatched content type and mismatched dimensions', async () => {
    const bytes = pngBytes(4, 4);
    const wrongType: typeof fetch = async () =>
      new Response(bytes, {
        status: 200,
        headers: successHeaders({ 'Content-Type': 'image/webp' }),
      });
    await expect(
      requestBackgroundRemoval({
        body: new Blob([bytes], { type: 'image/png' }),
        bearerToken: 'token',
        inputWidth: 4,
        inputHeight: 4,
        fetchImpl: wrongType,
        baseUrl: 'https://nyrven.test',
      }),
    ).rejects.toMatchObject({ code: 'AI_INVALID_BINARY' });

    const wrongDims: typeof fetch = async () =>
      new Response(pngBytes(8, 4), { status: 200, headers: successHeaders() });
    await expect(
      requestBackgroundRemoval({
        body: new Blob([bytes], { type: 'image/png' }),
        bearerToken: 'token',
        inputWidth: 4,
        inputHeight: 4,
        fetchImpl: wrongDims,
        baseUrl: 'https://nyrven.test',
      }),
    ).rejects.toMatchObject({ code: 'AI_INVALID_BINARY' });
  });

  it('accepts WebP output for the enhance contract', async () => {
    expect(isWebpBytes(webpBytes())).toBe(true);
    expect(isWebpBytes(pngBytes(4, 4))).toBe(false);
    let seenUrl = '';
    const headers = successHeaders({
      'Content-Type': 'image/webp',
      [AI_HEADER_NAMES.operation]: 'enhance',
      [AI_HEADER_NAMES.model]: 'RealESRGAN_x2plus',
      [AI_HEADER_NAMES.outputWidth]: '8',
      [AI_HEADER_NAMES.outputHeight]: '8',
      [AI_HEADER_NAMES.outputFormat]: 'webp',
      [AI_HEADER_NAMES.creditsCharged]: '8',
      [AI_HEADER_NAMES.operationId]: 'op-enhance',
    });
    const fetchImpl: typeof fetch = async (input) => {
      seenUrl = String(input);
      return new Response(webpBytes(8, 8), { status: 200, headers });
    };
    const result = await requestEnhance({
      body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
      bearerToken: 'token',
      idempotencyKey: 'enh-1',
      scale: 2,
      imageType: 'photo',
      outputFormat: 'webp',
      inputWidth: 4,
      inputHeight: 4,
      fetchImpl,
      baseUrl: 'https://nyrven.test',
    });
    expect(seenUrl).toBe(
      'https://nyrven.test/api/tools/ai/enhance?scale=2&imageType=photo&outputFormat=webp',
    );
    expect(result.mime).toBe('image/webp');
    expect(result.metadata.outputFormat).toBe('webp');
    expect(result.metadata.operation).toBe('enhance');
  });
});

/* ── Error parsing + retry ────────────────────────────────────────────────── */

describe('AI error parsing and retry', () => {
  it('parses the structured error body and retryability', () => {
    expect(
      parseAiErrorPayload(
        {
          ok: false,
          error: { code: 'AI_PROVIDER_TIMEOUT', message: 'Provider took too long' },
          requestId: 'req-t',
        },
        504,
      ),
    ).toEqual({
      code: 'AI_PROVIDER_TIMEOUT',
      message: 'Provider took too long',
      requestId: 'req-t',
      retryable: true,
    });

    expect(parseAiErrorPayload(null, 400)).toMatchObject({
      code: 'AI_REQUEST_FAILED',
      retryable: false,
    });
  });

  it('marks AI_REQUEST_IN_PROGRESS as reusing the idempotency key', async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          ok: false,
          error: { code: 'AI_REQUEST_IN_PROGRESS', message: 'Still running' },
          requestId: 'req-progress',
        }),
        { status: 409, headers: JSON_HEADERS },
      );
    const error = await requestBackgroundRemoval({
      body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
      bearerToken: 'token',
      idempotencyKey: 'idem-progress',
      inputWidth: 4,
      inputHeight: 4,
      fetchImpl,
      baseUrl: 'https://nyrven.test',
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AiClientError);
    const aiError = error as AiClientError;
    expect(aiError.code).toBe('AI_REQUEST_IN_PROGRESS');
    expect(aiError.requestId).toBe('req-progress');
    expect(aiError.reuseIdempotencyKey).toBe(true);
  });

  it('reuses the same key after a network timeout, then resolves on retry', async () => {
    const seenKeys: string[] = [];
    let calls = 0;
    const fetchImpl: typeof fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      seenKeys.push(headers.get('Idempotency-Key') ?? '');
      calls += 1;
      if (calls === 1) throw new TypeError('network down');
      return new Response(pngBytes(4, 4), { status: 200, headers: successHeaders() });
    };
    const request = (idempotencyKey: string) =>
      requestBackgroundRemoval({
        body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
        bearerToken: 'token',
        idempotencyKey,
        inputWidth: 4,
        inputHeight: 4,
        fetchImpl,
        baseUrl: 'https://nyrven.test',
      });

    const first = await request('idem-timeout').catch((caught: unknown) => caught);
    expect(first).toMatchObject({
      code: 'AI_NETWORK_ERROR',
      reuseIdempotencyKey: true,
      status: 0,
    });

    const plan = planAiRequestKey({
      previous: { key: 'idem-timeout', signature: 'sig-1', outcome: 'unknown' },
      signature: 'sig-1',
      createKey: () => 'idem-fresh',
    });
    expect(plan.reuse).toBe(true);
    expect(plan.key).toBe('idem-timeout');

    const response = await request(plan.key);
    expect(response.metadata.operation).toBe('background-removal');
    expect(seenKeys).toEqual(['idem-timeout', 'idem-timeout']);
  });

  it('aborts a hung request as AI_CLIENT_TIMEOUT and keeps the key reusable', async () => {
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    await expect(
      requestBackgroundRemoval({
        body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
        bearerToken: 'token',
        idempotencyKey: 'idem-hung',
        inputWidth: 4,
        inputHeight: 4,
        fetchImpl,
        baseUrl: 'https://nyrven.test',
        timeoutMs: 10,
      }),
    ).rejects.toMatchObject({
      code: 'AI_CLIENT_TIMEOUT',
      retryable: true,
      reuseIdempotencyKey: true,
    });
  });
});

/* ── Capability gating ────────────────────────────────────────────────────── */

describe('AI capability gating', () => {
  const input = { mime: 'image/png', byteLength: null, width: 100, height: 100 };

  it('reports loading before the first response', () => {
    expect(
      resolveBackgroundRemovalGate({ capability: null, loading: true, error: null, input }).kind,
    ).toBe('loading');
    expect(
      resolveBackgroundRemovalGate({ capability: null, loading: false, error: null, input }).kind,
    ).toBe('loading');
  });

  it('gates each backend reason with its own state', () => {
    expect(
      resolveBackgroundRemovalGate({
        capability: capability({ available: false, reason: 'disabled' }),
        loading: false,
        error: null,
        input,
      }).kind,
    ).toBe('disabled');
    expect(
      resolveBackgroundRemovalGate({
        capability: capability({ available: false, reason: 'pricing_not_configured', creditCost: null }),
        loading: false,
        error: null,
        input,
      }).kind,
    ).toBe('pricing_not_configured');
    expect(
      resolveBackgroundRemovalGate({
        capability: capability({ available: false, reason: 'provider_not_configured' }),
        loading: false,
        error: null,
        input,
      }).kind,
    ).toBe('provider_not_configured');
  });

  it('reports provider_unavailable when the capabilities request fails', () => {
    const gate = resolveBackgroundRemovalGate({
      capability: null,
      loading: false,
      error: 'Could not reach the AI service',
      input,
    });
    expect(gate.kind).toBe('provider_unavailable');
    expect(gate.message).toBe('Could not reach the AI service');
  });

  it('reports unsupported_input for types or sizes the contract rejects', () => {
    expect(
      resolveBackgroundRemovalGate({
        capability: capability(),
        loading: false,
        error: null,
        input: { ...input, mime: 'image/gif' },
      }).kind,
    ).toBe('unsupported_input');
    expect(
      resolveBackgroundRemovalGate({
        capability: capability(),
        loading: false,
        error: null,
        input: { ...input, width: 5000 },
      }).kind,
    ).toBe('unsupported_input');
  });

  it('is available only when the server reason is available and input is valid', () => {
    const gate = resolveBackgroundRemovalGate({
      capability: capability(),
      loading: false,
      error: null,
      input,
    });
    expect(gate.kind).toBe('available');
    expect(gate.reason).toBe('available');
  });
});

/* ── Input validation ─────────────────────────────────────────────────────── */

describe('AI input validation', () => {
  it('accepts PNG, JPEG and WebP within the limits', () => {
    for (const mime of ['image/png', 'image/jpeg', 'image/webp']) {
      expect(
        validateAiInput({ mime, byteLength: 1024, width: 2000, height: 2000, capability: capability() }),
      ).toEqual({ ok: true });
    }
  });

  it('allows unknown encoded size while only the decoded preview is known', () => {
    expect(
      validateAiInput({ mime: 'image/png', byteLength: null, width: 100, height: 100, capability: null }),
    ).toEqual({ ok: true });
  });

  it('rejects unsupported, empty, oversized and over-dimensioned input', () => {
    expect(
      validateAiInput({ mime: 'image/gif', byteLength: 100, width: 10, height: 10, capability: null }),
    ).toMatchObject({ ok: false, problem: 'unsupported_type' });
    expect(
      validateAiInput({ mime: 'image/png', byteLength: 0, width: 10, height: 10, capability: null }),
    ).toMatchObject({ ok: false, problem: 'empty' });
    expect(
      validateAiInput({
        mime: 'image/png',
        byteLength: 26 * 1024 * 1024,
        width: 10,
        height: 10,
        capability: null,
      }),
    ).toMatchObject({ ok: false, problem: 'too_large_bytes' });
    expect(
      validateAiInput({
        mime: 'image/png',
        byteLength: 100,
        width: 4097,
        height: 100,
        capability: null,
      }),
    ).toMatchObject({ ok: false, problem: 'too_large_dimensions' });
    expect(
      validateAiInput({
        mime: 'image/png',
        byteLength: 100,
        width: 5000,
        height: 5000,
        capability: null,
      }),
    ).toMatchObject({ ok: false, problem: 'too_large_dimensions' });
  });

  it('resolves declared MIME from the filename when the browser reports none', () => {
    expect(resolveDeclaredAiMime('photo.JPG', '')).toBe('image/jpeg');
    expect(resolveDeclaredAiMime('photo.png', 'image/png')).toBe('image/png');
    expect(resolveDeclaredAiMime('photo.webp', 'application/octet-stream')).toBe('image/webp');
    expect(resolveDeclaredAiMime('photo.gif', 'image/gif')).toBe('image/gif');
  });
});

/* ── Idempotency planning ─────────────────────────────────────────────────── */

describe('AI idempotency planning', () => {
  it('reuses unknown and in-progress keys for the same input', () => {
    for (const outcome of ['unknown', 'in_progress'] as const) {
      const plan = planAiRequestKey({
        previous: { key: 'key-1', signature: 'sig-1', outcome },
        signature: 'sig-1',
        createKey: () => 'key-new',
      });
      expect(plan).toMatchObject({ key: 'key-1', reuse: true });
    }
  });

  it('creates a fresh key after a settled or failed outcome', () => {
    for (const outcome of ['settled', 'failed'] as const) {
      const plan = planAiRequestKey({
        previous: { key: 'key-1', signature: 'sig-1', outcome },
        signature: 'sig-1',
        createKey: () => 'key-new',
      });
      expect(plan).toMatchObject({ key: 'key-new', reuse: false });
      expect(plan.state.outcome).toBe('unknown');
      expect(plan.state.key).toBe('key-new');
    }
  });

  it('creates a fresh key when the input signature changes or there is no history', () => {
    expect(
      planAiRequestKey({
        previous: { key: 'key-1', signature: 'sig-1', outcome: 'unknown' },
        signature: 'sig-2',
        createKey: () => 'key-new',
      }),
    ).toMatchObject({ key: 'key-new', reuse: false });
    expect(
      planAiRequestKey({ previous: null, signature: 'sig-1', createKey: () => 'key-new' }),
    ).toMatchObject({ key: 'key-new', reuse: false });
  });
});

/* ── Consent storage ──────────────────────────────────────────────────────── */

function memoryStorage(): AiConsentStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('AI consent storage', () => {
  it('persists versioned consent and revokes it', () => {
    const storage = memoryStorage();
    expect(readAiConsent(storage)).toBeNull();
    const record = grantAiConsent(storage, '2027-01-02T10:00:00.000Z');
    expect(record).not.toBeNull();
    expect(readAiConsent(storage)).toEqual(record);
    expect(storage.map.has(AI_CONSENT_STORAGE_KEY)).toBe(true);
    revokeAiConsent(storage);
    expect(readAiConsent(storage)).toBeNull();
  });

  it('ignores corrupt or old-version consent', () => {
    const storage = memoryStorage();
    storage.map.set(AI_CONSENT_STORAGE_KEY, '{oops');
    expect(readAiConsent(storage)).toBeNull();
    storage.map.set(
      AI_CONSENT_STORAGE_KEY,
      JSON.stringify({ version: 0, operation: 'background-removal', acceptedAt: 'x' }),
    );
    expect(readAiConsent(storage)).toBeNull();
    storage.map.set(
      AI_CONSENT_STORAGE_KEY,
      JSON.stringify({ version: 1, operation: 'enhance', acceptedAt: 'x' }),
    );
    expect(readAiConsent(storage)).toBeNull();
  });

  it('returns null safely when storage is unavailable', () => {
    expect(readAiConsent(null)).toBeNull();
    expect(grantAiConsent(null)).toBeNull();
    expect(() => revokeAiConsent(null)).not.toThrow();
  });
});

/* ── Authoritative wallet sync ────────────────────────────────────────────── */

describe('wallet sync', () => {
  const profile: AuthUser = {
    uid: 'u1',
    email: 'user@example.com',
    displayName: 'Tester',
    emailVerified: true,
    role: 'user',
    tier: 1,
    status: 'active',
    dailyCredits: 10,
    dailyCap: 20,
    purchasedCredits: 5,
  };

  it('merges authoritative wallet fields after a Worker charge or refund', () => {
    const next = mergeAuthoritativeWallet(profile, {
      dailyCredits: 5,
      purchasedCredits: 5,
      dailyCap: 20,
      tier: 1,
      xp: 120,
    });
    expect(next).not.toBe(profile);
    expect(next.dailyCredits).toBe(5);
    expect(next.xp).toBe(120);
    expect(next.purchasedCredits).toBe(5);
  });

  it('keeps the same object when the snapshot is unchanged', () => {
    const same = mergeAuthoritativeWallet(profile, {
      dailyCredits: 10,
      purchasedCredits: 5,
      dailyCap: 20,
      tier: 1,
    });
    expect(same).toBe(profile);
  });

  it('ignores invalid or negative wallet values', () => {
    const next = mergeAuthoritativeWallet(profile, {
      dailyCredits: -4,
      purchasedCredits: '7',
      dailyCap: Number.NaN,
      tier: 2,
    });
    expect(next.dailyCredits).toBe(10);
    expect(next.purchasedCredits).toBe(5);
    expect(next.dailyCap).toBe(20);
    expect(next.tier).toBe(2);
  });
});

/* ── AI mask editing + compositing ────────────────────────────────────────── */

function solid(width: number, height: number, r: number, g: number, b: number, a: number): RgbaImage {
  const image = createRgbaImage(width, height);
  for (let index = 0; index < width * height; index += 1) {
    image.data[index * 4] = r;
    image.data[index * 4 + 1] = g;
    image.data[index * 4 + 2] = b;
    image.data[index * 4 + 3] = a;
  }
  return image;
}

/** 10x10 opaque source; the "AI result" keeps only a centered 2x2 patch. */
function maskFixture(): { source: RgbaImage; aiResult: RgbaImage; state: ReturnType<typeof createAiCutoutState> } {
  const source = solid(10, 10, 200, 40, 40, 255);
  const aiResult = solid(10, 10, 200, 40, 40, 0);
  for (let y = 4; y <= 5; y += 1) {
    for (let x = 4; x <= 5; x += 1) {
      aiResult.data[(y * 10 + x) * 4 + 3] = 255;
    }
  }
  return { source, aiResult, state: createAiCutoutState(source, aiResult) };
}

function alphaAt(image: RgbaImage, x: number, y: number): number {
  return image.data[(y * image.width + x) * 4 + 3];
}

describe('AI mask editing', () => {
  it('keeps original, untouched AI alpha and working copies separate', () => {
    const { source, aiResult, state } = maskFixture();
    expect(state.working).not.toBe(aiResult);
    expect(alphaAt(state.working, 0, 0)).toBe(0);
    expect(alphaAt(state.working, 4, 4)).toBe(255);
    expect(state.aiAlpha[(0 * 10 + 0)]).toBe(0);
    expect(state.sourceAlpha[0]).toBe(255);
    expect(alphaAt(source, 0, 0)).toBe(255);
  });

  it('erases working alpha without touching the AI result or the original', () => {
    const { aiResult, source, state } = maskFixture();
    const outcome = applyAiCutoutBrush(state, {
      mode: 'erase',
      from: { x: 4.5, y: 4.5 },
      to: { x: 4.5, y: 4.5 },
      radius: 0.8,
      hardness: 100,
    });
    expect(outcome.changed).toBeGreaterThan(0);
    expect(alphaAt(state.working, 4, 4)).toBeLessThan(255);
    expect(alphaAt(aiResult, 4, 4)).toBe(255);
    expect(alphaAt(source, 4, 4)).toBe(255);
  });

  it('restores pixels toward the original alpha, even where the model removed them', () => {
    const { state } = maskFixture();
    // (1,1) was fully removed by the model; a restore stroke brings the source pixel back.
    expect(alphaAt(state.working, 1, 1)).toBe(0);
    applyAiCutoutBrush(state, {
      mode: 'restore',
      from: { x: 1.5, y: 1.5 },
      to: { x: 1.5, y: 1.5 },
      radius: 0.8,
      hardness: 100,
    });
    expect(alphaAt(state.working, 1, 1)).toBe(255);
    // The untouched provider alpha is unchanged so "reset edits" still works.
    expect(state.aiAlpha[1 * 10 + 1]).toBe(0);
  });

  it('resets manual edits back to the untouched AI result', () => {
    const { state } = maskFixture();
    applyAiCutoutBrush(state, {
      mode: 'erase',
      from: { x: 4.5, y: 4.5 },
      to: { x: 4.5, y: 4.5 },
      radius: 1.2,
      hardness: 100,
    });
    expect(alphaAt(state.working, 4, 4)).toBeLessThan(255);
    const reset = resetAiCutout(state);
    expect(Array.from(reset.data)).toEqual(Array.from(state.aiResult.data));
    expect(reset).not.toBe(state.aiResult);
    // Mutating the reset copy cannot corrupt the retained provider result.
    reset.data[0] = 123;
    expect(state.aiResult.data[0]).toBe(200);
  });

  it('treats feather as a derived preview/export step that never mutates the editable mask', () => {
    const { state } = maskFixture();
    const before = Array.from(state.working.data);
    const preview = buildAiCutoutPreview(state.working, 2);
    expect(preview).not.toBe(state.working);
    expect(Array.from(state.working.data)).toEqual(before);
    // Feather softens the hard edge of the kept 2x2 patch.
    expect(alphaAt(preview, 3, 4)).toBeGreaterThan(0);
    expect(alphaAt(preview, 3, 4)).toBeLessThan(255);
  });

  it('summarizes, detects empty masks and trims to subject bounds', () => {
    const { state } = maskFixture();
    const stats = summarizeAiCutout(state.working);
    expect(stats.opaque).toBe(4);
    expect(stats.transparent).toBe(96);
    expect(stats.bounds).toEqual({ left: 4, top: 4, width: 2, height: 2 });
    expect(isAiCutoutEmpty(state.working)).toBe(false);

    const trimmed = trimAiCutoutToSubject(state.working);
    expect(trimmed).not.toBeNull();
    expect(trimmed?.width).toBe(2);
    expect(trimmed?.height).toBe(2);

    const empty = solid(4, 4, 0, 0, 0, 0);
    expect(isAiCutoutEmpty(empty)).toBe(true);
    expect(trimAiCutoutToSubject(empty)).toBeNull();
  });

  it('composes replacement backgrounds for preview/export without changing alpha of the source', () => {
    const { state } = maskFixture();
    const composed = composeAiCutout(state.working, 'white', { r: 0, g: 0, b: 0 });
    expect(composed).not.toBe(state.working);
    expect(alphaAt(composed, 0, 0)).toBe(255);
    expect(alphaAt(state.working, 0, 0)).toBe(0);
    expect(alphaAt(composed, 4, 4)).toBe(255);
    const solidBg = composeAiCutout(state.working, 'solid', { r: 10, g: 20, b: 30 });
    expect(readColor(solidBg, 0, 0)).toEqual({ r: 10, g: 20, b: 30, a: 255 });
    const transparent = composeAiCutout(state.working, 'transparent', { r: 10, g: 20, b: 30 });
    expect(transparent).toBe(state.working);
  });
});

/* ── Local Color Key regression guard (Phase 2C untouched) ────────────────── */

describe('Local Color Key remains available alongside AI', () => {
  it('keeps the pixel helpers for local keying intact', async () => {
    const cutout = await import('@/utils/backgroundCutout');
    const image = createRgbaImage(8, 8);
    for (let index = 0; index < 64; index += 1) {
      image.data[index * 4] = 255;
      image.data[index * 4 + 1] = 255;
      image.data[index * 4 + 2] = 255;
      image.data[index * 4 + 3] = 255;
    }
    for (let y = 2; y < 6; y += 1) {
      for (let x = 2; x < 6; x += 1) {
        const offset = (y * 8 + x) * 4;
        image.data[offset] = 20;
        image.data[offset + 1] = 120;
        image.data[offset + 2] = 200;
      }
    }
    const working = cutout.cloneRgbaImage(image);
    const { mask } = cutout.buildBackgroundMask(working, { tolerance: 20, mode: 'edge-connected' });
    cutout.applyMaskToAlpha(working, mask);
    const stats = cutout.summarizeAlpha(working);
    expect(stats.opaque).toBe(16);
    expect(stats.transparent).toBe(48);
  });
});
