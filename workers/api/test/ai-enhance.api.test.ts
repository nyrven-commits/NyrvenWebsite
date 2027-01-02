import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness, type Harness } from './harness';
import { fixtureBytes } from './fixtures';
import {
  AI_ENHANCEMENT_MODELS,
  TOOL_ERROR_CODES,
  isEnhancementCombinationSupported,
  resolveEnhancementModel,
} from '@nyrven/tools-contract';

let h: Harness;
let idemSeq = 0;
let providerCalls: Array<Record<string, string>> = [];
let providerOutput: Uint8Array | null = null;
let providerContentType = 'image/png';
let providerStatus = 200;

function nextKey(prefix = 'enhance'): string {
  idemSeq += 1;
  return `${prefix}-key-${String(idemSeq).padStart(4, '0')}`;
}

/** Patches width/height in a valid PNG fixture header (no CRC verification is done server-side). */
function pngWithDimensions(width: number, height: number): Uint8Array {
  const bytes = fixtureBytes('png').slice();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

/** Minimal valid VP8X WebP header carrying the requested dimensions. */
function webpWithDimensions(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  new DataView(bytes.buffer).setUint32(4, 22, true);
  ascii(8, 'WEBP');
  ascii(12, 'VP8X');
  new DataView(bytes.buffer).setUint32(16, 10, true);
  const w = width - 1;
  const ht = height - 1;
  bytes[24] = w & 0xff;
  bytes[25] = (w >> 8) & 0xff;
  bytes[26] = (w >> 16) & 0xff;
  bytes[27] = ht & 0xff;
  bytes[28] = (ht >> 8) & 0xff;
  bytes[29] = (ht >> 16) & 0xff;
  return bytes;
}

async function setupHarness(overrides: Record<string, string> = {}) {
  h = await createHarness({
    env: {
      TOOLS_AI_ENHANCE_ENABLED: 'true',
      TOOLS_AI_ENHANCE_CREDIT_COST: '2',
      TOOLS_AI_ENHANCE_ENDPOINT: 'https://gpu.example.com/enhance',
      TOOLS_AI_ENHANCE_TOKEN: 'test-gpu-token',
      TOOLS_AI_RATE_LIMIT_MAX: '100',
      ...overrides,
    },
  });
}

async function registerUser() {
  const uid = `enhance_user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await h.seedUser(uid, { dailyCredits: 100, dailyCap: 1000, purchasedCredits: 0 });
  const token = await h.tokenFor(uid);
  return { uid, token };
}

function enhanceRequest(
  options: {
    scale?: string;
    imageType?: string;
    outputFormat?: string;
    mime?: string;
    key?: string | null;
    body?: Uint8Array;
  } = {}
) {
  const {
    scale = '2',
    imageType = 'photo',
    outputFormat = 'png',
    mime = 'image/png',
    key = nextKey(),
    body = fixtureBytes('png'),
  } = options;
  const headers: Record<string, string> = { 'Content-Type': mime };
  if (key) headers['Idempotency-Key'] = key;
  return {
    path: `/api/tools/ai/enhance?scale=${scale}&imageType=${imageType}&outputFormat=${outputFormat}`,
    init: { method: 'POST', headers, body: body as unknown as BodyInit },
  };
}

beforeEach(async () => {
  providerCalls = [];
  providerOutput = null;
  providerContentType = 'image/png';
  providerStatus = 200;

  // createHarness installs its own Firebase auth fetch mock, so wrap it after setup.
  await setupHarness();
  const authFetch = globalThis.fetch;
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    if (url !== 'https://gpu.example.com/enhance') {
      return authFetch(input as RequestInfo, init);
    }
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer test-gpu-token');
    const form = init?.body as FormData;
    const record: Record<string, string> = {};
    for (const [key, value] of form.entries()) {
      if (typeof value === 'string') record[key] = value;
    }
    providerCalls.push(record);
    if (providerStatus !== 200) {
      return new Response(JSON.stringify({ error: 'provider failed' }), {
        status: providerStatus,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (!providerOutput) throw new Error('Test did not configure providerOutput.');
    return new Response(providerOutput as unknown as BodyInit, {
      status: 200,
      headers: { 'Content-Type': providerContentType },
    });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Enhancement model matrix', () => {
  it('maps photo 2x to RealESRGAN_x2plus', () => {
    expect(resolveEnhancementModel(2, 'photo')).toBe(AI_ENHANCEMENT_MODELS.scale2);
    expect(isEnhancementCombinationSupported(2, 'photo')).toBe(true);
  });

  it('maps photo 4x to RealESRGAN_x4plus', () => {
    expect(resolveEnhancementModel(4, 'photo')).toBe(AI_ENHANCEMENT_MODELS.photo4x);
    expect(isEnhancementCombinationSupported(4, 'photo')).toBe(true);
  });

  it('maps illustration 4x to RealESRGAN_x4plus_anime_6B', () => {
    expect(resolveEnhancementModel(4, 'illustration')).toBe(
      AI_ENHANCEMENT_MODELS.illustration4x
    );
    expect(isEnhancementCombinationSupported(4, 'illustration')).toBe(true);
  });

  it('marks illustration 2x unsupported with no model', () => {
    expect(resolveEnhancementModel(2, 'illustration')).toBeNull();
    expect(isEnhancementCombinationSupported(2, 'illustration')).toBe(false);
  });
});

describe('AI capabilities', () => {
  it('reports enhance disabled by default', async () => {
    const defaultHarness = await createHarness();
    const res = await defaultHarness.request('/api/tools/ai/capabilities');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.operations.enhance.available).toBe(false);
    expect(body.operations.enhance.reason).toBe('disabled');
    expect(body.operations.enhance.models).toEqual(AI_ENHANCEMENT_MODELS);
    expect(body.operations.enhance.scales).toEqual([2, 4]);
    expect(body.operations.enhance.imageTypes).toEqual(['photo', 'illustration']);
    expect(body.operations.enhance.outputFormats).toEqual(['png', 'webp']);
    expect(body.operations.enhance.limits.maxEdge).toBe(4096);
    expect(body.operations.enhance.limits.maxPixels).toBe(16_000_000);
  });

  it('reports pricing_not_configured when cost is unset', async () => {
    await setupHarness({ TOOLS_AI_ENHANCE_CREDIT_COST: '' });
    const res = await h.request('/api/tools/ai/capabilities');
    const body = await res.json();
    expect(body.operations.enhance.available).toBe(false);
    expect(body.operations.enhance.reason).toBe('pricing_not_configured');
    expect(body.operations.enhance.creditCost).toBeNull();
  });

  it('reports provider_not_configured when endpoint or token is missing', async () => {
    await setupHarness({ TOOLS_AI_ENHANCE_ENDPOINT: '' });
    const res = await h.request('/api/tools/ai/capabilities');
    const body = await res.json();
    expect(body.operations.enhance.available).toBe(false);
    expect(body.operations.enhance.reason).toBe('provider_not_configured');
  });

  it('reports available when enabled, priced, and provider configured', async () => {
    const res = await h.request('/api/tools/ai/capabilities');
    const body = await res.json();
    expect(body.operations.enhance.available).toBe(true);
    expect(body.operations.enhance.reason).toBe('available');
    expect(body.operations.enhance.creditCost).toBe(2);
  });
});

describe('AI Image Enhancement', () => {
  it('processes photo 2x with RealESRGAN_x2plus and returns 2x PNG output', async () => {
    const user = await registerUser();
    providerOutput = pngWithDimensions(48, 32);
    const { path, init } = enhanceRequest({ scale: '2', imageType: 'photo' });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Nyrven-Operation')).toBe('enhance');
    expect(res.headers.get('X-Nyrven-Model')).toBe(AI_ENHANCEMENT_MODELS.scale2);
    expect(res.headers.get('X-Nyrven-Input-Width')).toBe('24');
    expect(res.headers.get('X-Nyrven-Input-Height')).toBe('16');
    expect(res.headers.get('X-Nyrven-Output-Width')).toBe('48');
    expect(res.headers.get('X-Nyrven-Output-Height')).toBe('32');
    expect(res.headers.get('X-Nyrven-Output-Format')).toBe('png');
    expect(res.headers.get('X-Nyrven-Credit-Cost')).toBe('2');
    expect(res.headers.get('X-Nyrven-Credits-Charged')).toBe('2');
    expect(res.headers.get('X-Nyrven-Credit-State')).toBe('settled');
    expect(res.headers.get('Content-Type')).toBe('image/png');
    expect(providerCalls).toHaveLength(1);
    expect(providerCalls[0].model).toBe('RealESRGAN_x2plus');
    expect(providerCalls[0].scale).toBe('2');
    expect(providerCalls[0].imageType).toBe('photo');
    expect(providerCalls[0].outputFormat).toBe('png');
    expect(providerCalls[0].tiled).toBe('true');
    const out = new Uint8Array(await res.arrayBuffer());
    expect(out.byteLength).toBe(providerOutput.byteLength);

    const userDoc = await h.store.getDoc<{ dailyCredits: number }>(`users/${user.uid}`);
    expect(userDoc?.data.dailyCredits).toBe(98);
  });

  it('processes photo 4x with RealESRGAN_x4plus', async () => {
    const user = await registerUser();
    providerOutput = pngWithDimensions(96, 64);
    const { path, init } = enhanceRequest({ scale: '4', imageType: 'photo' });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Nyrven-Model')).toBe(AI_ENHANCEMENT_MODELS.photo4x);
    expect(res.headers.get('X-Nyrven-Output-Width')).toBe('96');
    expect(res.headers.get('X-Nyrven-Output-Height')).toBe('64');
    expect(providerCalls[0].model).toBe('RealESRGAN_x4plus');
  });

  it('processes illustration 4x with RealESRGAN_x4plus_anime_6B', async () => {
    const user = await registerUser();
    providerOutput = pngWithDimensions(96, 64);
    const { path, init } = enhanceRequest({ scale: '4', imageType: 'illustration' });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Nyrven-Model')).toBe(AI_ENHANCEMENT_MODELS.illustration4x);
    expect(providerCalls[0].model).toBe('RealESRGAN_x4plus_anime_6B');
  });

  it('rejects illustration 2x before calling the provider or charging credits', async () => {
    const user = await registerUser();
    const { path, init } = enhanceRequest({ scale: '2', imageType: 'illustration' });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe(TOOL_ERROR_CODES.INVALID_REQUEST);
    expect(providerCalls).toHaveLength(0);
    const userDoc = await h.store.getDoc<{ dailyCredits: number }>(`users/${user.uid}`);
    expect(userDoc?.data.dailyCredits).toBe(100);
  });

  it('rejects unsupported scale and output format', async () => {
    const user = await registerUser();
    const badScale = enhanceRequest({ scale: '3' });
    const scaleRes = await h.request(badScale.path, badScale.init, { token: user.token });
    expect(scaleRes.status).toBe(400);
    expect((await scaleRes.json()).error.code).toBe(TOOL_ERROR_CODES.INVALID_REQUEST);

    const badFormat = enhanceRequest({ outputFormat: 'jpg' });
    const formatRes = await h.request(badFormat.path, badFormat.init, { token: user.token });
    expect(formatRes.status).toBe(400);
    expect((await formatRes.json()).error.code).toBe(TOOL_ERROR_CODES.INVALID_REQUEST);
    expect(providerCalls).toHaveLength(0);
  });

  it('returns WebP output with matching headers', async () => {
    const user = await registerUser();
    providerOutput = webpWithDimensions(48, 32);
    providerContentType = 'image/webp';
    const { path, init } = enhanceRequest({ outputFormat: 'webp' });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/webp');
    expect(res.headers.get('X-Nyrven-Output-Format')).toBe('webp');
    expect(res.headers.get('Content-Disposition')).toContain('.webp');
    expect(providerCalls[0].outputFormat).toBe('webp');
    const out = new Uint8Array(await res.arrayBuffer());
    expect(String.fromCharCode(...out.slice(0, 4))).toBe('RIFF');
  });

  it('rejects output that would exceed the 4096px edge limit before calling provider', async () => {
    const user = await registerUser();
    const { path, init } = enhanceRequest({
      scale: '2',
      body: pngWithDimensions(3000, 100),
    });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error.code).toBe(TOOL_ERROR_CODES.ENHANCEMENT_OUTPUT_TOO_LARGE);
    expect(providerCalls).toHaveLength(0);
    const userDoc = await h.store.getDoc<{ dailyCredits: number }>(`users/${user.uid}`);
    expect(userDoc?.data.dailyCredits).toBe(100);
  });

  it('rejects output that would exceed the 16MP limit before calling provider', async () => {
    const user = await registerUser();
    // 2048x2048 = 4.19MP (allowed input); 4x = 8192x8192 = 67MP (rejected).
    const { path, init } = enhanceRequest({
      scale: '4',
      body: pngWithDimensions(2048, 2048),
    });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe(TOOL_ERROR_CODES.ENHANCEMENT_OUTPUT_TOO_LARGE);
    expect(providerCalls).toHaveLength(0);
  });

  it('rejects a provider output with wrong dimensions and refunds credits', async () => {
    const user = await registerUser();
    providerOutput = pngWithDimensions(24, 16);
    const { path, init } = enhanceRequest({ scale: '2' });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error.code).toBe(TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID);
    const userDoc = await h.store.getDoc<{ dailyCredits: number }>(`users/${user.uid}`);
    expect(userDoc?.data.dailyCredits).toBe(100);
  });

  it('rejects a provider output with the wrong format and refunds credits', async () => {
    const user = await registerUser();
    providerOutput = webpWithDimensions(48, 32);
    providerContentType = 'image/webp';
    const { path, init } = enhanceRequest({ outputFormat: 'png' });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe(TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID);
    const userDoc = await h.store.getDoc<{ dailyCredits: number }>(`users/${user.uid}`);
    expect(userDoc?.data.dailyCredits).toBe(100);
  });

  it('replays a completed operation without calling the provider twice', async () => {
    const user = await registerUser();
    providerOutput = pngWithDimensions(48, 32);
    const key = nextKey();
    const request = enhanceRequest({ key });
    const first = await h.request(request.path, request.init, { token: user.token });
    expect(first.status).toBe(200);
    expect(first.headers.get('X-Nyrven-Replayed')).toBe('false');
    const second = await h.request(request.path, request.init, { token: user.token });
    expect(second.status).toBe(200);
    expect(second.headers.get('X-Nyrven-Replayed')).toBe('true');
    expect(providerCalls).toHaveLength(1);
    const firstBytes = new Uint8Array(await first.arrayBuffer());
    const secondBytes = new Uint8Array(await second.arrayBuffer());
    expect(secondBytes.byteLength).toBe(firstBytes.byteLength);
    const userDoc = await h.store.getDoc<{ dailyCredits: number }>(`users/${user.uid}`);
    expect(userDoc?.data.dailyCredits).toBe(98);
  });

  it('rejects reusing an Idempotency-Key for a different logical operation', async () => {
    const user = await registerUser();
    providerOutput = pngWithDimensions(48, 32);
    const key = nextKey();
    const first = enhanceRequest({ key, scale: '2' });
    expect((await h.request(first.path, first.init, { token: user.token })).status).toBe(200);

    const changed = enhanceRequest({ key, scale: '4' });
    providerOutput = pngWithDimensions(96, 64);
    const res = await h.request(changed.path, changed.init, { token: user.token });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe(TOOL_ERROR_CODES.IDEMPOTENCY_KEY_REUSED);
    expect(providerCalls).toHaveLength(1);
  });

  it('refunds credits and returns a provider failure when the GPU endpoint errors', async () => {
    const user = await registerUser();
    providerStatus = 500;
    const { path, init } = enhanceRequest();
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe(TOOL_ERROR_CODES.AI_PROVIDER_FAILED);
    const userDoc = await h.store.getDoc<{ dailyCredits: number }>(`users/${user.uid}`);
    expect(userDoc?.data.dailyCredits).toBe(100);
  });

  it('requires sign-in', async () => {
    const { path, init } = enhanceRequest();
    const res = await h.request(path, init);
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe(TOOL_ERROR_CODES.SIGN_IN_REQUIRED);
  });

  it('rejects oversized input dimensions', async () => {
    const user = await registerUser();
    const { path, init } = enhanceRequest({ body: pngWithDimensions(5000, 100) });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe(TOOL_ERROR_CODES.IMAGE_DIMENSIONS_TOO_LARGE);
    expect(providerCalls).toHaveLength(0);
  });

  it('rejects mismatched declared MIME type', async () => {
    const user = await registerUser();
    const { path, init } = enhanceRequest({ mime: 'image/jpeg' });
    const res = await h.request(path, init, { token: user.token });
    expect(res.status).toBe(415);
    expect((await res.json()).error.code).toBe(TOOL_ERROR_CODES.INVALID_FILE_TYPE);
    expect(providerCalls).toHaveLength(0);
  });
});
