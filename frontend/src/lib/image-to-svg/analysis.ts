import { compositeOverBackdropByte, luma709, toHex } from './color';
import type { ImageAnalysis, ImageCategory, OutputMode, PaletteEntry, PresetId } from './types';

const UNIQUE_COLOR_CAP = 65536;
const PALETTE_BINS = 32768;
const PALETTE_SIZE = 8;
const ANALYSIS_SAMPLE_BUDGET = 600_000;
const CONNECTED_SAMPLE_BUDGET = 1_500_000;

const CATEGORY_LABELS: Record<ImageCategory, string> = {
  'logo-flat': 'Logo / flat graphic',
  'pixel-art': 'Pixel art',
  'line-art': 'Line art / monochrome',
  photograph: 'Photograph',
  'gradient-illustration': 'Gradient illustration',
  'transparent-illustration': 'Transparent illustration',
  'detailed-illustration': 'Detailed illustration',
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function round(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Otsu threshold over an 8-bit luma histogram. */
export function otsuThreshold(histogram: Uint32Array): number {
  let total = 0;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) {
    total += histogram[i];
    sumAll += i * histogram[i];
  }
  if (total === 0) return 128;
  let weightBackground = 0;
  let sumBackground = 0;
  let bestVariance = -1;
  let bestThreshold = 128;
  for (let t = 0; t < 256; t++) {
    weightBackground += histogram[t];
    if (weightBackground === 0) continue;
    const weightForeground = total - weightBackground;
    if (weightForeground === 0) break;
    sumBackground += t * histogram[t];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sumAll - sumBackground) / weightForeground;
    const diff = meanBackground - meanForeground;
    const variance = weightBackground * weightForeground * diff * diff;
    if (variance > bestVariance) {
      bestVariance = variance;
      bestThreshold = t;
    }
  }
  return bestThreshold;
}

const LARGE_REGION_MIN_SIZE = 16;

function analyzeConnectedRegions(
  rgba: Uint8Array,
  width: number,
  height: number,
  step: number,
): { regions: number; largeRegions: number; smallRegionRatio: number; isolatedPixelRatio: number } {
  const gw = Math.ceil(width / step);
  const gh = Math.ceil(height / step);
  const total = gw * gh;
  if (total === 0) return { regions: 0, largeRegions: 0, smallRegionRatio: 0, isolatedPixelRatio: 0 };

  const parent = new Int32Array(total);
  const size = new Uint32Array(total);
  for (let i = 0; i < total; i++) {
    parent[i] = i;
    size[i] = 1;
  }
  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    let cur = x;
    while (parent[cur] !== root) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    if (size[ra] < size[rb]) {
      parent[ra] = rb;
      size[rb] += size[ra];
    } else {
      parent[rb] = ra;
      size[ra] += size[rb];
    }
  };

  const keys = new Uint16Array(total);
  const transparent = new Uint8Array(total);
  for (let gy = 0; gy < gh; gy++) {
    const sy = Math.min(height - 1, gy * step);
    const row = gy * gw;
    for (let gx = 0; gx < gw; gx++) {
      const sx = Math.min(width - 1, gx * step);
      const i = (sy * width + sx) * 4;
      const idx = row + gx;
      if (rgba[i + 3] === 0) {
        keys[idx] = 0xffff;
        transparent[idx] = 1;
        continue;
      }
      const key =
        ((rgba[i] >> 4) << 9) |
        ((rgba[i + 1] >> 4) << 5) |
        ((rgba[i + 2] >> 4) << 1) |
        (rgba[i + 3] === 255 ? 1 : 0);
      keys[idx] = key;
      if (gx > 0 && !transparent[idx - 1] && keys[idx - 1] === key) union(idx, idx - 1);
      if (gy > 0 && !transparent[idx - gw] && keys[idx - gw] === key) union(idx, idx - gw);
    }
  }

  let regions = 0;
  let largeRegions = 0;
  let smallPixels = 0;
  let isolatedPixels = 0;
  let visiblePixels = 0;
  for (let i = 0; i < total; i++) {
    if (transparent[i]) continue;
    const root = find(i);
    if (root === i) {
      regions++;
      if (size[root] >= LARGE_REGION_MIN_SIZE) largeRegions++;
    }
    const componentSize = size[root];
    visiblePixels++;
    if (componentSize <= 4) smallPixels++;
    if (componentSize === 1) isolatedPixels++;
  }
  return {
    regions,
    largeRegions,
    smallRegionRatio: visiblePixels > 0 ? smallPixels / visiblePixels : 0,
    isolatedPixelRatio: visiblePixels > 0 ? isolatedPixels / visiblePixels : 0,
  };
}

