import { describe, expect, it } from 'vitest';
import { computeMetrics } from '@/lib/image-to-svg/metrics';

function solidImage(width: number, height: number, rgba: [number, number, number, number]): Uint8Array {
  const buffer = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buffer.set(rgba, i * 4);
  }
  return buffer;
}

describe('computeMetrics', () => {
  it('reports a perfect score for identical buffers', () => {
    const source = solidImage(16, 16, [200, 40, 90, 255]);
    const metrics = computeMetrics(source, source.slice(), 16, 16);
    expect(metrics.exactPixelMatch).toBe(true);
    expect(metrics.mismatchPixels).toBe(0);
    expect(metrics.mae).toBe(0);
    expect(metrics.alphaError).toBe(0);
    expect(metrics.psnr).toBeNull();
    expect(metrics.ssim).toBe(1);
    expect(metrics.ssimAlpha).toBe(1);
    expect(metrics.oklabDeltaE).toBe(0);
    expect(metrics.edgeSimilarity).toBe(1);
    expect(metrics.exactAlphaRatio).toBe(1);
    expect(metrics.maxChannelDiff).toBe(0);
    expect(metrics.selectionScore).toBeCloseTo(1, 6);
  });

  it('computes exact per-channel differences for a known change', () => {
    // 2x1 image: left pixel identical, right pixel differs by 10 in red.
    const source = new Uint8Array([
      0, 0, 0, 255,
      10, 0, 0, 255,
    ]);
    const result = new Uint8Array([
      0, 0, 0, 255,
      0, 0, 0, 255,
    ]);
    const metrics = computeMetrics(source, result, 2, 1);
    expect(metrics.mae).toBeCloseTo(10 / 8, 10); // 10 summed over 8 channel slots
    expect(metrics.maeRgb).toBeCloseTo(10 / 6, 10);
    expect(metrics.alphaError).toBe(0);
    expect(metrics.mismatchPixels).toBe(1);
    expect(metrics.opaqueMismatchPixels).toBe(1);
    expect(metrics.exactPixelMatchRatio).toBe(0.5);
    expect(metrics.maxChannelDiff).toBe(10);
    expect(metrics.psnr).not.toBeNull();
    // MSE over 4 channels: 100 / 8 = 12.5 -> PSNR = 10*log10(255^2/12.5)
    expect(metrics.psnr).toBeCloseTo(10 * Math.log10((255 * 255) / 12.5), 6);
  });

  it('ignores RGB differences inside fully transparent pixels', () => {
    const source = new Uint8Array([255, 0, 0, 0, 10, 20, 30, 255]);
    const result = new Uint8Array([0, 0, 255, 0, 10, 20, 30, 255]);
    const metrics = computeMetrics(source, result, 2, 1);
    expect(metrics.mismatchPixels).toBe(0);
    expect(metrics.mae).toBe(0);
    expect(metrics.exactPixelMatch).toBe(true);
    expect(metrics.oklabDeltaE).toBe(0);
  });

  it('scores destroyed visible content when opaque pixels become transparent', () => {
    const source = solidImage(4, 4, [200, 200, 200, 255]);
    const result = solidImage(4, 4, [200, 200, 200, 0]);
    const metrics = computeMetrics(source, result, 4, 4);
    expect(metrics.alphaError).toBe(255);
    // RGB is zeroed where a pixel's own alpha is 0, so the vanished gray
    // content counts too: (200 + 200 + 200 + 255) / 4 per pixel.
    expect(metrics.mae).toBeCloseTo((3 * 200 + 255) / 4, 10);
    expect(metrics.maeRgb).toBeCloseTo(200, 10);
    expect(metrics.exactAlphaRatio).toBe(0);
    expect(metrics.mismatchPixels).toBe(16);
    expect(metrics.ssimAlpha).toBeLessThan(1);
    // Color composited over gray: source bright, result neutral -> real Delta E.
    expect(metrics.oklabDeltaE).toBeGreaterThan(0);
  });

  it('throws when buffer sizes do not match the dimensions', () => {
    const small = new Uint8Array(4 * 4 * 4);
    expect(() => computeMetrics(small, small, 8, 8)).toThrow();
  });
});
