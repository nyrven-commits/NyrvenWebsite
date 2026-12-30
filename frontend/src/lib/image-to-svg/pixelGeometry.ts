export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface AlphaRect {
  x: number;
  y: number;
  w: number;
  h: number;
  a: number;
}

export type PixelGeometryBuildResult =
  | { status: 'ok'; svg: string; rectCount: number; colorCount: number; colors: number[] }
  | { status: 'limit-exceeded'; maxRects: number; requiredRects: number | null; atLeast: number };

export interface AlphaMaskResult {
  rects: AlphaRect[];
  rectCount: number;
  distinctAlphas: number;
  quantized: boolean;
  levels: number;
  maxAlphaError: number;
}

export type AlphaMaskBuildResult =
  | ({ status: 'ok' } & AlphaMaskResult)
  | {
      status: 'limit-exceeded';
      maxRects: number;
      requiredRects: number | null;
      atLeast: number;
    };

const MAX_COUNT_WORK = 2_000_000;

function colorKey(r: number, g: number, b: number, a: number): number {
  return ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

function countColorRects(
  rgba: Uint8Array,
  width: number,
  height: number,
  maxRects: number,
  limit: number,
): { count: number; exceeded: boolean; capped: boolean } {
  let count = 0;
  let prev = new Set<string>();
  for (let y = 0; y < height; y++) {
    const cur = new Set<string>();
    let x = 0;
    while (x < width) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3];
      if (a === 0) {
        x++;
        continue;
      }
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      let x1 = x + 1;
      while (x1 < width) {
        const j = (y * width + x1) * 4;
        if (rgba[j] !== r || rgba[j + 1] !== g || rgba[j + 2] !== b || rgba[j + 3] !== a) break;
        x1++;
      }
      const key = `${x},${x1},${colorKey(r, g, b, a)}`;
      if (!prev.has(key)) count++;
      cur.add(key);
      x = x1;
      if (count > limit) return { count, exceeded: true, capped: true };
    }
    prev = cur;
  }
  return { count, exceeded: count > maxRects, capped: false };
}

function collectColorRects(rgba: Uint8Array, width: number, height: number): PixelRect[] {
  const rects: PixelRect[] = [];
  let prev = new Map<string, PixelRect>();
  for (let y = 0; y < height; y++) {
    const cur = new Map<string, PixelRect>();
    let x = 0;
    while (x < width) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3];
      if (a === 0) {
        x++;
        continue;
      }
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      let x1 = x + 1;
      while (x1 < width) {
        const j = (y * width + x1) * 4;
        if (rgba[j] !== r || rgba[j + 1] !== g || rgba[j + 2] !== b || rgba[j + 3] !== a) break;
        x1++;
      }
      const key = `${x},${x1},${colorKey(r, g, b, a)}`;
      const continued = prev.get(key);
      if (continued) {
        continued.h++;
        cur.set(key, continued);
      } else {
        const rect: PixelRect = { x, y, w: x1 - x, h: 1, r, g, b, a };
        rects.push(rect);
        cur.set(key, rect);
      }
      x = x1;
    }
    prev = cur;
  }
  return rects;
}

function toHex2(v: number): string {
  return v.toString(16).padStart(2, '0').toUpperCase();
}

