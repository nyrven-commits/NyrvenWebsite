import type {
  FidelityMetrics,
  ImageAnalysis,
  OutputMode,
  PipelineSettings,
  PresetId,
  ThresholdCriterion,
  ThresholdResult,
  VtracerConfig,
} from './types';

export const ENGINE_NAME = 'VTracer';
export const ENGINE_VERSION = '1.1.0';
export const RENDERER_NAME = 'resvg 2.6.2 (resvg-wasm, tiny-skia)';

export interface OutputModeMeta {
  id: OutputMode;
  label: string;
  shortLabel: string;
  outputKind: string;
  summary: string;
  limitation: string;
  editable: boolean;
  icon: string;
}

export const OUTPUT_MODES: OutputModeMeta[] = [
  {
    id: 'exact-appearance',
    label: 'Embedded Raster / Exact Appearance',
    shortLabel: 'Exact Appearance',
    outputKind: 'Embedded Raster / Exact Appearance (not editable vector)',
    summary: 'Embeds the original image bytes unchanged in a self-contained SVG.',
    limitation: 'Pixel-exact appearance, but not editable vector geometry.',
    editable: false,
    icon: 'image',
  },
  {
    id: 'pixel-perfect',
    label: 'Pixel-Perfect Geometry',
    shortLabel: 'Pixel-Perfect Geometry',
    outputKind: 'SVG Vector Geometry / Pixel-Perfect (exact rectangles)',
    summary: 'Rebuilds every visible pixel run as exact integer SVG rectangles.',
    limitation: 'Real vector geometry, but one rectangle per pixel run: complex images can exceed the rectangle budget.',
    editable: true,
    icon: 'grid_on',
  },
  {
    id: 'editable-vector',
    label: 'Editable Vector',
    shortLabel: 'Editable Vector',
    outputKind: 'Traced Vector Paths / Editable (approximate reconstruction)',
    summary: 'Traces real paths with VTracer 1.1.0 and verifies the rendered result.',
    limitation: 'Editable paths are an approximation. Gradients, fine textures and photographs lose fidelity.',
    editable: true,
    icon: 'polyline',
  },
];

export interface PresetMeta {
  id: PresetId;
  label: string;
  description: string;
  bestFor: string;
  icon: string;
}

export const PRESETS: PresetMeta[] = [
  {
    id: 'maximum-fidelity',
    label: 'Maximum Fidelity',
    description: '8-bit color keys, minimal speckle filtering and no destructive palette limit.',
    bestFor: 'Detailed illustrations, gradients, general use',
    icon: 'tune',
  },
  {
    id: 'logo-illustration',
    label: 'Logo / Illustration',
    description: 'Clean cutout polygons and splines tuned for flat artwork and logos.',
    bestFor: 'Logos, icons, flat illustrations',
    icon: 'category',
  },
  {
    id: 'pixel-art',
    label: 'Pixel Art',
    description: 'Zero speckle filtering and lossless color keys; Pixel-Perfect Geometry is recommended.',
    bestFor: 'Sprites, pixel art, crisp game assets',
    icon: 'grid_view',
  },
  {
    id: 'photograph',
    label: 'Photograph',
    description: 'Bounded, compact trace candidates; Exact Appearance is the honest default for photos.',
    bestFor: 'Photographs and textured artwork',
    icon: 'photo_camera',
  },
  {
    id: 'line-art',
    label: 'Line Art',
    description: 'Binary VTracer line-art strokes using an Otsu-derived threshold, plus color fallback.',
    bestFor: 'Ink drawings, sketches, monochrome line work',
    icon: 'gesture',
  },
  {
    id: 'transparent-artwork',
    label: 'Transparent Artwork',
    description: 'Traces visible geometry and masks it with a separate vector alpha mask.',
    bestFor: 'Transparent PNG illustrations and cutouts',
    icon: 'layers',
  },
];

export interface PresetLimits {
  maxRects: number;
  maxPaths: number;
  maxSvgMb: number;
  maxAttempts: number;
  timeBudgetSec: number;
  pathPrecision: number;
}

