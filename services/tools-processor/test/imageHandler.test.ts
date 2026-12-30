import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ImageSettings, Phase1ToolId } from '@nyrven/tools-contract';
import { detectImageFormat } from '../src/fileSignature.js';
import { convertImage, verifyOutput } from '../src/imageHandler.js';
import { FULL_LIMITS, createTestImages, type TestImages } from './helpers.js';

let workDir: string;
let images: TestImages;

async function convert(
  toolId: Phase1ToolId,
  inputPath: string,
  settings: Partial<ImageSettings> = {},
  limits: Partial<typeof FULL_LIMITS> = {}
) {
  const outputPath = path.join(workDir, `out-${Math.random().toString(36).slice(2)}.bin`);
  const result = await convertImage({
    inputPath,
    outputPath,
    toolId,
    settings,
    limits: { ...FULL_LIMITS, ...limits },
  });
  return { outputPath, result };
}

async function readRgbaPixels(filePath: string): Promise<{ width: number; height: number; data: Buffer }> {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

beforeAll(async () => {
  workDir = await mkdtemp(path.join(os.tmpdir(), 'nyrven-handler-test-'));
  images = await createTestImages(workDir);
});

afterAll(async () => {
  await rm(workDir, { recursive: true, force: true });
});

describe('six Phase 1 conversions produce real verified outputs', () => {
  const cases: Array<{
    toolId: Phase1ToolId;
    source: keyof Pick<TestImages, 'png' | 'jpg' | 'avif' | 'tiff'>;
    expectedFormat: 'png' | 'jpg' | 'avif';
    expectedMime: string;
    sharpFormat: string;
  }> = [
    { toolId: 'png-to-avif', source: 'png', expectedFormat: 'avif', expectedMime: 'image/avif', sharpFormat: 'heif' },
    { toolId: 'jpg-to-avif', source: 'jpg', expectedFormat: 'avif', expectedMime: 'image/avif', sharpFormat: 'heif' },
    { toolId: 'avif-to-png', source: 'avif', expectedFormat: 'png', expectedMime: 'image/png', sharpFormat: 'png' },
    { toolId: 'avif-to-jpg', source: 'avif', expectedFormat: 'jpg', expectedMime: 'image/jpeg', sharpFormat: 'jpeg' },
    { toolId: 'tiff-to-png', source: 'tiff', expectedFormat: 'png', expectedMime: 'image/png', sharpFormat: 'png' },
    { toolId: 'tiff-to-jpg', source: 'tiff', expectedFormat: 'jpg', expectedMime: 'image/jpeg', sharpFormat: 'jpeg' },
  ];

  for (const testCase of cases) {
    it(`${testCase.toolId}: magic bytes, Sharp metadata, dimensions and full decode are valid`, async () => {
      const { outputPath, result } = await convert(testCase.toolId, images[testCase.source], {});
      const bytes = await readFile(outputPath);
      const fileStat = await stat(outputPath);

      expect(detectImageFormat(bytes.subarray(0, 64))).toBe(testCase.expectedFormat);
      const meta = await sharp(outputPath, { failOn: 'error' }).metadata();
      expect(meta.format).toBe(testCase.sharpFormat);
      expect(meta.width).toBe(96);
      expect(meta.height).toBe(64);
      expect(meta.width! * meta.height!).toBeGreaterThan(0);

      const decoded = await sharp(outputPath, { failOn: 'error' }).raw().toBuffer({ resolveWithObject: true });
      expect(decoded.info.width).toBe(96);
      expect(decoded.info.height).toBe(64);
      expect(decoded.data.byteLength).toBe(96 * 64 * decoded.info.channels);
      // Real pixel data, not a header-only stub.
      expect(new Set(decoded.data.subarray(0, 600)).size).toBeGreaterThan(4);

      expect(result).toEqual({
        width: 96,
        height: 64,
        size: fileStat.size,
        mime: testCase.expectedMime,
        ext: testCase.expectedFormat === 'jpg' ? 'jpg' : testCase.expectedFormat,
        format: testCase.expectedFormat,
      });
    });
  }
});

describe('image settings pipeline', () => {
  it('resizes with max/inside fit while preserving aspect ratio', async () => {
    const { outputPath, result } = await convert('png-to-avif', images.png, { width: 48 });
    expect(result.width).toBe(48);
    expect(result.height).toBe(32);
    const meta = await sharp(outputPath).metadata();
    expect([meta.width, meta.height]).toEqual([48, 32]);
  });

  it('crops to an exact size', async () => {
    const { result } = await convert('tiff-to-png', images.tiff, { width: 50, height: 50, fit: 'crop' });
    expect([result.width, result.height]).toEqual([50, 50]);
  });

  it('forces exact dimensions with scale/fill fit', async () => {
    const { result } = await convert('tiff-to-png', images.tiff, { width: 30, height: 10, fit: 'scale' });
    expect([result.width, result.height]).toEqual([30, 10]);
  });

  it('pads with the selected background color', async () => {
    const { outputPath, result } = await convert('avif-to-png', images.avif, {
      width: 120,
      height: 90,
      fit: 'pad',
      background: '#FF0000',
    });
    expect([result.width, result.height]).toEqual([120, 90]);
    const pixels = await readRgbaPixels(outputPath);
    expect([pixels.data[0], pixels.data[1], pixels.data[2], pixels.data[3]]).toEqual([255, 0, 0, 255]);
  });

  it('rotates and flips pixels', async () => {
    const rotated = await convert('tiff-to-png', images.tiff, { rotate: 90 });
    expect([rotated.result.width, rotated.result.height]).toEqual([64, 96]);

    const original = await readRgbaPixels(images.tiff);
    const flipped = await convert('tiff-to-png', images.tiff, { flipH: true });
    const flippedPixels = await readRgbaPixels(flipped.outputPath);
    const rightIndex = (0 * 96 + 95) * 4;
    expect(Array.from(flippedPixels.data.subarray(0, 3))).toEqual(Array.from(original.data.subarray(rightIndex, rightIndex + 3)));
    expect(flippedPixels.data[0]).not.toBe(original.data[0]);
  });

  it('auto-orients EXIF-rotated JPEGs before resizing', async () => {
    const oriented = await convert('jpg-to-avif', images.orientedJpg, { width: 32 });
    expect([oriented.result.width, oriented.result.height]).toEqual([32, 48]);
    const meta = await sharp(oriented.outputPath).metadata();
    expect(meta.orientation ?? 1).toBe(1);

    const notOriented = await convert('jpg-to-avif', images.orientedJpg, { width: 32, autoOrient: false });
    expect([notOriented.result.width, notOriented.result.height]).toEqual([32, 21]);
  });

  it('applies grayscale, sepia, and high-contrast B&W color spaces', async () => {
    const gray = await convert('tiff-to-png', images.tiff, { colorSpace: 'grayscale' });
    const grayPixels = await readRgbaPixels(gray.outputPath);
    for (const offset of [0, 4 * 500, 4 * 1234]) {
      expect(grayPixels.data[offset]).toBe(grayPixels.data[offset + 1]);
      expect(grayPixels.data[offset + 1]).toBe(grayPixels.data[offset + 2]);
    }

    const sepia = await convert('tiff-to-png', images.tiff, { colorSpace: 'sepia' });
    const sepiaPixels = await readRgbaPixels(sepia.outputPath);
    const sepiaOffset = (32 * 96 + 60) * 4;
    const [r, g, b] = [sepiaPixels.data[sepiaOffset], sepiaPixels.data[sepiaOffset + 1], sepiaPixels.data[sepiaOffset + 2]];
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);

    const bw = await convert('tiff-to-png', images.tiff, { colorSpace: 'bw' });
    const bwPixels = await readRgbaPixels(bw.outputPath);
    let min = 255;
    let max = 0;
    for (let index = 0; index < bwPixels.data.length; index += 4) {
      const value = bwPixels.data[index];
      expect(value).toBe(bwPixels.data[index + 1]);
      expect(value).toBe(bwPixels.data[index + 2]);
      if (value < min) min = value;
      if (value > max) max = value;
    }
    expect(max - min).toBeGreaterThan(150);
  });

  it('applies sepia to a grayscale TIFF without channel errors', async () => {
    const { outputPath, result } = await convert('tiff-to-png', images.grayTiff, { colorSpace: 'sepia' });
    expect([result.width, result.height]).toEqual([40, 30]);
    const pixels = await readRgbaPixels(outputPath);
    const offset = (15 * 40 + 35) * 4;
    expect(pixels.data[offset]).toBeGreaterThan(pixels.data[offset + 2]);
  });

  it('flattens transparent pixels onto the background for JPEG output', async () => {
    const { outputPath, result } = await convert('avif-to-jpg', images.avifAlpha, {
      background: '#00FF00',
      quality: 95,
      compressionLevel: 'max',
    });
    expect(result.format).toBe('jpg');
    const pixels = await readRgbaPixels(outputPath);
    const offset = (32 * 96 + 2) * 4;
    expect(pixels.data[offset + 1]).toBeGreaterThan(170);
    expect(pixels.data[offset]).toBeLessThan(90);
    expect(pixels.data[offset + 2]).toBeLessThan(90);
  });

  it('strips metadata by default and keeps it when requested', async () => {
    const stripped = await convert('jpg-to-avif', images.orientedJpg, {});
    const strippedMeta = await sharp(stripped.outputPath).metadata();
    expect(strippedMeta.exif).toBeUndefined();

    const kept = await convert('jpg-to-avif', images.orientedJpg, { stripMetadata: false });
    const keptMeta = await sharp(kept.outputPath).metadata();
    expect(keptMeta.exif).toBeDefined();
  });

  it('writes DPI density for PNG/JPEG and respects progressive encoding', async () => {
    const png300 = await convert('tiff-to-png', images.tiff, { density: 300 });
    expect((await sharp(png300.outputPath).metadata()).density).toBe(300);

    const jpg150 = await convert('tiff-to-jpg', images.tiff, { density: 150, progressive: true });
    const jpgMeta = await sharp(jpg150.outputPath).metadata();
    expect(jpgMeta.density).toBe(150);
    expect(jpgMeta.isProgressive).toBe(true);

    const baseline = await convert('tiff-to-jpg', images.tiff, { progressive: false });
    expect((await sharp(baseline.outputPath).metadata()).isProgressive).toBe(false);
  });

  it('honours quality and sharpen settings', async () => {
    const low = await convert('tiff-to-jpg', images.tiff, { quality: 20 });
    const high = await convert('tiff-to-jpg', images.tiff, { quality: 95 });
    expect(high.result.size).toBeGreaterThan(low.result.size);

    const sharpened = await convert('tiff-to-png', images.tiff, { sharpen: true });
    const plain = await convert('tiff-to-png', images.tiff, {});
    expect(sharpened.result.size).toBeGreaterThan(0);
    expect(Array.from(await readFile(sharpened.outputPath))).not.toEqual(Array.from(await readFile(plain.outputPath)));
  });

  it('supports AVIF output compression levels', async () => {
    const fast = await convert('png-to-avif', images.png, { compressionLevel: 'fast', quality: 70 });
    const max = await convert('png-to-avif', images.png, { compressionLevel: 'max', quality: 70 });
    expect(fast.result.format).toBe('avif');
    expect(max.result.format).toBe('avif');
    expect(max.result.size).toBeGreaterThan(0);
  });
});

