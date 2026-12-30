import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/** Real HEIC/HEIF fixtures generated with libheif/x265; see fixtures/heic/README.md. */
export const HEIC_FIXTURES_DIR = fileURLToPath(new URL('./fixtures/heic/', import.meta.url));

export interface TestImages {
  dir: string;
  png: string;
  jpg: string;
  avif: string;
  avifAlpha: string;
  tiff: string;
  orientedJpg: string;
  grayTiff: string;
}

export function makeRgbaRaw(width = 96, height = 64): Buffer {
  const raw = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      raw[index] = Math.floor((x * 255) / Math.max(1, width - 1));
      raw[index + 1] = Math.floor((y * 255) / Math.max(1, height - 1));
      raw[index + 2] = ((x + y) * 3) % 256;
      raw[index + 3] = x < 12 ? 128 : 255;
    }
  }
  return raw;
}

/** Creates real PNG/JPEG/AVIF/TIFF fixtures on disk for processor tests. */
export async function createTestImages(dir: string): Promise<TestImages> {
  const width = 96;
  const height = 64;
  const raw = makeRgbaRaw(width, height);
  const rawInput = { raw: { width, height, channels: 4 as const } };

  const png = path.join(dir, 'sample.png');
  await sharp(raw, rawInput).png().toFile(png);

  const jpg = path.join(dir, 'sample.jpg');
  await sharp(raw, rawInput).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toFile(jpg);

  const avif = path.join(dir, 'sample.avif');
  await sharp(raw, rawInput).flatten({ background: '#ffffff' }).avif({ quality: 80, effort: 2 }).toFile(avif);

  // Left 12 columns stay semi-transparent so JPEG flattening can be asserted.
  const avifAlpha = path.join(dir, 'sample-alpha.avif');
  await sharp(raw, rawInput).avif({ quality: 90, effort: 2, chromaSubsampling: '4:4:4' }).toFile(avifAlpha);

  const tiff = path.join(dir, 'sample.tiff');
  await sharp(raw, rawInput).flatten({ background: '#ffffff' }).tiff().toFile(tiff);

  // Pixel data 96x64 but EXIF orientation 6 means viewers display it as 64x96.
  const orientedJpg = path.join(dir, 'oriented.jpg');
  await sharp(raw, rawInput)
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 92 })
    .withMetadata({ orientation: 6, density: 72 })
    .toFile(orientedJpg);

  const grayRaw = Buffer.alloc(40 * 30 * 3);
  for (let y = 0; y < 30; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      const value = Math.floor((x * 255) / 39);
      const index = (y * 40 + x) * 3;
      grayRaw[index] = value;
      grayRaw[index + 1] = value;
      grayRaw[index + 2] = value;
    }
  }
  const grayTiff = path.join(dir, 'gray.tiff');
  await sharp(grayRaw, { raw: { width: 40, height: 30, channels: 3 } }).grayscale().tiff().toFile(grayTiff);

  return { dir, png, jpg, avif, avifAlpha, tiff, orientedJpg, grayTiff };
}

export const FULL_LIMITS = {
  maxInputPixels: 50_000_000,
  maxOutputPixels: 50_000_000,
  maxOutputDimension: 10_000,
  maxOutputBytes: 100 * 1024 * 1024,
};

export interface ImageInspection {
  /** Container format reported by Sharp (AVIF reports as "heif"). */
  format: string | undefined;
  width: number | undefined;
  height: number | undefined;
  decodedWidth: number;
  decodedHeight: number;
  channels: number;
  decodedBytes: number;
}

/**
 * Reads container metadata and performs a full raw pixel decode, so callers can
 * prove a produced file is a real, decodable image of the expected dimensions.
 */
export async function inspectImage(bytes: Uint8Array): Promise<ImageInspection> {
  const metadata = await sharp(bytes).metadata();
  const decoded = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  return {
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    decodedWidth: decoded.info.width,
    decodedHeight: decoded.info.height,
    channels: decoded.info.channels,
    decodedBytes: decoded.data.byteLength,
  };
}
