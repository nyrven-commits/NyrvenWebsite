import { TOOL_ERROR_CODES } from '@nyrven/tools-contract';
import { ProcessorError } from './errors.js';

/**
 * Structural HEIF/HEIC validation that runs before the WASM decoder sees any
 * bytes. It proves the file is a bounded, non-truncated HEVC-based HEIF still
 * image, reads the EXIF orientation item, and enforces pixel limits from the
 * declared `ispe` properties so a decompression bomb never reaches libheif.
 */

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs']);
const GENERIC_HEIF_BRANDS = new Set(['mif1', 'msf1']);
const AVIF_BRANDS = new Set(['avif', 'avis']);

export interface HeicContainerLimits {
  maxInputPixels: number;
  maxInputDimension: number;
}

export interface HeicContainerInfo {
  width: number;
  height: number;
  orientation: number;
  majorBrand: string;
  brands: string[];
  itemCount: number;
  hasHvcC: boolean;
}

interface BoxHeader {
  type: string;
  start: number;
  dataStart: number;
  end: number;
}

interface Extent {
  offset: number;
  length: number;
}

interface IlocItem {
  constructionMethod: number;
  extents: Extent[];
}

interface HeicItemInfo {
  id: number;
  type: string;
}

function fail(code: string, message: string): never {
  throw new ProcessorError(code, message, false);
}

function corrupt(detail = 'HEIC file is corrupt or truncated.'): never {
  return fail(TOOL_ERROR_CODES.INVALID_INPUT, detail);
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  if (start < 0 || start + length > bytes.length) return '';
  let out = '';
  for (let index = 0; index < length; index += 1) {
    out += String.fromCharCode(bytes[start + index]);
  }
  return out;
}

function readBoxHeader(bytes: Uint8Array, offset: number, limit: number): BoxHeader {
  if (offset + 8 > limit) corrupt('HEIC file contains an incomplete box header.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let size = view.getUint32(offset);
  let headerSize = 8;
  if (size === 1) {
    if (offset + 16 > limit) corrupt('HEIC file contains an incomplete extended box header.');
    const large = view.getBigUint64(offset + 8);
    if (large > BigInt(Number.MAX_SAFE_INTEGER)) corrupt('HEIC box size is out of range.');
    size = Number(large);
    headerSize = 16;
  } else if (size === 0) {
    size = limit - offset;
  }
  const type = ascii(bytes, offset + 4, 4);
  if (!/^[\x20-\x7e]{4}$/.test(type)) corrupt('HEIC file contains an invalid box type.');
  if (size < headerSize || offset + size > limit) {
    corrupt('HEIC box extends beyond the file bounds.');
  }
  return { type, start: offset, dataStart: offset + headerSize, end: offset + size };
}

function readBoxes(bytes: Uint8Array, start: number, end: number, maxBoxes = 512): BoxHeader[] {
  const boxes: BoxHeader[] = [];
  let offset = start;
  while (offset < end) {
    const box = readBoxHeader(bytes, offset, end);
    boxes.push(box);
    if (boxes.length > maxBoxes) corrupt('HEIC file contains too many boxes.');
    offset = box.end;
  }
  if (offset !== end) corrupt('HEIC box layout is inconsistent.');
  return boxes;
}

function readSizedUint(view: DataView, offset: number, size: number, limit: number): { value: number; next: number } {
  if (offset + size > limit) corrupt('HEIC iloc table is truncated.');
  if (size === 0) return { value: 0, next: offset };
  if (size === 4) return { value: view.getUint32(offset), next: offset + 4 };
  if (size === 8) {
    const value = view.getBigUint64(offset);
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) corrupt('HEIC iloc value is out of range.');
    return { value: Number(value), next: offset + 8 };
  }
  return corrupt('HEIC iloc uses an unsupported field size.');
}

