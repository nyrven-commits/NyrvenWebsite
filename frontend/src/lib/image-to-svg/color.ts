/** Color-space helpers shared by analysis, metrics and the rasterizer adapter. */

const SRGB_TO_LINEAR = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Neutral gray backdrop used when comparing transparent pixels for color/edge metrics. */
export const NEUTRAL_BACKDROP = 128;

export interface Oklab {
  L: number;
  a: number;
  b: number;
}

/** Convert 8-bit sRGB (0..255, may be fractional) to Oklab. */
export function srgbToOklab(r: number, g: number, b: number): Oklab {
  const lr = linearChannel(r);
  const lg = linearChannel(g);
  const lb = linearChannel(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

function linearChannel(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 1;
  const index = Math.floor(value);
  const frac = value - index;
  return SRGB_TO_LINEAR[index] + (SRGB_TO_LINEAR[index + 1] - SRGB_TO_LINEAR[index]) * frac;
}

/** Composite an 8-bit straight color with alpha over the neutral backdrop. */
export function compositeOverBackdrop(c: number, alpha: number): number {
  return (c * alpha + NEUTRAL_BACKDROP * (255 - alpha)) / 255;
}

/** Composite and round to an 8-bit straight color over the neutral backdrop. */
export function compositeOverBackdropByte(c: number, alpha: number): number {
  return Math.round((c * alpha + NEUTRAL_BACKDROP * (255 - alpha)) / 255);
}

export function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

/** 8-bit sRGB luma from 0..255 channels. */
export function luma709(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Decode the premultiplied RGBA buffer returned by resvg into straight RGBA.
 * resvg/tiny-skia stores premultiplied pixels; fully transparent pixels become
 * (0, 0, 0, 0).
 */
export function unpremultiplyRgba(premultiplied: Uint8Array | Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(premultiplied.length);
  for (let i = 0; i < premultiplied.length; i += 4) {
    const a = premultiplied[i + 3];
    if (a === 0) continue;
    if (a === 255) {
      out[i] = premultiplied[i];
      out[i + 1] = premultiplied[i + 1];
      out[i + 2] = premultiplied[i + 2];
      out[i + 3] = 255;
      continue;
    }
    out[i] = Math.min(255, Math.round((premultiplied[i] * 255) / a));
    out[i + 1] = Math.min(255, Math.round((premultiplied[i + 1] * 255) / a));
    out[i + 2] = Math.min(255, Math.round((premultiplied[i + 2] * 255) / a));
    out[i + 3] = a;
  }
  return out;
}
