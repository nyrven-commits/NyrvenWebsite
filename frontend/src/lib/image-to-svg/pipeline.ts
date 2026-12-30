import { analyzeImage } from './analysis';
import { PipelineError } from './errors';
import { buildExactAppearanceSvg } from './exactAppearance';
import { computeMetrics } from './metrics';
import {
  buildAlphaMaskMarkup,
  buildAlphaMaskRects,
  buildPixelPerfectSvg,
} from './pixelGeometry';
import {
  ENGINE_NAME,
  ENGINE_VERSION,
  HARD_LIMITS,
  OUTPUT_MODES,
  PRESETS,
  RENDERER_NAME,
  buildCandidatePlan,
  evaluateThresholds,
} from './presets';
import { validateSvg, type SvgValidationStats } from './svgValidation';
import type {
  AttemptReport,
  FidelityMetrics,
  ImageAnalysis,
  OutputMode,
  PipelineAdapters,
  PipelineInput,
  PipelineResult,
  PipelineSettings,
  PresetId,
  QualityReport,
  ThresholdResult,
} from './types';
import { composeVtracerSvg, utf8ByteLength } from './vtracerSvg';

const MB = 1024 * 1024;

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function roundMs(value: number): number {
  return Math.round(value * 10) / 10;
}

function modeMeta(mode: OutputMode) {
  const meta = OUTPUT_MODES.find((entry) => entry.id === mode);
  if (!meta) throw new PipelineError('invalid-request', `Unknown output mode: ${mode}`);
  return meta;
}

function presetLabel(presetId: PresetId): string {
  return PRESETS.find((preset) => preset.id === presetId)?.label ?? presetId;
}

function formatMb(bytes: number): string {
  return `${(bytes / MB).toFixed(2)} MB`;
}

function checkAbort(adapters: PipelineAdapters) {
  adapters.checkAborted?.();
}

function reportProgress(adapters: PipelineAdapters, stage: string, message: string, progress: number) {
  adapters.onProgress?.(stage, message, Math.max(0, Math.min(1, progress)));
}

function validateInput(input: PipelineInput) {
  const { width, height, rgba, bytes } = input;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new PipelineError('invalid-request', 'Image dimensions are invalid.');
  }
  if (width > HARD_LIMITS.maxDimension || height > HARD_LIMITS.maxDimension) {
    throw new PipelineError(
      'limit-dimensions',
      `Image dimensions ${width} x ${height} exceed the ${HARD_LIMITS.maxDimension} px per-side limit.`,
      { hint: 'Resize the source image before tracing. NYRVEN never downsizes images silently.' },
    );
  }
  if (width * height > HARD_LIMITS.maxPixels) {
    throw new PipelineError(
      'limit-pixels',
      `Image has ${(width * height).toLocaleString('en-US')} pixels, above the ${HARD_LIMITS.maxPixels.toLocaleString('en-US')} pixel limit.`,
      { hint: 'Resize the source image before tracing. NYRVEN never downsizes images silently.' },
    );
  }
  if (rgba.length !== width * height * 4) {
    throw new PipelineError('invalid-request', 'Decoded pixel buffer does not match image dimensions.');
  }
  if (bytes.length === 0) {
    throw new PipelineError('invalid-request', 'Source file is empty.');
  }
}

function verifyRenderedSvg(
  svg: string,
  width: number,
  height: number,
  sourceRgba: Uint8Array,
  adapters: PipelineAdapters,
): { metrics: FidelityMetrics; verificationMs: number } {
  const t0 = now();
  let rendered: Uint8Array;
  try {
    rendered = adapters.rasterize(svg, width, height);
  } catch (error) {
    throw new PipelineError(
      'svg-invalid',
      `SVG verification render failed: ${error instanceof Error ? error.message : String(error)}`,
      { hint: 'The renderer could not rasterize this SVG at the original dimensions.' },
    );
  }
  if (rendered.length !== width * height * 4) {
    throw new PipelineError('svg-invalid', 'Renderer returned a pixel buffer with unexpected dimensions.');
  }
  const metrics = computeMetrics(sourceRgba, rendered, width, height);
  return { metrics, verificationMs: now() - t0 };
}

