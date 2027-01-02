import { expect, it, describe, beforeEach } from 'vitest';
import { createHarness, jsonRequest, type Harness } from './harness';
import { fixtureBytes, parseImageHeader } from './fixtures';
import { TOOL_ERROR_CODES } from '@nyrven/tools-contract';

let h: Harness;
let idemSeq = 0;
function nextKey(prefix = 'idem') {
  idemSeq += 1;
  return `${prefix}-key-${String(idemSeq).padStart(4, '0')}`;
}

beforeEach(async () => {
  // Stub AI binding for background removal returning a transparent PNG.
  const aiStub = {
    run: async (model: string, input: Record<string, unknown>) => {
      // Echo back the input image data URI.
      const img = (input as any).image;
      return { result: { image: img } };
    },
  } as any;

  h = await createHarness({
    env: {
      TOOLS_AI_BG_REMOVAL_ENABLED: 'true',
      TOOLS_AI_BG_REMOVAL_CREDIT_COST: '1',
      TOOLS_AI_RATE_LIMIT_MAX: '1',
      AI: aiStub,
    },
  });
});

async function registerUser() {
  const uid = `user_${Date.now()}`;
  await h.seedUser(uid, { dailyCredits: 100, dailyCap: 1000, purchasedCredits: 0 });
  const token = await h.tokenFor(uid);
  return { uid, token };
}

describe('AI Background Removal', () => {
  it('processes a PNG image and returns PNG output with metadata', async () => {
    const user = await registerUser();
    const pngBytes = fixtureBytes('png');
    const res = await h.request(
      '/api/tools/ai/background-removal',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'image/png',
          'Idempotency-Key': nextKey(),
        },
        body: pngBytes,
      },
      { token: user.token }
    );
    expect(res.status).toBe(200);
    // Metadata headers
    expect(res.headers.get('X-Nyrven-Operation')).toBe('background-removal');
    expect(res.headers.get('X-Nyrven-Model')).toBe('bria/rmbg-3.0');
    // Body should be a PNG with same dimensions as fixture (24x16)
    const outBytes = new Uint8Array(await res.arrayBuffer());
    const info = parseImageHeader(outBytes);
    expect(info.format).toBe('png');
    expect(info.width).toBe(24);
    expect(info.height).toBe(16);
  });

  it('replays request when Idempotency-Key is reused', async () => {
    const user = await registerUser();
    const pngBytes = fixtureBytes('png');
    const key = nextKey();
    const first = await h.request(
      '/api/tools/ai/background-removal',
      { method: 'POST', headers: { 'Content-Type': 'image/png', 'Idempotency-Key': key }, body: pngBytes },
      { token: user.token }
    );
    expect(first.status).toBe(200);
    const second = await h.request(
      '/api/tools/ai/background-removal',
      { method: 'POST', headers: { 'Content-Type': 'image/png', 'Idempotency-Key': key }, body: pngBytes },
      { token: user.token }
    );
    expect(second.status).toBe(200);
    // Bodies should be identical length
    const firstBytes = new Uint8Array(await first.arrayBuffer());
    const secondBytes = new Uint8Array(await second.arrayBuffer());
    expect(secondBytes.byteLength).toBe(firstBytes.byteLength);
  });

  it('rejects request when AI feature disabled', async () => {
    // Create a harness without enabling the AI feature.
    const h2 = await createHarness();
    const user = await registerUser();
    const pngBytes = fixtureBytes('png');
    const res = await h2.request(
      '/api/tools/ai/background-removal',
      { method: 'POST', headers: { 'Content-Type': 'image/png', 'Idempotency-Key': nextKey() }, body: pngBytes },
      { token: user.token }
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.code).toBe(TOOL_ERROR_CODES.AI_DISABLED);
  });

  it('enforces rate limit', async () => {
    const user = await registerUser();
    const pngBytes = fixtureBytes('png');
    // First request should succeed.
    const first = await h.request(
      '/api/tools/ai/background-removal',
      { method: 'POST', headers: { 'Content-Type': 'image/png', 'Idempotency-Key': nextKey() }, body: pngBytes },
      { token: user.token }
    );
    expect(first.status).toBe(200);
    // Second request with a new key should be rate limited (429).
    const second = await h.request(
      '/api/tools/ai/background-removal',
      { method: 'POST', headers: { 'Content-Type': 'image/png', 'Idempotency-Key': nextKey() }, body: pngBytes },
      { token: user.token }
    );
    expect(second.status).toBe(429);
    const err = await second.json();
    expect(err.error.code).toBe(TOOL_ERROR_CODES.AI_RATE_LIMITED);
  });
});