/**
 * Budgets calibrated against the 12-fixture Phase 2B benchmark
 * (docs/benchmarks/phase2b): measured Pixel-Perfect requirements are 42k
 * rects (complex logo), 58k (anime), 62k (gradient art), 37k (line art) and
 * 83k (soft transparency). Photographs need ~300k rects and stay an honest
 * complexity-limit failure instead of a silent downgrade.
 */
export const PRESET_LIMITS: Record<PresetId, PresetLimits> = {
  'maximum-fidelity': {
    maxRects: 300_000,
    maxPaths: 100_000,
    maxSvgMb: 40,
    maxAttempts: 5,
    timeBudgetSec: 60,
    pathPrecision: 3,
  },
  'logo-illustration': {
    maxRects: 150_000,
    maxPaths: 50_000,
    maxSvgMb: 20,
    maxAttempts: 4,
    timeBudgetSec: 45,
    pathPrecision: 3,
  },
  'pixel-art': {
    maxRects: 500_000,
    maxPaths: 50_000,
    maxSvgMb: 30,
    maxAttempts: 3,
    timeBudgetSec: 30,
    pathPrecision: 3,
  },
  photograph: {
    maxRects: 120_000,
    maxPaths: 10_000,
    maxSvgMb: 20,
    maxAttempts: 4,
    timeBudgetSec: 60,
    pathPrecision: 2,
  },
  'line-art': {
    maxRects: 150_000,
    maxPaths: 45_000,
    maxSvgMb: 20,
    maxAttempts: 4,
    timeBudgetSec: 45,
    pathPrecision: 3,
  },
  'transparent-artwork': {
    maxRects: 250_000,
    maxPaths: 90_000,
    maxSvgMb: 40,
    maxAttempts: 5,
    timeBudgetSec: 60,
    pathPrecision: 3,
  },
};

export const MAX_RECTS_RANGE = { min: 1_000, max: 4_000_000 };
export const MAX_PATHS_RANGE = { min: 500, max: 200_000 };
export const MAX_SVG_MB_RANGE = { min: 1, max: 200 };
export const MAX_ATTEMPTS_RANGE = { min: 1, max: 8 };
export const TIME_BUDGET_RANGE = { min: 5, max: 180 };
export const PATH_PRECISION_RANGE = { min: 1, max: 5 };

export const HARD_LIMITS = {
  maxPixels: 16_000_000,
  maxDimension: 8192,
  maxFileMb: 50,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(min, Math.min(max, Math.round(numeric)));
}

export function isOutputMode(value: unknown): value is OutputMode {
  return OUTPUT_MODES.some((mode) => mode.id === value);
}

export function isPresetId(value: unknown): value is PresetId {
  return PRESETS.some((preset) => preset.id === value);
}

/** Convert raw workspace settings into validated pipeline settings. */
export function resolvePipelineSettings(values: Record<string, unknown>): PipelineSettings {
  const presetId: PresetId = isPresetId(values.qualityPreset) ? values.qualityPreset : 'maximum-fidelity';
  const mode: OutputMode = isOutputMode(values.outputMode) ? values.outputMode : 'editable-vector';
  const limits = PRESET_LIMITS[presetId];
  const maxSvgMb = clampInt(
    values.maxSvgMb,
    MAX_SVG_MB_RANGE.min,
    MAX_SVG_MB_RANGE.max,
    limits.maxSvgMb,
  );
  return {
    mode,
    presetId,
    maxRects: clampInt(values.maxRects, MAX_RECTS_RANGE.min, MAX_RECTS_RANGE.max, limits.maxRects),
    maxPaths: clampInt(values.maxPaths, MAX_PATHS_RANGE.min, MAX_PATHS_RANGE.max, limits.maxPaths),
    maxSvgBytes: maxSvgMb * 1024 * 1024,
    maxAttempts: clampInt(values.maxAttempts, MAX_ATTEMPTS_RANGE.min, MAX_ATTEMPTS_RANGE.max, limits.maxAttempts),
    timeBudgetMs: clampInt(values.timeBudgetSec, TIME_BUDGET_RANGE.min, TIME_BUDGET_RANGE.max, limits.timeBudgetSec) * 1000,
    pathPrecision: clampInt(values.pathPrecision, PATH_PRECISION_RANGE.min, PATH_PRECISION_RANGE.max, limits.pathPrecision),
  };
}

