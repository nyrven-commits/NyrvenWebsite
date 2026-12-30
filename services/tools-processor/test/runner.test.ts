import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  defaultSettingsForTool,
  getToolDefinition,
  type ImageSettings,
  type Phase1ToolId,
  type ProcessorClaimJob,
  type ProcessorCompletePayload,
  type ProcessorFailPayload,
} from '@nyrven/tools-contract';
import { ControlPlaneHttpError, type ControlPlaneClientLike } from '../src/controlPlaneClient.js';
import { createLogger } from '../src/logger.js';
import { runClaimedJob } from '../src/runner.js';
import { createTestImages, type TestImages } from './helpers.js';

let workDir: string;
let tmpRoot: string;
let images: TestImages;

class FakeControlPlane implements ControlPlaneClientLike {
  progressCalls: Array<{ progress: number; stage?: string }> = [];
  completeCalls: Array<{ job: ProcessorClaimJob; output: ProcessorCompletePayload['output'] }> = [];
  failCalls: Array<{ job: ProcessorClaimJob; error: ProcessorFailPayload['error'] }> = [];
  progressError: Error | null = null;
  completeError: Error | null = null;
  failError: Error | null = null;

  async claim(): Promise<ProcessorClaimJob | null> {
    return null;
  }

  async progress(_job: ProcessorClaimJob, progress: number, stage?: string): Promise<void> {
    if (this.progressError) throw this.progressError;
    this.progressCalls.push({ progress, stage });
  }

  async complete(job: ProcessorClaimJob, output: ProcessorCompletePayload['output']): Promise<void> {
    if (this.completeError) throw this.completeError;
    this.completeCalls.push({ job, output });
  }

  async fail(job: ProcessorClaimJob, error: ProcessorFailPayload['error']): Promise<void> {
    if (this.failError) throw this.failError;
    this.failCalls.push({ job, error });
  }
}

interface FakeStorage {
  uploads: Array<{ url: string; contentType: string | null; bytes: Buffer }>;
  downloadCount: number;
}

function makeStorageFetch(
  inputBytes: Uint8Array,
  options: { getStatus?: number; hangOnDownload?: boolean } = {}
): { fetchImpl: typeof fetch; storage: FakeStorage } {
  const storage: FakeStorage = { uploads: [], downloadCount: 0 };
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith('https://storage.test/input')) {
      storage.downloadCount += 1;
      if (options.hangOnDownload) {
        return await new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (signal) {
            if (signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
            signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
          }
        });
      }
      if (options.getStatus) return new Response('denied', { status: options.getStatus });
      return new Response(inputBytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(inputBytes.byteLength),
        },
      });
    }
    if (url.startsWith('https://storage.test/output') && (init?.method ?? 'GET') === 'PUT') {
      const headers = new Headers(init?.headers);
      const buffer = Buffer.from(await new Response(init?.body ?? null).arrayBuffer());
      storage.uploads.push({ url, contentType: headers.get('Content-Type'), bytes: buffer });
      return new Response(null, { status: 200 });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, storage };
}

function makeJob(
  toolId: Phase1ToolId,
  inputSize: number,
  overrides: Partial<ProcessorClaimJob> = {},
  settings: Partial<ImageSettings> = {}
): ProcessorClaimJob {
  const definition = getToolDefinition(toolId)!;
  const jobId = 'job_12345678';
  return {
    jobId,
    toolId,
    handler: 'image.convert',
    attempt: 1,
    maxAttempts: 2,
    leaseId: 'lease_12345678',
    leaseExpiresAtMs: Date.now() + 60_000,
    timeoutMs: 20_000,
    input: {
      downloadUrl: 'https://storage.test/input?op=get&sig=secret-signature',
      size: inputSize,
      mimeTypes: [...definition.inputMimeTypes],
    },
    output: {
      uploadUrl: 'https://storage.test/output?op=put&sig=secret-signature',
      objectKey: `tool-jobs/uid/outputs/${jobId}.${definition.output.ext}`,
      mime: definition.output.mime,
      ext: definition.output.ext,
      maxBytes: definition.output.maxBytes,
    },
    settings: { ...defaultSettingsForTool(toolId), ...settings },
    limits: {
      maxInputPixels: definition.limits.maxInputPixels,
      maxOutputPixels: definition.limits.maxOutputPixels,
      maxOutputDimension: definition.limits.maxOutputDimension,
    },
    ...overrides,
  };
}

function run(job: ProcessorClaimJob, client: FakeControlPlane, fetchImpl: typeof fetch) {
  return runClaimedJob(job, {
    client,
    fetchImpl,
    logger: createLogger('error', () => undefined),
    tmpDirRoot: tmpRoot,
  });
}

