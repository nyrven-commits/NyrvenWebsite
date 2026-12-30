export interface ParsedVtracerSvg {
  inner: string;
  rootAttributes: string;
}

const UNSAFE_PATTERN = /<\s*(script|foreignobject|iframe|object|embed|image|style)\b|\son[a-z]+\s*=|javascript:|vbscript:|<!DOCTYPE|<!ENTITY/i;

/**
 * Extract the inner content of the SVG document emitted by VTracer.
 * VTracer writes `<svg ...>...</svg>` without a viewBox; NYRVEN recomposes a
 * canonical wrapper so every output is self-contained and validated.
 */
export function parseVtracerSvg(svg: string): ParsedVtracerSvg {
  const openMatch = /<svg\b([^>]*)>/i.exec(svg);
  if (!openMatch) throw new Error('VTracer output is missing an <svg> root element.');
  const start = openMatch.index + openMatch[0].length;
  const end = svg.lastIndexOf('</svg>');
  if (end < start) throw new Error('VTracer output is missing a closing </svg> tag.');
  let inner = svg.slice(start, end).trim();
  if (inner.length === 0) throw new Error('VTracer output contains no vector geometry.');
  if (UNSAFE_PATTERN.test(inner)) {
    throw new Error('VTracer output contains unexpected active or embedded content.');
  }
  // VTracer 1.1.0 cutout polygons can occasionally omit the initial moveto
  // and begin with L/l. SVG requires a path to start with M/m. The first
  // L/l coordinate is the first point of the polygon, so rewriting the
  // command letter to an absolute moveto keeps the intended geometry and
  // produces a valid path.
  inner = inner.replace(/(\bd=")(\s*)([Ll])(?=[\s0-9.+-])/g, '$1$2M');
  return { inner, rootAttributes: openMatch[1] };
}

export interface ComposeVtracerOptions {
  width: number;
  height: number;
  alphaMaskMarkup?: string;
  maskId?: string;
  /**
   * Solid backdrop for fully opaque sources. VTracer omits the background
   * layer in cutout output and never draws paper in line-art mode, so a
   * dominant-color rectangle keeps the output opaque like the source.
   */
  backgroundFill?: string;
  comments?: string[];
}

/**
 * Recompose VTracer's inner geometry into an NYRVEN SVG document with exact
 * width, height and viewBox. When alphaMaskMarkup is supplied, all traced
 * geometry is wrapped in a group masked by the vector alpha mask.
 */
export function composeVtracerSvg(tracedSvg: string, options: ComposeVtracerOptions): string {
  const { inner } = parseVtracerSvg(tracedSvg);
  const { width, height, alphaMaskMarkup, maskId = 'nyrven-alpha-mask', backgroundFill, comments = [] } = options;
  if (backgroundFill && !/^#[0-9a-fA-F]{6}$/.test(backgroundFill)) {
    throw new Error('Background fill must be a #RRGGBB hex color.');
  }
  const lines: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
  for (const comment of comments) {
    const safe = comment.replace(/--/g, '- -').replace(/[<>]/g, '');
    lines.push(`<!-- ${safe} -->`);
  }
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  );
  if (alphaMaskMarkup) {
    lines.push(`<defs>${alphaMaskMarkup}</defs>`);
    lines.push(`<g mask="url(#${maskId})">`);
    // The backdrop sits inside the masked group so transparency stays intact.
    if (backgroundFill) {
      lines.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${backgroundFill}"/>`);
    }
    lines.push(inner);
    lines.push('</g>');
  } else {
    if (backgroundFill) {
      lines.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${backgroundFill}"/>`);
    }
    lines.push(inner);
  }
  lines.push('</svg>');
  return lines.join('\n');
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
