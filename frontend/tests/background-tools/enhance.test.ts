import { describe, expect, it } from 'vitest';
import {
  AI_CONSENT_STORAGE_KEY,
  AI_ENHANCE_CONSENT_STORAGE_KEY,
  AI_ENHANCEMENT_MODELS,
  AI_HEADER_NAMES,
  AiClientError,
  buildEnhanceOutputFilename,
  computeEnhanceRequestSignature,
  detectAiImage,
  detectImageFormat,
  enhancementModelKey,
  grantAiConsent,
  grantAiEnhanceConsent,
  hasAiEnhanceConsent,
  inspectJpegDimensions,
  inspectWebpDimensions,
  isEnhancementCombinationSupported,
  parseAiCapabilities,
  planAiRequestKey,
  preflightEnhanceOutput,
  readAiConsent,
  readAiEnhanceConsent,
  requestEnhance,
  resolveEnhanceGate,
  resolveEnhanceModelChoice,
  resolveEnhanceOutputFormat,
  resolveEnhanceOutputFormats,
  resolveEnhancementModel,
  revokeAiEnhanceConsent,
  validateEnhanceInput,
  type AiCapabilitiesResponse,
  type AiConsentStorage,
  type AiEnhanceCapability,
} from '@/services/ai';
import { getToolWorkspaceProfile } from '@/data/toolPresets';

/* ── Fixtures ─────────────────────────────────────────────────────────────── */

const LIMITS = {
  maxEdge: 4096,
  maxPixels: 16_000_000,
  maxInputBytes: 25 * 1024 * 1024,
  maxOutputBytes: 50 * 1024 * 1024,
};

const ENHANCE_CAPABILITY: AiEnhanceCapability = {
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
};

function enhanceCapability(overrides: Partial<AiEnhanceCapability> = {}): AiEnhanceCapability {
  return { ...ENHANCE_CAPABILITY, ...overrides };
}

function writeUint32(bytes: Uint8Array, offset: number, value: number) {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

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

function jpegBytes(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0xff, 0xd8, 0xff, 0xc0], 0);
  bytes[4] = 0x00;
  bytes[5] = 0x11;
  bytes[6] = 8;
  bytes[7] = (height >> 8) & 0xff;
  bytes[8] = height & 0xff;
  bytes[9] = (width >> 8) & 0xff;
  bytes[10] = width & 0xff;
  return bytes;
}

function riffHeader(bytes: Uint8Array, fourcc: string, chunkSize: number) {
  bytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  bytes.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  for (let i = 0; i < 4; i += 1) bytes[12 + i] = fourcc.charCodeAt(i);
  bytes[16] = chunkSize & 0xff;
  bytes[17] = (chunkSize >> 8) & 0xff;
  bytes[18] = (chunkSize >> 16) & 0xff;
  bytes[19] = (chunkSize >> 24) & 0xff;
}