interface ReportExtras {
  analysis: ImageAnalysis;
  stats: SvgValidationStats;
  svgBytes: number;
  metrics: FidelityMetrics;
  threshold: ThresholdResult;
  processingMs: number;
  tracingMs: number;
  verificationMs: number;
  warnings: string[];
  notes: string[];
  attempts: AttemptReport[];
  selectedAttempt?: number;
  hasAlphaMask: boolean;
}

function buildReport(
  settings: PipelineSettings,
  width: number,
  height: number,
  extras: ReportExtras,
): QualityReport {
  const meta = modeMeta(settings.mode);
  const engine =
    settings.mode === 'editable-vector'
      ? ENGINE_NAME
      : settings.mode === 'pixel-perfect'
        ? 'NYRVEN Pixel-Perfect Geometry builder'
        : 'Embedded Raster (byte-exact SVG image)';
  const engineVersion =
    settings.mode === 'editable-vector' ? ENGINE_VERSION : settings.mode === 'pixel-perfect' ? '2B' : 'n/a';
  return {
    mode: settings.mode,
    modeLabel: meta.label,
    outputKind: meta.outputKind,
    engine,
    engineVersion,
    renderer: RENDERER_NAME,
    original: { width, height, pixelCount: width * height },
    svg: {
      width: extras.stats.width ?? width,
      height: extras.stats.height ?? height,
      viewBox: extras.stats.viewBox ?? `0 0 ${width} ${height}`,
      bytes: extras.svgBytes,
    },
    paths: extras.stats.paths,
    shapes: extras.stats.shapes,
    maskRects: extras.stats.maskRects,
    totalPrimitives: extras.stats.shapes + extras.stats.maskRects,
    colors: extras.stats.colors.length,
    embeddedRaster: extras.stats.embeddedRaster,
    hasAlphaMask: extras.hasAlphaMask,
    processingMs: roundMs(extras.processingMs),
    tracingMs: roundMs(extras.tracingMs),
    verificationMs: roundMs(extras.verificationMs),
    metrics: extras.metrics,
    verification: { renderer: RENDERER_NAME, performed: true },
    threshold: extras.threshold,
    thresholdPassed: extras.threshold.passed,
    warnings: extras.warnings,
    notes: extras.notes,
    analysis: extras.analysis,
    presetId: settings.presetId,
    presetLabel: presetLabel(settings.presetId),
    attempts: extras.attempts,
    selectedAttempt: extras.selectedAttempt,
    settings: {
      maxRects: settings.maxRects,
      maxPaths: settings.maxPaths,
      maxSvgBytes: settings.maxSvgBytes,
      maxAttempts: settings.maxAttempts,
      timeBudgetMs: settings.timeBudgetMs,
      pathPrecision: settings.pathPrecision,
    },
  };
}

