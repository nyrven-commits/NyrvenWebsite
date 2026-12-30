import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PHASE1_TOOL_IDS, PHASE2A_TOOL_IDS, type Phase1ToolId, type ServerToolId } from '@nyrven/tools-contract';
import { HttpControlPlaneClient } from '../../../services/tools-processor/src/controlPlaneClient.js';
import { detectImageFormat } from '../../../services/tools-processor/src/fileSignature.js';
import { silentLogger } from '../../../services/tools-processor/src/logger.js';
import { runClaimedJob } from '../../../services/tools-processor/src/runner.js';
import {
  HEIC_FIXTURES_DIR,
  createTestImages,
  inspectImage,
  type TestImages,
} from '../../../services/tools-processor/test/helpers.js';
import {
  PROCESSOR_TOKEN,
  TEST_API_ORIGIN,
  createHarness,
  jsonRequest,
  type Harness,
} from './harness';

type InputFixture = 'png' | 'jpg' | 'avif' | 'tiff';
type OutputKind = 'png' | 'jpg' | 'avif';

const MIME: Record<InputFixture, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  avif: 'image/avif',
  tiff: 'image/tiff',
};

const EXT: Record<InputFixture, string> = {
  png: 'png',
  jpg: 'jpg',
  avif: 'avif',
  tiff: 'tiff',
};

const SHARP_FORMAT: Record<OutputKind, string> = {
  png: 'png',
  jpg: 'jpeg',
  avif: 'heif',
};

interface ConversionCase {
  toolId: Phase1ToolId;
  input: InputFixture;
  output: OutputKind;
  outputMime: string;
  source: keyof Pick<TestImages, 'png' | 'jpg' | 'avif' | 'tiff'>;
}

const CASES: ConversionCase[] = [
  { toolId: 'png-to-avif', input: 'png', output: 'avif', outputMime: 'image/avif', source: 'png' },
  { toolId: 'jpg-to-avif', input: 'jpg', output: 'avif', outputMime: 'image/avif', source: 'jpg' },
  { toolId: 'avif-to-png', input: 'avif', output: 'png', outputMime: 'image/png', source: 'avif' },
  { toolId: 'avif-to-jpg', input: 'avif', output: 'jpg', outputMime: 'image/jpeg', source: 'avif' },
  { toolId: 'tiff-to-png', input: 'tiff', output: 'png', outputMime: 'image/png', source: 'tiff' },
  { toolId: 'tiff-to-jpg', input: 'tiff', output: 'jpg', outputMime: 'image/jpeg', source: 'tiff' },
];

let workDir: string;
let images: TestImages;

beforeAll(async () => {
  workDir = await mkdtemp(path.join(os.tmpdir(), 'nyrven-e2e-fixtures-'));
  images = await createTestImages(workDir);
});

afterAll(async () => {
  await rm(workDir, { recursive: true, force: true });
});

interface E2EContext {
  harness: Harness;
  fetchImpl: typeof fetch;
  client: HttpControlPlaneClient;
  uid: string;
  token: string;
}

/**
 * Wires the real processor runtime (`HttpControlPlaneClient` + `runClaimedJob`)
 * to the Worker's `app.fetch` handler, so signed control-plane and storage
 * requests travel through the production request pipeline without a network
 * socket. Firebase JWKS lookups fall through to the harness's global fetch mock.
 */
async function createE2EContext(credits = 100): Promise<E2EContext> {
  const harness = await createHarness();
  const uid = 'e2e_user';
  await harness.seedUser(uid, { dailyCredits: credits });
  const token = await harness.tokenFor(uid);

  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith(TEST_API_ORIGIN)) {
      return harness.app.fetch(new Request(url, init), harness.env);
    }
    return globalThis.fetch(input as never, init);
  }) as typeof fetch;
  const client = new HttpControlPlaneClient({
    baseUrl: TEST_API_ORIGIN,
    token: PROCESSOR_TOKEN,
    fetchImpl,
  });
  return { harness, fetchImpl, client, uid, token };
}

async function uploadForJob(
  ctx: E2EContext,
  toolId: ServerToolId,
  fileName: string,
  mime: string,
  bytes: Uint8Array
): Promise<string> {
  const created = await ctx.harness.request(
    '/api/tools/uploads',
    jsonRequest({ toolId, files: [{ name: fileName, size: bytes.byteLength, mime }] }),
    { token: ctx.token }
  );
  expect(created.status).toBe(201);
  const session = (await created.json()).uploads[0];
  const put = await ctx.fetchImpl(session.url, {
    method: 'PUT',
    headers: session.headers,
    body: bytes,
  });
  expect(put.status).toBe(200);
  return session.uploadId as string;
}

