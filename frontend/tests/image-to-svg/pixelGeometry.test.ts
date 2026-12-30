import { describe, expect, it } from 'vitest';
import {
  buildAlphaMaskMarkup,
  buildAlphaMaskRects,
  buildPixelPerfectSvg,
} from '@/lib/image-to-svg/pixelGeometry';

function rgbaImage(width: number, height: number, pixels: Array<[number, number, number, number]>): Uint8Array {
  const buffer = new Uint8Array(width * height * 4);
  pixels.forEach((px, index) => buffer.set(px, index * 4));
  return buffer;
}

describe('buildPixelPerfectSvg', () => {
  it('merges geometrically identical runs vertically', () => {
    // 2x2 solid red: both rows share the run key, so a single 2x2 rect is emitted.
    const image = rgbaImage(2, 2, [
      [255, 0, 0, 255], [255, 0, 0, 255],
      [255, 0, 0, 255], [255, 0, 0, 255],
    ]);
    const result = buildPixelPerfectSvg(image, 2, 2, 100);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.rectCount).toBe(1);
    expect(result.colorCount).toBe(1);
    expect(result.svg).toContain('<rect x="0" y="0" width="2" height="2"/>');
  });

  it('does not merge runs with different x-extents and reports exact rect counts', () => {
    // 3x2: row0 = RRR, row1 = RRB. Row1's red run (0..2) has a different
    // x-extent than row0's (0..3), so nothing merges: 3 exact rectangles.
    const image = rgbaImage(3, 2, [
      [255, 0, 0, 255], [255, 0, 0, 255], [255, 0, 0, 255],
      [255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255],
    ]);
    const result = buildPixelPerfectSvg(image, 3, 2, 100);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.rectCount).toBe(3);
    expect(result.colorCount).toBe(2);
    expect(result.svg).toContain('<rect x="0" y="0" width="3" height="1"/>');
    expect(result.svg).toContain('<rect x="0" y="1" width="2" height="1"/>');
    expect(result.svg).toContain('<rect x="2" y="1" width="1" height="1"/>');
    expect(result.svg).toContain('viewBox="0 0 3 2"');
    expect(result.svg).toContain('shape-rendering="crispEdges"');
    expect(result.svg).not.toContain('image');
  });

  it('omits fully transparent pixels so the background stays transparent', () => {
    const image = rgbaImage(2, 2, [
      [10, 20, 30, 0],
      [10, 20, 30, 0],
      [10, 20, 30, 0],
      [10, 20, 30, 0],
    ]);
    const result = buildPixelPerfectSvg(image, 2, 2, 10);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.rectCount).toBe(0);
    expect(result.colorCount).toBe(0);
  });

  it('emits fill-opacity groups for semi-transparent colors', () => {
    const image = rgbaImage(1, 1, [[17, 34, 51, 128]]);
    const result = buildPixelPerfectSvg(image, 1, 1, 10);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.svg).toContain('fill="#112233" fill-opacity="0.501961"');
  });

  it('reports limit-exceeded instead of silently degrading', () => {
    // 8x8 checkerboard: no two vertically adjacent runs share a key, so the
    // requirement far exceeds a budget of 8. Counting stops at the capped
    // work limit, so the exact requirement is unknown (null) but strictly
    // larger than the budget.
    const pixels: Array<[number, number, number, number]> = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        pixels.push((x + y) % 2 === 0 ? [0, 0, 0, 255] : [255, 255, 255, 255]);
      }
    }
    const image = rgbaImage(8, 8, pixels);
    const result = buildPixelPerfectSvg(image, 8, 8, 8);
    expect(result.status).toBe('limit-exceeded');
    if (result.status !== 'limit-exceeded') return;
    expect(result.maxRects).toBe(8);
    expect(result.requiredRects).toBeNull();
    expect(result.atLeast).toBeGreaterThan(8);
  });

  it('rejects invalid dimensions and mismatched buffers', () => {
    const image = rgbaImage(2, 2, [
      [0, 0, 0, 255], [0, 0, 0, 255],
      [0, 0, 0, 255], [0, 0, 0, 255],
    ]);
    expect(() => buildPixelPerfectSvg(image, 0, 2, 10)).toThrow();
    expect(() => buildPixelPerfectSvg(image, 3, 2, 10)).toThrow();
  });
});

describe('buildAlphaMaskRects', () => {
  it('builds an exact single-rect mask for uniform alpha', () => {
    const image = rgbaImage(2, 2, [
      [9, 9, 9, 255], [9, 9, 9, 255],
      [9, 9, 9, 255], [9, 9, 9, 255],
    ]);
    const result = buildAlphaMaskRects(image, 2, 2, 100);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.quantized).toBe(false);
    expect(result.rectCount).toBe(1);
    expect(result.rects[0]).toMatchObject({ x: 0, y: 0, w: 2, h: 2, a: 255 });
  });

  it('keeps every distinct alpha level exactly when the budget allows', () => {
    // Horizontal alpha gradient: 4 columns with alphas 255, 192, 128, 64.
    const pixels: Array<[number, number, number, number]> = [];
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 4; x++) {
        pixels.push([50, 50, 50, 255 - x * 64]);
      }
    }
    const image = rgbaImage(4, 3, pixels);
    const result = buildAlphaMaskRects(image, 4, 3, 100);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.quantized).toBe(false);
    expect(result.distinctAlphas).toBe(4);
    expect(result.rectCount).toBe(4); // each column merges vertically
    expect(result.maxAlphaError).toBe(0);
  });

  it('discloses quantization when the exact mask exceeds the budget', () => {
    // Row of 16 distinct alpha values: the exact mask needs 16 rects and even
    // 8-level bands need 9, but 4-level bands collapse the row to 5 runs.
    const pixels: Array<[number, number, number, number]> = [];
    for (let x = 0; x < 16; x++) {
      pixels.push([10, 10, 10, x * 16 + 8]);
    }
    const image = rgbaImage(16, 1, pixels);
    const result = buildAlphaMaskRects(image, 16, 1, 8);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.quantized).toBe(true);
    expect(result.levels).toBe(4);
    expect(result.rectCount).toBe(5);
    expect(result.maxAlphaError).toBeGreaterThan(0);
  });

  it('returns limit-exceeded when even coarse alpha bands cannot fit', () => {
    const pixels: Array<[number, number, number, number]> = [];
    for (let x = 0; x < 16; x++) {
      pixels.push([10, 10, 10, x * 16 + 8]);
    }
    const image = rgbaImage(16, 1, pixels);
    const result = buildAlphaMaskRects(image, 16, 1, 1);
    expect(result.status).toBe('limit-exceeded');
  });
});

describe('buildAlphaMaskMarkup', () => {
  it('wraps rects in a luminance mask with exact alpha opacities', () => {
    const markup = buildAlphaMaskMarkup(
      [
        { x: 0, y: 0, w: 4, h: 2, a: 255 },
        { x: 4, y: 0, w: 4, h: 2, a: 64 },
      ],
      8,
      2,
    );
    expect(markup).toContain('<mask id="nyrven-alpha-mask"');
    expect(markup).toContain('maskType="luminance"');
    expect(markup).toContain('<g fill="#FFFFFF">');
    expect(markup).toContain('fill-opacity="0.25098"');
    expect(markup).toContain('<rect x="4" y="0" width="4" height="2"/>');
    expect(markup.endsWith('</mask>')).toBe(true);
  });
});