function parseIloc(bytes: Uint8Array, box: BoxHeader): Map<number, IlocItem> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const base = box.dataStart;
  const limit = box.end;
  if (base + 6 > limit) corrupt('HEIC iloc box is truncated.');
  const version = bytes[base];
  if (version > 2) corrupt('HEIC iloc version is not supported.');
  const offsetSize = (bytes[base + 4] >> 4) & 0x0f;
  const lengthSize = bytes[base + 4] & 0x0f;
  const baseOffsetSize = (bytes[base + 5] >> 4) & 0x0f;
  const indexSize = version >= 1 ? bytes[base + 5] & 0x0f : 0;
  let cursor = base + 6;
  let itemCount: number;
  if (version < 2) {
    itemCount = view.getUint16(cursor);
    cursor += 2;
  } else {
    itemCount = view.getUint32(cursor);
    cursor += 4;
  }
  if (itemCount > 4096) corrupt('HEIC iloc declares too many items.');

  const items = new Map<number, IlocItem>();
  for (let index = 0; index < itemCount; index += 1) {
    let itemId: number;
    if (version < 2) {
      if (cursor + 2 > limit) corrupt('HEIC iloc item is truncated.');
      itemId = view.getUint16(cursor);
      cursor += 2;
    } else {
      if (cursor + 4 > limit) corrupt('HEIC iloc item is truncated.');
      itemId = view.getUint32(cursor);
      cursor += 4;
    }
    let constructionMethod = 0;
    if (version >= 1) {
      if (cursor + 2 > limit) corrupt('HEIC iloc construction method is truncated.');
      constructionMethod = view.getUint16(cursor) & 0x0f;
      cursor += 2;
    }
    if (constructionMethod > 1) corrupt('HEIC iloc uses an unsupported construction method.');
    if (cursor + 2 > limit) corrupt('HEIC iloc data reference is truncated.');
    cursor += 2; // data_reference_index
    const baseOffset = readSizedUint(view, cursor, baseOffsetSize, limit);
    cursor = baseOffset.next;
    if (cursor + 2 > limit) corrupt('HEIC iloc extent count is truncated.');
    const extentCount = view.getUint16(cursor);
    cursor += 2;
    if (extentCount > 4096) corrupt('HEIC iloc declares too many extents.');
    const extents: Extent[] = [];
    for (let extentIndex = 0; extentIndex < extentCount; extentIndex += 1) {
      if (version >= 1 && indexSize > 0) {
        const skipped = readSizedUint(view, cursor, indexSize, limit);
        cursor = skipped.next;
      }
      const extentOffset = readSizedUint(view, cursor, offsetSize, limit);
      cursor = extentOffset.next;
      const extentLength = readSizedUint(view, cursor, lengthSize, limit);
      cursor = extentLength.next;
      extents.push({
        offset: baseOffset.value + extentOffset.value,
        length: extentLength.value,
      });
    }
    items.set(itemId, { constructionMethod, extents });
  }
  return items;
}

function parseItemInfos(bytes: Uint8Array, box: BoxHeader): HeicItemInfo[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (box.dataStart + 6 > box.end) corrupt('HEIC iinf box is truncated.');
  const version = bytes[box.dataStart];
  const headerSize = version === 0 ? 6 : 8;
  const childStart = box.dataStart + headerSize;
  if (childStart > box.end) corrupt('HEIC iinf box is truncated.');
  const children = readBoxes(bytes, childStart, box.end);
  const items: HeicItemInfo[] = [];
  for (const child of children) {
    if (child.type !== 'infe') continue;
    if (child.dataStart + 4 > child.end) corrupt('HEIC infe box is truncated.');
    const infeVersion = bytes[child.dataStart];
    if (infeVersion === 2) {
      if (child.dataStart + 12 > child.end) corrupt('HEIC infe box is truncated.');
      const id = view.getUint16(child.dataStart + 4);
      items.push({ id, type: ascii(bytes, child.dataStart + 8, 4) });
    } else if (infeVersion === 3) {
      if (child.dataStart + 16 > child.end) corrupt('HEIC infe box is truncated.');
      const id = view.getUint32(child.dataStart + 4);
      items.push({ id, type: ascii(bytes, child.dataStart + 12, 4) });
    }
  }
  return items;
}