/**
 * Adaptive pre-trace analysis. Everything here is deterministic and derived
 * from the decoded pixels only. Connected regions and local texture metrics
 * are measured on a sampled grid for large images so analysis stays bounded.
 */
export function analyzeImage(rgba: Uint8Array, width: number, height: number): ImageAnalysis {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('Invalid image dimensions for analysis.');
  }
  const pixelCount = width * height;
  if (rgba.length !== pixelCount * 4) {
    throw new Error('RGBA buffer length does not match image dimensions.');
  }

  const unique = new Set<number>();
  let uniqueColorsExact = true;
  const hist = new Float64Array(PALETTE_BINS);
  const sumR = new Float64Array(PALETTE_BINS);
  const sumG = new Float64Array(PALETTE_BINS);
  const sumB = new Float64Array(PALETTE_BINS);

  const alphaCounts = new Uint32Array(256);
  let alphaSum = 0;
  let transparentCount = 0;
  let semiCount = 0;
  let opaqueCount = 0;
  let visibleWeight = 0;

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];
    alphaCounts[a]++;
    alphaSum += a;
    if (a === 0) {
      transparentCount++;
      continue;
    }
    if (a === 255) opaqueCount++;
    else semiCount++;
    if (uniqueColorsExact) {
      const key = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
      unique.add(key);
      if (unique.size >= UNIQUE_COLOR_CAP) uniqueColorsExact = false;
    }
    const weight = a / 255;
    visibleWeight += weight;
    const bin = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    hist[bin] += weight;
    sumR[bin] += r * weight;
    sumG[bin] += g * weight;
    sumB[bin] += b * weight;
  }

  let uniqueAlphaValues = 0;
  for (let a = 0; a < 256; a++) if (alphaCounts[a] > 0) uniqueAlphaValues++;

  const dominantPalette: PaletteEntry[] = [];
  if (visibleWeight > 0) {
    // Keep only non-empty bins before sorting to bound work.
    const nonEmpty: number[] = [];
    for (let i = 0; i < PALETTE_BINS; i++) if (hist[i] > 0) nonEmpty.push(i);
    nonEmpty.sort((a, b) => hist[b] - hist[a]);
    for (let k = 0; k < Math.min(PALETTE_SIZE, nonEmpty.length); k++) {
      const bin = nonEmpty[k];
      const weight = hist[bin];
      const r = Math.round(sumR[bin] / weight);
      const g = Math.round(sumG[bin] / weight);
      const b = Math.round(sumB[bin] / weight);
      dominantPalette.push({ hex: toHex(r, g, b), rgb: [r, g, b], share: round(weight / visibleWeight, 4) });
    }
  }

  let colorEntropy = 0;
  if (visibleWeight > 0) {
    for (let i = 0; i < PALETTE_BINS; i++) {
      const p = hist[i] / visibleWeight;
      if (p > 0) colorEntropy -= p * Math.log2(p);
    }
  }

  // Local metrics on a bounded regular sample grid.
  const step = Math.max(1, Math.ceil(Math.sqrt(pixelCount / ANALYSIS_SAMPLE_BUDGET)));
  const sw = Math.ceil(width / step);
  const sh = Math.ceil(height / step);
  const sampleCount = sw * sh;
  const compR = new Uint8Array(sampleCount);
  const compG = new Uint8Array(sampleCount);
  const compB = new Uint8Array(sampleCount);
  const luma = new Uint8Array(sampleCount);
  const lumaHist = new Uint32Array(256);
  let flat = 0;
  let monoCount = 0;
  let visibleSamples = 0;
  let rgSum = 0;
  let rgSqSum = 0;
  let ybSum = 0;
  let ybSqSum = 0;

  for (let gy = 0; gy < sh; gy++) {
    const sy = Math.min(height - 1, gy * step);
    for (let gx = 0; gx < sw; gx++) {
      const sx = Math.min(width - 1, gx * step);
      const i = (sy * width + sx) * 4;
      const a = rgba[i + 3];
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      const cr = compositeOverBackdropByte(a === 0 ? 0 : r, a);
      const cg = compositeOverBackdropByte(a === 0 ? 0 : g, a);
      const cb = compositeOverBackdropByte(a === 0 ? 0 : b, a);
      const idx = gy * sw + gx;
      compR[idx] = cr;
      compG[idx] = cg;
      compB[idx] = cb;
      const l = Math.round(luma709(cr, cg, cb));
      luma[idx] = l;
      if (a > 0) {
        lumaHist[l]++;
        visibleSamples++;
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        if (spread <= 24) monoCount++;
        const rg = r - g;
        const yb = 0.5 * (r + g) - b;
        rgSum += rg;
        rgSqSum += rg * rg;
        ybSum += yb;
        ybSqSum += yb * yb;
      }
    }
  }

  const meanRg = visibleSamples > 0 ? rgSum / visibleSamples : 0;
  const meanYb = visibleSamples > 0 ? ybSum / visibleSamples : 0;
  const varRg = visibleSamples > 0 ? Math.max(0, rgSqSum / visibleSamples - meanRg * meanRg) : 0;
  const varYb = visibleSamples > 0 ? Math.max(0, ybSqSum / visibleSamples - meanYb * meanYb) : 0;
  const colorfulness = Math.sqrt(varRg + varYb) + 0.3 * Math.sqrt(meanRg * meanRg + meanYb * meanYb);

  // Sobel edge density, smooth gradient density, flat ratio and noise.
  let edgeCount = 0;
  let gradientCount = 0;
  let noiseAbs = 0;
  let noiseSamples = 0;
  for (let gy = 0; gy < sh; gy++) {
    const ym = gy > 0 ? gy - 1 : 0;
    const yp = gy < sh - 1 ? gy + 1 : sh - 1;
    for (let gx = 0; gx < sw; gx++) {
      const xm = gx > 0 ? gx - 1 : 0;
      const xp = gx < sw - 1 ? gx + 1 : sw - 1;
      const idx = gy * sw + gx;
      const c = idx;
      const right = gy * sw + xp;
      const bottom = yp * sw + gx;
      const localMax = Math.max(
        Math.abs(compR[c] - compR[right]),
        Math.abs(compG[c] - compG[right]),
        Math.abs(compB[c] - compB[right]),
        Math.abs(compR[c] - compR[bottom]),
        Math.abs(compG[c] - compG[bottom]),
        Math.abs(compB[c] - compB[bottom]),
      );
      if (localMax <= 2) flat++;

      const s =
        luma[ym * sw + xm] + 2 * luma[gy * sw + xm] + luma[yp * sw + xm] -
        (luma[ym * sw + xp] + 2 * luma[gy * sw + xp] + luma[yp * sw + xp]);
      const t =
        luma[ym * sw + xp] + 2 * luma[ym * sw + gx] + luma[ym * sw + xm] -
        (luma[yp * sw + xp] + 2 * luma[yp * sw + gx] + luma[yp * sw + xm]);
      const magnitude = Math.sqrt(s * s + t * t) / 4;
      const isEdge = magnitude >= 44;
      if (isEdge) edgeCount++;
      else if (localMax >= 1) gradientCount++;

      const dl = Math.abs(luma[c] - luma[right]) + Math.abs(luma[c] - luma[bottom]);
      noiseAbs += dl / 2;
      noiseSamples++;
    }
  }

  const edgeDensity = sampleCount > 0 ? edgeCount / sampleCount : 0;
  const gradientDensity = sampleCount > 0 ? gradientCount / sampleCount : 0;
  const flatPixelRatio = sampleCount > 0 ? flat / sampleCount : 0;
  const noiseMean = noiseSamples > 0 ? noiseAbs / noiseSamples : 0;
  const noiseLevel = clamp01((noiseMean - 3) / 25);
  const monochromeRatio = visibleSamples > 0 ? monoCount / visibleSamples : 0;

  const connectedStep = Math.max(step, Math.ceil(Math.sqrt(pixelCount / CONNECTED_SAMPLE_BUDGET)));
  const connected = analyzeConnectedRegions(rgba, width, height, connectedStep);
  const transparentRatio = transparentCount / pixelCount;
  const semiTransparentRatio = semiCount / pixelCount;
  const opaqueRatio = opaqueCount / pixelCount;
  const hasAlpha = transparentCount > 0 || semiCount > 0;
  const hasSoftTransparency = semiTransparentRatio > 0.0005;
  const suggestedBinaryThreshold = otsuThreshold(lumaHist);

  const estimatedMemoryMb = round((pixelCount * 4 * 8) / (1024 * 1024), 1);

  const lowColorComplexity = uniqueColorsExact
    ? unique.size <= 64
    : colorEntropy < 6 && (dominantPalette[0]?.share ?? 0) + (dominantPalette[1]?.share ?? 0) + (dominantPalette[2]?.share ?? 0) > 0.85;

  let category: ImageCategory;
  let categoryReason: string;
  let recommendedMode: OutputMode;
  let recommendedPreset: PresetId;

  const strongLineArt =
    monochromeRatio >= 0.9 &&
    edgeDensity >= 0.012 &&
    flatPixelRatio < 0.88 &&
    gradientDensity < 0.12 &&
    unique.size <= 4096;

  const pixelArtCandidate =
    flatPixelRatio >= 0.9 &&
    uniqueColorsExact &&
    unique.size <= 64 &&
    gradientDensity < 0.06 &&
    (connected.regions >= 12 || connected.smallRegionRatio >= 0.015);

  const photographCandidate =
    !hasSoftTransparency &&
    colorEntropy > 7.5 &&
    noiseLevel > 0.1 &&
    gradientDensity > 0.08 &&
    flatPixelRatio < 0.55 &&
    connected.regions > 80;

  if (pixelArtCandidate) {
    category = 'pixel-art';
    categoryReason = `${unique.size} flat colors, ${Math.round(flatPixelRatio * 100)}% flat pixels and crisp low-gradient edges`;
    recommendedMode = 'pixel-perfect';
    recommendedPreset = 'pixel-art';
  } else if (strongLineArt) {
    category = 'line-art';
    categoryReason = `${Math.round(monochromeRatio * 100)}% neutral colors with thin edges and low color complexity`;
    recommendedMode = 'editable-vector';
    recommendedPreset = 'line-art';
  } else if (photographCandidate) {
    category = 'photograph';
    categoryReason = `continuous tones, local texture and ${Math.round(flatPixelRatio * 100)}% flat pixels`;
    recommendedMode = 'exact-appearance';
    recommendedPreset = 'photograph';
  } else if (
    hasAlpha &&
    transparentRatio >= 0.02 &&
    (hasSoftTransparency || unique.size > 16 || connected.smallRegionRatio >= 0.015)
  ) {
    category = 'transparent-illustration';
    categoryReason = `${Math.round(transparentRatio * 100)}% transparent pixels with ${hasSoftTransparency ? 'soft alpha edges' : 'cutout shapes'}`;
    recommendedMode = 'editable-vector';
    recommendedPreset = 'transparent-artwork';
  } else if (gradientDensity >= 0.22 && flatPixelRatio >= 0.2) {
    // Calibrated on the Phase 2B benchmark: anti-aliasing fringes alone
    // produce ~0.05-0.14 "gradient" pixels, real gradients measure >= 0.22.
    category = 'gradient-illustration';
    categoryReason = `smooth tonal transitions across ${Math.round(gradientDensity * 100)}% of pixels`;
    recommendedMode = 'editable-vector';
    recommendedPreset = 'maximum-fidelity';
  } else if (
    flatPixelRatio >= 0.55 &&
    (lowColorComplexity || gradientDensity < 0.12) &&
    connected.largeRegions <= 256 &&
    unique.size <= 8000
  ) {
    category = 'logo-flat';
    categoryReason = `large flat areas, ${connected.largeRegions} sizable regions and limited color complexity`;
    // Crisp low-color artwork reproduces exactly with pixel rectangles;
    // anti-aliased multi-color logos trace better as editable paths.
    recommendedMode = uniqueColorsExact && unique.size <= 2048 ? 'pixel-perfect' : 'editable-vector';
    recommendedPreset = 'logo-illustration';
  } else {
    category = 'detailed-illustration';
    categoryReason = `mixed detail, ${Math.round(flatPixelRatio * 100)}% flat pixels and ${connected.largeRegions} sizable regions`;
    recommendedMode = 'editable-vector';
    recommendedPreset = 'maximum-fidelity';
  }

  const recommendations: string[] = [];
  const warnings: string[] = [];

  if (recommendedMode === 'exact-appearance') {
    recommendations.push('Start with Exact Appearance: it embeds the original raster and preserves every pixel.');
  } else if (recommendedMode === 'pixel-perfect') {
    recommendations.push('Start with Pixel-Perfect Geometry: coordinates and RGBA runs stay exact as SVG rectangles.');
  } else {
    recommendations.push('Editable Vector produces real traced paths. Expect approximation, not pixel identity.');
  }
  if (hasAlpha) {
    recommendations.push(
      hasSoftTransparency
        ? 'Soft transparency detected. Editable Vector adds a separate vector alpha mask; alpha precision is verified.'
        : 'Transparency detected. Editable Vector adds a vector alpha mask so cutouts stay transparent.',
    );
  }
  if (category === 'photograph') {
    warnings.push('Photographs rarely trace into compact, faithful vector art. Use Exact Appearance for pixel identity.');
  }
  if (category === 'pixel-art') {
    recommendations.push('For crisp pixel art, Pixel-Perfect Geometry keeps every pixel block exact.');
  }
  if (category === 'line-art') {
    recommendations.push('Line Art preset uses VTracer binary line-art tracing; try color-cluster candidates if strokes are colored.');
  }
  if (category === 'gradient-illustration') {
    warnings.push('Smooth gradients need many traced regions. If the size limit is reached, use Exact Appearance or raise the limits.');
  }
  if (!uniqueColorsExact) {
    warnings.push(`Unique colors exceed ${UNIQUE_COLOR_CAP.toLocaleString('en-US')}; the count is a lower bound.`);
  }
  if (estimatedMemoryMb > 256) {
    warnings.push(`Estimated peak working memory is about ${estimatedMemoryMb} MB; large images are processed in a dedicated worker.`);
  }
  if (pixelCount > 4_000_000) {
    warnings.push('Large image: tracing may be slow and can hit the path, SVG size or time budget.');
  }

  return {
    width,
    height,
    pixelCount,
    uniqueColors: unique.size,
    uniqueColorsExact,
    dominantPalette,
    hasAlpha,
    alpha: {
      transparentRatio: round(transparentRatio, 5),
      semiTransparentRatio: round(semiTransparentRatio, 5),
      opaqueRatio: round(opaqueRatio, 5),
      uniqueAlphaValues,
      meanAlpha: round(alphaSum / pixelCount, 2),
      hasSoftTransparency,
    },
    edgeDensity: round(edgeDensity, 5),
    gradientDensity: round(gradientDensity, 5),
    flatPixelRatio: round(flatPixelRatio, 5),
    connectedRegions: connected.regions,
    largeRegions: connected.largeRegions,
    smallRegionRatio: round(connected.smallRegionRatio, 5),
    isolatedPixelRatio: round(connected.isolatedPixelRatio, 5),
    colorEntropy: round(colorEntropy, 3),
    colorfulness: round(colorfulness, 2),
    monochromeRatio: round(monochromeRatio, 4),
    noiseLevel: round(noiseLevel, 4),
    noiseMean: round(noiseMean, 3),
    suggestedBinaryThreshold,
    estimatedMemoryMb,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    categoryReason,
    recommendedMode,
    recommendedPreset,
    recommendations,
    warnings,
  };
}
