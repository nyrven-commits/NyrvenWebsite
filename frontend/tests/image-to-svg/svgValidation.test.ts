import { describe, expect, it } from 'vitest';
import { validateSvg } from '@/lib/image-to-svg/svgValidation';

const BASE = (inner: string, mode: 'exact-appearance' | 'pixel-only' = 'vector-only') =>
  mode === 'vector-only'
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" viewBox="0 0 4 4">${inner}</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" viewBox="0 0 4 4">${inner}</svg>`;

function pngDataUri(): string {
  // Minimal 1x1 white PNG.
  const base64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip9sAAAAASUVORK5CYII=';
  return `data:image/png;base64,${base64}`;
}

describe('validateSvg', () => {
  it('accepts a canonical vector document and reports its stats', () => {
    const svg = BASE('<g fill="#FF0000"><path d="M0 0h4v4h-4Z"/><rect x="0" y="0" width="2" height="2"/></g>');
    const result = validateSvg(svg, { mode: 'pixel-perfect', width: 4, height: 4 });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.stats.paths).toBe(1);
    expect(result.stats.shapes).toBe(2);
    expect(result.stats.colors).toEqual([0xff0000]);
    expect(result.stats.embeddedRaster).toBe(false);
    expect(result.stats.viewBox).toBe('0 0 4 4');
  });

  it('counts mask rectangles separately from drawable shapes', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" viewBox="0 0 4 4">' +
      '<defs><mask id="m" maskUnits="userSpaceOnUse"><rect x="0" y="0" width="4" height="4" fill="#FFFFFF"/></mask></defs>' +
      '<g mask="url(#m)"><rect x="0" y="0" width="4" height="4" fill="#000000"/></g>' +
      '</svg>';
    const result = validateSvg(svg, { mode: 'editable-vector', width: 4, height: 4 });
    expect(result.valid).toBe(true);
    expect(result.stats.maskRects).toBe(1);
    expect(result.stats.shapes).toBe(1);
  });

  it('rejects scripts, event handlers, DOCTYPE and external references', () => {
    const cases = [
      BASE('<script>alert(1)</script>'),
      BASE('<rect x="0" y="0" width="4" height="4" fill="#000" onclick="alert(1)"/>'),
      `<!DOCTYPE svg [<!ENTITY x "y">]>${BASE('')}`,
      BASE('<rect x="0" y="0" width="4" height="4" fill="url(http://evil.example/x.svg)"/>'),
      BASE('<use href="http://evil.example/steal.svg#frag"/>'),
      BASE('<rect x="0" y="0" width="4" height="4" fill="#000000" href="https://evil.example"/>'),
    ];
    for (const svg of cases) {
      const result = validateSvg(svg, { mode: 'editable-vector', width: 4, height: 4 });
      expect(result.valid, svg).toBe(false);
      expect(result.errors.length, svg).toBeGreaterThan(0);
    }
  });

  it('forbids data URIs and embedded images in vector-only modes', () => {
    const svg = BASE(`<image x="0" y="0" width="4" height="4" href="${pngDataUri()}"/>`);
    const result = validateSvg(svg, { mode: 'pixel-perfect', width: 4, height: 4 });
    expect(result.valid).toBe(false);
    expect(result.stats.embeddedRaster).toBe(true);
  });

  it('requires a safe base64 raster data URI in Exact Appearance mode', () => {
    const good = validateSvg(BASE(`<image x="0" y="0" width="4" height="4" href="${pngDataUri()}"/>`), {
      mode: 'exact-appearance',
      width: 4,
      height: 4,
    });
    expect(good.valid).toBe(true);
    expect(good.stats.embeddedImages).toBe(1);

    const bad = validateSvg(BASE('<image x="0" y="0" width="4" height="4" href="data:text/html;base64,PGI+"/>'), {
      mode: 'exact-appearance',
      width: 4,
      height: 4,
    });
    expect(bad.valid).toBe(false);

    const missing = validateSvg(BASE('<rect x="0" y="0" width="4" height="4" fill="#FFFFFF"/>'), {
      mode: 'exact-appearance',
      width: 4,
      height: 4,
    });
    expect(missing.valid).toBe(false);
  });

  it('rejects path data that does not start with a move command', () => {
    const svg = BASE('<path d="L0,0 L4,4Z" fill="#000000"/>');
    const result = validateSvg(svg, { mode: 'editable-vector', width: 4, height: 4 });
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toContain('move command');
  });

  it('rejects mismatched dimensions and malformed markup', () => {
    expect(validateSvg(BASE(''), { mode: 'pixel-perfect', width: 8, height: 8 }).valid).toBe(false);
    expect(validateSvg('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>', { mode: 'pixel-perfect', width: 4, height: 4 }).valid).toBe(false);
    expect(validateSvg('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" viewBox="0 0 4 4"><rect', { mode: 'pixel-perfect', width: 4, height: 4 }).valid).toBe(false);
    expect(validateSvg('', { mode: 'pixel-perfect', width: 4, height: 4 }).valid).toBe(false);
  });
});
