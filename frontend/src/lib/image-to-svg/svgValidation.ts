import type { OutputMode } from './types';

export interface SvgExpectations {
  mode: OutputMode;
  width: number;
  height: number;
}

export interface SvgValidationStats {
  viewBox: string | null;
  width: number | null;
  height: number | null;
  paths: number;
  shapes: number;
  maskRects: number;
  embeddedImages: number;
  embeddedRaster: boolean;
  colors: number[];
  hasScript: boolean;
  eventHandlers: string[];
  externalRefs: string[];
  elements: number;
}

export interface SvgValidationResult {
  valid: boolean;
  errors: string[];
  stats: SvgValidationStats;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

const FORBIDDEN_ELEMENTS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'style',
  'feimage',
  'animate',
  'animatetransform',
  'animatemotion',
  'set',
  'discard',
  'handler',
  'listener',
  'audio',
  'video',
  'canvas',
]);

const DRAWABLE_ELEMENTS = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
const SAFE_DATA_IMAGE = /^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif);base64,[A-Za-z0-9+/]+={0,2}$/;
const PATH_DATA_PATTERN = /^[MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]+$/;
const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_.:-]*$/;

function decodeXmlAttr(raw: string): string | null {
  if (!raw.includes('&')) return raw;
  let out = '';
  let i = 0;
  while (i < raw.length) {
    const amp = raw.indexOf('&', i);
    if (amp === -1) {
      out += raw.slice(i);
      break;
    }
    out += raw.slice(i, amp);
    const semi = raw.indexOf(';', amp + 1);
    if (semi === -1) return null;
    const entity = raw.slice(amp + 1, semi);
    if (entity === 'amp') out += '&';
    else if (entity === 'lt') out += '<';
    else if (entity === 'gt') out += '>';
    else if (entity === 'quot') out += '"';
    else if (entity === 'apos') out += "'";
    else if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return null;
      out += String.fromCodePoint(code);
    } else if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return null;
      out += String.fromCodePoint(code);
    } else {
      return null;
    }
    i = semi + 1;
  }
  return out;
}

function parseNumberList(value: string): number[] | null {
  const parts = value.trim().split(/[\s,]+/).filter(Boolean);
  const numbers = parts.map(Number);
  if (numbers.some((n) => !Number.isFinite(n))) return null;
  return numbers;
}

/**
 * Strict, dependency-free XML/SVG validator for generated documents.
 * It validates well-formedness, root SVG metadata, and rejects active or
 * externally-referenced content. It never executes or renders the document.
 */
