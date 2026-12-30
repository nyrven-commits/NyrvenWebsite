import { describe, expect, it } from 'vitest';
import { computeMetrics } from '@/lib/image-to-svg/metrics';
import {
  EDITABLE_THRESHOLDS,
  HARD_LIMITS,
  MAX_PATHS_RANGE,
  MAX_RECTS_RANGE,
  PRESETS,
  PRESET_LIMITS,
  buildCandidatePlan,
  evaluateThresholds,
  isOutputMode,
  isPresetId,
  resolvePipelineSettings,
} from '@/lib/image-to-svg/presets';
import type { ImageAnalysis } from '@/lib/image-to-svg/types';

function fakeAnalysis(overrides: Partial<ImageAnalysis> = {}): ImageAnalysis {
  return {
    width: 8,
    height: 8,
    pixelCount: 64,
    uniqueColors: 8,
    uniqueColorsExact: true,
    dominantPalette: [],
    hasAlpha: false,
    alpha: {
      transparentRatio: 0,
      semiTransparentRatio: 0,
      opaqueRatio: 1,
      uniqueAlphaValues: 1,
      meanAlpha: 255,
      hasSoftTransparency: false,
    },
    edgeDensity: 0.05,
    gradientDensity: 0.02,
    flatPixelRatio: 0.95,
    connectedRegions: 4,
    largeRegions: 2,
    smallRegionRatio: 0,
    isolatedPixelRatio: 0,
    colorEntropy: 2,
    colorfulness: 10,
    monochromeRatio: 0.5,
    noiseLevel: 0,
    noiseMean: 0.5,
    suggestedBinaryThreshold: 128,
    estimatedMemoryMb: 1,
    category: 'logo-flat',
    categoryLabel: 'Logo / flat graphic',
    categoryReason: 'test',
    recommendedMode: 'editable-vector',
    recommendedPreset: 'maximum-fidelity',
    recommendations: [],
    warnings: [],
    ...overrides,
  };
}

describe('resolvePipelineSettings', () => {
  it('defaults to the maximum-fidelity preset limits', () => {
    const settings = resolvePipelineSettings({});
    expect(settings.mode).toBe('editable-vector');
    expect(settings.presetId).toBe('maximum-fidelity');
    expect(settings.maxRects).toBe(PRESET_LIMITS['maximum-fidelity'].maxRects);
    expect(settings.maxSvgBytes).toBe(PRESET_LIMITS['maximum-fidelity'].maxSvgMb * 1024 * 1024);
  });

  it('applies each preset limit and validates known ids', () => {
    for (const preset of PRESETS) {
      const settings = resolvePipelineSettings({ outputMode: 'pixel-perfect', qualityPreset: preset.id });
      expect(settings.presetId).toBe(preset.id);
      expect(settings.maxRects).toBe(PRESET_LIMITS[preset.id].maxRects);
    }
    expect(isPresetId('nonsense')).toBe(false);
    expect(isOutputMode('nonsense')).toBe(false);
    expect(isOutputMode('exact-appearance')).toBe(true);
  });

  it('clamps out-of-range user values', () => {
    const settings = resolvePipelineSettings({
      outputMode: 'pixel-perfect',
      qualityPreset: 'pixel-art',
      maxRects: MAX_RECTS_RANGE.max * 100,
      maxPaths: -5,
      maxSvgMb: 0.5,
      maxAttempts: 99,
      timeBudgetSec: 1,
      pathPrecision: 12,
    });
    expect(settings.maxRects).toBe(MAX_RECTS_RANGE.max);
    expect(settings.maxPaths).toBe(MAX_PATHS_RANGE.min);
    expect(settings.maxSvgBytes).toBe(1024 * 1024);
    expect(settings.maxAttempts).toBe(8);
    expect(settings.timeBudgetMs).toBe(5 * 1000);
    expect(settings.pathPrecision).toBe(5);
  });

  it('enforces global hard limits', () => {
    expect(HARD_LIMITS.maxPixels).toBeGreaterThan(0);
    expect(HARD_LIMITS.maxDimension).toBeLessThanOrEqual(8192);
  });
});

