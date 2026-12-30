import type { ImageSourceFormat } from '@nyrven/tools-contract';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function ascii(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.length < start + length) return '';
  let out = '';
  for (let index = 0; index < length; index += 1) {
    out += String.fromCharCode(bytes[start + index]);
  }
  return out;
}

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false;
  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (bytes[index] !== PNG_SIGNATURE[index]) return false;
  }
  return true;
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isTiff(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  const little = bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00;
  const big = bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a;
  // BigTIFF (version 43) is rare but still a TIFF container.
  const littleBig = bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2b && bytes[3] === 0x00;
  const bigBig = bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2b;
  return little || big || littleBig || bigBig;
}

function isAvif(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  if (ascii(bytes, 4, 4) !== 'ftyp') return false;
  const majorBrand = ascii(bytes, 8, 4);
  if (majorBrand === 'avif' || majorBrand === 'avis') return true;
  const boxSize = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const declaredEnd = boxSize >= 16 && boxSize <= bytes.length ? boxSize : bytes.length;
  for (let offset = 16; offset + 4 <= declaredEnd && offset < 128; offset += 4) {
    const brand = ascii(bytes, offset, 4);
    if (brand === 'avif' || brand === 'avis') return true;
  }
  return false;
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

function isHeic(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false;
  if (ascii(bytes, 4, 4) !== 'ftyp') return false;
  const majorBrand = ascii(bytes, 8, 4);
  if (!HEIC_BRANDS.has(majorBrand)) return false;
  const boxSize = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const declaredEnd = boxSize >= 16 && boxSize <= bytes.length ? boxSize : bytes.length;
  for (let offset = 16; offset + 4 <= declaredEnd && offset < 128; offset += 4) {
    const brand = ascii(bytes, offset, 4);
    // AVIF files may use the generic mif1 brand; they are never HEIC.
    if (brand === 'avif' || brand === 'avis') return false;
  }
  return true;
}

export type DetectedImageFormat = ImageSourceFormat;

/** Detects the real container format from magic bytes; file names and MIME hints are never trusted. */
export function detectImageFormat(bytes: Uint8Array): DetectedImageFormat | null {
  if (isPng(bytes)) return 'png';
  if (isJpeg(bytes)) return 'jpg';
  if (isAvif(bytes)) return 'avif';
  if (isHeic(bytes)) return 'heic';
  if (isTiff(bytes)) return 'tiff';
  return null;
}