async function runExactAppearance(
  input: PipelineInput,
  analysis: ImageAnalysis,
  adapters: PipelineAdapters,
  startedAt: number,
): Promise<PipelineResult> {
  const { bytes, mime, width, height, settings } = input;
  reportProgress(adapters, 'exact', 'Embedding the original raster bytes in an SVG container', 0.35);
  checkAbort(adapters);

  let svg: string;
  try {
    svg = buildExactAppearanceSvg({ bytes, mime, width, height });
  } catch (error) {
    throw new PipelineError(
      'unsupported-input',
      error instanceof Error ? error.message : String(error),
      { hint: 'Exact Appearance supports PNG, JPEG, WebP, GIF, BMP and AVIF input bytes.' },
    );
  }
  const svgBytes = utf8ByteLength(svg);
  const validation = validateSvg(svg, { mode: 'exact-appearance', width, height });
  if (!validation.valid) {
    throw new PipelineError('svg-invalid', `Generated SVG failed validation: ${validation.errors.join(' ')}`);
  }

  reportProgress(adapters, 'verify', 'Rasterizing the exact-appearance SVG at original dimensions', 0.7);
  checkAbort(adapters);
  const { metrics, verificationMs } = verifyRenderedSvg(svg, width, height, input.rgba, adapters);
  const threshold = evaluateThresholds('exact-appearance', settings.presetId, metrics, {
    validSvg: true,
    vectorOnly: false,
    verificationPerformed: true,
  });

  const warnings = [...analysis.warnings];
  if (!threshold.passed) warnings.push(`Verification below target: ${threshold.summary}`);
  const notes = [
    'Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.',
    'The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.',
    'resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.',
  ];

  const processingMs = now() - startedAt;
  return {
    svg,
    report: buildReport(settings, width, height, {
      analysis,
      stats: validation.stats,
      svgBytes,
      metrics,
      threshold,
      processingMs,
      tracingMs: 0,
      verificationMs,
      warnings,
      notes,
      attempts: [],
      hasAlphaMask: false,
    }),
  };
}

async function runPixelPerfect(
  input: PipelineInput,
  analysis: ImageAnalysis,
  adapters: PipelineAdapters,
  startedAt: number,
): Promise<PipelineResult> {
  const { rgba, width, height, settings } = input;
  reportProgress(adapters, 'geometry', 'Building exact pixel-run rectangles (RLE + vertical merge)', 0.35);
  checkAbort(adapters);

  const effectiveRectLimit = Math.min(settings.maxRects, settings.maxPaths);
  const result = buildPixelPerfectSvg(rgba, width, height, effectiveRectLimit);
  if (result.status === 'limit-exceeded') {
    const required =
      result.requiredRects !== null
        ? `at least ${result.requiredRects.toLocaleString('en-US')} rectangles`
        : `more than ${result.atLeast.toLocaleString('en-US')} rectangles`;
    throw new PipelineError(
      'complexity-limit',
      `Pixel-Perfect Geometry needs ${required}, above the ${effectiveRectLimit.toLocaleString('en-US')} rectangle/path budget.`,
      {
        hint: 'Use Exact Appearance for a pixel-identical SVG, raise the rectangle and path limits, or choose Editable Vector for traced paths.',
        details: {
          requiredRects: result.requiredRects,
          atLeast: result.atLeast,
          maxRects: settings.maxRects,
          maxPaths: settings.maxPaths,
          recommendedMode: 'exact-appearance',
        },
      },
    );
  }

  const svg = result.svg;
  const svgBytes = utf8ByteLength(svg);
  if (svgBytes > settings.maxSvgBytes) {
    throw new PipelineError(
      'size-limit',
      `Pixel-Perfect SVG is ${formatMb(svgBytes)}, above the ${formatMb(settings.maxSvgBytes)} SVG size budget.`,
      {
        hint: 'Raise the SVG size budget or switch to Exact Appearance.',
        details: { svgBytes, maxSvgBytes: settings.maxSvgBytes, recommendedMode: 'exact-appearance' },
      },
    );
  }

  const validation = validateSvg(svg, { mode: 'pixel-perfect', width, height });
  if (!validation.valid) {
    throw new PipelineError('svg-invalid', `Pixel-Perfect SVG failed validation: ${validation.errors.join(' ')}`);
  }
  if (validation.stats.shapes > settings.maxPaths) {
    throw new PipelineError(
      'complexity-limit',
      `Pixel-Perfect SVG uses ${validation.stats.shapes.toLocaleString('en-US')} rectangles, above the path budget of ${settings.maxPaths.toLocaleString('en-US')}.`,
      {
        hint: 'Raise the path limit or use Exact Appearance for pixel identity.',
        details: { shapes: validation.stats.shapes, maxPaths: settings.maxPaths, recommendedMode: 'exact-appearance' },
      },
    );
  }

  reportProgress(adapters, 'verify', 'Rasterizing Pixel-Perfect Geometry at original dimensions', 0.7);
  checkAbort(adapters);
  const { metrics, verificationMs } = verifyRenderedSvg(svg, width, height, rgba, adapters);
  const threshold = evaluateThresholds('pixel-perfect', settings.presetId, metrics, {
    validSvg: true,
    vectorOnly: !validation.stats.embeddedRaster,
    verificationPerformed: true,
    rectCount: result.rectCount,
    maxRects: settings.maxRects,
  });

  const warnings = [...analysis.warnings];
  if (!threshold.passed) warnings.push(`Verification below target: ${threshold.summary}`);
  const notes = [
    'Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.',
    `Rectangles: ${result.rectCount.toLocaleString('en-US')} in ${result.colorCount.toLocaleString('en-US')} RGBA color groups. Fully transparent pixels are omitted.`,
    'shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.',
  ];

  const processingMs = now() - startedAt;
  return {
    svg,
    report: buildReport(settings, width, height, {
      analysis,
      stats: validation.stats,
      svgBytes,
      metrics,
      threshold,
      processingMs,
      tracingMs: 0,
      verificationMs,
      warnings,
      notes,
      attempts: [],
      hasAlphaMask: false,
    }),
  };
}