async function createJobFor(
  ctx: E2EContext,
  toolId: ServerToolId,
  uploadId: string,
  settings: Record<string, unknown>,
  key: string
): Promise<{ id: string }> {
  const res = await ctx.harness.request(
    '/api/tools/jobs',
    jsonRequest({ toolId, uploads: [{ uploadId }], settings }, { 'Idempotency-Key': key }),
    { token: ctx.token }
  );
  expect(res.status).toBe(202);
  const body = await res.json();
  expect(body.replayed).toBe(false);
  return body.job;
}

async function runNextJob(ctx: E2EContext): Promise<'completed' | 'failed' | 'abandoned'> {
  const job = await ctx.client.claim('e2e-processor');
  expect(job).not.toBeNull();
  return runClaimedJob(job!, {
    client: ctx.client,
    logger: silentLogger(),
    fetchImpl: ctx.fetchImpl,
  });
}

async function getJob(ctx: E2EContext, jobId: string): Promise<any> {
  const res = await ctx.harness.request(`/api/tools/jobs/${jobId}`, {}, { token: ctx.token });
  expect(res.status).toBe(200);
  return (await res.json()).job;
}

async function downloadOutput(ctx: E2EContext, jobId: string): Promise<{ res: Response; bytes: Uint8Array; filename: string }> {
  const linkRes = await ctx.harness.request(`/api/tools/jobs/${jobId}/download`, {}, { token: ctx.token });
  expect(linkRes.status).toBe(200);
  const link = await linkRes.json();
  const fileRes = await ctx.fetchImpl(link.url);
  const bytes = new Uint8Array(await fileRes.arrayBuffer());
  return { res: fileRes, bytes, filename: link.filename };
}

async function verifyOutput(
  bytes: Uint8Array,
  expected: { output: OutputKind; width: number; height: number }
): Promise<{ format: string | undefined; width: number; height: number; bytes: number }> {
  // 1. Magic bytes must identify the declared output format.
  expect(detectImageFormat(bytes.subarray(0, 64))).toBe(expected.output);

  // 2. Sharp metadata plus a full raw pixel decode must confirm the format and dimensions.
  const inspected = await inspectImage(bytes);
  expect(inspected.format).toBe(SHARP_FORMAT[expected.output]);
  expect(inspected.width).toBe(expected.width);
  expect(inspected.height).toBe(expected.height);
  expect(inspected.decodedWidth).toBe(expected.width);
  expect(inspected.decodedHeight).toBe(expected.height);
  expect(inspected.decodedBytes).toBeGreaterThanOrEqual(expected.width * expected.height);
  return {
    format: inspected.format,
    width: inspected.decodedWidth,
    height: inspected.decodedHeight,
    bytes: bytes.byteLength,
  };
}