function findBytes(haystack: Uint8Array, needle: readonly number[], maxStart: number): number {
  const limit = Math.min(haystack.length - needle.length, maxStart);
  for (let start = 0; start <= limit; start += 1) {
    let matched = true;
    for (let index = 0; index < needle.length; index += 1) {
      if (haystack[start + index] !== needle[index]) {
        matched = false;
        break;
      }
    }
    if (matched) return start;
  }
  return -1;
}

function parseTiffOrientationAt(data: Uint8Array, start: number): number | null {
  if (start < 0 || start + 8 > data.length) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const order = ascii(data, start, 2);
  const little = order === 'II';
  const big = order === 'MM';
  if (!little && !big) return null;
  const read16 = (offset: number) => (little ? view.getUint16(offset, true) : view.getUint16(offset, false));
  const read32 = (offset: number) => (little ? view.getUint32(offset, true) : view.getUint32(offset, false));
  if (read16(start + 2) !== 42) return null;
  const ifdRelative = read32(start + 4);
  const ifd = start + ifdRelative;
  if (ifd + 2 > data.length || ifd < start) return null;
  const count = read16(ifd);
  if (count > 512) return null;
  for (let index = 0; index < count; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > data.length) break;
    const tag = read16(entry);
    if (tag !== 0x0112) continue;
    const type = read16(entry + 2);
    const valueCount = read32(entry + 4);
    if (type !== 3 || valueCount < 1) return 1;
    const orientation = read16(entry + 8);
    return orientation >= 1 && orientation <= 8 ? orientation : 1;
  }
  return 1;
}