export interface VectorCandidate {
  label: string;
  config: VtracerConfig;
}

function makeConfig(
  overrides: Partial<VtracerConfig>,
  pathPrecision: number,
): VtracerConfig {
  const config: VtracerConfig = {
    clustering: 'color-cluster',
    hierarchical: 'cutout',
    mode: 'polygon',
    filterSpeckle: 0,
    colorPrecision: 8,
    layerDifference: 0,
    cornerThreshold: 60,
    lengthThreshold: 4,
    maxIterations: 10,
    spliceThreshold: 45,
    pathPrecision,
    optimize: 2,
    ...overrides,
  };
  if (config.simplify === undefined) delete config.simplify;
  if (config.maxColors === undefined) delete config.maxColors;
  if (config.binaryThreshold === undefined) delete config.binaryThreshold;
  if (config.adaptive === undefined) delete config.adaptive;
  if (config.adaptiveWindow === undefined) delete config.adaptiveWindow;
  if (config.adaptiveT === undefined) delete config.adaptiveT;
  if (config.watershedDetail === undefined) delete config.watershedDetail;
  return config;
}

/**
 * Build the bounded, adaptive VTracer candidate plan for Editable Vector.
 * Every candidate keeps colorPrecision at 8 and omits maxColors/palette, so
 * VTracer's AutoQuantize and destructive palette reduction never run.
 */
