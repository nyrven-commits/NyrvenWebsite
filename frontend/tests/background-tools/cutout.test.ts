import { describe, expect, it } from 'vitest';
import {
  applyMaskToAlpha,
  buildBackgroundMask,
  cloneRgbaImage,
  colorDistance,
  createRgbaImage,
  cropToBounds,
  dominantBorderColor,
  featherAlpha,
  fitWithinLimits,
  flattenOnColor,
  floodSelectColor,
  hexToRgb,
  paintBrush,
  summarizeAlpha,
  toleranceToDistance,
  type RgbaImage,
} from '@/utils/backgroundCutout';

type Pixel = [number, number, number, number];

function paint(width: number, height: number, painter: (x: number, y: number) => Pixel): RgbaImage {
  const image = createRgbaImage(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = painter(x, y);
      const offset = (y * width + x) * 4;
      image.data[offset] = r;
      image.data[offset + 1] = g;
      image.data[offset + 2] = b;
      image.data[offset + 3] = a;
    }
  }
  return image;
}

function alphaAt(image: RgbaImage, x: number, y: number): number {
  return image.data[(y * image.width + x) * 4 + 3];
}

function withAlpha(image: RgbaImage, alpha: number): RgbaImage {
  const out = cloneRgbaImage(image);
  for (let index = 0; index < out.width * out.height; index += 1) {
    out.data[index * 4 + 3] = alpha;
  }
  return out;
}

/** White frame with a red square in the middle. */
function whiteFrameWithRedSquare(size = 10): RgbaImage {
  return paint(size, size, (x, y) => {
    const inSquare = x >= 3 && x <= 6 && y >= 3 && y <= 6;
    return inSquare ? [220, 30, 40, 255] : [255, 255, 255, 255];
  });
}

describe('layout helpers', () => {
  it('never upscales and keeps small images untouched', () => {
    expect(fitWithinLimits(640, 480)).toEqual({ width: 640, height: 480, scale: 1 });
  });

  it('caps the longest edge', () => {
    const result = fitWithinLimits(8192, 2048, 4096);
    expect(result.width).toBe(4096);
    expect(result.height).toBe(1024);
    expect(result.scale).toBeCloseTo(0.5);
  });

  it('caps total pixels for square images', () => {
    const result = fitWithinLimits(8000, 8000, 8192, 16_000_000);
    expect(result.width * result.height).toBeLessThanOrEqual(16_000_000);
    expect(result.width).toBeGreaterThan(3900);
  });

  it('rejects invalid dimensions', () => {
    expect(() => createRgbaImage(0, 10)).toThrow();
    expect(() => createRgbaImage(10, Number.NaN)).toThrow();
  });
});