function webpVp8x(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  riffHeader(bytes, 'VP8X', 10);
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

function webpVp8(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  riffHeader(bytes, 'VP8 ', 10);
  bytes[23] = 0x9d;
  bytes[24] = 0x01;
  bytes[25] = 0x2a;
  bytes[26] = width & 0xff;
  bytes[27] = (width >> 8) & 0x3f;
  bytes[28] = height & 0xff;
  bytes[29] = (height >> 8) & 0x3f;
  return bytes;
}

function webpVp8l(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(26);
  riffHeader(bytes, 'VP8L', 5);
  const w = width - 1;
  const h = height - 1;
  bytes[20] = 0x2f;
  bytes[21] = w & 0xff;
  bytes[22] = ((w >> 8) & 0x3f) | ((h & 0x03) << 6);
  bytes[23] = (h >> 2) & 0xff;
  bytes[24] = (h >> 10) & 0x0f;
  return bytes;
}

function capabilitiesPayload(): AiCapabilitiesResponse {
  return {
    ok: true,
    contractVersion: 1,
    limits: LIMITS,
    operations: {
      backgroundRemoval: {
        operation: 'background-removal',
        toolId: 'background-remover',
        available: true,
        reason: 'available',
        creditCost: 5,
        model: 'bria/rmbg-3.0',
        inputMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
        outputMimeTypes: ['image/png'],
        limits: LIMITS,
      },
      enhance: { ...ENHANCE_CAPABILITY, limits: { ...ENHANCE_CAPABILITY.limits } },
    },
  };
}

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

function enhanceHeaders(overrides: Record<string, string> = {}): HeadersInit {
  return {
    'Content-Type': 'image/png',
    'X-Request-Id': 'req-enh',
    [AI_HEADER_NAMES.operation]: 'enhance',
    [AI_HEADER_NAMES.model]: 'RealESRGAN_x2plus',
    [AI_HEADER_NAMES.inputWidth]: '4',
    [AI_HEADER_NAMES.inputHeight]: '4',
    [AI_HEADER_NAMES.outputWidth]: '8',
    [AI_HEADER_NAMES.outputHeight]: '8',
    [AI_HEADER_NAMES.outputFormat]: 'png',
    [AI_HEADER_NAMES.creditCost]: '8',
    [AI_HEADER_NAMES.creditsCharged]: '8',
    [AI_HEADER_NAMES.walletSource]: 'daily',
    [AI_HEADER_NAMES.creditState]: 'charged',
    [AI_HEADER_NAMES.operationId]: 'op-enh',
    [AI_HEADER_NAMES.replayed]: 'false',
    [AI_HEADER_NAMES.tiled]: 'true',
    ...overrides,
  };
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/* ── Approved model matrix ────────────────────────────────────────────────── */

describe('Image Enhancer approved model matrix', () => {
  it('maps only the approved scale/image-type combinations', () => {
    expect(isEnhancementCombinationSupported(2, 'photo')).toBe(true);
    expect(isEnhancementCombinationSupported(4, 'photo')).toBe(true);
    expect(isEnhancementCombinationSupported(4, 'illustration')).toBe(true);
    expect(isEnhancementCombinationSupported(2, 'illustration')).toBe(false);

    expect(resolveEnhancementModel(2, 'photo')).toBe('RealESRGAN_x2plus');
    expect(resolveEnhancementModel(4, 'photo')).toBe('RealESRGAN_x4plus');
    expect(resolveEnhancementModel(4, 'illustration')).toBe('RealESRGAN_x4plus_anime_6B');
    expect(resolveEnhancementModel(2, 'illustration')).toBeNull();
    expect(enhancementModelKey(2, 'illustration')).toBeNull();
    expect(AI_ENHANCEMENT_MODELS).toEqual({
      scale2: 'RealESRGAN_x2plus',
      photo4x: 'RealESRGAN_x4plus',
      illustration4x: 'RealESRGAN_x4plus_anime_6B',
    });
  });

  it('requires the server capability to advertise the approved model', () => {
    const available = resolveEnhanceModelChoice({
      scale: 4,
      imageType: 'illustration',
      capability: enhanceCapability(),
    });
    expect(available).toMatchObject({
      supported: true,
      available: true,
      model: 'RealESRGAN_x4plus_anime_6B',
      modelKey: 'illustration4x',
    });

    const wrongModel = resolveEnhanceModelChoice({
      scale: 2,
      imageType: 'photo',
      capability: enhanceCapability({
        models: { ...ENHANCE_CAPABILITY.models, scale2: 'SomeOtherModel' },
      }),
    });
    expect(wrongModel.available).toBe(false);
    expect(wrongModel.message).toContain('RealESRGAN_x2plus');

    const unsupported = resolveEnhanceModelChoice({
      scale: 2,
      imageType: 'illustration',
      capability: enhanceCapability(),
    });
    expect(unsupported).toMatchObject({ supported: false, available: false, model: null });
    expect(unsupported.message).toContain('4×');

    const missing = resolveEnhanceModelChoice({
      scale: 4,
      imageType: 'photo',
      capability: null,
    });
    expect(missing).toMatchObject({ supported: true, available: false, model: 'RealESRGAN_x4plus' });
  });

  it('filters output formats by both the format list and output MIME list', () => {
    expect(resolveEnhanceOutputFormats(enhanceCapability())).toEqual(['png', 'webp']);
    expect(resolveEnhanceOutputFormats(null)).toEqual([]);
    expect(
      resolveEnhanceOutputFormats(
        enhanceCapability({ outputFormats: ['png', 'webp'], outputMimeTypes: ['image/png'] }),
      ),
    ).toEqual(['png']);
    expect(resolveEnhanceOutputFormats(enhanceCapability({ outputFormats: ['webp'] }))).toEqual([
      'webp',
    ]);
    expect(resolveEnhanceOutputFormat(enhanceCapability(), 'webp')).toBe('webp');
    expect(resolveEnhanceOutputFormat(enhanceCapability({ outputFormats: ['png'] }), 'webp')).toBe(
      'png',
    );
    expect(
      resolveEnhanceOutputFormat(enhanceCapability({ outputFormats: [], outputMimeTypes: [] }), 'png'),
    ).toBeNull();
  });
});

/* ── Image header detection ───────────────────────────────────────────────── */

describe('Image Enhancer image inspection', () => {
  it('detects PNG, JPEG, and WebP signatures and dimensions', () => {
    expect(detectImageFormat(pngBytes(4, 4))).toBe('png');
    expect(detectImageFormat(jpegBytes(6, 5))).toBe('jpeg');
    expect(detectImageFormat(webpVp8x(4, 4))).toBe('webp');
    expect(detectImageFormat(new Uint8Array([1, 2, 3]))).toBeNull();

    expect(detectAiImage(pngBytes(12, 34))).toMatchObject({
      format: 'png',
      mime: 'image/png',
      width: 12,
      height: 34,
    });
    expect(detectAiImage(jpegBytes(12, 34))).toMatchObject({
      format: 'jpeg',
      mime: 'image/jpeg',
      width: 12,
      height: 34,
    });
    expect(detectAiImage(webpVp8x(12, 34))).toMatchObject({
      format: 'webp',
      mime: 'image/webp',
      width: 12,
      height: 34,
    });
  });

  it('parses VP8X, VP8, and VP8L WebP dimensions', () => {
    expect(inspectWebpDimensions(webpVp8x(300, 200))).toEqual({ width: 300, height: 200 });
    expect(inspectWebpDimensions(webpVp8(640, 480))).toEqual({ width: 640, height: 480 });
    expect(inspectWebpDimensions(webpVp8l(320, 240))).toEqual({ width: 320, height: 240 });
    expect(inspectWebpDimensions(new Uint8Array(16))).toBeNull();
    expect(inspectJpegDimensions(jpegBytes(10, 20))).toEqual({ width: 10, height: 20 });
  });
});

/* ── Input validation + output preflight ──────────────────────────────────── */

describe('Image Enhancer input validation', () => {
  it('accepts valid PNG, JPEG, and WebP input and reports detected metadata', () => {
    expect(
      validateEnhanceInput({ mime: 'image/png', bytes: pngBytes(100, 80), capability: enhanceCapability() }),
    ).toMatchObject({
      ok: true,
      mime: 'image/png',
      format: 'png',
      width: 100,
      height: 80,
    });
    expect(
      validateEnhanceInput({ mime: 'image/jpeg', bytes: jpegBytes(100, 80), capability: null }),
    ).toMatchObject({ ok: true, mime: 'image/jpeg', format: 'jpeg' });
    expect(
      validateEnhanceInput({ mime: 'image/webp', bytes: webpVp8x(100, 80), capability: null }),
    ).toMatchObject({ ok: true, mime: 'image/webp', format: 'webp' });
  });

  it('reports empty, unsupported, mismatched, invalid, oversized, and over-dimensioned input', () => {
    expect(
      validateEnhanceInput({ mime: 'image/png', bytes: new Uint8Array(0), capability: null }),
    ).toMatchObject({ ok: false, problem: 'empty' });
    expect(
      validateEnhanceInput({ mime: 'image/gif', bytes: pngBytes(4, 4), capability: null }),
    ).toMatchObject({ ok: false, problem: 'unsupported_type' });
    expect(
      validateEnhanceInput({ mime: 'image/png', bytes: new Uint8Array([1, 2, 3, 4]), capability: null }),
    ).toMatchObject({ ok: false, problem: 'invalid_image' });
    expect(
      validateEnhanceInput({ mime: 'image/jpeg', bytes: pngBytes(4, 4), capability: null }),
    ).toMatchObject({ ok: false, problem: 'mime_mismatch' });
    expect(
      validateEnhanceInput({
        mime: 'image/png',
        bytes: pngBytes(4, 4),
        capability: enhanceCapability({ limits: { ...LIMITS, maxInputBytes: 10 } }),
      }),
    ).toMatchObject({ ok: false, problem: 'too_large_bytes' });
    expect(
      validateEnhanceInput({
        mime: 'image/png',
        bytes: pngBytes(4097, 10),
        capability: enhanceCapability(),
      }),
    ).toMatchObject({ ok: false, problem: 'too_large_dimensions' });
    expect(
      validateEnhanceInput({
        mime: 'image/png',
        bytes: pngBytes(4096, 4096),
        capability: enhanceCapability(),
      }),
    ).toMatchObject({ ok: false, problem: 'too_large_dimensions' });
  });

  it('preflights output dimensions against backend edge and pixel limits', () => {
    const ok = preflightEnhanceOutput({
      inputWidth: 100,
      inputHeight: 80,
      scale: 2,
      limits: LIMITS,
    });
    expect(ok).toMatchObject({ width: 200, height: 160, withinLimits: true, exceeded: null });

    const edge = preflightEnhanceOutput({
      inputWidth: 1500,
      inputHeight: 800,
      scale: 4,
      limits: LIMITS,
    });
    expect(edge).toMatchObject({ width: 6000, height: 3200, withinLimits: false, exceeded: 'edge' });
    expect(edge.message).toContain('4096');

    const pixels = preflightEnhanceOutput({
      inputWidth: 1200,
      inputHeight: 1200,
      scale: 4,
      limits: { ...LIMITS, maxEdge: 8000 },
    });
    expect(pixels).toMatchObject({ width: 4800, height: 4800, withinLimits: false, exceeded: 'pixels' });

    const invalid = preflightEnhanceOutput({
      inputWidth: 0,
      inputHeight: 100,
      scale: 2,
      limits: LIMITS,
    });
    expect(invalid).toMatchObject({ withinLimits: false, exceeded: 'invalid_input' });
  });
});

/* ── Capability gating ────────────────────────────────────────────────────── */

describe('Image Enhancer capability gating', () => {
  const input = { mime: 'image/png', bytes: pngBytes(100, 80) };
  const base = {
    capability: enhanceCapability(),
    loading: false,
    error: null,
    input,
    scale: 2 as const,
    imageType: 'photo' as const,
    outputFormat: 'png' as const,
  };

  it('reports loading before capabilities arrive', () => {
    expect(resolveEnhanceGate({ ...base, capability: null, loading: true }).kind).toBe('loading');
    expect(resolveEnhanceGate({ ...base, capability: null, loading: false }).kind).toBe('loading');
  });

  it('maps every backend capability reason to its own state', () => {
    expect(
      resolveEnhanceGate({
        ...base,
        capability: enhanceCapability({ available: false, reason: 'disabled' }),
      }).kind,
    ).toBe('disabled');
    expect(
      resolveEnhanceGate({
        ...base,
        capability: enhanceCapability({
          available: false,
          reason: 'pricing_not_configured',
          creditCost: null,
        }),
      }).kind,
    ).toBe('pricing_not_configured');
    expect(
      resolveEnhanceGate({
        ...base,
        capability: enhanceCapability({ available: false, reason: 'provider_not_configured' }),
      }).kind,
    ).toBe('provider_not_configured');
  });

  it('reports provider_unavailable when the capability request fails', () => {
    const gate = resolveEnhanceGate({
      ...base,
      capability: null,
      error: 'Could not reach the AI service',
    });
    expect(gate.kind).toBe('provider_unavailable');
    expect(gate.message).toBe('Could not reach the AI service');
  });

  it('blocks unsupported image-type/scale combinations and missing models', () => {
    const unsupported = resolveEnhanceGate({ ...base, scale: 2, imageType: 'illustration' });
    expect(unsupported.kind).toBe('unsupported_input');
    expect(unsupported.model).toBeNull();

    const missingModel = resolveEnhanceGate({
      ...base,
      scale: 4,
      imageType: 'illustration',
      capability: enhanceCapability({
        models: { ...ENHANCE_CAPABILITY.models, illustration4x: 'unknown' },
      }),
    });
    expect(missingModel.kind).toBe('model_unavailable');
  });

  it('blocks unsupported output formats and invalid input', () => {
    expect(
      resolveEnhanceGate({
        ...base,
        outputFormat: 'webp',
        capability: enhanceCapability({ outputFormats: ['png'], outputMimeTypes: ['image/png'] }),
      }).kind,
    ).toBe('unsupported_input');
    expect(
      resolveEnhanceGate({ ...base, input: { mime: 'image/gif', bytes: pngBytes(4, 4) } }).kind,
    ).toBe('unsupported_input');
    expect(
      resolveEnhanceGate({ ...base, input: { mime: 'image/png', bytes: pngBytes(4097, 10) } }).kind,
    ).toBe('unsupported_input');
  });

  it('blocks output dimensions over the server limits', () => {
    const gate = resolveEnhanceGate({
      ...base,
      scale: 4,
      input: { mime: 'image/png', bytes: pngBytes(1500, 800) },
    });
    expect(gate.kind).toBe('output_too_large');
    expect(gate.output).toMatchObject({ width: 6000, height: 3200, exceeded: 'edge' });
  });

  it('is available with resolved input/output preflight only when everything passes', () => {
    const gate = resolveEnhanceGate({ ...base, scale: 4, imageType: 'illustration' });
    expect(gate.kind).toBe('available');
    expect(gate.model).toBe('RealESRGAN_x4plus_anime_6B');
    expect(gate.input).toMatchObject({ width: 100, height: 80 });
    expect(gate.output).toMatchObject({ width: 400, height: 320, withinLimits: true });
  });
});

/* ── API client ───────────────────────────────────────────────────────────── */

describe('Image Enhancer API client', () => {
  it('sends query params, body, and validates output dimensions and model', async () => {
    let seenUrl = '';
    let seenHeaders: Headers | null = null;
    const fetchImpl: typeof fetch = async (input, init) => {
      seenUrl = String(input);
      seenHeaders = new Headers(init?.headers);
      return new Response(pngBytes(8, 8), { status: 200, headers: enhanceHeaders() });
    };
    const result = await requestEnhance({
      body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
      bearerToken: 'token',
      idempotencyKey: 'enh-key',
      scale: 2,
      imageType: 'photo',
      outputFormat: 'png',
      inputWidth: 4,
      inputHeight: 4,
      fetchImpl,
      baseUrl: 'https://nyrven.test',
    });
    expect(seenUrl).toBe(
      'https://nyrven.test/api/tools/ai/enhance?scale=2&imageType=photo&outputFormat=png',
    );
    expect((seenHeaders as unknown as Headers).get('Idempotency-Key')).toBe('enh-key');
    expect(result.metadata).toMatchObject({
      operation: 'enhance',
      model: 'RealESRGAN_x2plus',
      outputWidth: 8,
      outputHeight: 8,
      outputFormat: 'png',
      creditsCharged: 8,
      tiled: true,
    });
  });

  it('rejects illustration 2× and invalid dimensions before fetching', async () => {
    let called = false;
    const fetchImpl: typeof fetch = async () => {
      called = true;
      return new Response(pngBytes(8, 8), { status: 200, headers: enhanceHeaders() });
    };
    await expect(
      requestEnhance({
        body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
        bearerToken: 'token',
        scale: 2,
        imageType: 'illustration',
        outputFormat: 'png',
        inputWidth: 4,
        inputHeight: 4,
        fetchImpl,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST', status: 400 });
    await expect(
      requestEnhance({
        body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
        bearerToken: 'token',
        scale: 4,
        imageType: 'photo',
        outputFormat: 'png',
        inputWidth: 0,
        inputHeight: 4,
        fetchImpl,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST', status: 400 });
    expect(called).toBe(false);
  });

  it('rejects responses with the wrong model, input dimensions, output dimensions, or WebP bytes', async () => {
    const request = (headers: HeadersInit, body: Uint8Array, outputFormat: 'png' | 'webp' = 'png') =>
      requestEnhance({
        body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
        bearerToken: 'token',
        scale: 2,
        imageType: 'photo',
        outputFormat,
        inputWidth: 4,
        inputHeight: 4,
        fetchImpl: async () => new Response(body, { status: 200, headers }),
        baseUrl: 'https://nyrven.test',
      });

    await expect(
      request(enhanceHeaders({ [AI_HEADER_NAMES.model]: 'OtherModel' }), pngBytes(8, 8)),
    ).rejects.toMatchObject({ code: 'AI_INVALID_BINARY', reuseIdempotencyKey: true });

    await expect(
      request(enhanceHeaders({ [AI_HEADER_NAMES.inputWidth]: '5' }), pngBytes(8, 8)),
    ).rejects.toMatchObject({ code: 'AI_INVALID_BINARY' });
    await expect(
      request(enhanceHeaders({ [AI_HEADER_NAMES.outputWidth]: '16' }), pngBytes(8, 8)),
    ).rejects.toMatchObject({ code: 'AI_INVALID_BINARY' });
    await expect(
      request(
        enhanceHeaders({
          'Content-Type': 'image/webp',
          [AI_HEADER_NAMES.outputFormat]: 'webp',
        }),
        webpVp8x(8, 8),
        'webp',
      ),
    ).resolves.toMatchObject({ mime: 'image/webp' });
    await expect(
      request(
        enhanceHeaders({
          'Content-Type': 'image/webp',
          [AI_HEADER_NAMES.outputFormat]: 'webp',
        }),
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0]),
        'webp',
      ),
    ).rejects.toMatchObject({ code: 'AI_INVALID_BINARY' });
  });

  it('maps provider timeout and in-progress errors for safe key reuse', async () => {
    const timeoutFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ ok: false, error: { code: 'AI_PROVIDER_TIMEOUT', message: 'Slow' } }),
        { status: 504, headers: JSON_HEADERS },
      );
    const timeout = await requestEnhance({
      body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
      bearerToken: 'token',
      scale: 2,
      imageType: 'photo',
      outputFormat: 'png',
      inputWidth: 4,
      inputHeight: 4,
      fetchImpl: timeoutFetch,
    }).catch((caught: unknown) => caught);
    expect(timeout).toBeInstanceOf(AiClientError);
    expect(timeout).toMatchObject({ code: 'AI_PROVIDER_TIMEOUT', retryable: true, status: 504 });

    const progressFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ ok: false, error: { code: 'AI_REQUEST_IN_PROGRESS', message: 'Running' } }),
        { status: 409, headers: JSON_HEADERS },
      );
    const progress = await requestEnhance({
      body: new Blob([pngBytes(4, 4)], { type: 'image/png' }),
      bearerToken: 'token',
      scale: 2,
      imageType: 'photo',
      outputFormat: 'png',
      inputWidth: 4,
      inputHeight: 4,
      fetchImpl: progressFetch,
    }).catch((caught: unknown) => caught);
    expect(progress).toMatchObject({
      code: 'AI_REQUEST_IN_PROGRESS',
      reuseIdempotencyKey: true,
    });
  });
});