export function buildCandidatePlan(
  analysis: ImageAnalysis,
  settings: PipelineSettings,
): VectorCandidate[] {
  const precision = settings.pathPrecision;
  const candidates: VectorCandidate[] = [];
  const add = (label: string, overrides: Partial<VtracerConfig>) => {
    candidates.push({ label, config: makeConfig(overrides, precision) });
  };
  const canUseWatershed = analysis.pixelCount <= 1_500_000;
  const highGradient = analysis.gradientDensity >= 0.06;
  const otsu = Math.max(1, Math.min(254, analysis.suggestedBinaryThreshold));

  switch (settings.presetId) {
    case 'logo-illustration': {
      add('Cutout polygon, lossless colors', {
        hierarchical: 'cutout',
        mode: 'polygon',
        optimize: 2,
      });
      add('Cutout spline, lossless colors', {
        hierarchical: 'cutout',
        mode: 'spline',
        optimize: 2,
      });
      add('Stacked polygon, full geometric precision', {
        hierarchical: 'stacked',
        mode: 'polygon',
        optimize: 0,
      });
      add('Cutout spline, layer difference 8', {
        hierarchical: 'cutout',
        mode: 'spline',
        layerDifference: 8,
        filterSpeckle: 1,
        optimize: 2,
      });
      break;
    }
    case 'pixel-art': {
      add('Pixel fit cutout, lossless colors', {
        hierarchical: 'cutout',
        mode: 'pixel',
        optimize: 0,
      });
      add('Cutout polygon, lossless colors', {
        hierarchical: 'cutout',
        mode: 'polygon',
        optimize: 2,
      });
      add('Cutout spline, lossless colors', {
        hierarchical: 'cutout',
        mode: 'spline',
        optimize: 2,
      });
      break;
    }
    case 'photograph': {
      add('Cutout polygon, layer difference 16', {
        hierarchical: 'cutout',
        mode: 'polygon',
        layerDifference: 16,
        filterSpeckle: 2,
        optimize: 2,
      });
      add('Stacked spline, layer difference 12', {
        hierarchical: 'stacked',
        mode: 'spline',
        layerDifference: 12,
        filterSpeckle: 1,
        optimize: 2,
      });
      add('Compact stacked spline, layer difference 24', {
        hierarchical: 'stacked',
        mode: 'spline',
        layerDifference: 24,
        filterSpeckle: 2,
        optimize: 2,
      });
      if (canUseWatershed) {
        add('Watershed spline cutout', {
          clustering: 'watershed',
          hierarchical: 'cutout',
          mode: 'spline',
          layerDifference: 4,
          cornerThreshold: 90,
          watershedDetail: 96,
          optimize: 2,
        });
      }
      break;
    }
    case 'line-art': {
      add('Binary line-art strokes (Otsu threshold)', {
        clustering: 'bw',
        hierarchical: 'cutout',
        mode: 'lineart',
        binaryThreshold: otsu,
        filterSpeckle: 0,
        optimize: 1,
      });
      add('Binary line-art strokes, speckle 1', {
        clustering: 'bw',
        hierarchical: 'cutout',
        mode: 'lineart',
        binaryThreshold: otsu,
        filterSpeckle: 1,
        optimize: 2,
      });
      add('Color cutout polygon, lossless colors', {
        hierarchical: 'cutout',
        mode: 'polygon',
        optimize: 2,
      });
      add('Color cutout spline, lossless colors', {
        hierarchical: 'cutout',
        mode: 'spline',
        layerDifference: 8,
        optimize: 2,
      });
      break;
    }
    case 'transparent-artwork': {
      add('Cutout polygon, layer difference 8', {
        hierarchical: 'cutout',
        mode: 'polygon',
        layerDifference: 8,
        optimize: 2,
      });
      add('Stacked spline, layer difference 8', {
        hierarchical: 'stacked',
        mode: 'spline',
        layerDifference: 8,
        optimize: 2,
      });
      add('Stacked polygon, full geometric precision', {
        hierarchical: 'stacked',
        mode: 'polygon',
        optimize: 0,
      });
      add('Cutout spline, layer difference 16', {
        hierarchical: 'cutout',
        mode: 'spline',
        layerDifference: 16,
        optimize: 2,
      });
      if (canUseWatershed && highGradient) {
        add('Watershed polygon cutout', {
          clustering: 'watershed',
          hierarchical: 'cutout',
          mode: 'polygon',
          layerDifference: 4,
          cornerThreshold: 90,
          watershedDetail: 96,
          optimize: 2,
        });
      }
      break;
    }
    case 'maximum-fidelity':
    default: {
      add('Cutout polygon, lossless colors, full precision', {
        hierarchical: 'cutout',
        mode: 'polygon',
        optimize: 0,
      });
      add('Stacked spline, lossless colors, full precision', {
        hierarchical: 'stacked',
        mode: 'spline',
        optimize: 0,
      });
      add('Cutout polygon, lossless colors, compact writer', {
        hierarchical: 'cutout',
        mode: 'polygon',
        optimize: 2,
      });
      add('Stacked spline, layer difference 8', {
        hierarchical: 'stacked',
        mode: 'spline',
        layerDifference: 8,
        optimize: 2,
      });
      if (canUseWatershed && highGradient) {
        add('Watershed polygon cutout', {
          clustering: 'watershed',
          hierarchical: 'cutout',
          mode: 'polygon',
          layerDifference: 4,
          cornerThreshold: 90,
          watershedDetail: 96,
          optimize: 2,
        });
      }
      break;
    }
  }

  return candidates.slice(0, Math.max(1, settings.maxAttempts));
}

export interface EditableThresholds {
  ssim: number;
  ssimAlpha: number;
  oklabDeltaE: number;
  mae: number;
  edgeSimilarity: number;
  alphaError: number;
  minExactAlphaRatio: number;
}

