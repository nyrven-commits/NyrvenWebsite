/**
 * Pure RGBA pixel algorithms behind the Background Eraser and Background Remover.
 *
 * Everything here works on plain `{ data, width, height }` buffers so the logic can be
 * unit-tested in Node without a DOM. The DOM/canvas plumbing lives in
 * `backgroundCutoutClient.ts`.
 *
 * These are deterministic, local algorithms (colour distance, region growing, alpha
 * matting). They are not machine-learning segmentation models, and the workspaces that
 * use them say so in their copy.
 */

export interface RgbaImage {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface RgbaColor extends RgbColor {
  a: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Longest edge accepted by the interactive engines (keeps memory and paint latency sane). */
export const MAX_IMAGE_EDGE = 4096;
/** Total pixel budget accepted by the interactive engines. */
export const MAX_IMAGE_PIXELS = 16_000_000;
/** Alpha at or below this value counts as erased. */
export const ALPHA_VISIBLE_THRESHOLD = 8;

const MAX_COLOR_DISTANCE = Math.sqrt(3) * 255;

export interface BackgroundMaskResult {
  /** 1 = background pixel, 0 = keep. */
  mask: Uint8Array;
  reference: RgbColor;
  matched: number;
  total: number;
}

export interface FloodSelectResult extends BackgroundMaskResult {
  /** True when the seeded pixel itself was already fully transparent. */
  seedTransparent: boolean;
}

export interface AlphaStats {
  total: number;
  transparent: number;
  partial: number;
  opaque: number;
  /** 0..1 */
  transparentRatio: number;
  /** Bounding box of every pixel that is still visible, if any. */
  bounds: Bounds | null;
}

export function createRgbaImage(width: number, height: number): RgbaImage {
  const w = Math.round(width);
  const h = Math.round(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) {
    throw new Error(`Invalid image dimensions: ${width}x${height}`);
  }
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
}

export function cloneRgbaImage(image: RgbaImage): RgbaImage {
  return {
    width: image.width,
    height: image.height,
    data: new Uint8ClampedArray(image.data),
  };
}

/**
 * Scale dimensions down so they respect the interactive budgets. Never upscales.
 */
export function fitWithinLimits(
  width: number,
  height: number,
  maxEdge: number = MAX_IMAGE_EDGE,
  maxPixels: number = MAX_IMAGE_PIXELS,
): { width: number; height: number; scale: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const edgeScale = Math.min(1, maxEdge / Math.max(w, h));
  const pixelScale = Math.min(1, Math.sqrt(maxPixels / (w * h)));
  const scale = Math.min(edgeScale, pixelScale);
  if (scale >= 1) return { width: w, height: h, scale: 1 };
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scale,
  };
}

export function clampTolerance(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/**
 * Maps the 0-100 UI tolerance onto an RGB distance budget (0-220 out of 441).
 * 0 keeps only exact colours, 100 accepts roughly half the colour cube.
 */
export function toleranceToDistance(tolerance: number): number {
  return (clampTolerance(tolerance) / 100) * (MAX_COLOR_DISTANCE / 2);
}

export function colorDistance(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export function readColor(image: RgbaImage, x: number, y: number): RgbaColor {
  const px = Math.min(image.width - 1, Math.max(0, Math.round(x)));
  const py = Math.min(image.height - 1, Math.max(0, Math.round(y)));
  return readColorAt(image, py * image.width + px);
}

export function readColorAt(image: RgbaImage, index: number): RgbaColor {
  const offset = index * 4;
  return {
    r: image.data[offset],
    g: image.data[offset + 1],
    b: image.data[offset + 2],
    a: image.data[offset + 3],
  };
}

/**
 * Most common colour along the frame border, averaged inside its 32-level bucket.
 * Solid, studio and softly graded backgrounds dominate their bucket, which makes this a
 * reliable reference colour without any user input.
 */
export function dominantBorderColor(image: RgbaImage, band = 2): RgbColor {
  const { width, height, data } = image;
  const depth = Math.max(1, Math.min(Math.floor(Math.min(width, height) / 2) || 1, Math.round(band)));
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();

  const visit = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    const alpha = data[offset + 3];
    if (alpha <= ALPHA_VISIBLE_THRESHOLD) return;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const key = ((r >> 5) << 10) | ((g >> 5) << 5) | (b >> 5);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.count += 1;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  };

  for (let y = 0; y < height; y += 1) {
    const onBorderRow = y < depth || y >= height - depth;
    if (onBorderRow) {
      for (let x = 0; x < width; x += 1) visit(x, y);
    } else {
      for (let x = 0; x < depth; x += 1) visit(x, y);
      for (let x = Math.max(depth, width - depth); x < width; x += 1) visit(x, y);
    }
  }

  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) best = bucket;
  }
  if (!best) return { r: 255, g: 255, b: 255 };
  return {
    r: Math.round(best.r / best.count),
    g: Math.round(best.g / best.count),
    b: Math.round(best.b / best.count),
  };
}