/* ── Consent storage ──────────────────────────────────────────────────────── */

describe('Image Enhancer consent storage', () => {
  it('uses a separate versioned key and never reuses background-removal consent', () => {
    expect(AI_ENHANCE_CONSENT_STORAGE_KEY).toBe('nyrven.ai.image-enhancer.consent.v1');
    expect(AI_ENHANCE_CONSENT_STORAGE_KEY).not.toBe(AI_CONSENT_STORAGE_KEY);

    const storage = memoryStorage();
    grantAiConsent(storage, '2027-01-02T10:00:00.000Z');
    expect(readAiConsent(storage)).not.toBeNull();
    expect(hasAiEnhanceConsent(storage)).toBe(false);
    expect(readAiEnhanceConsent(storage)).toBeNull();

    const record = grantAiEnhanceConsent(storage, '2027-01-02T11:00:00.000Z');
    expect(record).toEqual({
      version: 1,
      operation: 'enhance',
      acceptedAt: '2027-01-02T11:00:00.000Z',
    });
    expect(readAiEnhanceConsent(storage)).toEqual(record);
    expect(storage.map.get(AI_ENHANCE_CONSENT_STORAGE_KEY)).toBe(
      JSON.stringify(record),
    );
    expect(readAiConsent(storage)).not.toBeNull();

    revokeAiEnhanceConsent(storage);
    expect(readAiEnhanceConsent(storage)).toBeNull();
    expect(hasAiEnhanceConsent(storage)).toBe(false);
    expect(readAiConsent(storage)).not.toBeNull();
  });

  it('rejects corrupt, wrong-operation, and wrong-version enhance consent', () => {
    const storage = memoryStorage();
    storage.map.set(AI_ENHANCE_CONSENT_STORAGE_KEY, '{oops');
    expect(readAiEnhanceConsent(storage)).toBeNull();
    storage.map.set(
      AI_ENHANCE_CONSENT_STORAGE_KEY,
      JSON.stringify({ version: 1, operation: 'background-removal', acceptedAt: 'x' }),
    );
    expect(readAiEnhanceConsent(storage)).toBeNull();
    storage.map.set(
      AI_ENHANCE_CONSENT_STORAGE_KEY,
      JSON.stringify({ version: 2, operation: 'enhance', acceptedAt: 'x' }),
    );
    expect(readAiEnhanceConsent(storage)).toBeNull();
    expect(readAiEnhanceConsent(null)).toBeNull();
    expect(grantAiEnhanceConsent(null)).toBeNull();
    expect(() => revokeAiEnhanceConsent(null)).not.toThrow();
  });
});