describe('tolerance mapping', () => {
  it('clamps the UI range', () => {
    expect(toleranceToDistance(-20)).toBe(0);
    expect(toleranceToDistance(0)).toBe(0);
    expect(toleranceToDistance(150)).toBeCloseTo(toleranceToDistance(100));
  });

  it('grows monotonically and stays inside the colour cube', () => {
    const values = [0, 10, 28, 50, 75, 100].map(toleranceToDistance);
    for (let index = 1; index < values.length; index += 1) {
      expect(values[index]).toBeGreaterThan(values[index - 1]);
    }
    expect(values[values.length - 1]).toBeLessThan(441);
  });

  it('measures rgb distance', () => {
    expect(colorDistance({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(441.67, 1);
    expect(colorDistance({ r: 10, g: 20, b: 30 }, { r: 10, g: 20, b: 30 })).toBe(0);
  });

  it('parses hex colours with a safe fallback', () => {
    expect(hexToRgb('#36D7E8')).toEqual({ r: 0x36, g: 0xd7, b: 0xe8 });
    expect(hexToRgb('fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('nope')).toEqual({ r: 255, g: 255, b: 255 });
  });
});

describe('dominantBorderColor', () => {
  it('picks the frame colour, not the subject', () => {
    const image = whiteFrameWithRedSquare(12);
    expect(dominantBorderColor(image)).toEqual({ r: 255, g: 255, b: 255 });
  });

  it('ignores fully transparent border pixels', () => {
    const image = paint(6, 6, (x, y) => (y === 0 ? [0, 0, 0, 0] : [18, 52, 86, 255]));
    expect(dominantBorderColor(image)).toEqual({ r: 18, g: 52, b: 86 });
  });
});

describe('buildBackgroundMask', () => {
  it('removes the connected border but keeps the subject', () => {
    const image = whiteFrameWithRedSquare(10);
    const result = buildBackgroundMask(image, { tolerance: 20, mode: 'edge-connected' });
    expect(result.reference).toEqual({ r: 255, g: 255, b: 255 });
    expect(result.total).toBe(100);
    expect(result.matched).toBe(100 - 16);
    expect(result.mask[(5 * 10 + 5)]).toBe(0);
    expect(result.mask[0]).toBe(1);
  });

  it('keeps a near-identical interior when the tolerance is strict', () => {
    // White frame, light grey interior: tolerance 0 must stop at the exact colour.
    const image = paint(8, 8, (x, y) => {
      const onBorder = x === 0 || y === 0 || x === 7 || y === 7;
      return onBorder ? [255, 255, 255, 255] : [216, 216, 216, 255];
    });
    const result = buildBackgroundMask(image, { tolerance: 0, mode: 'edge-connected' });
    expect(result.reference).toEqual({ r: 255, g: 255, b: 255 });
    expect(result.matched).toBe(8 * 4 - 4);
    expect(result.mask[0]).toBe(1);
    expect(result.mask[8 * 3 + 5]).toBe(0);
  });

  it('global mode also removes matching colours enclosed by the subject', () => {
    const image = paint(9, 9, (x, y) => {
      const ring = x >= 2 && x <= 6 && y >= 2 && y <= 6 && !(x >= 4 && x <= 4 && y >= 4 && y <= 4);
      if (ring) return [200, 40, 40, 255];
      return [250, 250, 250, 255];
    });
    const connected = buildBackgroundMask(image, { tolerance: 10, mode: 'edge-connected' });
    const global = buildBackgroundMask(image, { tolerance: 10, mode: 'global' });
    expect(global.matched).toBeGreaterThan(connected.matched);
    expect(global.mask[4 * 9 + 4]).toBe(1);
    expect(connected.mask[4 * 9 + 4]).toBe(0);
  });

  it('treats already transparent pixels as background', () => {
    const image = paint(4, 4, (x) => (x < 2 ? [10, 200, 30, 0] : [10, 200, 30, 255]));
    const result = buildBackgroundMask(image, { tolerance: 0, mode: 'global' });
    expect(result.mask[0]).toBe(1);
  });
});

describe('floodSelectColor', () => {
  it('selects only the connected region by default', () => {
    // Two separate white blocks with a red divider.
    const image = paint(12, 4, (x) => (x < 4 ? [255, 255, 255, 255] : x < 8 ? [200, 0, 0, 255] : [255, 255, 255, 255]));
    const seed = { x: 1, y: 1 };
    const connected = floodSelectColor(image, seed, { tolerance: 10 });
    expect(connected.matched).toBe(16);
    const global = floodSelectColor(image, seed, { tolerance: 10, contiguous: false });
    expect(global.matched).toBe(32);
  });

  it('respects the tolerance budget', () => {
    const image = paint(10, 10, (x) => (x < 5 ? [255, 255, 255, 255] : [200, 200, 200, 255]));
    const strict = floodSelectColor(image, { x: 1, y: 1 }, { tolerance: 5 });
    const loose = floodSelectColor(image, { x: 1, y: 1 }, { tolerance: 70 });
    expect(strict.matched).toBe(50);
    expect(loose.matched).toBe(100);
  });

  it('reports an already-transparent seed', () => {
    const image = paint(6, 6, () => [12, 12, 12, 0]);
    const result = floodSelectColor(image, { x: 2, y: 2 }, { tolerance: 10 });
    expect(result.seedTransparent).toBe(true);
    expect(result.matched).toBe(36);
  });

  it('clamps out-of-range seeds', () => {
    const image = paint(5, 5, () => [40, 40, 40, 255]);
    const result = floodSelectColor(image, { x: -40, y: 900 }, { tolerance: 10 });
    expect(result.matched).toBe(25);
  });
});

describe('mask application and feathering', () => {
  it('sets alpha to zero only where the mask is set', () => {
    const image = withAlpha(paint(4, 4, () => [10, 20, 30, 255]), 255);
    const mask = new Uint8Array(16);
    mask[3] = 1; // x=3, y=0
    mask[6] = 1; // x=2, y=1
    expect(applyMaskToAlpha(image, mask)).toBe(2);
    expect(alphaAt(image, 3, 0)).toBe(0);
    expect(alphaAt(image, 2, 1)).toBe(0);
    expect(alphaAt(image, 1, 1)).toBe(255);
  });

  it('rejects a mask of the wrong size', () => {
    const image = withAlpha(paint(4, 4, () => [0, 0, 0, 255]), 255);
    expect(() => applyMaskToAlpha(image, new Uint8Array(4))).toThrow();
  });

  it('softens a hard alpha edge without touching flat regions', () => {
    const image = paint(9, 9, (x) => [120, 120, 120, x < 4 ? 0 : 255]);
    featherAlpha(image, 2);
    expect(alphaAt(image, 0, 4)).toBe(0);
    expect(alphaAt(image, 8, 4)).toBe(255);
    const seam = alphaAt(image, 4, 4);
    expect(seam).toBeGreaterThan(0);
    expect(seam).toBeLessThan(255);
  });

  it('is a no-op for radius zero', () => {
    const image = paint(5, 5, (x) => [1, 2, 3, x < 2 ? 0 : 255]);
    const before = Array.from(image.data);
    featherAlpha(image, 0);
    expect(Array.from(image.data)).toEqual(before);
  });
});

describe('paintBrush', () => {
  it('erases a hard circle and leaves the outside untouched', () => {
    const image = withAlpha(paint(21, 21, () => [90, 90, 90, 255]), 255);
    const result = paintBrush(image, { x: 10, y: 10 }, { x: 10, y: 10 }, {
      mode: 'erase',
      radius: 4,
      hardness: 100,
    });
    expect(result.changed).toBeGreaterThan(0);
    expect(alphaAt(image, 10, 10)).toBe(0);
    expect(alphaAt(image, 20, 20)).toBe(255);
    expect(result.bounds).not.toBeNull();
  });

  it('interpolates between pointer samples so fast drags stay continuous', () => {
    const image = withAlpha(paint(40, 5, () => [90, 90, 90, 255]), 255);
    paintBrush(image, { x: 4, y: 2 }, { x: 34, y: 2 }, {
      mode: 'erase',
      radius: 2,
      hardness: 100,
    });
    for (let x = 4; x <= 34; x += 1) {
      expect(alphaAt(image, x, 2)).toBe(0);
    }
  });

  it('restores erased pixels from the original alpha', () => {
    const base = withAlpha(paint(15, 15, () => [10, 200, 120, 255]), 255);
    const baseAlpha = new Uint8ClampedArray(base.data.filter((_, index) => index % 4 === 3));
    const image = cloneRgbaImage(base);
    paintBrush(image, { x: 7, y: 7 }, { x: 7, y: 7 }, { mode: 'erase', radius: 5, hardness: 100 });
    expect(alphaAt(image, 7, 7)).toBe(0);
    paintBrush(image, { x: 7, y: 7 }, { x: 7, y: 7 }, {
      mode: 'restore',
      radius: 5,
      hardness: 100,
      baseAlpha,
    });
    expect(alphaAt(image, 7, 7)).toBe(255);
    expect(alphaAt(image, 0, 0)).toBe(255);
  });

  it('requires the base alpha for restore strokes', () => {
    const image = withAlpha(paint(5, 5, () => [0, 0, 0, 255]), 255);
    expect(() =>
      paintBrush(image, { x: 1, y: 1 }, { x: 2, y: 2 }, { mode: 'restore', radius: 2, hardness: 50 }),
    ).toThrow();
  });

  it('feathered brushes leave partial alpha at the rim', () => {
    const image = withAlpha(paint(25, 25, () => [5, 5, 5, 255]), 255);
    paintBrush(image, { x: 12, y: 12 }, { x: 12, y: 12 }, { mode: 'erase', radius: 8, hardness: 0 });
    expect(alphaAt(image, 12, 12)).toBe(0);
    const rim = alphaAt(image, 12, 19);
    expect(rim).toBeGreaterThan(0);
    expect(rim).toBeLessThan(255);
  });

  it('keeps one stroke idempotent and still accumulates across separate strokes', () => {
    const image = withAlpha(paint(40, 21, () => [10, 10, 10, 255]), 255);
    const reference = new Uint8ClampedArray(40 * 21).fill(255);
    const weights = new Uint8Array(40 * 21);
    const stroke = { mode: 'erase' as const, radius: 6, hardness: 0, reference, weights };

    paintBrush(image, { x: 8, y: 10 }, { x: 16, y: 10 }, stroke);
    const rim = alphaAt(image, 12, 15);
    expect(rim).toBeGreaterThan(0);
    expect(rim).toBeLessThan(255);
    expect(alphaAt(image, 12, 10)).toBe(0);

    // Pointing back over the same pixels must not darken the feather again.
    paintBrush(image, { x: 8, y: 10 }, { x: 16, y: 10 }, stroke);
    paintBrush(image, { x: 16, y: 10 }, { x: 8, y: 10 }, stroke);
    expect(alphaAt(image, 12, 15)).toBe(rim);

    // Lifting and starting a second stroke does erase further.
    const snapshot = new Uint8ClampedArray(40 * 21);
    for (let index = 0; index < snapshot.length; index += 1) {
      snapshot[index] = image.data[index * 4 + 3];
    }
    paintBrush(image, { x: 12, y: 15 }, { x: 12, y: 15 }, {
      mode: 'erase',
      radius: 6,
      hardness: 0,
      reference: snapshot,
      weights: new Uint8Array(40 * 21),
    });
    expect(alphaAt(image, 12, 15)).toBeLessThan(rim);
  });
});

describe('summarizeAlpha', () => {
  it('counts opaque, partial and transparent pixels and finds the subject box', () => {
    const image = paint(10, 10, (x, y) => {
      if (x >= 4 && x <= 6 && y >= 4 && y <= 6) return [200, 10, 10, 255];
      if (x === 3 && y === 4) return [200, 10, 10, 128];
      return [0, 0, 0, 0];
    });
    const stats = summarizeAlpha(image);
    expect(stats.total).toBe(100);
    expect(stats.transparent).toBe(100 - 9 - 1);
    expect(stats.partial).toBe(1);
    expect(stats.opaque).toBe(9);
    expect(stats.transparentRatio).toBeCloseTo(0.9);
    expect(stats.bounds).toEqual({ left: 3, top: 4, width: 4, height: 3 });
  });

  it('returns null bounds for a fully erased image', () => {
    const image = paint(6, 6, () => [1, 2, 3, 0]);
    const stats = summarizeAlpha(image);
    expect(stats.bounds).toBeNull();
    expect(stats.transparentRatio).toBe(1);
  });
});

describe('cropToBounds', () => {
  it('copies the requested region', () => {
    const image = paint(8, 8, (x, y) => [x * 16, y * 16, 0, 255]);
    const cropped = cropToBounds(image, { left: 2, top: 3, width: 4, height: 2 });
    expect(cropped.width).toBe(4);
    expect(cropped.height).toBe(2);
    expect(cropped.data[0]).toBe(32);
    expect(cropped.data[4 + 1]).toBe(48);
  });

  it('expands with padding but clamps to the frame', () => {
    const image = paint(10, 10, () => [9, 9, 9, 255]);
    const cropped = cropToBounds(image, { left: 2, top: 2, width: 3, height: 3 }, 5);
    expect(cropped.width).toBe(10);
    expect(cropped.height).toBe(10);
  });
});

describe('flattenOnColor', () => {
  it('composites alpha over an opaque colour', () => {
    const image = paint(2, 1, (x) => (x === 0 ? [0, 0, 0, 0] : [0, 0, 0, 128]));
    const flat = flattenOnColor(image, { r: 255, g: 255, b: 255 });
    expect(Array.from(flat.data.slice(0, 4))).toEqual([255, 255, 255, 255]);
    expect(flat.data[4]).toBe(127);
    expect(flat.data[7]).toBe(255);
  });
});