beforeAll(async () => {
  workDir = await mkdtemp(path.join(os.tmpdir(), 'nyrven-runner-test-'));
  tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'nyrven-runner-tmp-'));
  images = await createTestImages(workDir);
});

afterAll(async () => {
  await rm(workDir, { recursive: true, force: true });
  await rm(tmpRoot, { recursive: true, force: true });
});

describe('runClaimedJob', () => {
  it('runs all six conversions through download, convert, direct upload, and complete', async () => {
    const cases: Array<{ toolId: Phase1ToolId; input: Uint8Array; format: 'png' | 'jpg' | 'avif'; sharpFormat: string }> = [
      { toolId: 'png-to-avif', input: await readFile(images.png), format: 'avif', sharpFormat: 'heif' },
      { toolId: 'jpg-to-avif', input: await readFile(images.jpg), format: 'avif', sharpFormat: 'heif' },
      { toolId: 'avif-to-png', input: await readFile(images.avif), format: 'png', sharpFormat: 'png' },
      { toolId: 'avif-to-jpg', input: await readFile(images.avif), format: 'jpg', sharpFormat: 'jpeg' },
      { toolId: 'tiff-to-png', input: await readFile(images.tiff), format: 'png', sharpFormat: 'png' },
      { toolId: 'tiff-to-jpg', input: await readFile(images.tiff), format: 'jpg', sharpFormat: 'jpeg' },
    ];

    for (const testCase of cases) {
      const client = new FakeControlPlane();
      const { fetchImpl, storage } = makeStorageFetch(testCase.input);
      const job = makeJob(testCase.toolId, testCase.input.byteLength);
      const outcome = await run(job, client, fetchImpl);
      expect(outcome).toBe('completed');

      expect(storage.downloadCount).toBe(1);
      expect(storage.uploads).toHaveLength(1);
      const upload = storage.uploads[0];
      expect(upload.url).toBe(job.output.uploadUrl);
      expect(upload.contentType).toBe(job.output.mime);

      const meta = await sharp(upload.bytes, { failOn: 'error' }).metadata();
      expect(meta.format).toBe(testCase.sharpFormat);
      const decoded = await sharp(upload.bytes, { failOn: 'error' }).raw().toBuffer({ resolveWithObject: true });
      expect(decoded.info.width).toBe(96);
      expect(decoded.info.height).toBe(64);

      expect(client.completeCalls).toHaveLength(1);
      expect(client.failCalls).toHaveLength(0);
      const completed = client.completeCalls[0];
      expect(completed.output).toEqual({
        objectKey: job.output.objectKey,
        size: upload.bytes.byteLength,
        mime: job.output.mime,
        ext: job.output.ext,
        width: 96,
        height: 64,
      });
      expect(client.progressCalls.map((call) => call.stage)).toEqual([
        'downloading',
        'validating',
        'converting',
        'uploading',
      ]);
      expect(client.progressCalls.map((call) => call.progress)).toEqual([10, 25, 40, 80]);
      expect(await readdir(tmpRoot)).toEqual([]);
    }
  });

  it('applies job settings such as resize from the claim payload', async () => {
    const client = new FakeControlPlane();
    const input = await readFile(images.png);
    const { fetchImpl, storage } = makeStorageFetch(input);
    const outcome = await run(makeJob('png-to-avif', input.byteLength, {}, { width: 48 }), client, fetchImpl);
    expect(outcome).toBe('completed');
    const meta = await sharp(storage.uploads[0].bytes).metadata();
    expect([meta.width, meta.height]).toEqual([48, 32]);
    expect(client.completeCalls[0].output).toMatchObject({ width: 48, height: 32 });
  });

  it('fails with INVALID_FILE_TYPE (non-retryable) when magic bytes do not match the tool', async () => {
    const client = new FakeControlPlane();
    const input = await readFile(images.png);
    const { fetchImpl, storage } = makeStorageFetch(input);
    const outcome = await run(makeJob('jpg-to-avif', input.byteLength), client, fetchImpl);
    expect(outcome).toBe('failed');
    expect(storage.uploads).toHaveLength(0);
    expect(client.completeCalls).toHaveLength(0);
    expect(client.failCalls).toHaveLength(1);
    expect(client.failCalls[0].error).toMatchObject({ code: 'INVALID_FILE_TYPE', retryable: false });
    expect(client.failCalls[0].error.message).not.toContain('sig=');
  });

  it('fails with INVALID_FILE_TYPE for non-image bytes', async () => {
    const client = new FakeControlPlane();
    const input = new TextEncoder().encode('plain text pretending to be an image');
    const { fetchImpl, storage } = makeStorageFetch(input);
    const outcome = await run(makeJob('png-to-avif', input.byteLength), client, fetchImpl);
    expect(outcome).toBe('failed');
    expect(storage.uploads).toHaveLength(0);
    expect(client.failCalls[0].error).toMatchObject({ code: 'INVALID_FILE_TYPE', retryable: false });
  });

  it('fails with INVALID_INPUT for a corrupt file that has a valid PNG signature', async () => {
    const client = new FakeControlPlane();
    const corrupt = new Uint8Array(300);
    corrupt.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    corrupt.fill(0x42, 8);
    const { fetchImpl, storage } = makeStorageFetch(corrupt);
    const outcome = await run(makeJob('png-to-avif', corrupt.byteLength), client, fetchImpl);
    expect(outcome).toBe('failed');
    expect(storage.uploads).toHaveLength(0);
    expect(client.failCalls[0].error).toMatchObject({ code: 'INVALID_INPUT', retryable: false });
  });

  it('fails without retrying when the input download is rejected by storage', async () => {
    const client = new FakeControlPlane();
    const input = await readFile(images.png);
    const { fetchImpl } = makeStorageFetch(input, { getStatus: 403 });
    const outcome = await run(makeJob('png-to-avif', input.byteLength), client, fetchImpl);
    expect(outcome).toBe('failed');
    expect(client.failCalls[0].error).toMatchObject({ code: 'INVALID_INPUT', retryable: false });
    expect(JSON.stringify(client.failCalls[0].error)).not.toContain('secret-signature');
  });

  it('fails when downloaded bytes do not match the registered upload size', async () => {
    const client = new FakeControlPlane();
    const input = await readFile(images.png);
    const { fetchImpl } = makeStorageFetch(input);
    const outcome = await run(makeJob('png-to-avif', input.byteLength + 10), client, fetchImpl);
    expect(outcome).toBe('failed');
    expect(client.failCalls[0].error).toMatchObject({ code: 'INVALID_INPUT', retryable: false });
  });

  it('fails with OUTPUT_TOO_LARGE when converted output exceeds the job cap', async () => {
    const client = new FakeControlPlane();
    const input = await readFile(images.png);
    const { fetchImpl, storage } = makeStorageFetch(input);
    const job = makeJob('png-to-avif', input.byteLength);
    job.output.maxBytes = 10;
    const outcome = await run(job, client, fetchImpl);
    expect(outcome).toBe('failed');
    expect(storage.uploads).toHaveLength(0);
    expect(client.failCalls[0].error).toMatchObject({ code: 'OUTPUT_TOO_LARGE', retryable: false });
  });

  it('abandons the job without calling fail when the lease is lost during progress', async () => {
    const client = new FakeControlPlane();
    client.progressError = new ControlPlaneHttpError(409, 'LEASE_EXPIRED', 'expired');
    const input = await readFile(images.png);
    const { fetchImpl, storage } = makeStorageFetch(input);
    const outcome = await run(makeJob('png-to-avif', input.byteLength), client, fetchImpl);
    expect(outcome).toBe('abandoned');
    expect(storage.downloadCount).toBe(0);
    expect(client.completeCalls).toHaveLength(0);
    expect(client.failCalls).toHaveLength(0);
  });

  it('abandons the job without calling fail when complete rejects a stale lease', async () => {
    const client = new FakeControlPlane();
    client.completeError = new ControlPlaneHttpError(409, 'LEASE_MISMATCH', 'stale');
    const input = await readFile(images.png);
    const { fetchImpl, storage } = makeStorageFetch(input);
    const outcome = await run(makeJob('png-to-avif', input.byteLength), client, fetchImpl);
    expect(outcome).toBe('abandoned');
    expect(storage.uploads).toHaveLength(1);
    expect(client.failCalls).toHaveLength(0);
  });

  it('reports abandoned when fail itself is rejected by a stale lease', async () => {
    const client = new FakeControlPlane();
    client.failError = new ControlPlaneHttpError(409, 'LEASE_EXPIRED', 'stale');
    const input = new TextEncoder().encode('not an image at all');
    const { fetchImpl } = makeStorageFetch(input);
    const outcome = await run(makeJob('png-to-avif', input.byteLength), client, fetchImpl);
    expect(outcome).toBe('abandoned');
  });

  it('times out with a retryable TOOL_TIMEOUT and aborts the transfer', async () => {
    const client = new FakeControlPlane();
    const input = await readFile(images.png);
    const { fetchImpl } = makeStorageFetch(input, { hangOnDownload: true });
    const job = makeJob('png-to-avif', input.byteLength, { timeoutMs: 1000 });
    const started = Date.now();
    const outcome = await run(job, client, fetchImpl);
    expect(outcome).toBe('failed');
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    expect(client.failCalls).toHaveLength(1);
    expect(client.failCalls[0].error).toMatchObject({ code: 'TOOL_TIMEOUT', retryable: true });
    expect(await readdir(tmpRoot)).toEqual([]);
  }, 10_000);
});
