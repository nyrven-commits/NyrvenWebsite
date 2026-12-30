import { describe, expect, it } from 'vitest';
import { buildExactAppearanceSvg } from '@/lib/image-to-svg/exactAppearance';
import { validateSvg } from '@/lib/image-to-svg/svgValidation';

describe('buildExactAppearanceSvg', () => {
  it('embeds the original bytes unchanged as a base64 data URI', () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8]);
    const svg = buildExactAppearanceSvg({ bytes, mime: 'image/png', width: 4, height: 2 });
    const match = /href="data:image\/png;base64,([A-Za-z0-9+/=]+)"/.exec(svg);
    expect(match).not.toBeNull();
    const decoded = Buffer.from(match![1], 'base64');
    expect(Array.from(decoded)).toEqual(Array.from(bytes));
    expect(svg).toContain('width="4" height="2" viewBox="0 0 4 2"');
    expect(svg).toContain('not editable vector geometry');
  });

  it('produces a document that passes Exact Appearance validation', () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8]);
    const svg = buildExactAppearanceSvg({ bytes, mime: 'image/png', width: 4, height: 2 });
    const result = validateSvg(svg, { mode: 'exact-appearance', width: 4, height: 2 });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.stats.embeddedRaster).toBe(true);
  });

  it('rejects non-raster MIME types', () => {
    const bytes = new Uint8Array(16);
    expect(() => buildExactAppearanceSvg({ bytes, mime: 'image/svg+xml', width: 4, height: 2 })).toThrow();
    expect(() => buildExactAppearanceSvg({ bytes, mime: 'image/tiff', width: 4, height: 2 })).toThrow();
  });
});
