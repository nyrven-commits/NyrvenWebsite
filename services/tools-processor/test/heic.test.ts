import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  defaultSettingsForTool,
  getToolDefinition,
  type ImageSettings,
  type ProcessorClaimJob,
  type ProcessorCompletePayload,
  type ProcessorFailPayload,
  type ServerToolId,
} from '@nyrven/tools-contract';
import type { ControlPlaneClientLike } from '../src/controlPlaneClient.js';
import { ProcessorError } from '../src/errors.js';
import { detectImageFormat } from '../src/fileSignature.js';
import { parseExifOrientation, validateHeicContainer } from '../src/heicContainer.js';
import { convertImage } from '../src/imageHandler.js';
import { createLogger } from '../src/logger.js';
import { runClaimedJob } from '../src/runner.js';
import { FULL_LIMITS, HEIC_FIXTURES_DIR } from './helpers.js';

let workDir: string;
const FULL_LIMITS_WITH_BYTES = { ...FULL_LIMITS, maxInputBytes: 50 * 1024 * 1024 };

function fixture(name: string): string {
  return path.join(HEIC_FIXTURES_DIR, name);
}

async function convertHeic(
  toolId: ServerToolId,
  fixtureName: string,
  settings: Partial<ImageSettings> = {},
  limits: Partial<typeof FULL_LIMITS_WITH_BYTES> = {},
  signal?: AbortSignal
) {
  const outputPath = path.join(workDir, `out-${Math.random().toString(36).slice(2)}.bin`);
  const result = await convertImage({
    inputPath: fixture(fixtureName),
    outputPath,
    toolId,
    settings,
    limits: { ...FULL_LIMITS_WITH_BYTES, ...limits },
    signal,
  });
  return { outputPath, result };
}

async function readRgba(filePath: string): Promise<{ width: number; height: number; data: Buffer }> {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

function pixelAt(image: { width: number; data: Buffer }, x: number, y: number): [number, number, number, number] {
  const index = (y * image.width + x) * 4;
  return [image.data[index], image.data[index + 1], image.data[index + 2], image.data[index + 3]];
}

async function expectError(promise: Promise<unknown>, code: string): Promise<ProcessorError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ProcessorError);
    expect((error as ProcessorError).code).toBe(code);
    return error as ProcessorError;
  }
  throw new Error(`Expected rejection with ${code}`);
}

beforeAll(async () => {
  workDir = await mkdtemp(path.join(os.tmpdir(), 'nyrven-heic-test-'));
});

afterAll(async () => {
  await rm(workDir, { recursive: true, force: true });
});

