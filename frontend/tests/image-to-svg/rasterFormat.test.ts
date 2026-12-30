import { describe, expect, it } from 'vitest';
import { bytesToBase64, detectRasterMime, extensionForMime, isSafeRasterMime } from '@/lib/image-to-svg/rasterFormat';

describe('detectRasterMime', () => {
  it('detects supported formats from magic bytes', () => {
    expect(detectRasterMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))).toBe('image/png');
    expect(detectRasterMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('image/jpeg');
    expect(detectRasterMime(new Uint8Array(Uint8Array.from('GIF89a0000000000', (c) => c.charCodeAt(0))))).toBe('image/gif');
    expect(
      detectRasterMime(new Uint8Array(Uint8Array.from('RIFF0000WEBPVP8 ', (c) => c.charCodeAt(0)))),
    ).toBe('image/webp');
    expect(detectRasterMime(new Uint8Array(Uint8Array.from('BM00000000000', (c) => c.charCodeAt(0))))).toBe('image/bmp');
    expect(detectRasterMime(new Uint8Array([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]))).toBe('image/avif');
  });

  it('returns null for SVG, short buffers and unknown data', () => {
    expect(detectRasterMime(new Uint8Array(Uint8Array.from('<svg xmlns="ht', (c) => c.charCodeAt(0))))).toBeNull();
    expect(detectRasterMime(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(detectRasterMime(new Uint8Array(32).fill(0x7f))).toBeNull();
  });
});

describe('isSafeRasterMime / extensionForMime', () => {
  it('accepts only the six safe raster MIME types', () => {
    for (const mime of ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp', 'image/avif']) {
      expect(isSafeRasterMime(mime)).toBe(true);
    }
    expect(isSafeRasterMime('image/svg+xml')).toBe(false);
    expect(isSafeRasterMime('image/tiff')).toBe(false);
    expect(isSafeRasterMime('image/heic')).toBe(false);
  });

  it('maps MIME types to file extensions', () => {
    expect(extensionForMime('image/png')).toBe('png');
    expect(extensionForMime('image/jpeg')).toBe('jpg');
    expect(extensionForMime('image/avif')).toBe('avif');
    expect(extensionForMime('image/svg+xml')).toBe('img');
  });
});

describe('bytesToBase64', () => {
  it('round-trips known byte vectors', () => {
    expect(bytesToBase64(new Uint8Array([]))).toBe('');
    expect(bytesToBase64(new Uint8Array([0, 1, 2]))).toBe('AAEC');
    expect(bytesToBase64(new Uint8Array([255, 255, 255]))).toBe('////');
    const decoded = Buffer.from(bytesToBase64(new Uint8Array([1, 2, 3, 4, 5])), 'base64');
    expect(Array.from(decoded)).toEqual([1, 2, 3, 4, 5]);
  });
});
