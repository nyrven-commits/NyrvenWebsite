export type OutputMode = 'exact-appearance' | 'pixel-perfect' | 'editable-vector';

export type PresetId =
  | 'maximum-fidelity'
  | 'logo-illustration'
  | 'pixel-art'
  | 'photograph'
  | 'line-art'
  | 'transparent-artwork';

export type ImageCategory =
  | 'logo-flat'
  | 'pixel-art'
  | 'line-art'
  | 'photograph'
  | 'gradient-illustration'
  | 'transparent-illustration'
  | 'detailed-illustration';

export interface PaletteEntry {
  hex: string;
  rgb: [number, number, number];
  /** Share of visible (alpha-weighted) pixels, 0..1. */
  share: number;
}

export interface ImageAnalysis {
  width: number;
  height: number;
  pixelCount: number;
  uniqueColors: number;
  uniqueColorsExact: boolean;
  dominantPalette: PaletteEntry[];
  hasAlpha: boolean;
  alpha: {
    transparentRatio: number;
    semiTransparentRatio: number;
    opaqueRatio: number;
    uniqueAlphaValues: number;
    meanAlpha: number;
    hasSoftTransparency: boolean;
  };
  edgeDensity: number;
  gradientDensity: number;
  flatPixelRatio: number;
  connectedRegions: number;
  /** Connected regions of at least 16 sampled cells; robust against anti-aliasing fringe fragments. */
  largeRegions: number;
  smallRegionRatio: number;
  isolatedPixelRatio: number;
  colorEntropy: number;
  colorfulness: number;
  monochromeRatio: number;
  noiseLevel: number;
  noiseMean: number;
  suggestedBinaryThreshold: number;
  estimatedMemoryMb: number;
  category: ImageCategory;
  categoryLabel: string;
  categoryReason: string;
  recommendedMode: OutputMode;
  recommendedPreset: PresetId;
  recommendations: string[];
  warnings: string[];
}

export interface VtracerConfig {
  clustering: 'color-cluster' | 'bw' | 'watershed';
  hierarchical: 'stacked' | 'cutout';
  mode: 'pixel' | 'polygon' | 'spline' | 'lineart';
  filterSpeckle: number;
  colorPrecision: number;
  layerDifference: number;
  cornerThreshold: number;
  lengthThreshold: number;
  maxIterations: number;
  spliceThreshold: number;
  simplify?: number;
  pathPrecision: number;
  maxColors?: number;
  optimize: number;
  binaryThreshold?: number;
  adaptive?: boolean;
  adaptiveWindow?: number;
  adaptiveT?: number;
  watershedDetail?: number;
}

export interface FidelityMetrics {
  /** Mean absolute error across R, G, B and A channels, 0..255. */
  mae: number;
  maeRgb: number;
  /** Alpha-channel mean absolute error, 0..255. */
  alphaError: number;
  /** RGBA PSNR in dB. null means the difference is exactly zero (infinite PSNR). */
  psnr: number | null;
  /** SSIM on luminance composited over neutral gray, 8x8 uniform windows. */
  ssim: number;
  /** SSIM on the alpha channel, 8x8 uniform windows. */
  ssimAlpha: number;
  /** Mean Euclidean Oklab distance on colors composited over neutral gray. */
  oklabDeltaE: number;
  /** Cosine similarity of Sobel gradient magnitudes on composited luminance, 0..1. */
  edgeSimilarity: number;
  /** Share of pixels whose alpha matches exactly, 0..1. */
  exactAlphaRatio: number;
  mismatchPixels: number;
  exactPixelMatchRatio: number;
  exactPixelMatch: boolean;
  /** Mismatching pixels whose source alpha is fully opaque (255). */
  opaqueMismatchPixels: number;
  maxChannelDiff: number;
  /**
   * Pixels where the RGB difference exceeds the theoretical double-rounding
   * bound of premultiplied compositing (error grows as ~255 / (2 * alpha) for
   * semi-transparent pixels). Zero means every observed difference is fully
   * explained by the renderer's premultiply/unpremultiply rounding.
   */
  pmBoundViolations: number;
  /** Weighted score used only for NYRVEN candidate ranking, 0..1. */
  selectionScore: number;
}

export interface ThresholdCriterion {
  label: string;
  target: string;
  actual: string;
  passed: boolean;
}

export interface ThresholdResult {
  passed: boolean;
  criteria: ThresholdCriterion[];
  summary: string;
}

export interface AttemptReport {
  index: number;
  label: string;
  config: VtracerConfig;
  status: 'valid' | 'budget-exceeded' | 'invalid-svg' | 'render-failed' | 'vectorize-failed';
  reason?: string;
  svgBytes?: number;
  paths?: number;
  shapes?: number;
  colors?: number;
  tracingMs: number;
  renderMs?: number;
  metrics?: FidelityMetrics;
  selectionScore?: number;
  selected?: boolean;
}

export interface QualityReport {
  mode: OutputMode;
  modeLabel: string;
  outputKind: string;
  engine: string;
  engineVersion: string;
  renderer: string;
  original: { width: number; height: number; pixelCount: number };
  svg: { width: number; height: number; viewBox: string; bytes: number };
  paths: number;
  shapes: number;
  maskRects: number;
  totalPrimitives: number;
  colors: number;
  embeddedRaster: boolean;
  hasAlphaMask: boolean;
  processingMs: number;
  tracingMs: number;
  verificationMs: number;
  metrics: FidelityMetrics | null;
  verification: { renderer: string; performed: boolean; error?: string };
  threshold: ThresholdResult;
  thresholdPassed: boolean;
  warnings: string[];
  notes: string[];
  analysis: ImageAnalysis;
  presetId: PresetId;
  presetLabel: string;
  attempts: AttemptReport[];
  selectedAttempt?: number;
  settings: {
    maxRects: number;
    maxPaths: number;
    maxSvgBytes: number;
    maxAttempts: number;
    timeBudgetMs: number;
    pathPrecision: number;
  };
}

export interface PipelineSettings {
  mode: OutputMode;
  presetId: PresetId;
  maxRects: number;
  maxPaths: number;
  maxSvgBytes: number;
  maxAttempts: number;
  timeBudgetMs: number;
  pathPrecision: number;
}

export interface PipelineAdapters {
  /** VTracer-compatible RGBA vectorization returning SVG text. */
  vectorize(rgba: Uint8Array, width: number, height: number, config: VtracerConfig): string;
  /** Rasterize SVG at original dimensions and return straight (unpremultiplied) RGBA. */
  rasterize(svg: string, width: number, height: number): Uint8Array;
  onProgress?(stage: string, message: string, progress: number): void;
  checkAborted?(): void;
}

export interface PipelineInput {
  /** Original encoded image bytes (embedded unchanged in Exact Appearance mode). */
  bytes: Uint8Array;
  mime: string;
  rgba: Uint8Array;
  width: number;
  height: number;
  settings: PipelineSettings;
  fileName?: string;
}

export interface PipelineResult {
  svg: string;
  report: QualityReport;
}