describe('HEIC container validation and signature detection', () => {
  it('recognises real HEIC fixtures by magic bytes and rejects renamed formats', async () => {
    for (const name of ['standard.heic', 'alpha.heic', 'portrait-64x96.heic', 'exif-orientation-6.heic']) {
      const bytes = await readFile(fixture(name));
      expect(detectImageFormat(bytes.subarray(0, 64)), name).toBe('heic');
    }
    expect(detectImageFormat((await readFile(fixture('fake-jpeg.heic'))).subarray(0, 64))).toBe('jpg');
    expect(detectImageFormat((await readFile(fixture('fake-png.heic'))).subarray(0, 64))).toBe('png');
    expect(detectImageFormat((await readFile(fixture('fake-avif.heic'))).subarray(0, 64))).toBe('avif');
    expect(detectImageFormat(Buffer.from([0x00, 0x01, 0x02, 0x03]))).toBeNull();
  });

  it('validates structure, declared dimensions and EXIF orientation', async () => {
    const standard = validateHeicContainer(await readFile(fixture('standard.heic')), {
      maxInputPixels: FULL_LIMITS.maxInputPixels,
      maxInputDimension: FULL_LIMITS.maxOutputDimension,
    });
    expect(standard).toMatchObject({ width: 96, height: 64, orientation: 1, majorBrand: 'heic', hasHvcC: true });
    expect(standard.brands).toEqual(expect.arrayContaining(['mif1', 'heic', 'miaf']));

    const alpha = validateHeicContainer(await readFile(fixture('alpha.heic')), {
      maxInputPixels: FULL_LIMITS.maxInputPixels,
      maxInputDimension: FULL_LIMITS.maxOutputDimension,
    });
    expect([alpha.width, alpha.height]).toEqual([96, 64]);

    const oriented = validateHeicContainer(await readFile(fixture('exif-orientation-6.heic')), {
      maxInputPixels: FULL_LIMITS.maxInputPixels,
      maxInputDimension: FULL_LIMITS.maxOutputDimension,
    });
    expect(oriented.orientation).toBe(6);

    const example = validateHeicContainer(await readFile(fixture('libheif-example.heic')), {
      maxInputPixels: FULL_LIMITS.maxInputPixels,
      maxInputDimension: FULL_LIMITS.maxOutputDimension,
    });
    expect([example.width, example.height]).toEqual([1280, 854]);
  });

  it('parses TIFF orientations in both byte orders from Exif item payloads', () => {
    const bigEndianTiff = Buffer.from([
      0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00,
      0x00, 0x01, 0x00, 0x08, 0x00, 0x00,
    ]);
    const payload = Buffer.concat([Buffer.from([0, 0, 0, 6]), Buffer.from('Exif\0\0', 'latin1'), bigEndianTiff]);
    expect(parseExifOrientation(payload)).toBe(8);

    const littleTiff = Buffer.from([
      0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x12, 0x01, 0x03, 0x00, 0x01, 0x00,
      0x00, 0x00, 0x03, 0x00, 0x00, 0x00,
    ]);
    const littlePayload = Buffer.concat([Buffer.from([0, 0, 0, 0]), littleTiff]);
    expect(parseExifOrientation(littlePayload)).toBe(3);
    expect(parseExifOrientation(Buffer.from('not-exif'))).toBe(1);
  });

  it('rejects truncated, corrupt, oversized and non-HEIC containers before decoding', async () => {
    const limits = { maxInputPixels: FULL_LIMITS.maxInputPixels, maxInputDimension: FULL_LIMITS.maxOutputDimension };
    await expectError(
      Promise.resolve().then(() => validateHeicContainer(Buffer.from('tiny'), limits)),
      'INVALID_FILE_TYPE'
    );
    await expectError(
      Promise.resolve().then(() => validateHeicContainer(Buffer.alloc(64, 0x41), limits)),
      'INVALID_FILE_TYPE'
    );
    for (const name of ['fake-jpeg.heic', 'fake-png.heic', 'fake-avif.heic']) {
      await expectError(
        Promise.resolve().then(async () => validateHeicContainer(await readFile(fixture(name)), limits)),
        'INVALID_FILE_TYPE'
      );
    }
    for (const name of ['truncated.heic', 'corrupt.heic']) {
      await expectError(
        Promise.resolve().then(async () => validateHeicContainer(await readFile(fixture(name)), limits)),
        'INVALID_INPUT'
      );
    }
    await expectError(
      Promise.resolve().then(async () => validateHeicContainer(await readFile(fixture('oversized-8000x8000.heic')), limits)),
      'PAYLOAD_TOO_LARGE'
    );
    // Even with a larger pixel budget, the dimension bound still rejects it.
    await expectError(
      Promise.resolve().then(async () =>
        validateHeicContainer(await readFile(fixture('oversized-8000x8000.heic')), {
          maxInputPixels: 100_000_000,
          maxInputDimension: 4096,
        })
      ),
      'PAYLOAD_TOO_LARGE'
    );
  });
});