/** Average colour inside a square window, used by the eyedropper tool. */
export function averageColor(image: RgbaImage, x: number, y: number, radius = 1): RgbColor {
  const r = Math.max(0, Math.round(radius));
  const cx = Math.round(x);
  const cy = Math.round(y);
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  for (let py = cy - r; py <= cy + r; py += 1) {
    if (py < 0 || py >= image.height) continue;
    for (let px = cx - r; px <= cx + r; px += 1) {
      if (px < 0 || px >= image.width) continue;
      const offset = (py * image.width + px) * 4;
      if (image.data[offset + 3] <= ALPHA_VISIBLE_THRESHOLD) continue;
      sumR += image.data[offset];
      sumG += image.data[offset + 1];
      sumB += image.data[offset + 2];
      count += 1;
    }
  }
  if (count === 0) return readColor(image, cx, cy);
  return {
    r: Math.round(sumR / count),
    g: Math.round(sumG / count),
    b: Math.round(sumB / count),
  };
}

export interface BackgroundMaskOptions {
  /** 0-100 UI tolerance. */
  tolerance: number;
  /**
   * `edge-connected` keeps only background pixels reachable from the frame border,
   * `global` matches the reference colour anywhere in the frame.
   */
  mode?: 'edge-connected' | 'global';
  /** Explicit reference colour; defaults to the dominant border colour. */
  reference?: RgbColor;
  connectivity?: 4 | 8;
  /** Already transparent pixels are always treated as background. Default true. */
  includeTransparent?: boolean;
}