describe('buildCandidatePlan', () => {
  it('never enables destructive quantization (colorPrecision 8, no maxColors)', () => {
    for (const preset of PRESETS) {
      const settings = resolvePipelineSettings({ outputMode: 'editable-vector', qualityPreset: preset.id });
      const plan = buildCandidatePlan(fakeAnalysis(), settings);
      expect(plan.length).toBeGreaterThan(0);
      expect(plan.length).toBeLessThanOrEqual(settings.maxAttempts);
      for (const candidate of plan) {
        expect(candidate.config.colorPrecision).toBe(8);
        expect(candidate.config.maxColors).toBeUndefined();
        expect(candidate.config.filterSpeckle).toBeLessThanOrEqual(2);
      }
    }
  });

  it('uses lossless speckle filtering for detail-preserving presets', () => {
    for (const presetId of ['maximum-fidelity', 'logo-illustration', 'pixel-art', 'line-art'] as const) {
      const settings = resolvePipelineSettings({ outputMode: 'editable-vector', qualityPreset: presetId });
      const plan = buildCandidatePlan(fakeAnalysis(), settings);
      expect(plan[0].config.filterSpeckle).toBe(0);
    }
  });

  it('keeps line-art candidates binary and the color fallbacks lossless', () => {
    const settings = resolvePipelineSettings({ outputMode: 'editable-vector', qualityPreset: 'line-art' });
    const plan = buildCandidatePlan(fakeAnalysis({ suggestedBinaryThreshold: 137 }), settings);
    const lineartCandidates = plan.filter((c) => c.config.mode === 'lineart');
    expect(lineartCandidates.length).toBeGreaterThan(0);
    for (const candidate of lineartCandidates) {
      expect(candidate.config.clustering).toBe('bw');
      expect(candidate.config.binaryThreshold).toBe(137);
    }
    expect(plan.some((c) => c.config.clustering === 'color-cluster')).toBe(true);
  });

  it('offers a pixel-fit candidate for pixel art', () => {
    const settings = resolvePipelineSettings({ outputMode: 'editable-vector', qualityPreset: 'pixel-art' });
    const plan = buildCandidatePlan(fakeAnalysis(), settings);
    expect(plan[0].config.mode).toBe('pixel');
  });

  it('skips watershed on large images', () => {
    const small = resolvePipelineSettings({ outputMode: 'editable-vector', qualityPreset: 'photograph' });
    const smallPlan = buildCandidatePlan(
      fakeAnalysis({ pixelCount: 400_000, gradientDensity: 0.4 }),
      small,
    );
    expect(smallPlan.some((c) => c.config.clustering === 'watershed')).toBe(true);

    const large = resolvePipelineSettings({ outputMode: 'editable-vector', qualityPreset: 'photograph' });
    const largePlan = buildCandidatePlan(
      fakeAnalysis({ pixelCount: 2_000_000, gradientDensity: 0.4 }),
      large,
    );
    expect(largePlan.some((c) => c.config.clustering === 'watershed')).toBe(false);
  });
});

describe('evaluateThresholds', () => {
  const identityMetrics = computeMetrics(
    new Uint8Array(16 * 4).fill(0),
    new Uint8Array(16 * 4).fill(0),
    4,
    4,
  );

  it('passes exact modes on a lossless identity render', () => {
    for (const mode of ['exact-appearance', 'pixel-perfect'] as const) {
      const result = evaluateThresholds(mode, 'maximum-fidelity', identityMetrics, {
        validSvg: true,
        vectorOnly: mode === 'pixel-perfect',
        verificationPerformed: true,
        rectCount: 1,
        maxRects: 10,
      });
      expect(result.passed, mode).toBe(true);
      expect(result.criteria.every((c) => c.passed)).toBe(true);
    }
  });

  it('fails when verification was not performed', () => {
    const result = evaluateThresholds('pixel-perfect', 'pixel-art', identityMetrics, {
      validSvg: true,
      vectorOnly: true,
      verificationPerformed: false,
    });
    expect(result.passed).toBe(false);
    expect(result.summary).toContain('Render verification');
  });

  it('flags pixel-perfect alpha and opaque mismatches', () => {
    const source = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255]);
    const result = evaluateThresholds('pixel-perfect', 'pixel-art', computeMetrics(source, source.slice().fill(0), 2, 2), {
      validSvg: true,
      vectorOnly: true,
      verificationPerformed: true,
    });
    expect(result.passed).toBe(false);
    const labels = result.criteria.filter((c) => !c.passed).map((c) => c.label);
    expect(labels).toContain('Alpha exact');
    expect(labels).toContain('Opaque pixels exact');
  });

  it('evaluates editable thresholds against the preset table', () => {
    const thresholds = EDITABLE_THRESHOLDS['pixel-art'];
    const good = { ...identityMetrics, ssim: thresholds.ssim, ssimAlpha: thresholds.ssimAlpha, oklabDeltaE: 0, mae: 0, edgeSimilarity: thresholds.edgeSimilarity, alphaError: 0, exactAlphaRatio: 1 };
    const passing = evaluateThresholds('editable-vector', 'pixel-art', good as never, {
      validSvg: true,
      vectorOnly: true,
      verificationPerformed: true,
    });
    expect(passing.passed).toBe(true);

    const bad = { ...good, ssim: thresholds.ssim - 0.01 };
    const failing = evaluateThresholds('editable-vector', 'pixel-art', bad as never, {
      validSvg: true,
      vectorOnly: true,
      verificationPerformed: true,
    });
    expect(failing.passed).toBe(false);
    expect(failing.summary).toContain('SSIM');
  });
});