async function runEditableVector(
  input: PipelineInput,
  analysis: ImageAnalysis,
  adapters: PipelineAdapters,
  startedAt: number,
): Promise<PipelineResult> {
  const { rgba, width, height, settings } = input;
  const deadline = startedAt + settings.timeBudgetMs;
  const warnings = [...analysis.warnings];
  const notes: string[] = [];
  const attempts: AttemptReport[] = [];

  let alphaMaskMarkup: string | undefined;
  let hasAlphaMask = false;
  if (analysis.hasAlpha) {
    reportProgress(adapters, 'mask', 'Building the vector alpha mask', 0.12);
    checkAbort(adapters);
    const maskResult = buildAlphaMaskRects(rgba, width, height, settings.maxRects);
    if (maskResult.status === 'limit-exceeded') {
      const required =
        maskResult.requiredRects !== null
          ? `at least ${maskResult.requiredRects.toLocaleString('en-US')} mask rectangles`
          : `more than ${maskResult.atLeast.toLocaleString('en-US')} mask rectangles`;
      throw new PipelineError(
        'complexity-limit',
        `Transparency needs ${required}, above the ${settings.maxRects.toLocaleString('en-US')} rectangle budget for the vector alpha mask.`,
        {
          hint: 'Use Exact Appearance for exact transparency, raise the rectangle limit, or use Pixel-Perfect Geometry if its budget also fits.',
          details: { maxRects: settings.maxRects, recommendedMode: 'exact-appearance' },
        },
      );
    }
    alphaMaskMarkup = buildAlphaMaskMarkup(maskResult.rects, width, height);
    hasAlphaMask = true;
    if (maskResult.quantized) {
      warnings.push(
        `Alpha mask exceeded the exact rectangle budget and was quantized to ${maskResult.levels} alpha bands (max alpha error ${maskResult.maxAlphaError}/255).`,
      );
      notes.push(`Vector alpha mask: quantized to ${maskResult.levels} bands, ${maskResult.rectCount.toLocaleString('en-US')} rectangles.`);
    } else {
      notes.push(
        `Vector alpha mask: exact ${maskResult.distinctAlphas} alpha level(s), ${maskResult.rectCount.toLocaleString('en-US')} rectangles. VTracer itself ignores alpha except alpha=0, so this mask preserves transparency.`,
      );
    }
  } else {
    notes.push('Source is fully opaque; no alpha mask is needed.');
  }

  const candidates = buildCandidatePlan(analysis, settings);
  let tracingMsTotal = 0;
  let verificationMsTotal = 0;
  let best: AttemptReport | null = null;
  let bestStats: SvgValidationStats | null = null;
  let bestSvg = '';
  let bestSvgBytes = 0;
  let bestMetrics: FidelityMetrics | null = null;
  let sawSizeLimit = false;
  let sawPathLimit = false;
  let sawTimeLimit = false;
  let stoppedEarlyByTime = false;

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const attemptIndex = i + 1;
    checkAbort(adapters);
    if (now() >= deadline) {
      sawTimeLimit = true;
      stoppedEarlyByTime = true;
      break;
    }
    reportProgress(
      adapters,
      'trace',
      `Tracing candidate ${attemptIndex}/${candidates.length}: ${candidate.label}`,
      0.2 + 0.6 * (i / candidates.length),
    );

    let tracedSvg = '';
    const traceStart = now();
    try {
      tracedSvg = adapters.vectorize(rgba, width, height, candidate.config);
    } catch (error) {
      const elapsed = now() - traceStart;
      tracingMsTotal += elapsed;
      attempts.push({
        index: attemptIndex,
        label: candidate.label,
        config: candidate.config,
        status: 'vectorize-failed',
        reason: error instanceof Error ? error.message : String(error),
        tracingMs: roundMs(elapsed),
      });
      checkAbort(adapters);
      continue;
    }
    const traceElapsed = now() - traceStart;
    tracingMsTotal += traceElapsed;
    checkAbort(adapters);

    let composed: string;
    try {
      // VTracer omits the background layer in cutout output and never draws
      // paper in line-art mode. For fully opaque sources, add a dominant-color
      // backdrop so the traced SVG stays opaque like the source.
      const backgroundFill = analysis.hasAlpha ? undefined : analysis.dominantPalette[0]?.hex;
      composed = composeVtracerSvg(tracedSvg, {
        width,
        height,
        alphaMaskMarkup,
        backgroundFill,
        comments: [
          `Generator: ${ENGINE_NAME} ${ENGINE_VERSION}`,
          'Output type: Editable Vector / Traced paths (approximate reconstruction, not embedded raster).',
        ],
      });
    } catch (error) {
      attempts.push({
        index: attemptIndex,
        label: candidate.label,
        config: candidate.config,
        status: 'invalid-svg',
        reason: error instanceof Error ? error.message : String(error),
        tracingMs: roundMs(traceElapsed),
      });
      continue;
    }
    const svgBytes = utf8ByteLength(composed);
    if (svgBytes > settings.maxSvgBytes) {
      sawSizeLimit = true;
      attempts.push({
        index: attemptIndex,
        label: candidate.label,
        config: candidate.config,
        status: 'budget-exceeded',
        reason: `SVG is ${formatMb(svgBytes)}, above the ${formatMb(settings.maxSvgBytes)} budget`,
        svgBytes,
        tracingMs: roundMs(traceElapsed),
      });
      if (now() >= deadline) {
        sawTimeLimit = true;
        stoppedEarlyByTime = true;
        break;
      }
      continue;
    }

    const validation = validateSvg(composed, { mode: 'editable-vector', width, height });
    if (!validation.valid) {
      attempts.push({
        index: attemptIndex,
        label: candidate.label,
        config: candidate.config,
        status: 'invalid-svg',
        reason: validation.errors.slice(0, 4).join(' '),
        svgBytes,
        tracingMs: roundMs(traceElapsed),
      });
      continue;
    }
    const stats = validation.stats;
    if (stats.paths > settings.maxPaths) {
      sawPathLimit = true;
      attempts.push({
        index: attemptIndex,
        label: candidate.label,
        config: candidate.config,
        status: 'budget-exceeded',
        reason: `Path count ${stats.paths.toLocaleString('en-US')} exceeds ${settings.maxPaths.toLocaleString('en-US')}`,
        svgBytes,
        paths: stats.paths,
        shapes: stats.shapes,
        colors: stats.colors.length,
        tracingMs: roundMs(traceElapsed),
      });
      if (now() >= deadline) {
        sawTimeLimit = true;
        stoppedEarlyByTime = true;
        break;
      }
      continue;
    }
    if (now() >= deadline) {
      sawTimeLimit = true;
      stoppedEarlyByTime = true;
      attempts.push({
        index: attemptIndex,
        label: candidate.label,
        config: candidate.config,
        status: 'budget-exceeded',
        reason: 'Time budget reached before render verification',
        svgBytes,
        paths: stats.paths,
        shapes: stats.shapes,
        colors: stats.colors.length,
        tracingMs: roundMs(traceElapsed),
      });
      break;
    }

    reportProgress(
      adapters,
      'verify',
      `Rasterizing and measuring candidate ${attemptIndex}/${candidates.length}`,
      0.8 + 0.15 * (i / candidates.length),
    );
    const verifyStart = now();
    let metrics: FidelityMetrics;
    let verificationMs: number;
    try {
      const verified = verifyRenderedSvg(composed, width, height, rgba, adapters);
      metrics = verified.metrics;
      verificationMs = verified.verificationMs;
    } catch (error) {
      verificationMs = now() - verifyStart;
      attempts.push({
        index: attemptIndex,
        label: candidate.label,
        config: candidate.config,
        status: 'render-failed',
        reason: error instanceof Error ? error.message : String(error),
        svgBytes,
        paths: stats.paths,
        shapes: stats.shapes,
        colors: stats.colors.length,
        tracingMs: roundMs(traceElapsed),
        renderMs: roundMs(verificationMs),
      });
      continue;
    }
    verificationMsTotal += verificationMs;
    const attempt: AttemptReport = {
      index: attemptIndex,
      label: candidate.label,
      config: candidate.config,
      status: 'valid',
      svgBytes,
      paths: stats.paths,
      shapes: stats.shapes,
      colors: stats.colors.length,
      tracingMs: roundMs(traceElapsed),
      renderMs: roundMs(verificationMs),
      metrics,
      selectionScore: metrics.selectionScore,
    };
    attempts.push(attempt);
    if (
      !best ||
      !best.metrics ||
      metrics.selectionScore > (best.selectionScore ?? -1) ||
      (metrics.selectionScore === best.selectionScore && svgBytes < (best.svgBytes ?? Infinity))
    ) {
      best = attempt;
      bestStats = stats;
      bestSvg = composed;
      bestSvgBytes = svgBytes;
      bestMetrics = metrics;
    }
  }

  if (!best || !bestStats || !bestMetrics) {
    const reasons = attempts
      .filter((attempt) => attempt.status !== 'valid')
      .slice(0, 5)
      .map((attempt) => `${attempt.label}: ${attempt.reason ?? attempt.status}`)
      .join(' | ');
    if (sawTimeLimit && !sawSizeLimit && !sawPathLimit) {
      throw new PipelineError(
        'time-limit',
        `The ${settings.timeBudgetMs / 1000} s time budget ended before any candidate verified.`,
        {
          hint: 'Raise the time budget, pick a lighter preset, or use Exact Appearance for pixel-exact output.',
          details: { timeBudgetMs: settings.timeBudgetMs, attempts, recommendedMode: 'exact-appearance' },
        },
      );
    }
    const budgetParts: string[] = [];
    if (sawSizeLimit) budgetParts.push(`SVG size limit ${formatMb(settings.maxSvgBytes)}`);
    if (sawPathLimit) budgetParts.push(`path limit ${settings.maxPaths.toLocaleString('en-US')}`);
    throw new PipelineError(
      sawSizeLimit || sawPathLimit ? 'complexity-limit' : 'no-valid-candidate',
      `No Editable Vector candidate fit the ${budgetParts.length > 0 ? budgetParts.join(' and ') : 'configured limits'} with valid verification.${reasons ? ` ${reasons}` : ''}`,
      {
        hint: 'Use Exact Appearance for a faithful output, raise the SVG size/path/time limits, or try a lower-complexity preset.',
        details: {
          maxSvgBytes: settings.maxSvgBytes,
          maxPaths: settings.maxPaths,
          timeBudgetMs: settings.timeBudgetMs,
          attempts,
          recommendedMode: 'exact-appearance',
        },
      },
    );
  }

  best.selected = true;
  if (stoppedEarlyByTime || attempts.length < candidates.length) {
    sawTimeLimit = true;
  }
  if (sawTimeLimit) {
    warnings.push('The time budget was reached before every planned candidate could be tried. The best verified candidate so far was used.');
  }
  const skipped = attempts.filter((attempt) => attempt.status === 'budget-exceeded');
  if (skipped.length > 0) {
    notes.push(`${skipped.length} candidate(s) exceeded the size or path budget and were excluded.`);
  }
  const threshold = evaluateThresholds('editable-vector', settings.presetId, bestMetrics, {
    validSvg: true,
    vectorOnly: !bestStats.embeddedRaster,
    verificationPerformed: true,
  });
  if (!threshold.passed) {
    warnings.push(`Verification below target: ${threshold.summary} Editable Vector is an approximation; switch to Exact Appearance if pixel identity is required.`);
  }
  notes.unshift(
    `Output kind: Editable Vector. Traced with ${ENGINE_NAME} ${ENGINE_VERSION}; selected candidate "${best.label}" (attempt ${best.index}) by measured fidelity score.`,
  );
  if (!analysis.hasAlpha && analysis.dominantPalette[0]) {
    notes.push(
      `Solid background layer ${analysis.dominantPalette[0].hex} added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.`,
    );
  }
  notes.push(
    'VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.',
  );
  if (best.svgBytes !== undefined) {
    notes.push(`Selected candidate SVG size: ${formatMb(best.svgBytes)}; ${bestStats.paths.toLocaleString('en-US')} paths / ${bestStats.shapes.toLocaleString('en-US')} drawable shapes.`);
  }

  const processingMs = now() - startedAt;
  return {
    svg: bestSvg,
    report: buildReport(settings, width, height, {
      analysis,
      stats: bestStats,
      svgBytes: bestSvgBytes,
      metrics: bestMetrics,
      threshold,
      processingMs,
      tracingMs: tracingMsTotal,
      verificationMs: verificationMsTotal,
      warnings,
      notes,
      attempts,
      selectedAttempt: best.index,
      hasAlphaMask,
    }),
  };
}

/**
 * Run one of the three NYRVEN image-to-SVG pipelines. The result always
 * includes the real verification metrics from rasterizing the produced SVG.
 */
export async function runPipeline(input: PipelineInput, adapters: PipelineAdapters): Promise<PipelineResult> {
  const startedAt = now();
  validateInput(input);
  checkAbort(adapters);
  const { width, height, settings } = input;

  reportProgress(adapters, 'analyze', 'Analyzing pixels, colors, transparency, edges and structure', 0.04);
  const analysis = analyzeImage(input.rgba, width, height);
  checkAbort(adapters);

  if (settings.mode === 'exact-appearance') {
    return runExactAppearance(input, analysis, adapters, startedAt);
  }
  if (settings.mode === 'pixel-perfect') {
    return runPixelPerfect(input, analysis, adapters, startedAt);
  }
  return runEditableVector(input, analysis, adapters, startedAt);
}

export function recommendedPresetForMode(settings: PipelineSettings, analysis?: ImageAnalysis): PresetId {
  if (settings.mode === 'exact-appearance') return settings.presetId;
  return analysis?.recommendedPreset ?? settings.presetId;
}