export function buildBackgroundMask(
  image: RgbaImage,
  options: BackgroundMaskOptions,
): BackgroundMaskResult {
  const { width, height, data } = image;
  const total = width * height;
  const reference = options.reference ?? dominantBorderColor(image);
  const mode = options.mode ?? 'edge-connected';
  const connectivity = options.connectivity ?? 4;
  const includeTransparent = options.includeTransparent ?? true;
  const maxDistance = toleranceToDistance(options.tolerance);
  const maxSq = maxDistance * maxDistance;
  const mask = new Uint8Array(total);
  let matched = 0;

  const matches = (index: number): boolean => {
    const offset = index * 4;
    if (includeTransparent && data[offset + 3] <= ALPHA_VISIBLE_THRESHOLD) return true;
    const dr = data[offset] - reference.r;
    const dg = data[offset + 1] - reference.g;
    const db = data[offset + 2] - reference.b;
    return dr * dr + dg * dg + db * db <= maxSq;
  };

  if (mode === 'global') {
    for (let index = 0; index < total; index += 1) {
      if (matches(index)) {
        mask[index] = 1;
        matched += 1;
      }
    }
    return { mask, reference, matched, total };
  }

  const visited = new Uint8Array(total);
  // A plain number stack holds only the frontier; a full Int32Array would cost 64 MB at 16 MP.
  const stack: number[] = [];

  const push = (index: number) => {
    if (visited[index]) return;
    visited[index] = 1;
    if (!matches(index)) return;
    mask[index] = 1;
    matched += 1;
    stack.push(index);
  };

  for (let x = 0; x < width; x += 1) {
    push(x);
    if (height > 1) push((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y += 1) {
    push(y * width);
    if (width > 1) push(y * width + width - 1);
  }

  while (stack.length > 0) {
    const index = stack.pop() as number;
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) push(index - 1);
    if (x < width - 1) push(index + 1);
    if (y > 0) push(index - width);
    if (y < height - 1) push(index + width);
    if (connectivity === 8) {
      if (x > 0 && y > 0) push(index - width - 1);
      if (x < width - 1 && y > 0) push(index - width + 1);
      if (x > 0 && y < height - 1) push(index + width - 1);
      if (x < width - 1 && y < height - 1) push(index + width + 1);
    }
  }

  return { mask, reference, matched, total };
}

export interface FloodSelectOptions {
  tolerance: number;
  /** Default true: classic magic wand limited to the connected region. */
  contiguous?: boolean;
  connectivity?: 4 | 8;
}

/**
 * Magic-wand selection seeded from one pixel. Returns a mask of every pixel whose colour
 * is within tolerance of the seed.
 */
export function floodSelectColor(
  image: RgbaImage,
  seed: Point,
  options: FloodSelectOptions,
): FloodSelectResult {
  const { width, height, data } = image;
  const total = width * height;
  const sx = Math.min(width - 1, Math.max(0, Math.round(seed.x)));
  const sy = Math.min(height - 1, Math.max(0, Math.round(seed.y)));
  const seedIndex = sy * width + sx;
  const seedColor = readColorAt(image, seedIndex);
  const seedTransparent = seedColor.a <= ALPHA_VISIBLE_THRESHOLD;
  const reference: RgbColor = { r: seedColor.r, g: seedColor.g, b: seedColor.b };
  const maxDistance = toleranceToDistance(options.tolerance);
  const maxSq = maxDistance * maxDistance;
  const contiguous = options.contiguous ?? true;
  const connectivity = options.connectivity ?? 4;
  const mask = new Uint8Array(total);
  let matched = 0;

  const matches = (index: number): boolean => {
    const offset = index * 4;
    if (data[offset + 3] <= ALPHA_VISIBLE_THRESHOLD) return seedTransparent;
    const dr = data[offset] - reference.r;
    const dg = data[offset + 1] - reference.g;
    const db = data[offset + 2] - reference.b;
    return dr * dr + dg * dg + db * db <= maxSq;
  };

  if (!contiguous) {
    for (let index = 0; index < total; index += 1) {
      if (matches(index)) {
        mask[index] = 1;
        matched += 1;
      }
    }
    return { mask, reference, matched, total, seedTransparent };
  }

  const visited = new Uint8Array(total);
  const stack: number[] = [];
  if (matches(seedIndex)) {
    visited[seedIndex] = 1;
    mask[seedIndex] = 1;
    matched = 1;
    stack.push(seedIndex);
  }

  while (stack.length > 0) {
    const index = stack.pop() as number;
    const x = index % width;
    const y = (index - x) / width;
    const push = (next: number) => {
      if (visited[next] || !matches(next)) return;
      visited[next] = 1;
      mask[next] = 1;
      matched += 1;
      stack.push(next);
    };
    if (x > 0) push(index - 1);
    if (x < width - 1) push(index + 1);
    if (y > 0) push(index - width);
    if (y < height - 1) push(index + width);
    if (connectivity === 8) {
      if (x > 0 && y > 0) push(index - width - 1);
      if (x < width - 1 && y > 0) push(index - width + 1);
      if (x > 0 && y < height - 1) push(index + width - 1);
      if (x < width - 1 && y < height - 1) push(index + width + 1);
    }
  }

  return { mask, reference, matched, total, seedTransparent };
}

/** Sets alpha to zero wherever the mask is set. Returns the number of pixels changed. */
export function applyMaskToAlpha(image: RgbaImage, mask: Uint8Array): number {
  const total = image.width * image.height;
  if (mask.length !== total) {
    throw new Error(`Mask size ${mask.length} does not match image size ${total}`);
  }
  let changed = 0;
  for (let index = 0; index < total; index += 1) {
    if (!mask[index]) continue;
    const offset = index * 4 + 3;
    if (image.data[offset] !== 0) {
      image.data[offset] = 0;
      changed += 1;
    }
  }
  return changed;
}

/**
 * Softens every alpha edge with a separable box blur (two passes). Interior alphas stay at
 * their original value because a constant region is unchanged by a box blur.
 *
 * Uses two byte buffers instead of float scratch space: a 16 MP image would otherwise need
 * ~200 MB of Float32 temporaries, which is not safe on a normal tab.
 */
export function featherAlpha(image: RgbaImage, radius: number): void {
  const r = Math.min(32, Math.max(0, Math.round(radius)));
  if (r === 0) return;
  const { width, height, data } = image;
  const total = width * height;
  const source = new Uint8ClampedArray(total);
  for (let index = 0; index < total; index += 1) source[index] = data[index * 4 + 3];
  const scratch = new Uint8ClampedArray(total);
  const kernel = r * 2 + 1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let x = -r; x <= r; x += 1) sum += source[row + Math.min(width - 1, Math.max(0, x))];
    for (let x = 0; x < width; x += 1) {
      scratch[row + x] = Math.round(sum / kernel);
      const outX = Math.min(width - 1, Math.max(0, x - r));
      const inX = Math.min(width - 1, Math.max(0, x + r + 1));
      sum += source[row + inX] - source[row + outX];
    }
  }

  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let y = -r; y <= r; y += 1) sum += scratch[Math.min(height - 1, Math.max(0, y)) * width + x];
    for (let y = 0; y < height; y += 1) {
      data[(y * width + x) * 4 + 3] = Math.round(sum / kernel);
      const outY = Math.min(height - 1, Math.max(0, y - r));
      const inY = Math.min(height - 1, Math.max(0, y + r + 1));
      sum += scratch[inY * width + x] - scratch[outY * width + x];
    }
  }
}