describe('Worker + processor local end-to-end', () => {
  it('converts all six Phase 1 tools with real Sharp output, credits, ledger, activity, and direct download', async () => {
    const ctx = await createE2EContext(100);
    const results: Array<Record<string, unknown>> = [];

    for (const [index, testCase] of CASES.entries()) {
      const inputBytes = new Uint8Array(await readFile(images[testCase.source]));
      const uploadId = await uploadForJob(
        ctx,
        testCase.toolId,
        `${testCase.toolId}.${EXT[testCase.input]}`,
        MIME[testCase.input],
        inputBytes
      );
      const job = await createJobFor(ctx, testCase.toolId, uploadId, {}, `e2e-key-${index}-0001`);

      // Credits are reserved up front (not yet settled).
      const queued = await getJob(ctx, job.id);
      expect(queued).toMatchObject({
        status: 'queued',
        credits: { cost: 10, charged: 10, walletSource: 'daily', state: 'reserved', refunded: false },
      });

      const outcome = await runNextJob(ctx);
      expect(outcome, testCase.toolId).toBe('completed');

      const completed = await getJob(ctx, job.id);
      expect(completed).toMatchObject({
        status: 'succeeded',
        progress: 100,
        stage: 'done',
        attempts: 1,
        credits: { cost: 10, charged: 10, walletSource: 'daily', state: 'settled', refunded: false },
      });
      expect(completed.output).toMatchObject({
        filename: `${testCase.toolId}.${testCase.output}`,
        ext: testCase.output,
        mime: testCase.outputMime,
        width: 96,
        height: 64,
      });
      expect(completed.output.size).toBeGreaterThan(0);

      // Credits settled exactly once; ledger + activity were written.
      const expectedBalance = 100 - 10 * (index + 1);
      expect((await ctx.harness.store.getDoc<any>(`users/${ctx.uid}`))?.data.dailyCredits).toBe(expectedBalance);
      const spend = await ctx.harness.store.getDoc<any>(`users/${ctx.uid}/credit_ledger/spend_${job.id}`);
      expect(spend?.data).toMatchObject({
        type: 'spend',
        walletSource: 'daily',
        toolId: testCase.toolId,
        amountDelta: -10,
        referenceId: job.id,
        balanceAfterDaily: expectedBalance,
      });
      const activity = await ctx.harness.store.getDoc<any>(`users/${ctx.uid}/tool_activity/${job.id}`);
      expect(activity?.data).toMatchObject({
        id: job.id,
        toolId: testCase.toolId,
        status: 'completed',
        creditsUsed: 10,
        walletSource: 'daily',
        xpEarned: 5,
      });

      // Download through the signed direct URL and verify the real output bytes.
      const { res, bytes, filename } = await downloadOutput(ctx, job.id);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe(testCase.outputMime);
      expect(res.headers.get('Content-Disposition')).toBe(`attachment; filename="${testCase.toolId}.${testCase.output}"`);
      expect(filename).toBe(`${testCase.toolId}.${testCase.output}`);
      expect(bytes.byteLength).toBe(completed.output.size);
      const verified = await verifyOutput(bytes, { output: testCase.output, width: 96, height: 64 });

      results.push({ toolId: testCase.toolId, ...verified, balance: expectedBalance });
    }

    expect(results.map((row) => row.toolId)).toEqual([...PHASE1_TOOL_IDS]);
    expect(await ctx.harness.store.queryDueQueue(ctx.harness.now(), 10)).toEqual([]);
    expect((await ctx.harness.store.getDoc<any>(`tool_user_state/${ctx.uid}`))?.data.activeJobs).toEqual([]);
    console.log('[e2e] six conversions verified:', JSON.stringify(results));
  });

  it('applies resize and rotate settings end-to-end', async () => {
    const ctx = await createE2EContext(100);
    const inputBytes = new Uint8Array(await readFile(images.png));
    const uploadId = await uploadForJob(ctx, 'png-to-avif', 'rotate.png', 'image/png', inputBytes);
    const job = await createJobFor(ctx, 'png-to-avif', uploadId, { width: 48, rotate: 90 }, 'e2e-resize-key-0001');
    expect(await runNextJob(ctx)).toBe('completed');

    const completed = await getJob(ctx, job.id);
    // 96x64 rotated 90 degrees becomes 64x96, then scaled inside width 48 -> 48x72.
    expect(completed.output).toMatchObject({ width: 48, height: 72, ext: 'avif', mime: 'image/avif' });
    const { bytes } = await downloadOutput(ctx, job.id);
    const verified = await verifyOutput(bytes, { output: 'avif', width: 48, height: 72 });
    expect(verified.width).toBe(48);
    expect(verified.height).toBe(72);
  });

  it('fails invalid content without retry, refunds credits, and records refunded activity', async () => {
    const ctx = await createE2EContext(100);
    // A JPEG uploaded as PNG passes upload validation but fails magic-byte detection in the processor.
    const wrongBytes = new Uint8Array(await readFile(images.jpg));
    const uploadId = await uploadForJob(ctx, 'png-to-avif', 'not-really.png', 'image/png', wrongBytes);
    const job = await createJobFor(ctx, 'png-to-avif', uploadId, {}, 'e2e-bad-key-0001');

    expect(await runNextJob(ctx)).toBe('failed');

    const failed = await getJob(ctx, job.id);
    expect(failed).toMatchObject({
      status: 'failed',
      stage: 'failed',
      attempts: 1,
      error: { code: 'INVALID_FILE_TYPE' },
      credits: { cost: 10, charged: 10, walletSource: 'daily', state: 'refunded', refunded: true },
    });
    expect(failed.output).toBeNull();

    // Wallet restored, refund ledger + refunded activity recorded, queue cleared.
    expect((await ctx.harness.store.getDoc<any>(`users/${ctx.uid}`))?.data.dailyCredits).toBe(100);
    const refund = await ctx.harness.store.getDoc<any>(`users/${ctx.uid}/credit_ledger/refund_${job.id}`);
    expect(refund?.data).toMatchObject({
      type: 'refund',
      walletSource: 'daily',
      amountDelta: 10,
      dailyDelta: 10,
      balanceAfterDaily: 100,
      referenceId: job.id,
    });
    const activity = await ctx.harness.store.getDoc<any>(`users/${ctx.uid}/tool_activity/${job.id}`);
    expect(activity?.data).toMatchObject({ status: 'refunded', creditsUsed: 10, xpEarned: 0 });
    expect(await ctx.harness.store.queryDueQueue(ctx.harness.now(), 10)).toEqual([]);
    expect(await ctx.client.claim('e2e-processor')).toBeNull();

    const download = await ctx.harness.request(`/api/tools/jobs/${job.id}/download`, {}, { token: ctx.token });
    expect(download.status).toBe(409);
    expect((await download.json()).error.code).toBe('JOB_NOT_READY');

    // The user has their credits back and can immediately run another valid job.
    const validBytes = new Uint8Array(await readFile(images.png));
    const secondUpload = await uploadForJob(ctx, 'png-to-avif', 'valid.png', 'image/png', validBytes);
    const secondJob = await createJobFor(ctx, 'png-to-avif', secondUpload, {}, 'e2e-good-key-0001');
    expect(await runNextJob(ctx)).toBe('completed');
    const completed = await getJob(ctx, secondJob.id);
    expect(completed).toMatchObject({ status: 'succeeded', credits: { state: 'settled', charged: 10 } });
    expect((await ctx.harness.store.getDoc<any>(`users/${ctx.uid}`))?.data.dailyCredits).toBe(90);
  });
});