function opacityNumber(alpha: number): string {
  const value = alpha / 255;
  // 6 decimals reproduce every 8-bit alpha value exactly in resvg (verified 0..255).
  return value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * Mode 2 — Pixel-Perfect Geometry.
 * Converts exact RGBA pixels into non-overlapping integer-aligned SVG
 * rectangles using horizontal run-length encoding plus vertical merging of
 * geometrically identical runs. No quantization, smoothing, simplification or
 * overlap is performed. Fully transparent pixels (alpha 0) are omitted so the
 * background stays transparent.
 */
export function buildPixelPerfectSvg(
  rgba: Uint8Array,
  width: number,
  height: number,
  maxRects: number,
): PixelGeometryBuildResult {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('Invalid image dimensions for Pixel-Perfect Geometry.');
  }
  if (rgba.length !== width * height * 4) {
    throw new Error('RGBA buffer length does not match image dimensions.');
  }
  if (maxRects < 1) {
    return { status: 'limit-exceeded', maxRects, requiredRects: null, atLeast: 1 };
  }
  const limit = Math.min(MAX_COUNT_WORK, Math.max(maxRects + 1, Math.min(maxRects * 2, MAX_COUNT_WORK)));
  const counted = countColorRects(rgba, width, height, maxRects, limit);
  if (counted.exceeded) {
    return {
      status: 'limit-exceeded',
      maxRects,
      requiredRects: counted.capped ? null : counted.count,
      atLeast: counted.capped ? counted.count : counted.count,
    };
  }

  const rects = collectColorRects(rgba, width, height);
  const groups = new Map<number, PixelRect[]>();
  for (const rect of rects) {
    const key = colorKey(rect.r, rect.g, rect.b, rect.a);
    const list = groups.get(key);
    if (list) list.push(rect);
    else groups.set(key, [rect]);
  }

  const parts: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- Output type: Pixel-Perfect Geometry (actual SVG vector rectangles; not an embedded raster). -->',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">`,
  ];
  const colors: number[] = [];
  for (const [key, list] of groups) {
    const r = (key >>> 24) & 0xff;
    const g = (key >>> 16) & 0xff;
    const b = (key >>> 8) & 0xff;
    const a = key & 0xff;
    colors.push(key);
    const fill = `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`;
    if (a === 255) {
      parts.push(`<g fill="${fill}">`);
    } else {
      parts.push(`<g fill="${fill}" fill-opacity="${opacityNumber(a)}">`);
    }
    for (const rect of list) {
      parts.push(`<rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}"/>`);
    }
    parts.push('</g>');
  }
  parts.push('</svg>');
  const svg = parts.join('\n');
  return {
    status: 'ok',
    svg,
    rectCount: rects.length,
    colorCount: groups.size,
    colors,
  };
}

function quantizeAlphaValue(alpha: number, levels: number): number {
  if (alpha <= 0) return 0;
  if (alpha >= 255) return 255;
  const step = 255 / levels;
  return Math.min(255, Math.max(1, Math.round(Math.round(alpha / step) * step)));
}

function countAlphaRects(
  rgba: Uint8Array,
  width: number,
  height: number,
  levels: number,
  limit: number,
): { count: number; capped: boolean } {
  let count = 0;
  let prev = new Set<string>();
  for (let y = 0; y < height; y++) {
    const cur = new Set<string>();
    let x = 0;
    while (x < width) {
      const raw = rgba[(y * width + x) * 4 + 3];
      if (raw === 0) {
        x++;
        continue;
      }
      const q = quantizeAlphaValue(raw, levels);
      let x1 = x + 1;
      while (x1 < width) {
        const nextRaw = rgba[(y * width + x1) * 4 + 3];
        if (nextRaw === 0) break;
        if (quantizeAlphaValue(nextRaw, levels) !== q) break;
        x1++;
      }
      const key = `${x},${x1},${q}`;
      if (!prev.has(key)) {
        count++;
        if (count > limit) return { count, capped: true };
      }
      cur.add(key);
      x = x1;
    }
    prev = cur;
  }
  return { count, capped: false };
}

