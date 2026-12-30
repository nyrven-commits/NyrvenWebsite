import { describe, expect, it } from 'vitest';
import { composeVtracerSvg, parseVtracerSvg, utf8ByteLength } from '@/lib/image-to-svg/vtracerSvg';

const TRACED = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: visioncortex VTracer 1.1.0 -->
<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="64" height="48">
<path d="M41,12V4H4V31H23l1-1V28Z" fill="#36D7E8"/>
<path d="L9,41L7,43L5,44l2-2l2-1l2-2Z" fill="#FFFFFF"/>
<path d="l3,2l2,1Z" fill="#F05AD5"/>
</svg>`;

describe('parseVtracerSvg', () => {
  it('extracts inner geometry and normalizes leading L/l path commands to M', () => {
    const { inner } = parseVtracerSvg(TRACED);
    expect(inner).toContain('d="M9,41L7,43');
    expect(inner).toContain('d="M3,2l2,1Z"'); // lowercase l -> absolute-style M rewrite of the first command
    expect(inner).toContain('d="M41,12V4H4V31H23l1-1V28Z"');
    expect(inner).not.toMatch(/\bd="[Ll]/);
  });

  it('rejects unsafe or empty VTracer output', () => {
    expect(() => parseVtracerSvg('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>')).toThrow();
    expect(() => parseVtracerSvg('no svg here')).toThrow();
    expect(() =>
      parseVtracerSvg(
        '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,AAA"/></svg>',
      ),
    ).toThrow();
    expect(() =>
      parseVtracerSvg('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>'),
    ).toThrow();
  });
});

describe('composeVtracerSvg', () => {
  it('wraps geometry with exact dimensions and viewBox', () => {
    const svg = composeVtracerSvg(TRACED, { width: 64, height: 48 });
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="48" viewBox="0 0 64 48">');
    expect(svg).not.toContain('mask');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('adds the dominant-color backdrop for opaque sources', () => {
    const svg = composeVtracerSvg(TRACED, { width: 64, height: 48, backgroundFill: '#FBFBF8' });
    expect(svg).toContain('<rect x="0" y="0" width="64" height="48" fill="#FBFBF8"/>');
    expect(svg.indexOf('rect')).toBeLessThan(svg.indexOf('path'));
  });

  it('places the backdrop inside the masked group when a mask is present', () => {
    const maskMarkup = '<mask id="m" maskUnits="userSpaceOnUse"><rect x="0" y="0" width="64" height="48" fill="#FFFFFF"/></mask>';
    const svg = composeVtracerSvg(TRACED, {
      width: 64,
      height: 48,
      alphaMaskMarkup: maskMarkup,
      backgroundFill: '#FF0000',
    });
    const groupStart = svg.indexOf('<g mask="url(#m)">');
    const rectAt = svg.indexOf('<rect x="0" y="0" width="64" height="48" fill="#FF0000"/>');
    expect(rectAt).toBeGreaterThan(groupStart);
    expect(svg.indexOf('<path', rectAt)).toBeGreaterThan(rectAt);
  });

  it('sanitizes comment text', () => {
    const svg = composeVtracerSvg(TRACED, {
      width: 64,
      height: 48,
      comments: ['no -- dashes <or> brackets'],
    });
    expect(svg).toContain('<!-- no - - dashes or brackets -->');
  });

  it('rejects malformed backdrop colors', () => {
    expect(() => composeVtracerSvg(TRACED, { width: 64, height: 48, backgroundFill: 'red' })).toThrow();
    expect(() => composeVtracerSvg(TRACED, { width: 64, height: 48, backgroundFill: '" onload="x' })).toThrow();
  });
});

describe('utf8ByteLength', () => {
  it('counts multibyte characters correctly', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('ä')).toBe(2);
    expect(utf8ByteLength('日')).toBe(3);
    expect(utf8ByteLength('aä日')).toBe(6);
  });
});