export function validateSvg(svg: string, expected: SvgExpectations): SvgValidationResult {
  const errors: string[] = [];
  const stats: SvgValidationStats = {
    viewBox: null,
    width: null,
    height: null,
    paths: 0,
    shapes: 0,
    maskRects: 0,
    embeddedImages: 0,
    embeddedRaster: false,
    colors: [],
    hasScript: false,
    eventHandlers: [],
    externalRefs: [],
    elements: 0,
  };
  const colorSet = new Set<number>();

  if (typeof svg !== 'string' || svg.length === 0) {
    return { valid: false, errors: ['SVG document is empty.'], stats };
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(svg)) {
    errors.push('SVG contains control characters that are not valid XML 1.0.');
  }
  if (/<!DOCTYPE|<!ENTITY|<!ELEMENT|<!ATTLIST/i.test(svg)) {
    errors.push('DOCTYPE/ENTITY declarations are not allowed.');
  }

  const len = svg.length;
  let i = 0;
  let rootSeen = false;
  let rootClosed = false;
  let rootName = '';
  let defsDepth = 0;
  let maskDepth = 0;
  const stack: string[] = [];
  const vectorMode = expected.mode !== 'exact-appearance';

  const fail = (message: string) => {
    if (errors.length < 30) errors.push(message);
  };

  while (i < len) {
    const lt = svg.indexOf('<', i);
    if (lt === -1) {
      const tail = svg.slice(i).trim();
      if (tail.length > 0) fail('Unexpected text content outside the root element.');
      break;
    }
    const text = svg.slice(i, lt);
    if (text.trim().length > 0) {
      fail('Unexpected text content outside the root element.');
    }
    i = lt;

    if (svg.startsWith('<!--', i)) {
      const end = svg.indexOf('-->', i + 4);
      if (end === -1) {
        fail('Unterminated XML comment.');
        break;
      }
      i = end + 3;
      continue;
    }
    if (svg.startsWith('<?', i)) {
      const end = svg.indexOf('?>', i + 2);
      if (end === -1) {
        fail('Unterminated XML processing instruction.');
        break;
      }
      if (i !== 0) fail('Processing instructions are only allowed in the XML prolog.');
      i = end + 2;
      continue;
    }
    if (svg.startsWith('<![CDATA[', i)) {
      fail('CDATA sections are not allowed.');
      const end = svg.indexOf(']]>', i + 9);
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    if (svg.startsWith('<!', i)) {
      fail('XML declarations other than the prolog are not allowed.');
      break;
    }

    if (svg.startsWith('</', i)) {
      const end = svg.indexOf('>', i + 2);
      if (end === -1) {
        fail('Unterminated closing tag.');
        break;
      }
      const name = svg.slice(i + 2, end).trim();
      if (!NAME_PATTERN.test(name)) fail(`Invalid closing tag name "${name}".`);
      const open = stack.pop();
      if (open !== name) {
        fail(`Mismatched closing tag </${name}>${open ? ` (expected </${open}>)` : ''}.`);
      } else {
        if (name.toLowerCase() === 'defs') defsDepth = Math.max(0, defsDepth - 1);
        if (name.toLowerCase() === 'mask') maskDepth = Math.max(0, maskDepth - 1);
        if (stack.length === 0) rootClosed = true;
      }
      i = end + 1;
      continue;
    }

    // Start tag
    let j = i + 1;
    while (j < len && !/[\s/>]/.test(svg[j])) j++;
    const name = svg.slice(i + 1, j);
    if (!NAME_PATTERN.test(name)) {
      fail(`Invalid element name "${name}".`);
      break;
    }
    const attrs = new Map<string, string>();
    let selfClosing = false;
    let closed = false;
    while (j < len) {
      while (j < len && /\s/.test(svg[j])) j++;
      if (j >= len) break;
      if (svg[j] === '>') {
        closed = true;
        j++;
        break;
      }
      if (svg[j] === '/' && svg[j + 1] === '>') {
        closed = true;
        selfClosing = true;
        j += 2;
        break;
      }
      const attrStart = j;
      while (j < len && !/[\s=/>]/.test(svg[j])) j++;
      const attrName = svg.slice(attrStart, j);
      if (!NAME_PATTERN.test(attrName)) {
        fail(`Invalid attribute name "${attrName}" on <${name}>.`);
        break;
      }
      while (j < len && /\s/.test(svg[j])) j++;
      if (svg[j] !== '=') {
        fail(`Attribute "${attrName}" on <${name}> is missing a value.`);
        break;
      }
      j++;
      while (j < len && /\s/.test(svg[j])) j++;
      const quote = svg[j];
      if (quote !== '"' && quote !== "'") {
        fail(`Attribute "${attrName}" on <${name}> must be quoted.`);
        break;
      }
      j++;
      const valueStart = j;
      while (j < len && svg[j] !== quote) {
        if (svg[j] === '<') {
          fail(`Attribute "${attrName}" on <${name}> contains an unescaped "<".`);
          break;
        }
        j++;
      }
      if (j >= len || svg[j] !== quote) {
        fail(`Unterminated attribute value for "${attrName}" on <${name}>.`);
        break;
      }
      const rawValue = svg.slice(valueStart, j);
      j++;
      if (attrs.has(attrName)) {
        fail(`Duplicate attribute "${attrName}" on <${name}>.`);
      }
      const decoded = decodeXmlAttr(rawValue);
      if (decoded === null) {
        fail(`Attribute "${attrName}" on <${name}> contains an invalid entity reference.`);
        attrs.set(attrName, rawValue);
      } else {
        attrs.set(attrName, decoded);
      }
    }
    if (!closed) {
      fail(`Unterminated start tag <${name}>.`);
      break;
    }
    i = j;

    stats.elements++;
    if (!rootSeen) {
      rootSeen = true;
      rootName = name;
      if (name !== 'svg') fail(`Root element must be <svg>, found <${name}>.`);
      const xmlns = attrs.get('xmlns');
      if (xmlns !== SVG_NS) fail('Root <svg> must declare xmlns="http://www.w3.org/2000/svg".');
      const viewBox = attrs.get('viewBox');
      if (!viewBox) {
        fail('Root <svg> is missing the viewBox attribute.');
      } else {
        stats.viewBox = viewBox;
        const vb = parseNumberList(viewBox);
        if (!vb || vb.length !== 4) {
          fail('Root viewBox must contain four numbers.');
        } else if (vb[0] !== 0 || vb[1] !== 0 || vb[2] !== expected.width || vb[3] !== expected.height) {
          fail(`Root viewBox "${viewBox}" does not match expected "0 0 ${expected.width} ${expected.height}".`);
        }
      }
      const widthAttr = attrs.get('width');
      const heightAttr = attrs.get('height');
      if (widthAttr === undefined || heightAttr === undefined) {
        fail('Root <svg> must declare width and height.');
      } else {
        const wv = Number(widthAttr.replace(/px$/, ''));
        const hv = Number(heightAttr.replace(/px$/, ''));
        if (!Number.isFinite(wv) || !Number.isFinite(hv) || wv <= 0 || hv <= 0) {
          fail('Root width/height must be positive numbers.');
        } else {
          stats.width = wv;
          stats.height = hv;
          if (wv !== expected.width || hv !== expected.height) {
            fail(`Root dimensions ${wv}x${hv} do not match expected ${expected.width}x${expected.height}.`);
          }
        }
      }
      if (attrs.has('xmlns:xlink') && attrs.get('xmlns:xlink') !== XLINK_NS) {
        fail('Unsupported xlink namespace declaration.');
      }
    } else if (stack.length === 0) {
      fail('Multiple root elements are not allowed.');
    }

    const lowerName = name.toLowerCase();
    const localName = lowerName.includes(':') ? lowerName.split(':').pop()! : lowerName;
    if (FORBIDDEN_ELEMENTS.has(localName)) {
      if (localName === 'script') stats.hasScript = true;
      fail(`Forbidden element <${name}> is not allowed in generated SVG.`);
    }
    if (vectorMode && localName === 'image') {
      stats.embeddedRaster = true;
      fail('Embedded raster <image> is not allowed in vector-only modes.');
    }
    if (localName === 'image') {
      stats.embeddedImages++;
      stats.embeddedRaster = true;
    }
    if (localName === 'defs') defsDepth++;
    if (localName === 'mask') maskDepth++;

    const insideDefs = defsDepth > 0 || localName === 'defs' || localName === 'mask';
    const insideMask = maskDepth > 0 || localName === 'mask';
    const inMainContent = !insideDefs && !insideMask;

    // Security and value checks on attributes.
    const paintColors: number[] = [];
    for (const [attrName, value] of attrs) {
      const lowerAttr = attrName.toLowerCase();
      if (lowerAttr.startsWith('on')) {
        stats.eventHandlers.push(`${name}:${attrName}`);
        fail(`Event-handler attribute "${attrName}" is not allowed.`);
      }
      const compact = value.replace(/\s+/g, '');
      if (/javascript:|vbscript:|data:text\/html|expression\(|@import/i.test(compact)) {
        fail(`Unsafe value in attribute "${attrName}" on <${name}>.`);
      }
      if (vectorMode && /data:/i.test(compact)) {
        stats.externalRefs.push(`${name}:${attrName}`);
        fail(`Data URIs are not allowed in vector-only modes (attribute "${attrName}" on <${name}>).`);
      }
      if (/url\(/i.test(value)) {
        const urls = value.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi) ?? [];
        for (const raw of urls) {
          const inner = raw.replace(/^url\(\s*['"]?/i, '').replace(/['"]?\s*\)$/, '');
          if (!inner.startsWith('#')) {
            stats.externalRefs.push(`${name}:${attrName}=${inner}`);
            fail(`External url() reference "${inner}" is not allowed.`);
          }
        }
        // Reject url(...) tokens that did not match the strict pattern above.
        const stripped = value.replace(/url\(\s*['"]?#[^'")]+['"]?\s*\)/gi, '');
        if (/url\(/i.test(stripped)) fail(`Malformed or external url() reference in "${attrName}".`);
      }

      if (lowerAttr === 'href' || lowerAttr === 'xlink:href' || lowerAttr === 'src') {
        if (!lowerAttr.endsWith('href') && lowerAttr !== 'src') continue;
        if (expected.mode === 'exact-appearance' && localName === 'image' && lowerAttr !== 'src') {
          if (!SAFE_DATA_IMAGE.test(value)) {
            fail('Exact Appearance <image> must use a safe base64 raster data URI.');
          }
        } else if (!value.startsWith('#')) {
          stats.externalRefs.push(`${name}:${attrName}`);
          fail(`External or embedded reference in "${attrName}" on <${name}> is not allowed.`);
        }
      }

      if (lowerName === 'svg' && (lowerAttr === 'xmlns' || lowerAttr === 'xmlns:xlink')) continue;

      if (lowerAttr === 'd' && localName === 'path') {
        const trimmed = value.trim();
        if (trimmed.length === 0) {
          fail('Path element has an empty d attribute.');
        } else if (!PATH_DATA_PATTERN.test(trimmed)) {
          fail('Path data contains unsupported or malformed characters.');
        } else if (!/^[Mm]/.test(trimmed)) {
          fail('Path data must start with a move command.');
        }
      }

      if (lowerAttr === 'fill' || lowerAttr === 'stroke') {
        const m = value.trim().match(/^#([0-9a-fA-F]{6})$/);
        if (m) paintColors.push(Number.parseInt(m[1], 16));
      }
    }

    if (inMainContent) {
      for (const color of paintColors) {
        if (!colorSet.has(color)) colorSet.add(color);
      }
      if (localName === 'path') {
        stats.paths++;
        stats.shapes++;
      } else if (DRAWABLE_ELEMENTS.has(localName)) {
        stats.shapes++;
      }
      if (localName === 'rect' && !attrs.has('width')) fail('Rect element is missing width.');
    } else if (insideMask && localName === 'rect') {
      stats.maskRects++;
    }

    if (!selfClosing) {
      stack.push(name);
    } else if (localName === 'defs') {
      defsDepth = Math.max(0, defsDepth - 1);
    } else if (localName === 'mask') {
      maskDepth = Math.max(0, maskDepth - 1);
    }
    if (selfClosing && stack.length === 0 && rootSeen) {
      rootClosed = true;
    }
  }

  if (!rootSeen) fail('No root element found.');
  if (rootSeen && stack.length > 0) fail(`Unclosed element(s): ${stack.join(', ')}.`);
  if (rootSeen && !rootClosed) fail('Root element was not closed properly.');
  if (rootSeen && rootName !== 'svg') fail('Root element is not <svg>.');

  if (expected.mode === 'exact-appearance' && stats.embeddedImages === 0) {
    fail('Exact Appearance SVG must embed the original raster in an <image> element.');
  }
  if (vectorMode && stats.embeddedRaster) {
    fail('Vector-only SVG must not contain embedded raster images.');
  }

  stats.colors = Array.from(colorSet);
  return { valid: errors.length === 0, errors, stats };
}