function collectAlphaRects(
  rgba: Uint8Array,
  width: number,
  height: number,
  levels: number,
): AlphaRect[] {
  const rects: AlphaRect[] = [];
  let prev = new Map<string, AlphaRect>();
  for (let y = 0; y < height; y++) {
    const cur = new Map<string, AlphaRect>();
    let x = 0;
    while (x < width) {
      const raw = rgba[(y * width + x) * 4 + 3];
      if (raw === 0) {
        x++;
        continue;
      }
      const q = quantizeAlphaValue(raw, levels);
      let x1 = x + 1;
      while (x1 < width) {
        const nextRaw = rgba[(y * width + x1) * 4 + 3];
        if (nextRaw === 0 || quantizeAlphaValue(nextRaw, levels) !== q) break;
        x1++;
      }
      const key = `${x},${x1},${q}`;
      const continued = prev.get(key);
      if (continued) {
        continued.h++;
        cur.set(key, continued);
      } else {
        const rect: AlphaRect = { x, y, w: x1 - x, h: 1, a: q };
        rects.push(rect);
        cur.set(key, rect);
      }
      x = x1;
    }
    prev = cur;
  }
  return rects;
}

/**
 * Build an exact vector alpha mask from the source alpha channel using the same
 * RLE + vertical rectangle merge as Pixel-Perfect Geometry. If the exact mask
 * exceeds the rectangle budget, alpha is quantized to progressively coarser
 * bands (16, 8, 4) so the mask still fits; quantization is reported explicitly.
 */
export function buildAlphaMaskRects(
  rgba: Uint8Array,
  width: number,
  height: number,
  maxRects: number,
): AlphaMaskBuildResult {
  const capLimit = Math.min(MAX_COUNT_WORK, Math.max(maxRects + 1, Math.min(maxRects * 2, MAX_COUNT_WORK)));
  const exactCount = countAlphaRects(rgba, width, height, 255, capLimit);
  if (!exactCount.capped && exactCount.count <= maxRects) {
    const rects = collectAlphaRects(rgba, width, height, 255);
    return {
      status: 'ok',
      rects,
      rectCount: rects.length,
      distinctAlphas: new Set(rects.map((r) => r.a)).size,
      quantized: false,
      levels: 255,
      maxAlphaError: 0,
    };
  }
  // The exact mask is too large (or too expensive to count). Try coarser
  // alpha bands; any quantization is disclosed in the returned metadata.
  for (const levels of [32, 16, 8, 4]) {
    const counted = countAlphaRects(rgba, width, height, levels, capLimit);
    if (!counted.capped && counted.count <= maxRects) {
      const rects = collectAlphaRects(rgba, width, height, levels);
      let maxError = 0;
      for (let a = 0; a < 256; a++) {
        maxError = Math.max(maxError, Math.abs(a - quantizeAlphaValue(a, levels)));
      }
      return {
        status: 'ok',
        rects,
        rectCount: rects.length,
        distinctAlphas: new Set(rects.map((r) => r.a)).size,
        quantized: true,
        levels,
        maxAlphaError: maxError,
      };
    }
  }
  return {
    status: 'limit-exceeded',
    maxRects,
    requiredRects: exactCount.capped ? null : exactCount.count,
    atLeast: exactCount.count,
  };
}

/** Serialize a vector alpha mask as `<mask>` content (white luminance with per-alpha opacity). */
export function buildAlphaMaskMarkup(rects: AlphaRect[], width: number, height: number, id = 'nyrven-alpha-mask'): string {
  const groups = new Map<number, AlphaRect[]>();
  for (const rect of rects) {
    const list = groups.get(rect.a);
    if (list) list.push(rect);
    else groups.set(rect.a, [rect]);
  }
  const ordered = Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  const parts: string[] = [
    `<mask id="${id}" maskUnits="userSpaceOnUse" maskType="luminance" x="0" y="0" width="${width}" height="${height}">`,
  ];
  for (const [alpha, list] of ordered) {
    if (alpha === 255) {
      parts.push('<g fill="#FFFFFF">');
    } else {
      parts.push(`<g fill="#FFFFFF" fill-opacity="${opacityNumber(alpha)}">`);
    }
    for (const rect of list) {
      parts.push(`<rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}"/>`);
    }
    parts.push('</g>');
  }
  parts.push('</mask>');
  return parts.join('');
}