/* ── Signatures, idempotency, filenames ───────────────────────────────────── */

describe('Image Enhancer signatures, idempotency, and filenames', () => {
  it('changes the request signature when settings or bytes change', async () => {
    const bytes = pngBytes(4, 4);
    const base = await computeEnhanceRequestSignature({
      bytes,
      scale: 2,
      imageType: 'photo',
      outputFormat: 'png',
    });
    const same = await computeEnhanceRequestSignature({
      bytes,
      scale: 2,
      imageType: 'photo',
      outputFormat: 'png',
    });
    expect(same).toBe(base);
    expect(base).toMatch(/^[a-f0-9]{64}$/);

    const differentFormat = await computeEnhanceRequestSignature({
      bytes,
      scale: 2,
      imageType: 'photo',
      outputFormat: 'webp',
    });
    const differentScale = await computeEnhanceRequestSignature({
      bytes,
      scale: 4,
      imageType: 'photo',
      outputFormat: 'png',
    });
    const differentBytes = await computeEnhanceRequestSignature({
      bytes: pngBytes(8, 4),
      scale: 2,
      imageType: 'photo',
      outputFormat: 'png',
    });
    expect(differentFormat).not.toBe(base);
    expect(differentScale).not.toBe(base);
    expect(differentBytes).not.toBe(base);
  });

  it('reuses the key only for the same signature with an unknown or in-progress outcome', async () => {
    const signature = await computeEnhanceRequestSignature({
      bytes: pngBytes(4, 4),
      scale: 2,
      imageType: 'photo',
      outputFormat: 'png',
    });
    for (const outcome of ['unknown', 'in_progress'] as const) {
      expect(
        planAiRequestKey({
          previous: { key: 'key-1', signature, outcome },
          signature,
          createKey: () => 'key-new',
        }),
      ).toMatchObject({ key: 'key-1', reuse: true });
    }
    for (const outcome of ['settled', 'failed'] as const) {
      expect(
        planAiRequestKey({
          previous: { key: 'key-1', signature, outcome },
          signature,
          createKey: () => 'key-new',
        }),
      ).toMatchObject({ key: 'key-new', reuse: false });
    }
  });

  it('builds download filenames from the original base, scale, and returned format', () => {
    expect(buildEnhanceOutputFilename('portrait.jpg', 2, 'png')).toBe('portrait-2x.png');
    expect(buildEnhanceOutputFilename('my.photo.webp', 4, 'webp')).toBe('my.photo-4x.webp');
    expect(buildEnhanceOutputFilename('noext', 4, 'png')).toBe('noext-4x.png');
    expect(buildEnhanceOutputFilename('.hidden', 2, 'png')).toBe('.hidden-2x.png');
    expect(buildEnhanceOutputFilename('   ', 2, 'png')).toBe('image-2x.png');
  });
});