export interface BrushStrokeOptions {
  mode: 'erase' | 'restore';
  /** Brush radius in image pixels. */
  radius: number;
  /**
   * 0 = very soft (the feather band covers 80% of the radius), 100 = hard edge.
   * Even at 0 the inner 20% of the brush is fully opaque, so a soft brush still clears
   * its centre instead of only ever tinting it.
   */
  hardness: number;
  /** Original alpha channel, required to restore erased pixels. */
  baseAlpha?: Uint8ClampedArray;
  /**
   * Alpha snapshot taken when the stroke began. When supplied, the new alpha is always
   * computed from that snapshot rather than from the live pixel, which makes a stroke
   * idempotent: dragging slowly (many pointer samples) erases exactly as hard as dragging
   * fast, and the feathered rim is not eaten away by each successive interpolation step.
   */
  reference?: Uint8ClampedArray;
  /**
   * Per-stroke weight accumulator (`width * height` bytes). Reuse one buffer for the whole
   * stroke so the strongest weight seen at a pixel survives across pointer samples.
   */
  weights?: Uint8Array;
}

export interface BrushStrokeResult {
  changed: number;
  bounds: Bounds | null;
}

/**
 * Stamps a soft round brush along the segment `from -> to`.
 *
 * The strongest weight per pixel wins, both inside this call and — when `weights` is
 * supplied — across every call of the same stroke. Consecutive stamps overlap heavily
 * (spacing is a quarter of the radius), so blending them one after another would drive
 * every pixel to a hard edge and destroy the feather.
 */