describe('HEIC to JPG / PNG conversions produce verified real outputs', () => {
  const cases: Array<{
    toolId: ServerToolId;
    fixture: string;
    format: 'jpg' | 'png';
    mime: string;
    ext: string;
    sharpFormat: string;
    width: number;
    height: number;
  }> = [
    {
      toolId: 'heic-to-jpg',
      fixture: 'standard.heic',
      format: 'jpg',
      mime: 'image/jpeg',
      ext: 'jpg',
      sharpFormat: 'jpeg',
      width: 96,
      height: 64,
    },
    {
      toolId: 'heic-to-png',
      fixture: 'standard.heic',
      format: 'png',
      mime: 'image/png',
      ext: 'png',
      sharpFormat: 'png',
      width: 96,
      height: 64,
    },
  ];

  for (const testCase of cases) {
    it(`${testCase.toolId}: magic bytes, MIME/ext, metadata and decoded gradient pixels are correct`, async () => {
      const { outputPath, result } = await convertHeic(testCase.toolId, testCase.fixture);
      const bytes = await readFile(outputPath);
      const fileStat = await stat(outputPath);

      expect(detectImageFormat(bytes.subarray(0, 64))).toBe(testCase.format);
      const meta = await sharp(outputPath, { failOn: 'error' }).metadata();
      expect(meta.format).toBe(testCase.sharpFormat);
      expect([meta.width, meta.height]).toEqual([testCase.width, testCase.height]);

      const decoded = await sharp(outputPath, { failOn: 'error' }).raw().toBuffer({ resolveWithObject: true });
      expect(decoded.data.byteLength).toBe(
        testCase.width * testCase.height * decoded.info.channels
      );
      expect(decoded.data.byteLength).toBeGreaterThan(testCase.width * testCase.height);

      expect(result).toEqual({
        width: testCase.width,
        height: testCase.height,
        size: fileStat.size,
        mime: testCase.mime,
        ext: testCase.ext,
        format: testCase.format,
      });

      // Source gradient: R = x, G = y, B = (x + y) * 3. Lossy HEVC + JPEG tolerance is generous.
      const rgba = await readRgba(outputPath);
      const tolerance = testCase.format === 'jpg' ? 45 : 25;
      const tl = pixelAt(rgba, 0, 0);
      const tr = pixelAt(rgba, testCase.width - 1, 0);
      const bl = pixelAt(rgba, 0, testCase.height - 1);
      const br = pixelAt(rgba, testCase.width - 1, testCase.height - 1);
      expect(Math.abs(tl[0] - 0)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(tl[1] - 0)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(tr[0] - 255)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(tr[1] - 0)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(bl[0] - 0)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(bl[1] - 255)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(br[0] - 255)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(br[1] - 255)).toBeLessThanOrEqual(tolerance);
    });
  }

  it('preserves alpha in PNG output and flattens transparency onto the chosen background for JPG', async () => {
    const png = await convertHeic('heic-to-png', 'alpha.heic');
    const pngMeta = await sharp(png.outputPath).metadata();
    expect(pngMeta.hasAlpha).toBe(true);
    expect(pngMeta.channels).toBe(4);
    const pngPixels = await readRgba(png.outputPath);
    expect(pixelAt(pngPixels, 0, 32)[3]).toBeGreaterThanOrEqual(120);
    expect(pixelAt(pngPixels, 0, 32)[3]).toBeLessThanOrEqual(136);
    expect(pixelAt(pngPixels, 40, 32)[3]).toBe(255);

    const jpg = await convertHeic('heic-to-jpg', 'alpha.heic', { background: '#00FF00', quality: 95 });
    const jpgMeta = await sharp(jpg.outputPath).metadata();
    expect(jpgMeta.hasAlpha).toBe(false);
    expect(jpgMeta.channels).toBe(3);
    const jpgPixels = await readRgba(jpg.outputPath);
    const blended = pixelAt(jpgPixels, 2, 32);
    const opaque = pixelAt(jpgPixels, 40, 32);
    // Semi-transparent left columns are blended with bright green, unlike the opaque region.
    expect(blended[1]).toBeGreaterThan(150);
    expect(blended[1]).toBeGreaterThan(blended[0] + 80);
    expect(blended[1]).toBeGreaterThan(blended[2] + 80);
    expect(Math.abs(opaque[0] - 109)).toBeLessThan(50);

    // A different background changes only the blended transparent area.
    const jpgBlue = await convertHeic('heic-to-jpg', 'alpha.heic', { background: '#0000FF', quality: 95 });
    const bluePixels = await readRgba(jpgBlue.outputPath);
    const blueBlended = pixelAt(bluePixels, 2, 32);
    expect(blueBlended[2]).toBeGreaterThan(150);
    expect(blueBlended[2]).toBeGreaterThan(blueBlended[1] + 60);
  });

  it('converts portrait and larger dimensions correctly', async () => {
    const portrait = await convertHeic('heic-to-png', 'portrait-64x96.heic');
    expect([portrait.result.width, portrait.result.height]).toEqual([64, 96]);
    const large = await convertHeic('heic-to-jpg', 'large-320x200.heic');
    expect([large.result.width, large.result.height]).toEqual([320, 200]);
    expect(large.result.mime).toBe('image/jpeg');
  });

  it('applies EXIF orientation 6 by rotating 90° clockwise unless autoOrient is disabled', async () => {
    const oriented = await convertHeic('heic-to-png', 'exif-orientation-6.heic');
    expect([oriented.result.width, oriented.result.height]).toEqual([64, 96]);
    const meta = await sharp(oriented.outputPath).metadata();
    expect([meta.width, meta.height]).toEqual([64, 96]);
    const pixels = await readRgba(oriented.outputPath);
    // After 90° CW rotation the source bottom-left (green) is top-left and the
    // source top-left (black) is top-right.
    const tl = pixelAt(pixels, 0, 0);
    const tr = pixelAt(pixels, 63, 0);
    const bl = pixelAt(pixels, 0, 95);
    const br = pixelAt(pixels, 63, 95);
    expect(tl[1]).toBeGreaterThan(190);
    expect(tl[0]).toBeLessThan(70);
    expect(tr[0]).toBeLessThan(70);
    expect(tr[1]).toBeLessThan(70);
    expect(bl[0]).toBeGreaterThan(190);
    expect(bl[1]).toBeGreaterThan(190);
    expect(br[0]).toBeGreaterThan(190);
    expect(br[1]).toBeLessThan(70);

    const raw = await convertHeic('heic-to-png', 'exif-orientation-6.heic', { autoOrient: false });
    expect([raw.result.width, raw.result.height]).toEqual([96, 64]);
    const rawPixels = await readRgba(raw.outputPath);
    expect(pixelAt(rawPixels, 0, 0)[1]).toBeLessThan(70);
    expect(pixelAt(rawPixels, 0, 63)[1]).toBeGreaterThan(190);
  });

  it('applies resize, rotation, quality and density settings through the HEIC pipeline', async () => {
    const resized = await convertHeic('heic-to-jpg', 'standard.heic', { width: 48, rotate: 90 });
    // 96×64 rotated 90 -> 64×96, scaled inside width 48 -> 48×72.
    expect([resized.result.width, resized.result.height]).toEqual([48, 72]);
    const rotatedPixels = await readRgba(resized.outputPath);
    // Top-left of the rotated image is the source bottom-left: green-dominant.
    expect(pixelAt(rotatedPixels, 1, 1)[1]).toBeGreaterThan(170);
    expect(pixelAt(rotatedPixels, 46, 1)[1]).toBeLessThan(90);

    const low = await convertHeic('heic-to-jpg', 'libheif-example.heic', { quality: 30 });
    const high = await convertHeic('heic-to-jpg', 'libheif-example.heic', { quality: 95 });
    expect(low.result.size).toBeLessThan(high.result.size);
    const highMeta = await sharp(high.outputPath).metadata();
    expect([highMeta.width, highMeta.height]).toEqual([1280, 854]);

    const dpi = await convertHeic('heic-to-png', 'standard.heic', { density: 300, stripMetadata: false });
    const dpiMeta = await sharp(dpi.outputPath).metadata();
    expect(dpiMeta.density).toBe(300);
    expect(dpiMeta.orientation ?? 1).toBe(1);
  });

  it('honours an already-aborted signal and per-tool output pixel limits', async () => {
    const controller = new AbortController();
    controller.abort();
    await expectError(
      convertHeic('heic-to-png', 'standard.heic', {}, {}, controller.signal),
      'TOOL_TIMEOUT'
    );
    await expectError(
      convertHeic('heic-to-png', 'standard.heic', { width: 64, height: 64, fit: 'scale' }, { maxOutputPixels: 1000 }),
      'INVALID_SETTINGS'
    );
  });

  it('rejects corrupt, truncated, oversized and renamed files during conversion', async () => {
    for (const name of ['truncated.heic', 'corrupt.heic']) {
      await expectError(convertHeic('heic-to-png', name), 'INVALID_INPUT');
    }
    for (const name of ['fake-jpeg.heic', 'fake-png.heic', 'fake-avif.heic']) {
      await expectError(convertHeic('heic-to-png', name), 'INVALID_FILE_TYPE');
    }
    await expectError(convertHeic('heic-to-png', 'oversized-8000x8000.heic'), 'PAYLOAD_TOO_LARGE');
  });
});