/**
 * Preset quality targets for Editable Vector, calibrated against the measured
 * Phase 2B benchmark (docs/benchmarks/phase2b). Each bar sits 10-25% below the
 * worst score observed on fixtures that legitimately belong to the preset, so
 * honest traces pass while degraded ones are flagged truthfully.
 *
 * Measured worst cases (selected candidates, run 2):
 * - maximum-fidelity: gradient art SSIM 0.930, Oklab dE 0.052, MAE 9.4, edge 0.65
 * - logo-illustration: SSIM 0.987, Oklab dE 0.003, MAE 0.65, edge 0.99
 * - pixel-art: lossless (SSIM 1.0) on both fixtures
 * - photograph: SSIM 0.827, Oklab dE 0.019, MAE 4.2, edge 0.79
 * - line-art: SSIM 0.998, Oklab dE 0.006, MAE 1.5, edge 0.999
 * - transparent-artwork: SSIM 0.992, Oklab dE 0.003, MAE 4.2, edge 0.87, alpha MAE 0.008
 */
export const EDITABLE_THRESHOLDS: Record<PresetId, EditableThresholds> = {
  'maximum-fidelity': {
    ssim: 0.90,
    ssimAlpha: 0.88,
    oklabDeltaE: 0.06,
    mae: 11,
    edgeSimilarity: 0.60,
    alphaError: 6,
    minExactAlphaRatio: 0.55,
  },
  'logo-illustration': {
    ssim: 0.94,
    ssimAlpha: 0.95,
    oklabDeltaE: 0.015,
    mae: 4,
    edgeSimilarity: 0.88,
    alphaError: 3,
    minExactAlphaRatio: 0.80,
  },
  'pixel-art': {
    ssim: 0.97,
    ssimAlpha: 0.97,
    oklabDeltaE: 0.01,
    mae: 3,
    edgeSimilarity: 0.90,
    alphaError: 2,
    minExactAlphaRatio: 0.90,
  },
  photograph: {
    ssim: 0.78,
    ssimAlpha: 0.92,
    oklabDeltaE: 0.05,
    mae: 12,
    edgeSimilarity: 0.70,
    alphaError: 4,
    minExactAlphaRatio: 0.75,
  },
  'line-art': {
    ssim: 0.93,
    ssimAlpha: 0.88,
    oklabDeltaE: 0.025,
    mae: 8,
    edgeSimilarity: 0.85,
    alphaError: 5,
    minExactAlphaRatio: 0.75,
  },
  'transparent-artwork': {
    ssim: 0.90,
    ssimAlpha: 0.95,
    oklabDeltaE: 0.03,
    mae: 10,
    edgeSimilarity: 0.78,
    alphaError: 5,
    minExactAlphaRatio: 0.80,
  },
};

function fmt(value: number, digits = 4): string {
  return Number.isFinite(value) ? value.toFixed(digits) : 'n/a';
}

export interface ThresholdContext {
  validSvg: boolean;
  vectorOnly: boolean;
  verificationPerformed: boolean;
  rectCount?: number;
  maxRects?: number;
}

