import { describe, expect, it } from 'vitest';
import {
  compositeOverBackdropByte,
  luma709,
  srgbToOklab,
  toHex,
  unpremultiplyRgba,
} from '@/lib/image-to-svg/color';

describe('compositeOverBackdropByte', () => {
  it('returns the color unchanged at full opacity', () => {
    expect(compositeOverBackdropByte(200, 255)).toBe(200);
  });

  it('returns the neutral backdrop when fully transparent', () => {
    expect(compositeOverBackdropByte(200, 0)).toBe(128);
  });

  it('blends halfway at alpha 128', () => {
    expect(compositeOverBackdropByte(0, 128)).toBe(64);
    expect(compositeOverBackdropByte(255, 128)).toBe(192);
  });
});

describe('srgbToOklab', () => {
  it('maps black and white to the expected lightness', () => {
    expect(srgbToOklab(0, 0, 0).L).toBeCloseTo(0, 6);
    expect(srgbToOklab(255, 255, 255).L).toBeCloseTo(1, 6);
  });

  it('keeps neutral grays achromatic', () => {
    const gray = srgbToOklab(128, 128, 128);
    expect(Math.abs(gray.a)).toBeLessThan(1e-6);
    expect(Math.abs(gray.b)).toBeLessThan(1e-6);
  });
});

describe('luma709 / toHex', () => {
  it('computes Rec.709 luma', () => {
    expect(luma709(255, 255, 255)).toBeCloseTo(255, 6);
    expect(luma709(255, 0, 0)).toBeCloseTo(54.213, 3);
  });

  it('formats and clamps hex colors', () => {
    expect(toHex(0, 128, 255)).toBe('#0080FF');
    expect(toHex(-5, 300, 12)).toBe('#00FF0C');
  });
});

describe('unpremultiplyRgba', () => {
  it('converts premultiplied pixels back to straight alpha', () => {
    const premultiplied = new Uint8Array([
      64, 32, 16, 128, // a=128: straight = round(premult * 255 / a)
      10, 20, 30, 255, // opaque: unchanged
      90, 90, 90, 0, // fully transparent: zeroed
    ]);
    const straight = unpremultiplyRgba(premultiplied);
    expect(Array.from(straight)).toEqual([
      128, 64, 32, 128,
      10, 20, 30, 255,
      0, 0, 0, 0,
    ]);
  });

  it('is a no-op for fully opaque buffers', () => {
    const opaque = new Uint8Array([1, 2, 3, 255, 250, 251, 252, 255]);
    expect(Array.from(unpremultiplyRgba(opaque))).toEqual(Array.from(opaque));
  });
});