/* ── Preset regression ────────────────────────────────────────────────────── */

describe('Image Enhancer preset', () => {
  it('exposes truthful server-driven profile metadata without 1×–16× fields', () => {
    const profile = getToolWorkspaceProfile('image-enhancer', 'Image Enhancer', 'image');
    expect(profile.specialKind).toBe('enhancer');
    expect(profile.accept).toBe('.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp');
    expect(profile.maxSizeMb).toBe(25);
    expect(profile.multiple).toBe(false);
    expect(profile.fields).toEqual([]);
    expect(profile.engineLabel).not.toMatch(/16|1×/);
    expect(profile.formatHint).not.toMatch(/16/);
    expect(profile.mode).toBe('engine');
  });

  it('leaves other image tool profiles untouched', () => {
    const remover = getToolWorkspaceProfile('background-remover', 'Background Remover', 'image');
    expect(remover.specialKind).toBe('bg-remover');
    expect(remover.fields.length).toBeGreaterThan(0);
    expect(remover.maxSizeMb).toBe(50);

    const converter = getToolWorkspaceProfile('jpg-to-png', 'JPG to PNG', 'image');
    expect(converter.specialKind).toBeUndefined();
    expect(converter.mode).toBe('browser');
    expect(converter.maxSizeMb).toBe(50);
  });

  it('keeps capability parsing strict for enhance models and formats', () => {
    const parsed = parseAiCapabilities(capabilitiesPayload());
    expect(parsed.operations.enhance.models).toEqual({
      scale2: 'RealESRGAN_x2plus',
      photo4x: 'RealESRGAN_x4plus',
      illustration4x: 'RealESRGAN_x4plus_anime_6B',
    });
    const badScale = capabilitiesPayload() as unknown as {
      operations: { enhance: { scales: unknown[] } };
    };
    badScale.operations.enhance.scales = [1, 2, 4];
    expect(() => parseAiCapabilities(badScale)).toThrow();
  });
});