/** Evaluate honest, published pass/fail criteria from measured metrics only. */
export function evaluateThresholds(
  mode: OutputMode,
  presetId: PresetId,
  metrics: FidelityMetrics,
  context: ThresholdContext,
): ThresholdResult {
  const criteria: ThresholdCriterion[] = [];
  const push = (label: string, target: string, actual: string, passed: boolean) => {
    criteria.push({ label, target, actual, passed });
  };

  push('Valid SVG document', 'well-formed, safe, exact viewBox', context.validSvg ? 'pass' : 'fail', context.validSvg);
  push(
    'Output type',
    mode === 'exact-appearance' ? 'embedded raster allowed' : 'vector geometry only, no embedded raster',
    context.vectorOnly || mode === 'exact-appearance' ? 'pass' : 'fail',
    mode === 'exact-appearance' ? true : context.vectorOnly,
  );
  push('Render verification', 'rasterized at original dimensions', context.verificationPerformed ? 'performed' : 'missing', context.verificationPerformed);
  if (!context.verificationPerformed) {
    return summarize(criteria);
  }

  if (mode === 'exact-appearance') {
    push('Embedded original raster', 'original encoded bytes embedded unchanged', context.vectorOnly ? 'missing' : 'embedded', !context.vectorOnly);
    push('Alpha channel exact', 'MAE 0', `MAE ${fmt(metrics.alphaError, 4)}`, metrics.alphaError === 0);
    push(
      'Opaque pixels exact',
      '0 mismatching opaque pixels',
      `${metrics.opaqueMismatchPixels} mismatching`,
      metrics.opaqueMismatchPixels === 0,
    );
    push(
      'Semi-transparent RGB within renderer rounding',
      '0 pixels beyond the premultiply double-rounding bound (~255 / (2 x alpha) per channel)',
      `${metrics.pmBoundViolations} beyond bound, max diff ${metrics.maxChannelDiff}`,
      metrics.pmBoundViolations === 0,
    );
    return summarize(criteria);
  }

  if (mode === 'pixel-perfect') {
    push('Vector geometry only', 'no embedded raster', context.vectorOnly ? 'pass' : 'fail', context.vectorOnly);
    push('Alpha exact', 'alpha MAE 0 (all pixels)', `MAE ${fmt(metrics.alphaError, 4)}`, metrics.alphaError === 0);
    push('Opaque pixels exact', '0 mismatching opaque pixels', `${metrics.opaqueMismatchPixels} mismatching`, metrics.opaqueMismatchPixels === 0);
    push(
      'Semi-transparent RGB within renderer rounding',
      '0 pixels beyond the premultiply double-rounding bound (~255 / (2 x alpha) per channel)',
      `${metrics.pmBoundViolations} beyond bound, max diff ${metrics.maxChannelDiff}`,
      metrics.pmBoundViolations === 0,
    );
    if (context.rectCount !== undefined && context.maxRects !== undefined) {
      push('Rectangle budget', `<= ${context.maxRects.toLocaleString('en-US')} rects`, `${context.rectCount.toLocaleString('en-US')} rects`, context.rectCount <= context.maxRects);
    }
    return summarize(criteria);
  }

  const limits = EDITABLE_THRESHOLDS[presetId];
  push('Vector geometry only', 'no embedded raster', context.vectorOnly ? 'pass' : 'fail', context.vectorOnly);
  push('SSIM (composited luma)', `>= ${limits.ssim.toFixed(2)}`, fmt(metrics.ssim), metrics.ssim >= limits.ssim);
  push('Alpha SSIM', `>= ${limits.ssimAlpha.toFixed(2)}`, fmt(metrics.ssimAlpha), metrics.ssimAlpha >= limits.ssimAlpha);
  push('Oklab Delta E (mean)', `<= ${limits.oklabDeltaE.toFixed(3)}`, fmt(metrics.oklabDeltaE), metrics.oklabDeltaE <= limits.oklabDeltaE);
  push('MAE RGBA', `<= ${limits.mae.toFixed(1)}`, fmt(metrics.mae, 3), metrics.mae <= limits.mae);
  push('Edge similarity', `>= ${limits.edgeSimilarity.toFixed(2)}`, fmt(metrics.edgeSimilarity), metrics.edgeSimilarity >= limits.edgeSimilarity);
  push('Alpha error (MAE)', `<= ${limits.alphaError.toFixed(1)}`, fmt(metrics.alphaError, 3), metrics.alphaError <= limits.alphaError);
  push(
    'Exact alpha ratio',
    `>= ${limits.minExactAlphaRatio.toFixed(2)}`,
    `${fmt(metrics.exactAlphaRatio, 4)} (${fmt(metrics.exactAlphaRatio * 100, 1)}%)`,
    metrics.exactAlphaRatio >= limits.minExactAlphaRatio,
  );
  return summarize(criteria);
}

function summarize(criteria: ThresholdCriterion[]): ThresholdResult {
  const passedCount = criteria.filter((c) => c.passed).length;
  const passed = passedCount === criteria.length;
  const failed = criteria.filter((c) => !c.passed).map((c) => c.label);
  const summary = passed
    ? `All ${criteria.length} verification criteria passed.`
    : `${failed.length} of ${criteria.length} criteria below target: ${failed.join(', ')}.`;
  return { passed, criteria, summary };
}
