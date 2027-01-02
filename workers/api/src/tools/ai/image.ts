import {
  AI_INPUT_MIME_TYPES,
  AI_LIMITS,
  TOOL_ERROR_CODES,
  type AiInputMimeType,
  type AiEnhancementOutputFormat,
} from '@nyrven/tools-contract';
import { ToolsError } from '../errors';

export type DetectedImageFormat = 'png' | 'jpeg' | 'webp';

export interface DetectedImageInfo {
  format: DetectedImageFormat;
  mime: string;
  width: number;
  height: number;
}

const MIME_BY_FORMAT: Record<DetectedImageFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const FORMAT_BY_OUTPUT: Record<AiEnhancementOutputFormat, DetectedImageFormat> = {
  png: 'png',
  webp: 'webp',
};

function isJpegSofMarker(marker: number): boolean {
  return (
    marker === 0xc0 ||
    marker === 0xc1 ||
    marker === 0xc2 ||
    marker === 0xc3 ||
    marker === 0xc5 ||
    marker === 0xc6 ||
    marker === 0xc7 ||
    marker === 0xc9 ||
    marker === 0xca ||
    marker === 0xcb ||
    marker === 0xcd ||
    marker === 0xce ||
    marker === 0xcf
  );
}

function detectPng(bytes: Uint8Array): DetectedImageInfo | null {
  if (bytes.byteLength < 24) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i += 1) {
    if (bytes[i] !== sig[i]) return null;
  }
  if (
    bytes[12] !== 0x49 ||
    bytes[13] !== 0x48 ||
    bytes[14] !== 0x44 ||
    bytes[15] !== 0x52
  ) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width <= 0 || height <= 0) return null;
  return { format: 'png', mime: MIME_BY_FORMAT.png, width, height };
}

function detectJpeg(bytes: Uint8Array): DetectedImageInfo | null {
  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  const len = bytes.byteLength;
  while (offset + 2 <= len) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < len && bytes[offset] === 0xff) offset += 1;
    if (offset >= len) return null;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd8 || marker === 0xd9 || marker === 0xda) return null;
    if (offset + 2 > len) return null;
    const segLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segLength < 2 || offset + segLength > len) return null;
    if (isJpegSofMarker(marker)) {
      if (segLength < 7) return null;
      const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
      const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
      if (width <= 0 || height <= 0) return null;
      return { format: 'jpeg', mime: MIME_BY_FORMAT.jpeg, width, height };
    }
    offset += segLength;
  }
  return null;
}

function detectWebp(bytes: Uint8Array): DetectedImageInfo | null {
  if (bytes.byteLength < 25) return null;
  const ascii = (start: number, count: number) => {
    let out = '';
    for (let i = 0; i < count; i += 1) out += String.fromCharCode(bytes[start + i]);
    return out;
  };
  if (ascii(0, 4) !== 'RIFF' || ascii(8, 4) !== 'WEBP') return null;
  const chunk = ascii(12, 4);
  if (chunk === 'VP8X') {
    if (bytes.byteLength < 30) return null;
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    if (width <= 0 || height <= 0) return null;
    return { format: 'webp', mime: MIME_BY_FORMAT.webp, width, height };
  }
  if (chunk === 'VP8L') {
    if (bytes.byteLength < 25 || bytes[20] !== 0x2f) return null;
    const b0 = bytes[21];
    const b1 = bytes[22];
    const b2 = bytes[23];
    const b3 = bytes[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    if (width <= 0 || height <= 0) return null;
    return { format: 'webp', mime: MIME_BY_FORMAT.webp, width, height };
  }
  if (chunk === 'VP8 ') {
    if (bytes.byteLength < 30) return null;
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
    const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
    if (width <= 0 || height <= 0) return null;
    return { format: 'webp', mime: MIME_BY_FORMAT.webp, width, height };
  }
  return null;
}

/** Reads only image headers; never decodes pixel data. */
export function detectImageInfo(bytes: Uint8Array): DetectedImageInfo | null {
  return detectPng(bytes) ?? detectJpeg(bytes) ?? detectWebp(bytes);
}

export function normalizeMime(raw: string | null | undefined): string {
  return (raw || '').split(';')[0].trim().toLowerCase();
}

export function assertWithinAiLimits(width: number, height: number, label: string): void {
  if (
    width > AI_LIMITS.maxEdge ||
    height > AI_LIMITS.maxEdge ||
    width * height > AI_LIMITS.maxPixels
  ) {
    throw new ToolsError(
      TOOL_ERROR_CODES.IMAGE_DIMENSIONS_TOO_LARGE,
      413,
      `${label} is ${width}x${height}px. AI tools accept images up to ${AI_LIMITS.maxEdge}px per edge and 16 megapixels.`
    );
  }
}

export interface ParsedAiInput {
  bytes: Uint8Array;
  mime: AiInputMimeType;
  format: DetectedImageFormat;
  width: number;
  height: number;
}

export function parseAiInput(bytes: Uint8Array, declaredMimeRaw: string | null | undefined): ParsedAiInput {
  const declaredMime = normalizeMime(declaredMimeRaw);
  if (!(AI_INPUT_MIME_TYPES as readonly string[]).includes(declaredMime)) {
    throw new ToolsError(
      TOOL_ERROR_CODES.INVALID_FILE_TYPE,
      415,
      'AI tools accept PNG, JPEG, or WebP images only.'
    );
  }
  if (bytes.byteLength <= 0) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_INPUT, 400, 'The uploaded image is empty.');
  }
  const info = detectImageInfo(bytes);
  if (!info || info.mime !== declaredMime) {
    throw new ToolsError(
      TOOL_ERROR_CODES.INVALID_FILE_TYPE,
      415,
      'The image content does not match its declared PNG, JPEG, or WebP type.'
    );
  }
  assertWithinAiLimits(info.width, info.height, 'Input image');
  return {
    bytes,
    mime: declaredMime as AiInputMimeType,
    format: info.format,
    width: info.width,
    height: info.height,
  };
}

export function validateAiOutputImage(params: {
  bytes: Uint8Array;
  expectedFormat: AiEnhancementOutputFormat;
  expectedWidth: number;
  expectedHeight: number;
}): DetectedImageInfo {
  const { bytes, expectedFormat, expectedWidth, expectedHeight } = params;
  if (bytes.byteLength <= 0 || bytes.byteLength > AI_LIMITS.maxOutputBytes) {
    throw new ToolsError(
      TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
      502,
      'The AI provider returned an invalid image.'
    );
  }
  const info = detectImageInfo(bytes);
  const expectedDetected = FORMAT_BY_OUTPUT[expectedFormat];
  if (!info || info.format !== expectedDetected) {
    throw new ToolsError(
      TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
      502,
      'The AI provider returned an unexpected image format.'
    );
  }
  if (info.width !== expectedWidth || info.height !== expectedHeight) {
    throw new ToolsError(
      TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
      502,
      'The AI provider returned unexpected image dimensions.'
    );
  }
  return info;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(raw: string): Uint8Array | null {
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) return null;
  try {
    const binary = atob(cleaned);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function parseDataImageUri(raw: string): Uint8Array | null {
  const match = raw.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/i);
  if (!match) return null;
  return base64ToBytes(match[2]);
}