export function paintBrush(
  target: RgbaImage,
  from: Point,
  to: Point,
  options: BrushStrokeOptions,
): BrushStrokeResult {
  const { width, height, data } = target;
  const radius = Math.max(0.5, options.radius);
  const hardness = Math.min(100, Math.max(0, options.hardness));
  /** Fully opaque core radius; the rest of the brush is the feather band. */
  const inner = radius * (0.2 + 0.8 * (hardness / 100));
  const band = Math.max(1e-6, radius - inner);
  const baseAlpha = options.baseAlpha;
  if (options.mode === 'restore' && (!baseAlpha || baseAlpha.length !== width * height)) {
    throw new Error('Restore strokes require the original alpha channel');
  }
  const reference = options.reference;
  if (reference && reference.length !== width * height) {
    throw new Error('Brush reference must match the image size');
  }
  const accumulator = options.weights;
  if (accumulator && accumulator.length !== width * height) {
    throw new Error('Brush weights must match the image size');
  }

  const weights = new Map<number, number>();

  const stamp = (cx: number, cy: number) => {
    const left = Math.max(0, Math.floor(cx - radius));
    const right = Math.min(width - 1, Math.ceil(cx + radius));
    const top = Math.max(0, Math.floor(cy - radius));
    const bottom = Math.min(height - 1, Math.ceil(cy + radius));
    for (let y = top; y <= bottom; y += 1) {
      const dy = y + 0.5 - cy;
      for (let x = left; x <= right; x += 1) {
        const dx = x + 0.5 - cx;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > radius) continue;

        let weight: number;
        if (distance <= inner) {
          weight = 1;
        } else {
          const t = (distance - inner) / band;
          weight = 1 - t * t * (3 - 2 * t);
        }
        if (weight <= 0) continue;

        const index = y * width + x;
        const previous = weights.get(index);
        if (previous === undefined || weight > previous) weights.set(index, weight);
      }
    }
  };

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  const spacing = Math.max(1, radius / 4);
  const steps = Math.max(1, Math.ceil(distance / spacing));
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    stamp(from.x + dx * t, from.y + dy * t);
  }

  let changed = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const [index, weight] of weights) {
    const alphaOffset = index * 4 + 3;
    let applied = weight;
    if (accumulator) {
      const scaled = Math.round(weight * 255);
      if (scaled > accumulator[index]) accumulator[index] = scaled;
      applied = accumulator[index] / 255;
      if (applied <= 0) continue;
    }
    const current = data[alphaOffset];
    const start = reference ? reference[index] : current;
    const next =
      options.mode === 'erase'
        ? start * (1 - applied)
        : start + ((baseAlpha as Uint8ClampedArray)[index] - start) * applied;
    const rounded = Math.round(next);
    if (rounded === current) continue;

    data[alphaOffset] = rounded;
    changed += 1;
    const x = index % width;
    const y = (index - x) / width;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const bounds =
    changed > 0 && Number.isFinite(minX)
      ? { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
      : null;
  return { changed, bounds };
}

export function summarizeAlpha(image: RgbaImage): AlphaStats {
  const { width, height, data } = image;
  const total = width * height;
  let transparent = 0;
  let partial = 0;
  let opaque = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let index = 0; index < total; index += 1) {
    const alpha = data[index * 4 + 3];
    if (alpha <= ALPHA_VISIBLE_THRESHOLD) {
      transparent += 1;
      continue;
    }
    if (alpha >= 248) opaque += 1;
    else partial += 1;

    const x = index % width;
    const y = (index - x) / width;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  return {
    total,
    transparent,
    partial,
    opaque,
    transparentRatio: total === 0 ? 0 : transparent / total,
    bounds:
      Number.isFinite(minX) && Number.isFinite(minY)
        ? { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
        : null,
  };
}

export function cropToBounds(image: RgbaImage, bounds: Bounds, padding = 0): RgbaImage {
  const pad = Math.max(0, Math.round(padding));
  const left = Math.max(0, Math.min(image.width - 1, bounds.left - pad));
  const top = Math.max(0, Math.min(image.height - 1, bounds.top - pad));
  const right = Math.max(left + 1, Math.min(image.width, bounds.left + bounds.width + pad));
  const bottom = Math.max(top + 1, Math.min(image.height, bounds.top + bounds.height + pad));
  const width = right - left;
  const height = bottom - top;
  const out = createRgbaImage(width, height);

  for (let y = 0; y < height; y += 1) {
    const sourceStart = ((top + y) * image.width + left) * 4;
    const targetStart = y * width * 4;
    out.data.set(image.data.subarray(sourceStart, sourceStart + width * 4), targetStart);
  }
  return out;
}

/** Composites the image over an opaque colour (used for solid / studio exports). */
export function flattenOnColor(image: RgbaImage, color: RgbColor): RgbaImage {
  const out = createRgbaImage(image.width, image.height);
  const total = image.width * image.height;
  for (let index = 0; index < total; index += 1) {
    const offset = index * 4;
    const alpha = image.data[offset + 3] / 255;
    out.data[offset] = Math.round(image.data[offset] * alpha + color.r * (1 - alpha));
    out.data[offset + 1] = Math.round(image.data[offset + 1] * alpha + color.g * (1 - alpha));
    out.data[offset + 2] = Math.round(image.data[offset + 2] * alpha + color.b * (1 - alpha));
    out.data[offset + 3] = 255;
  }
  return out;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((char) => char + char)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return { r: 255, g: 255, b: 255 };
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}
