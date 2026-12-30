import { describe, expect, it } from 'vitest';
import { detectImageFormat } from '../src/fileSignature.js';

function bytes(...values: number[]): Uint8Array {
  return Uint8Array.from(values);
}

function ascii(text: string): number[] {
  return Array.from(text).map((char) => char.charCodeAt(0));
}

describe('detectImageFormat', () => {
  it('detects PNG, JPEG, TIFF (LE/BE), and AVIF magic bytes', () => {
    expect(detectImageFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe('png');
    expect(detectImageFormat(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpg');
    expect(detectImageFormat(bytes(0x49, 0x49, 0x2a, 0x00, 8, 0))).toBe('tiff');
    expect(detectImageFormat(bytes(0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8))).toBe('tiff');

    const avif = new Uint8Array(28);
    avif.set([0, 0, 0, 28], 0);
    avif.set(ascii('ftyp'), 4);
    avif.set(ascii('avif'), 8);
    expect(detectImageFormat(avif)).toBe('avif');
  });

  it('detects AVIF when the major brand is mif1 but avif is a compatible brand', () => {
    const avif = new Uint8Array(32);
    avif.set([0, 0, 0, 32], 0);
    avif.set(ascii('ftyp'), 4);
    avif.set(ascii('mif1'), 8);
    avif.set([0, 0, 0, 0], 12);
    avif.set(ascii('mif1'), 16);
    avif.set(ascii('avif'), 20);
    expect(detectImageFormat(avif)).toBe('avif');
  });

  it('detects HEIC brands and rejects plain text and truncated headers', () => {
    const heic = new Uint8Array(24);
    heic.set([0, 0, 0, 24], 0);
    heic.set(ascii('ftyp'), 4);
    heic.set(ascii('heic'), 8);
    heic.set(ascii('mif1'), 16);
    expect(detectImageFormat(heic)).toBe('heic');

    const genericHeif = new Uint8Array(32);
    genericHeif.set([0, 0, 0, 32], 0);
    genericHeif.set(ascii('ftyp'), 4);
    genericHeif.set(ascii('mif1'), 8);
    genericHeif.set(ascii('avif'), 20);
    expect(detectImageFormat(genericHeif)).toBe('avif');

    expect(detectImageFormat(new Uint8Array(0))).toBeNull();
    expect(detectImageFormat(bytes(0xff, 0xd8))).toBeNull();
    expect(detectImageFormat(new TextEncoder().encode('hello world, not an image'))).toBeNull();
  });
});