describe('validation and failure handling', () => {
  it('rejects unknown or out-of-range settings', async () => {
    await expect(convert('png-to-avif', images.png, { bogus: true } as never)).rejects.toMatchObject({
      code: 'INVALID_SETTINGS',
      retryable: false,
    });
    await expect(convert('png-to-avif', images.png, { width: 20_000 })).rejects.toMatchObject({
      code: 'INVALID_SETTINGS',
      retryable: false,
    });
    await expect(convert('png-to-avif', images.png, { width: 10_000, height: 10_000 })).rejects.toMatchObject({
      code: 'INVALID_SETTINGS',
      retryable: false,
    });
    await expect(
      convert('png-to-avif', images.png, { width: 60 }, { maxOutputDimension: 50 })
    ).rejects.toMatchObject({ code: 'INVALID_SETTINGS', retryable: false });
  });

  it('rejects a source whose real format does not match the tool', async () => {
    await expect(convert('png-to-avif', images.jpg, {})).rejects.toMatchObject({
      code: 'INVALID_FILE_TYPE',
      retryable: false,
    });
  });

  it('rejects corrupted image bytes without retrying', async () => {
    const corrupt = path.join(workDir, 'corrupt.png');
    const signature = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const junk = new Uint8Array(256).fill(0x41);
    const merged = new Uint8Array(signature.length + junk.length);
    merged.set(signature, 0);
    merged.set(junk, signature.length);
    await writeFile(corrupt, merged);

    await expect(convert('png-to-avif', corrupt, {})).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      retryable: false,
    });
  });

  it('rejects outputs above the byte limit', async () => {
    await expect(convert('tiff-to-png', images.tiff, {}, { maxOutputBytes: 100 })).rejects.toMatchObject({
      code: 'OUTPUT_TOO_LARGE',
      retryable: false,
    });
  });

  it('verifyOutput rejects files whose content is not the expected format', async () => {
    const fake = path.join(workDir, 'fake.png');
    await writeFile(fake, 'definitely not a png');
    await expect(
      verifyOutput({ outputPath: fake, expectedFormat: 'png', limits: FULL_LIMITS })
    ).rejects.toMatchObject({ code: 'OUTPUT_INVALID', retryable: false });

    // PNG bytes masquerading as AVIF output are also rejected.
    await expect(
      verifyOutput({ outputPath: images.png, expectedFormat: 'avif', limits: FULL_LIMITS })
    ).rejects.toMatchObject({ code: 'OUTPUT_INVALID', retryable: false });
  });
});