describe('HEIC runner job flow', () => {
  function makeHeicJob(toolId: ServerToolId, inputSize: number): ProcessorClaimJob {
    const definition = getToolDefinition(toolId)!;
    return {
      jobId: 'job_heic_1234',
      toolId,
      handler: 'image.convert',
      attempt: 1,
      maxAttempts: 2,
      leaseId: 'lease_heic_1234',
      leaseExpiresAtMs: Date.now() + 60_000,
      timeoutMs: 30_000,
      input: {
        downloadUrl: 'https://storage.test/input?op=get&sig=secret',
        size: inputSize,
        mimeTypes: [...definition.inputMimeTypes],
      },
      output: {
        uploadUrl: 'https://storage.test/output?op=put&sig=secret',
        objectKey: `tool-jobs/uid/outputs/job_heic_1234.${definition.output.ext}`,
        mime: definition.output.mime,
        ext: definition.output.ext,
        maxBytes: definition.output.maxBytes,
      },
      settings: defaultSettingsForTool(toolId),
      limits: {
        maxInputPixels: definition.limits.maxInputPixels,
        maxOutputPixels: definition.limits.maxOutputPixels,
        maxOutputDimension: definition.limits.maxOutputDimension,
      },
    };
  }

  async function runWithFixture(toolId: ServerToolId, fixtureName: string) {
    const inputBytes = await readFile(fixture(fixtureName));
    const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'nyrven-heic-runner-'));
    const uploads: Array<{ contentType: string | null; bytes: Buffer }> = [];
    const completed: ProcessorCompletePayload['output'][] = [];
    const failures: ProcessorFailPayload['error'][] = [];
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('https://storage.test/input')) {
        return new Response(inputBytes, {
          status: 200,
          headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(inputBytes.byteLength) },
        });
      }
      if (url.startsWith('https://storage.test/output') && init?.method === 'PUT') {
        uploads.push({
          contentType: new Headers(init.headers).get('Content-Type'),
          bytes: Buffer.from(await new Response(init.body ?? null).arrayBuffer()),
        });
        return new Response(null, { status: 200 });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;
    const client: ControlPlaneClientLike = {
      async claim() {
        return null;
      },
      async progress() {},
      async complete(_job, output) {
        completed.push(output);
      },
      async fail(_job, error) {
        failures.push(error);
      },
    };
    const job = makeHeicJob(toolId, inputBytes.byteLength);
    const outcome = await runClaimedJob(job, {
      client,
      fetchImpl,
      logger: createLogger('error', () => undefined),
      tmpDirRoot: tmpRoot,
    });
    const leftover = await readdir(tmpRoot);
    await rm(tmpRoot, { recursive: true, force: true });
    return { outcome, uploads, completed, failures, leftover };
  }

  it('completes a heic-to-jpg job, uploads verified bytes and cleans its temp directory', async () => {
    const result = await runWithFixture('heic-to-jpg', 'standard.heic');
    expect(result.outcome).toBe('completed');
    expect(result.failures).toEqual([]);
    expect(result.leftover).toEqual([]);
    expect(result.uploads).toHaveLength(1);
    expect(result.uploads[0].contentType).toBe('image/jpeg');
    expect(result.completed).toEqual([
      {
        objectKey: 'tool-jobs/uid/outputs/job_heic_1234.jpg',
        size: result.uploads[0].bytes.byteLength,
        mime: 'image/jpeg',
        ext: 'jpg',
        width: 96,
        height: 64,
      },
    ]);
    expect(detectImageFormat(result.uploads[0].bytes.subarray(0, 64))).toBe('jpg');
    const meta = await sharp(result.uploads[0].bytes).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 96, 64]);
  });

  it('completes a heic-to-png job with orientation and alpha preserved', async () => {
    const rotated = await runWithFixture('heic-to-png', 'exif-orientation-6.heic');
    expect(rotated.outcome).toBe('completed');
    expect(rotated.completed[0]).toMatchObject({ mime: 'image/png', ext: 'png', width: 64, height: 96 });
    expect(detectImageFormat(rotated.uploads[0].bytes.subarray(0, 64))).toBe('png');

    const alpha = await runWithFixture('heic-to-png', 'alpha.heic');
    expect(alpha.outcome).toBe('completed');
    const meta = await sharp(alpha.uploads[0].bytes).metadata();
    expect(meta.format).toBe('png');
    expect(meta.hasAlpha).toBe(true);
  });

  it('fails fake, corrupt and oversized HEIC jobs with non-retryable codes and no upload', async () => {
    const fake = await runWithFixture('heic-to-png', 'fake-jpeg.heic');
    expect(fake.outcome).toBe('failed');
    expect(fake.uploads).toEqual([]);
    expect(fake.failures[0]).toMatchObject({ code: 'INVALID_FILE_TYPE', retryable: false });

    const corrupt = await runWithFixture('heic-to-jpg', 'corrupt.heic');
    expect(corrupt.outcome).toBe('failed');
    expect(corrupt.failures[0]).toMatchObject({ code: 'INVALID_INPUT', retryable: false });

    const oversized = await runWithFixture('heic-to-png', 'oversized-8000x8000.heic');
    expect(oversized.outcome).toBe('failed');
    expect(oversized.failures[0]).toMatchObject({ code: 'PAYLOAD_TOO_LARGE', retryable: false });
    expect(oversized.leftover).toEqual([]);
  });
});