function heicFixture(name: string): string {
  return path.join(HEIC_FIXTURES_DIR, name);
}

async function readHeicPixels(bytes: Uint8Array) {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    pixel(x: number, y: number) {
      const index = (y * info.width + x) * 4;
      return [data[index], data[index + 1], data[index + 2], data[index + 3]];
    },
  };
}

describe('Worker + processor HEIC end-to-end', () => {
  it('converts both HEIC tools with real libheif decoding, credits, activity, download and verified pixels', async () => {
    const ctx = await createE2EContext(100);
    const results: Array<Record<string, unknown>> = [];
    const cases: Array<{
      toolId: ServerToolId;
      fixture: string;
      uploadName: string;
      declaredMime: string;
      output: OutputKind;
      outputMime: string;
      width: number;
      height: number;
    }> = [
      {
        toolId: 'heic-to-jpg',
        fixture: 'standard.heic',
        uploadName: 'iphone-photo.heic',
        declaredMime: 'image/heic',
        output: 'jpg',
        outputMime: 'image/jpeg',
        width: 96,
        height: 64,
      },
      {
        toolId: 'heic-to-png',
        fixture: 'standard.heic',
        uploadName: 'iphone-photo.heic',
        declaredMime: 'image/heic',
        output: 'png',
        outputMime: 'image/png',
        width: 96,
        height: 64,
      },
      {
        toolId: 'heic-to-png',
        fixture: 'portrait-64x96.heic',
        uploadName: 'portrait.heif',
        declaredMime: 'image/heif',
        output: 'png',
        outputMime: 'image/png',
        width: 64,
        height: 96,
      },
      {
        toolId: 'heic-to-jpg',
        fixture: 'exif-orientation-6.heic',
        uploadName: 'oriented.heic',
        declaredMime: 'image/heic',
        output: 'jpg',
        outputMime: 'image/jpeg',
        width: 64,
        height: 96,
      },
    ];

    for (const [index, testCase] of cases.entries()) {
      const inputBytes = new Uint8Array(await readFile(heicFixture(testCase.fixture)));
      const uploadId = await uploadForJob(
        ctx,
        testCase.toolId,
        testCase.uploadName,
        testCase.declaredMime,
        inputBytes
      );
      const job = await createJobFor(ctx, testCase.toolId, uploadId, {}, `e2e-heic-key-${index}-0001`);

      expect(await runNextJob(ctx)).toBe('completed');
      const completed = await getJob(ctx, job.id);
      const expectedFilename = `${testCase.uploadName.replace(/\.[^.]+$/, '')}.${testCase.output}`;
      expect(completed).toMatchObject({
        status: 'succeeded',
        progress: 100,
        credits: { cost: 10, charged: 10, walletSource: 'daily', state: 'settled', refunded: false },
        output: {
          filename: expectedFilename,
          ext: testCase.output,
          mime: testCase.outputMime,
          width: testCase.width,
          height: testCase.height,
        },
      });
      expect(completed.output.size).toBeGreaterThan(0);

      const expectedBalance = 100 - 10 * (index + 1);
      expect((await ctx.harness.store.getDoc<any>(`users/${ctx.uid}`))?.data.dailyCredits).toBe(expectedBalance);
      const activity = await ctx.harness.store.getDoc<any>(`users/${ctx.uid}/tool_activity/${job.id}`);
      expect(activity?.data).toMatchObject({
        toolId: testCase.toolId,
        status: 'completed',
        creditsUsed: 10,
        walletSource: 'daily',
        xpEarned: 5,
      });

      const { res, bytes, filename } = await downloadOutput(ctx, job.id);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe(testCase.outputMime);
      expect(res.headers.get('Content-Disposition')).toBe(
        `attachment; filename="${expectedFilename}"`
      );
      expect(filename).toBe(expectedFilename);
      expect(bytes.byteLength).toBe(completed.output.size);
      const verified = await verifyOutput(bytes, {
        output: testCase.output,
        width: testCase.width,
        height: testCase.height,
      });

      if (testCase.fixture === 'exif-orientation-6.heic') {
        // Orientation 6 is rotated 90° CW: green source bottom-left is now top-left.
        const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const topLeft = [pixels.data[0], pixels.data[1], pixels.data[2]];
        expect(topLeft[1]).toBeGreaterThan(170);
        expect(topLeft[0]).toBeLessThan(80);
      }

      results.push({ toolId: testCase.toolId, fixture: testCase.fixture, ...verified, balance: expectedBalance });
    }

    expect(results.map((row) => row.toolId)).toEqual([
      PHASE2A_TOOL_IDS[0],
      PHASE2A_TOOL_IDS[1],
      PHASE2A_TOOL_IDS[1],
      PHASE2A_TOOL_IDS[0],
    ]);
    expect(await ctx.harness.store.queryDueQueue(ctx.harness.now(), 10)).toEqual([]);
    expect((await ctx.harness.store.getDoc<any>(`tool_user_state/${ctx.uid}`))?.data.activeJobs).toEqual([]);
    console.log('[e2e] HEIC conversions verified:', JSON.stringify(results));
  });

  it('preserves HEIC alpha in PNG, flattens it in JPG, and handles the upstream libheif sample', async () => {
    const ctx = await createE2EContext(100);

    const alphaBytes = new Uint8Array(await readFile(heicFixture('alpha.heic')));
    const alphaPngUpload = await uploadForJob(ctx, 'heic-to-png', 'alpha.heic', 'image/heic', alphaBytes);
    const alphaPngJob = await createJobFor(ctx, 'heic-to-png', alphaPngUpload, {}, 'e2e-heic-alpha-png-0001');
    expect(await runNextJob(ctx)).toBe('completed');
    const { bytes: alphaPng } = await downloadOutput(ctx, alphaPngJob.id);
    const alphaMeta = await sharp(alphaPng).metadata();
    expect(alphaMeta.format).toBe('png');
    expect(alphaMeta.hasAlpha).toBe(true);
    expect(alphaMeta.channels).toBe(4);
    const alphaPixels = await sharp(alphaPng).raw().toBuffer({ resolveWithObject: true });
    const alphaAt = (x: number, y: number) => alphaPixels.data[(y * alphaPixels.info.width + x) * 4 + 3];
    expect(alphaAt(0, 32)).toBeGreaterThanOrEqual(120);
    expect(alphaAt(0, 32)).toBeLessThanOrEqual(136);
    expect(alphaAt(40, 32)).toBe(255);

    const alphaJpgUpload = await uploadForJob(ctx, 'heic-to-jpg', 'alpha.heic', 'image/heic', alphaBytes);
    const alphaJpgJob = await createJobFor(
      ctx,
      'heic-to-jpg',
      alphaJpgUpload,
      { background: '#00FF00', quality: 95 },
      'e2e-heic-alpha-jpg-0001'
    );
    expect(await runNextJob(ctx)).toBe('completed');
    const { bytes: alphaJpg } = await downloadOutput(ctx, alphaJpgJob.id);
    const jpgMeta = await sharp(alphaJpg).metadata();
    expect(jpgMeta.format).toBe('jpeg');
    expect(jpgMeta.hasAlpha).toBe(false);
    const jpgPixels = await readHeicPixels(alphaJpg);
    const blended = jpgPixels.pixel(2, 32);
    expect(blended[1]).toBeGreaterThan(150);
    expect(blended[1]).toBeGreaterThan(blended[0] + 70);
    expect(blended[1]).toBeGreaterThan(blended[2] + 70);

    const exampleBytes = new Uint8Array(await readFile(heicFixture('libheif-example.heic')));
    const exampleUpload = await uploadForJob(ctx, 'heic-to-png', 'example.heic', 'image/heic', exampleBytes);
    const exampleJob = await createJobFor(ctx, 'heic-to-png', exampleUpload, { width: 640 }, 'e2e-heic-example-0001');
    expect(await runNextJob(ctx)).toBe('completed');
    const completedExample = await getJob(ctx, exampleJob.id);
    expect(completedExample.output).toMatchObject({ ext: 'png', mime: 'image/png', width: 640, height: 427 });
    const { bytes: examplePng } = await downloadOutput(ctx, exampleJob.id);
    const verifiedExample = await verifyOutput(examplePng, { output: 'png', width: 640, height: 427 });
    expect(verifiedExample.bytes).toBeGreaterThan(100_000);

    // Three settled jobs at 10 credits each, 5 XP each.
    expect((await ctx.harness.store.getDoc<any>(`users/${ctx.uid}`))?.data.dailyCredits).toBe(70);
    for (const jobId of [alphaPngJob.id, alphaJpgJob.id, exampleJob.id]) {
      const activity = await ctx.harness.store.getDoc<any>(`users/${ctx.uid}/tool_activity/${jobId}`);
      expect(activity?.data).toMatchObject({ status: 'completed', creditsUsed: 10, xpEarned: 5 });
    }
  });

  it('rejects renamed JPEG, corrupt and oversized HEIC files with non-retryable errors and refunds', async () => {
    const ctx = await createE2EContext(100);
    const failures: Array<{ fixture: string; toolId: ServerToolId; code: string }> = [
      { fixture: 'fake-jpeg.heic', toolId: 'heic-to-jpg', code: 'INVALID_FILE_TYPE' },
      { fixture: 'corrupt.heic', toolId: 'heic-to-png', code: 'INVALID_INPUT' },
      { fixture: 'truncated.heic', toolId: 'heic-to-jpg', code: 'INVALID_INPUT' },
      { fixture: 'fake-avif.heic', toolId: 'heic-to-png', code: 'INVALID_FILE_TYPE' },
      { fixture: 'oversized-8000x8000.heic', toolId: 'heic-to-png', code: 'PAYLOAD_TOO_LARGE' },
    ];

    for (const [index, failure] of failures.entries()) {
      const inputBytes = new Uint8Array(await readFile(heicFixture(failure.fixture)));
      // The Worker accepts the declared HEIC MIME at upload time; the processor
      // must detect the real content and fail without retry, then refund credits.
      const uploadId = await uploadForJob(ctx, failure.toolId, 'photo.heic', 'image/heic', inputBytes);
      const job = await createJobFor(ctx, failure.toolId, uploadId, {}, `e2e-heic-bad-${index}-0001`);
      expect(await runNextJob(ctx), failure.fixture).toBe('failed');

      const failed = await getJob(ctx, job.id);
      expect(failed, failure.fixture).toMatchObject({
        status: 'failed',
        stage: 'failed',
        attempts: 1,
        error: { code: failure.code, retryable: false },
        credits: { cost: 10, charged: 10, state: 'refunded', refunded: true },
      });
      expect(failed.output).toBeNull();
      expect((await ctx.harness.store.getDoc<any>(`users/${ctx.uid}`))?.data.dailyCredits).toBe(100);
      const activity = await ctx.harness.store.getDoc<any>(`users/${ctx.uid}/tool_activity/${job.id}`);
      expect(activity?.data).toMatchObject({ status: 'refunded', creditsUsed: 10, xpEarned: 0 });
      expect(await ctx.harness.store.queryDueQueue(ctx.harness.now(), 10)).toEqual([]);
    }
    expect(await ctx.client.claim('e2e-processor')).toBeNull();
  });

  it('rejects unsupported declared MIME types for HEIC uploads at session creation', async () => {
    const ctx = await createE2EContext(100);
    const res = await ctx.harness.request(
      '/api/tools/uploads',
      jsonRequest({
        toolId: 'heic-to-jpg',
        files: [{ name: 'photo.jpg', size: 1000, mime: 'image/jpeg' }],
      }),
      { token: ctx.token }
    );
    expect(res.status).toBe(415);
    expect((await res.json()).error.code).toBe('INVALID_FILE_TYPE');
  });
});
