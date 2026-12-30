import { bytesToBase64, isSafeRasterMime } from './rasterFormat';

export interface ExactAppearanceInput {
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}

/**
 * Mode 1 — Exact Appearance.
 * Embeds the original encoded raster bytes unchanged inside a self-contained
 * SVG. This preserves the source appearance and alpha exactly but is NOT
 * editable vector geometry.
 */
export function buildExactAppearanceSvg({ bytes, mime, width, height }: ExactAppearanceInput): string {
  if (!isSafeRasterMime(mime)) {
    throw new Error(`Unsupported raster MIME type for Exact Appearance embedding: ${mime}`);
  }
  const base64 = bytesToBase64(bytes);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- Output type: Embedded Raster / Exact Appearance (not editable vector geometry). -->',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">`,
    `<image x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" href="data:${mime};base64,${base64}"/>`,
    '</svg>',
  ].join('\n');
}