/** Reads the EXIF orientation (1-8) from a HEIF Exif item payload, defaulting to 1. */
export function parseExifOrientation(data: Uint8Array): number {
  if (data.length < 8) return 1;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // HEIF Exif items begin with a 4-byte offset to the TIFF header, usually followed by "Exif\0\0".
  const declared = view.getUint32(0);
  const direct = parseTiffOrientationAt(data, 4 + declared);
  if (direct !== null) return direct;
  const fromFour = parseTiffOrientationAt(data, 4);
  if (fromFour !== null) return fromFour;
  const exifMarker = findBytes(data, [0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 64);
  if (exifMarker >= 0) {
    const afterMarker = parseTiffOrientationAt(data, exifMarker + 6);
    if (afterMarker !== null) return afterMarker;
  }
  const littleTiff = findBytes(data, [0x49, 0x49, 0x2a, 0x00], 64);
  const bigTiff = findBytes(data, [0x4d, 0x4d, 0x00, 0x2a], 64);
  for (const candidate of [littleTiff, bigTiff]) {
    if (candidate >= 0) {
      const parsed = parseTiffOrientationAt(data, candidate);
      if (parsed !== null) return parsed;
    }
  }
  return 1;
}

function collectExtentBytes(bytes: Uint8Array, iloc: Map<number, IlocItem>, itemId: number, maxBytes: number): Uint8Array {
  const item = iloc.get(itemId);
  if (!item) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (const extent of item.extents) {
    if (total >= maxBytes) break;
    if (extent.offset < 0 || extent.offset >= bytes.length) break;
    const available = bytes.length - extent.offset;
    const length = extent.length === 0 ? available : Math.min(extent.length, available);
    const take = Math.min(length, maxBytes - total);
    if (take <= 0) break;
    chunks.push(bytes.subarray(extent.offset, extent.offset + take));
    total += take;
  }
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

export function validateHeicContainer(bytes: Uint8Array, limits: HeicContainerLimits): HeicContainerInfo {
  if (bytes.length < 12 || ascii(bytes, 4, 4) !== 'ftyp') {
    fail(TOOL_ERROR_CODES.INVALID_FILE_TYPE, 'File content is not a valid HEIC image container.');
  }
  if (bytes.length < 32) {
    corrupt('HEIC file is too small to contain a valid image.');
  }
  const topLevel = readBoxes(bytes, 0, bytes.length);
  if (topLevel.length === 0 || topLevel[0].type !== 'ftyp') {
    fail(TOOL_ERROR_CODES.INVALID_FILE_TYPE, 'File content is not a valid HEIC image container.');
  }
  const ftyp = topLevel[0];
  if (ftyp.end - ftyp.dataStart < 8) {
    corrupt('HEIC ftyp box is truncated.');
  }
  const majorBrand = ascii(bytes, ftyp.dataStart, 4);
  const brands: string[] = [];
  for (let offset = ftyp.dataStart + 8; offset + 4 <= ftyp.end; offset += 4) {
    brands.push(ascii(bytes, offset, 4));
  }
  const allBrands = [majorBrand, ...brands];
  if (allBrands.some((brand) => AVIF_BRANDS.has(brand))) {
    fail(TOOL_ERROR_CODES.INVALID_FILE_TYPE, 'AVIF images are not accepted by the HEIC converter.');
  }
  const majorIsHeic = HEIC_BRANDS.has(majorBrand);
  const majorIsGenericHeif = GENERIC_HEIF_BRANDS.has(majorBrand);
  if (!majorIsHeic && !majorIsGenericHeif) {
    fail(TOOL_ERROR_CODES.INVALID_FILE_TYPE, 'File content is not a valid HEIC image container.');
  }
  if (majorIsGenericHeif) {
    const hasHeicBrand = brands.some((brand) => HEIC_BRANDS.has(brand));
    if (!hasHeicBrand) {
      fail(
        TOOL_ERROR_CODES.INVALID_FILE_TYPE,
        'Generic HEIF file does not declare HEVC HEIC brands.'
      );
    }
  }

  const meta = topLevel.find((box) => box.type === 'meta');
  const mdat = topLevel.find((box) => box.type === 'mdat');
  if (!meta || !mdat) {
    corrupt('HEIC file is missing required meta or media data boxes.');
  }
  if (meta.dataStart + 8 > meta.end) {
    corrupt('HEIC meta box is truncated.');
  }
  const metaChildren = readBoxes(bytes, meta.dataStart + 4, meta.end);

  const hdlr = metaChildren.find((box) => box.type === 'hdlr');
  if (!hdlr || hdlr.dataStart + 12 > hdlr.end || ascii(bytes, hdlr.dataStart + 8, 4) !== 'pict') {
    fail(TOOL_ERROR_CODES.INVALID_FILE_TYPE, 'HEIC meta box is not an image presentation container.');
  }

  const pitm = metaChildren.find((box) => box.type === 'pitm');
  if (!pitm || pitm.dataStart + 6 > pitm.end) {
    corrupt('HEIC file is missing its primary image reference.');
  }
  const pitmVersion = bytes[pitm.dataStart];
  let primaryItemId: number;
  if (pitmVersion === 0) {
    if (pitm.dataStart + 6 > pitm.end) corrupt('HEIC pitm box is truncated.');
    primaryItemId = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(pitm.dataStart + 4);
  } else {
    if (pitm.dataStart + 8 > pitm.end) corrupt('HEIC pitm box is truncated.');
    primaryItemId = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(pitm.dataStart + 4);
  }

  const iinf = metaChildren.find((box) => box.type === 'iinf');
  if (!iinf) corrupt('HEIC file is missing its item information box.');
  const itemInfos = parseItemInfos(bytes, iinf);
  const primaryInfo = itemInfos.find((item) => item.id === primaryItemId);
  if (!primaryInfo) {
    corrupt('HEIC primary image item is not described in the item table.');
  }
  if (primaryInfo.type !== 'hvc1' && primaryInfo.type !== 'grid') {
    fail(
      TOOL_ERROR_CODES.INVALID_FILE_TYPE,
      'HEIC primary image does not use HEVC image coding.'
    );
  }

  const ilocBox = metaChildren.find((box) => box.type === 'iloc');
  if (!ilocBox) corrupt('HEIC file is missing its item location box.');
  const iloc = parseIloc(bytes, ilocBox);
  const idat = metaChildren.find((box) => box.type === 'idat');

  for (const item of iloc.values()) {
    for (const extent of item.extents) {
      let absoluteStart = extent.offset;
      if (item.constructionMethod === 1) {
        if (!idat) corrupt('HEIC item references a missing idat box.');
        absoluteStart += idat.dataStart;
      }
      if (!Number.isSafeInteger(absoluteStart) || absoluteStart < 0 || absoluteStart > bytes.length) {
        corrupt('HEIC item extent points outside the file.');
      }
      const available = bytes.length - absoluteStart;
      if (extent.length === 0) {
        if (available <= 0) corrupt('HEIC item extent has no data.');
      } else if (absoluteStart + extent.length > bytes.length) {
        corrupt('HEIC item extent is truncated.');
      }
    }
  }
  const primaryIloc = iloc.get(primaryItemId);
  if (!primaryIloc || primaryIloc.extents.length === 0) {
    corrupt('HEIC primary image has no data extents.');
  }

  const iprp = metaChildren.find((box) => box.type === 'iprp');
  if (!iprp) corrupt('HEIC file is missing its image properties box.');
  const iprpChildren = readBoxes(bytes, iprp.dataStart, iprp.end);
  const ipco = iprpChildren.find((box) => box.type === 'ipco');
  if (!ipco) corrupt('HEIC file is missing its property container.');

  // Properties inside ipco are plain boxes (no full-box header).
  const properties = readBoxes(bytes, ipco.dataStart, ipco.end);
  const hvcC = properties.find((box) => box.type === 'hvcC');
  if (!hvcC) {
    fail(
      TOOL_ERROR_CODES.INVALID_FILE_TYPE,
      'HEIC file does not contain HEVC decoder configuration (hvcC).'
    );
  }

  const ispeBoxes = properties.filter((box) => box.type === 'ispe');
  if (ispeBoxes.length === 0) corrupt('HEIC file does not declare image dimensions.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let maxWidth = 0;
  let maxHeight = 0;
  for (const ispe of ispeBoxes) {
    if (ispe.dataStart + 12 > ispe.end) corrupt('HEIC ispe property is truncated.');
    const width = view.getUint32(ispe.dataStart + 4);
    const height = view.getUint32(ispe.dataStart + 8);
    if (width < 1 || height < 1) corrupt('HEIC image property has invalid dimensions.');
    if (
      width > limits.maxInputDimension ||
      height > limits.maxInputDimension ||
      width * height > limits.maxInputPixels
    ) {
      fail(
        TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
        `HEIC image exceeds the ${Math.floor(limits.maxInputPixels / 1_000_000)}MP / ${limits.maxInputDimension}px limit.`
      );
    }
    maxWidth = Math.max(maxWidth, width);
    maxHeight = Math.max(maxHeight, height);
  }

  let orientation = 1;
  const exifItem = itemInfos.find((item) => item.type === 'Exif');
  if (exifItem) {
    const exifBytes = collectExtentBytes(bytes, iloc, exifItem.id, 4096);
    if (exifBytes.length > 0) orientation = parseExifOrientation(exifBytes);
  }

  return {
    width: maxWidth,
    height: maxHeight,
    orientation,
    majorBrand,
    brands,
    itemCount: itemInfos.length,
    hasHvcC: true,
  };
}
