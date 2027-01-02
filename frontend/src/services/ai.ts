import { ApiClientError, getApiBaseUrl } from '@/services/apiClient';

/**
 * Typed frontend client for the NYRVEN AI operations.
 *
 * The wire contract lives in `packages/tools-contract/src/index.ts`. The frontend does
 * not depend on that workspace package, so the types and constants below mirror the
 * published contract exactly. Every value that reaches the UI comes from the real
 * response: capabilities, binary bytes, `X-Nyrven-*` headers, and structured errors.
 */

export const AI_CONTRACT_VERSION = 1;
export const AI_MAX_EDGE = 4096;
export const AI_MAX_PIXELS = 16_000_000;
export const AI_MAX_INPUT_BYTES = 25 * 1024 * 1024;
export const AI_MAX_OUTPUT_BYTES = 50 * 1024 * 1024;

export interface AiLimits {
  maxEdge: number;
  maxPixels: number;
  maxInputBytes: number;
  maxOutputBytes: number;
}

export const AI_LIMITS: AiLimits = {
  maxEdge: AI_MAX_EDGE,
  maxPixels: AI_MAX_PIXELS,
  maxInputBytes: AI_MAX_INPUT_BYTES,
  maxOutputBytes: AI_MAX_OUTPUT_BYTES,
};

export const AI_OPERATION_IDS = ['background-removal', 'enhance'] as const;
export type AiOperationId = (typeof AI_OPERATION_IDS)[number];

export const AI_INPUT_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type AiInputMimeType = (typeof AI_INPUT_MIME_TYPES)[number];

export const AI_ENHANCEMENT_SCALES = [2, 4] as const;
export type AiEnhancementScale = (typeof AI_ENHANCEMENT_SCALES)[number];

export const AI_ENHANCEMENT_IMAGE_TYPES = ['photo', 'illustration'] as const;
export type AiEnhancementImageType = (typeof AI_ENHANCEMENT_IMAGE_TYPES)[number];

export const AI_ENHANCEMENT_OUTPUT_FORMATS = ['png', 'webp'] as const;
export type AiEnhancementOutputFormat = (typeof AI_ENHANCEMENT_OUTPUT_FORMATS)[number];

/** Approved Real-ESRGAN model matrix; mirrored from `@nyrven/tools-contract`. */
export const AI_ENHANCEMENT_MODELS = {
  scale2: 'RealESRGAN_x2plus',
  photo4x: 'RealESRGAN_x4plus',
  illustration4x: 'RealESRGAN_x4plus_anime_6B',
} as const;
export type AiEnhancementModel =
  (typeof AI_ENHANCEMENT_MODELS)[keyof typeof AI_ENHANCEMENT_MODELS];
export type AiEnhancementModelKey = keyof typeof AI_ENHANCEMENT_MODELS;

/**
 * Approved model matrix. Anime / illustration input is only supported at 4x;
 * 2x is photo-only. Unsupported combinations must never be submitted.
 */
export function isEnhancementCombinationSupported(
  scale: AiEnhancementScale,
  imageType: AiEnhancementImageType
): boolean {
  if (scale === 2) return imageType === 'photo';
  return true;
}

export function enhancementModelKey(
  scale: AiEnhancementScale,
  imageType: AiEnhancementImageType
): AiEnhancementModelKey | null {
  if (!isEnhancementCombinationSupported(scale, imageType)) return null;
  if (scale === 2) return 'scale2';
  return imageType === 'illustration' ? 'illustration4x' : 'photo4x';
}

export function resolveEnhancementModel(
  scale: AiEnhancementScale,
  imageType: AiEnhancementImageType
): AiEnhancementModel | null {
  const key = enhancementModelKey(scale, imageType);
  return key ? AI_ENHANCEMENT_MODELS[key] : null;
}

export interface AiEnhanceModelChoice {
  supported: boolean;
  modelKey: AiEnhancementModelKey | null;
  /** Approved model value when the combination is supported. */
  model: AiEnhancementModel | null;
  /** Model value advertised by the server capability for this combination. */
  advertisedModel: string | null;
  /** True only when the server capability advertises the approved scale/type/model. */
  available: boolean;
  message: string;
}

export function resolveEnhanceModelChoice(params: {
  scale: AiEnhancementScale;
  imageType: AiEnhancementImageType;
  capability: AiEnhanceCapability | null;
}): AiEnhanceModelChoice {
  const { scale, imageType, capability } = params;
  const modelKey = enhancementModelKey(scale, imageType);
  const model = modelKey ? AI_ENHANCEMENT_MODELS[modelKey] : null;
  if (!modelKey || !model) {
    return {
      supported: false,
      modelKey: null,
      model: null,
      advertisedModel: null,
      available: false,
      message:
        'Anime / Anime-style Illustration images support 4× enhancement only. Choose 4× or switch the image type to Photo / General Image.',
    };
  }
  const advertisedModel = capability?.models?.[modelKey] ?? null;
  if (!capability) {
    return {
      supported: true,
      modelKey,
      model,
      advertisedModel: null,
      available: false,
      message: 'AI enhancement capabilities are not loaded.',
    };
  }
  const scaleAdvertised = capability.scales.includes(scale);
  const imageTypeAdvertised = capability.imageTypes.includes(imageType);
  const modelAdvertised = advertisedModel === model;
  if (!scaleAdvertised || !imageTypeAdvertised || !modelAdvertised) {
    return {
      supported: true,
      modelKey,
      model,
      advertisedModel,
      available: false,
      message: !modelAdvertised
        ? `The server capability does not advertise the approved ${model} model for this selection.`
        : `The server capability does not support ${scale}× ${imageType} enhancement.`,
    };
  }
  return {
    supported: true,
    modelKey,
    model,
    advertisedModel,
    available: true,
    message: `${model} is available for ${scale}× ${imageType === 'illustration' ? 'anime / illustration' : 'photo / general'} images.`,
  };
}

/** Output formats supported by both the server capability and its output MIME list. */
export function resolveEnhanceOutputFormats(
  capability: AiEnhanceCapability | null
): AiEnhancementOutputFormat[] {
  if (!capability) return [];
  const mimes = capability.outputMimeTypes.map((value) => normalizeMime(value));
  return AI_ENHANCEMENT_OUTPUT_FORMATS.filter((format) => {
    if (!capability.outputFormats.includes(format)) return false;
    const mime = format === 'png' ? 'image/png' : 'image/webp';
    return mimes.includes(mime);
  });
}

export function resolveEnhanceOutputFormat(
  capability: AiEnhanceCapability | null,
  preferred: AiEnhancementOutputFormat
): AiEnhancementOutputFormat | null {
  const supported = resolveEnhanceOutputFormats(capability);
  if (supported.includes(preferred)) return preferred;
  return supported[0] ?? null;
}

export const AI_BACKGROUND_REMOVAL_MODEL = 'bria/rmbg-3.0';

export type AiCapabilityReason =
  | 'available'
  | 'disabled'
  | 'pricing_not_configured'
  | 'provider_not_configured';

export interface AiOperationCapability {
  operation: AiOperationId;
  toolId: string;
  available: boolean;
  reason: AiCapabilityReason;
  creditCost: number | null;
  model: string;
  inputMimeTypes: readonly string[];
  outputMimeTypes: readonly string[];
  limits: AiLimits;
}

export interface AiBackgroundRemovalCapability extends AiOperationCapability {
  operation: 'background-removal';
  model: typeof AI_BACKGROUND_REMOVAL_MODEL;
}

export interface AiEnhanceCapability extends AiOperationCapability {
  operation: 'enhance';
  models: Record<string, string>;
  scales: readonly AiEnhancementScale[];
  imageTypes: readonly AiEnhancementImageType[];
  outputFormats: readonly AiEnhancementOutputFormat[];
}

export interface AiCapabilitiesResponse {
  ok: true;
  contractVersion: number;
  limits: AiLimits;
  operations: {
    backgroundRemoval: AiBackgroundRemovalCapability;
    enhance: AiEnhanceCapability;
  };
}

export const AI_HEADER_NAMES = {
  operation: 'X-Nyrven-Operation',
  model: 'X-Nyrven-Model',
  inputWidth: 'X-Nyrven-Input-Width',
  inputHeight: 'X-Nyrven-Input-Height',
  outputWidth: 'X-Nyrven-Output-Width',
  outputHeight: 'X-Nyrven-Output-Height',
  outputFormat: 'X-Nyrven-Output-Format',
  creditCost: 'X-Nyrven-Credit-Cost',
  creditsCharged: 'X-Nyrven-Credits-Charged',
  walletSource: 'X-Nyrven-Wallet-Source',
  creditState: 'X-Nyrven-Credit-State',
  operationId: 'X-Nyrven-Operation-Id',
  replayed: 'X-Nyrven-Replayed',
  tiled: 'X-Nyrven-Tiled',
} as const;

export interface AiResponseMetadata {
  operation: AiOperationId;
  model: string;
  inputWidth: number;
  inputHeight: number;
  outputWidth: number;
  outputHeight: number;
  outputFormat: AiEnhancementOutputFormat;
  creditCost: number;
  creditsCharged: number;
  walletSource: string;
  creditState: string;
  operationId: string;
  replayed: boolean;
  tiled: boolean;
}

export interface AiBinaryResponse {
  blob: Blob;
  bytes: Uint8Array;
  mime: string;
  requestId: string | null;
  metadata: AiResponseMetadata;
}

export interface AiClientErrorParams {
  status: number;
  code: string;
  message: string;
  requestId?: string;
  retryable?: boolean;
  /** True when a retry should send the same Idempotency-Key (state was unknown). */
  reuseIdempotencyKey?: boolean;
}

export class AiClientError extends ApiClientError {
  readonly retryable: boolean;
  readonly reuseIdempotencyKey: boolean;

  constructor(params: AiClientErrorParams) {
    super({
      status: params.status,
      code: params.code,
      message: params.message,
      requestId: params.requestId,
    });
    this.name = 'AiClientError';
    this.retryable = params.retryable ?? false;
    this.reuseIdempotencyKey = params.reuseIdempotencyKey ?? false;
  }
}

/** Provider round-trips can be slow; the backend enforces its own shorter timeout. */
export const AI_REQUEST_TIMEOUT_MS = 180_000;
export const AI_CAPABILITIES_TIMEOUT_MS = 15_000;

const RETRYABLE_CODES = new Set([
  'AI_REQUEST_IN_PROGRESS',
  'AI_PROVIDER_TIMEOUT',
  'AI_PROVIDER_FAILED',
  'AI_RATE_LIMITED',
  'INTERNAL_ERROR',
  'AI_CLIENT_TIMEOUT',
  'AI_NETWORK_ERROR',
]);

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 504]);

const CAPABILITY_REASONS: readonly AiCapabilityReason[] = [
  'available',
  'disabled',
  'pricing_not_configured',
  'provider_not_configured',
];

function invalidBinary(message: string): AiClientError {
  return new AiClientError({
    status: 200,
    code: 'AI_INVALID_BINARY',
    message,
    retryable: true,
    // The server may have completed the operation, so replay with the same key
    // instead of risking a second charge.
    reuseIdempotencyKey: true,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeMime(value: string | null): string {
  if (!value) return '';
  const base = value.split(';')[0].trim().toLowerCase();
  return base === 'image/jpg' ? 'image/jpeg' : base;
}

function isCapabilityReason(value: unknown): value is AiCapabilityReason {
  return typeof value === 'string' && (CAPABILITY_REASONS as readonly string[]).includes(value);
}

function readLimits(value: unknown): AiLimits {
  if (!isRecord(value)) throw new Error('AI limits are missing.');
  const { maxEdge, maxPixels, maxInputBytes, maxOutputBytes } = value;
  if (
    typeof maxEdge !== 'number' ||
    typeof maxPixels !== 'number' ||
    typeof maxInputBytes !== 'number' ||
    typeof maxOutputBytes !== 'number'
  ) {
    throw new Error('AI limits are malformed.');
  }
  return { maxEdge, maxPixels, maxInputBytes, maxOutputBytes };
}

function readStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new Error(`${label} are malformed.`);
  }
  return value as string[];
}

function readOperationCapability(
  value: unknown,
  operation: AiOperationId
): AiOperationCapability {
  if (!isRecord(value)) throw new Error(`${operation} capability is missing.`);
  if (value.operation !== operation) throw new Error(`${operation} capability is malformed.`);
  if (!isCapabilityReason(value.reason)) throw new Error(`${operation} reason is malformed.`);
  if (typeof value.available !== 'boolean') throw new Error(`${operation} availability is malformed.`);
  if (typeof value.creditCost !== 'number' && value.creditCost !== null) {
    throw new Error(`${operation} credit cost is malformed.`);
  }
  if (typeof value.model !== 'string') throw new Error(`${operation} model is malformed.`);
  if (typeof value.toolId !== 'string') throw new Error(`${operation} tool id is malformed.`);

  const inputMimeTypes = readStringArray(value.inputMimeTypes, `${operation} input mime types`);
  const outputMimeTypes = readStringArray(value.outputMimeTypes, `${operation} output mime types`);

  return {
    operation,
    toolId: value.toolId,
    available: value.available,
    reason: value.reason,
    creditCost: value.creditCost,
    model: value.model,
    inputMimeTypes,
    outputMimeTypes,
    limits: readLimits(value.limits),
  };
}

export function parseAiCapabilities(payload: unknown): AiCapabilitiesResponse {
  if (!isRecord(payload)) throw new Error('AI capabilities response is not an object.');
  if (payload.ok !== true) throw new Error('AI capabilities response is not ok.');
  if (typeof payload.contractVersion !== 'number') {
    throw new Error('AI contract version is missing.');
  }
  if (!isRecord(payload.operations)) throw new Error('AI operations are missing.');

  const backgroundRemoval = readOperationCapability(
    payload.operations.backgroundRemoval,
    'background-removal'
  ) as AiBackgroundRemovalCapability;

  const enhanceRaw = payload.operations.enhance;
  const enhanceBase = readOperationCapability(enhanceRaw, 'enhance');
  if (!isRecord(enhanceRaw)) throw new Error('enhance capability is missing.');
  if (!isRecord(enhanceRaw.models)) throw new Error('enhance models are malformed.');
  const models: Record<string, string> = {};
  for (const [key, model] of Object.entries(enhanceRaw.models)) {
    if (typeof model !== 'string') throw new Error('enhance models are malformed.');
    models[key] = model;
  }
  const scales = enhanceRaw.scales;
  if (
    !Array.isArray(scales) ||
    scales.some((scale) => scale !== 2 && scale !== 4)
  ) {
    throw new Error('enhance scales are malformed.');
  }
  const imageTypes = readStringArray(enhanceRaw.imageTypes, 'enhance image types');
  if (imageTypes.some((value) => value !== 'photo' && value !== 'illustration')) {
    throw new Error('enhance image types are malformed.');
  }
  const outputFormats = readStringArray(enhanceRaw.outputFormats, 'enhance output formats');
  if (outputFormats.some((value) => value !== 'png' && value !== 'webp')) {
    throw new Error('enhance output formats are malformed.');
  }

  const enhance: AiEnhanceCapability = {
    ...enhanceBase,
    operation: 'enhance',
    models,
    scales: scales as AiEnhancementScale[],
    imageTypes: imageTypes as AiEnhancementImageType[],
    outputFormats: outputFormats as AiEnhancementOutputFormat[],
  };

  return {
    ok: true,
    contractVersion: payload.contractVersion,
    limits: readLimits(payload.limits),
    operations: { backgroundRemoval, enhance },
  };
}

/* ── Structured error parsing ─────────────────────────────────────────────── */

export interface AiErrorDetails {
  code: string;
  message: string;
  requestId?: string;
  retryable: boolean;
}

export function isRetryableAiError(code: string, status: number): boolean {
  if (RETRYABLE_CODES.has(code)) return true;
  return RETRYABLE_STATUSES.has(status);
}

export function parseAiErrorPayload(payload: unknown, status: number): AiErrorDetails {
  let code = status >= 500 ? 'INTERNAL_ERROR' : 'AI_REQUEST_FAILED';
  let message =
    status >= 500
      ? 'The AI service could not complete this request.'
      : 'The AI request was rejected.';
  let requestId: string | undefined;

  if (isRecord(payload)) {
    if (typeof payload.requestId === 'string' && payload.requestId.trim()) {
      requestId = payload.requestId.trim();
    }
    const error = payload.error;
    if (isRecord(error)) {
      if (typeof error.code === 'string' && error.code.trim()) code = error.code.trim();
      if (typeof error.message === 'string' && error.message.trim()) message = error.message.trim();
    } else if (typeof payload.code === 'string' && payload.code.trim()) {
      code = payload.code.trim();
      if (typeof payload.message === 'string' && payload.message.trim()) {
        message = payload.message.trim();
      }
    }
  }

  return { code, message, requestId, retryable: isRetryableAiError(code, status) };
}

/* ── Response metadata headers ────────────────────────────────────────────── */

function requiredHeader(headers: Headers, name: string): string {
  const value = headers.get(name);
  if (value === null || value.trim() === '') {
    throw invalidBinary(`The AI response is missing the ${name} header.`);
  }
  return value.trim();
}

function integerHeader(headers: Headers, name: string, minimum: number): number {
  const raw = requiredHeader(headers, name);
  if (!/^\d+$/.test(raw)) {
    throw invalidBinary(`The AI response header ${name} is not a whole number.`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw invalidBinary(`The AI response header ${name} is out of range.`);
  }
  return value;
}

function booleanHeader(headers: Headers, name: string): boolean {
  const raw = headers.get(name);
  if (raw === null) return false;
  const value = raw.trim().toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw invalidBinary(`The AI response header ${name} is not a boolean.`);
}

export interface ParseAiMetadataOptions {
  expectedOperation?: AiOperationId;
  expectedOutputFormat?: AiEnhancementOutputFormat;
  expectedModel?: string;
  expectedInputWidth?: number;
  expectedInputHeight?: number;
  expectedWidth?: number;
  expectedHeight?: number;
}

export function parseAiResponseMetadata(
  headers: Headers,
  options: ParseAiMetadataOptions = {}
): AiResponseMetadata {
  const operation = requiredHeader(headers, AI_HEADER_NAMES.operation);
  if (operation !== 'background-removal' && operation !== 'enhance') {
    throw invalidBinary('The AI response reports an unknown operation.');
  }
  if (options.expectedOperation && operation !== options.expectedOperation) {
    throw invalidBinary('The AI response operation does not match the request.');
  }

  const outputFormat = requiredHeader(headers, AI_HEADER_NAMES.outputFormat).toLowerCase();
  if (outputFormat !== 'png' && outputFormat !== 'webp') {
    throw invalidBinary('The AI response reports an unknown output format.');
  }
  if (options.expectedOutputFormat && outputFormat !== options.expectedOutputFormat) {
    throw invalidBinary('The AI response format does not match the request.');
  }

  const model = requiredHeader(headers, AI_HEADER_NAMES.model);
  if (options.expectedModel && model !== options.expectedModel) {
    throw invalidBinary('The AI response model does not match the request.');
  }
  const inputWidth = integerHeader(headers, AI_HEADER_NAMES.inputWidth, 1);
  const inputHeight = integerHeader(headers, AI_HEADER_NAMES.inputHeight, 1);
  const outputWidth = integerHeader(headers, AI_HEADER_NAMES.outputWidth, 1);
  const outputHeight = integerHeader(headers, AI_HEADER_NAMES.outputHeight, 1);
  const creditCost = integerHeader(headers, AI_HEADER_NAMES.creditCost, 0);
  const creditsCharged = integerHeader(headers, AI_HEADER_NAMES.creditsCharged, 0);
  const walletSource = requiredHeader(headers, AI_HEADER_NAMES.walletSource);
  const creditState = requiredHeader(headers, AI_HEADER_NAMES.creditState);
  const operationId = requiredHeader(headers, AI_HEADER_NAMES.operationId);

  if (options.expectedInputWidth !== undefined && inputWidth !== options.expectedInputWidth) {
    throw invalidBinary('The AI input width does not match the submitted image.');
  }
  if (options.expectedInputHeight !== undefined && inputHeight !== options.expectedInputHeight) {
    throw invalidBinary('The AI input height does not match the submitted image.');
  }
  if (options.expectedWidth !== undefined && outputWidth !== options.expectedWidth) {
    throw invalidBinary('The AI output width does not match the submitted image.');
  }
  if (options.expectedHeight !== undefined && outputHeight !== options.expectedHeight) {
    throw invalidBinary('The AI output height does not match the submitted image.');
  }

  return {
    operation,
    model,
    inputWidth,
    inputHeight,
    outputWidth,
    outputHeight,
    outputFormat,
    creditCost,
    creditsCharged,
    walletSource,
    creditState,
    operationId,
    replayed: booleanHeader(headers, AI_HEADER_NAMES.replayed),
    tiled: booleanHeader(headers, AI_HEADER_NAMES.tiled),
  };
}

/* ── Binary signature checks ──────────────────────────────────────────────── */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export interface ImageDimensions {
  width: number;
  height: number;
}

export function inspectPngDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.byteLength < 24) return null;
  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (bytes[index] !== PNG_SIGNATURE[index]) return null;
  }
  const chunkLength =
    ((bytes[8] << 24) | (bytes[9] << 16) | (bytes[10] << 8) | bytes[11]) >>> 0;
  if (chunkLength < 13) return null;
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) {
    return null;
  }
  const width = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
  const height = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
  if (width === 0 || height === 0) return null;
  return { width, height };
}

function asciiAt(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

export function isJpegBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  );
}

export function isWebpBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 16) return false;
  return asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP';
}

export function inspectJpegDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (!isJpegBytes(bytes)) return null;
  let offset = 2;
  while (offset + 3 < bytes.byteLength) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    let marker = bytes[offset + 1];
    while (marker === 0xff && offset + 2 < bytes.byteLength) {
      offset += 1;
      marker = bytes[offset + 1];
    }
    offset += 2;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd8 || marker === 0xd9 || marker === 0xda) break;
    if (offset + 2 > bytes.byteLength) return null;
    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > bytes.byteLength) return null;
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof) {
      if (segmentLength < 7) return null;
      const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
      const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
      if (width === 0 || height === 0) return null;
      return { width, height };
    }
    offset += segmentLength;
  }
  return null;
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

export function inspectWebpDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (!isWebpBytes(bytes) || bytes.byteLength < 20) return null;
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const fourcc = asciiAt(bytes, offset, 4);
    const size = readUint32LE(bytes, offset + 4);
    const data = offset + 8;
    if (data + size > bytes.byteLength) return null;

    if (fourcc === 'VP8X') {
      if (size < 10) return null;
      const width = 1 + readUint24LE(bytes, data + 4);
      const height = 1 + readUint24LE(bytes, data + 7);
      if (width < 1 || height < 1) return null;
      return { width, height };
    }
    if (fourcc === 'VP8 ') {
      if (size < 10) return null;
      if (bytes[data + 3] !== 0x9d || bytes[data + 4] !== 0x01 || bytes[data + 5] !== 0x2a) {
        return null;
      }
      const width = readUint16LE(bytes, data + 6) & 0x3fff;
      const height = readUint16LE(bytes, data + 8) & 0x3fff;
      if (width < 1 || height < 1) return null;
      return { width, height };
    }
    if (fourcc === 'VP8L') {
      if (size < 5 || bytes[data] !== 0x2f) return null;
      const b1 = bytes[data + 1];
      const b2 = bytes[data + 2];
      const b3 = bytes[data + 3];
      const b4 = bytes[data + 4];
      const width = 1 + ((b1 | (b2 << 8)) & 0x3fff);
      const height = 1 + (((b2 >> 6) | (b3 << 2) | (b4 << 10)) & 0x3fff);
      if (width < 1 || height < 1) return null;
      return { width, height };
    }
    offset = data + size + (size & 1);
  }
  return null;
}

export type AiImageFormat = 'png' | 'jpeg' | 'webp';

export interface DetectedAiImage extends ImageDimensions {
  format: AiImageFormat;
  mime: AiInputMimeType;
}

export function detectImageFormat(bytes: Uint8Array): AiImageFormat | null {
  if (bytes.byteLength >= PNG_SIGNATURE.length) {
    let isPng = true;
    for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
      if (bytes[index] !== PNG_SIGNATURE[index]) {
        isPng = false;
        break;
      }
    }
    if (isPng) return 'png';
  }
  if (isJpegBytes(bytes)) return 'jpeg';
  if (isWebpBytes(bytes)) return 'webp';
  return null;
}

export function detectAiImage(bytes: Uint8Array): DetectedAiImage | null {
  const format = detectImageFormat(bytes);
  if (!format) return null;
  const dims =
    format === 'png'
      ? inspectPngDimensions(bytes)
      : format === 'jpeg'
        ? inspectJpegDimensions(bytes)
        : inspectWebpDimensions(bytes);
  if (!dims) return null;
  const mime: AiInputMimeType =
    format === 'png' ? 'image/png' : format === 'jpeg' ? 'image/jpeg' : 'image/webp';
  return { format, mime, width: dims.width, height: dims.height };
}

export function inspectImageDimensions(
  mime: string,
  bytes: Uint8Array
): ImageDimensions | null {
  const normalized = normalizeMime(mime);
  if (normalized === 'image/png') return inspectPngDimensions(bytes);
  if (normalized === 'image/jpeg') return inspectJpegDimensions(bytes);
  if (normalized === 'image/webp') return inspectWebpDimensions(bytes);
  return null;
}

function validateBinaryOutput(
  mime: string,
  bytes: Uint8Array,
  metadata: AiResponseMetadata
): ImageDimensions | null {
  if (bytes.byteLength === 0) throw invalidBinary('The AI response body is empty.');
  if (bytes.byteLength > AI_MAX_OUTPUT_BYTES) {
    throw invalidBinary('The AI response is larger than the 50 MB output limit.');
  }

  if (mime === 'image/png') {
    const dims = inspectPngDimensions(bytes);
    if (!dims) throw invalidBinary('The AI response is not a valid PNG image.');
    if (dims.width !== metadata.outputWidth || dims.height !== metadata.outputHeight) {
      throw invalidBinary('The AI image dimensions do not match its metadata headers.');
    }
    return dims;
  }

  if (mime === 'image/webp') {
    if (!isWebpBytes(bytes)) throw invalidBinary('The AI response is not a valid WebP image.');
    const dims = inspectWebpDimensions(bytes);
    if (!dims) throw invalidBinary('The AI response is not a valid WebP image.');
    if (dims.width !== metadata.outputWidth || dims.height !== metadata.outputHeight) {
      throw invalidBinary('The AI image dimensions do not match its metadata headers.');
    }
    return dims;
  }

  throw invalidBinary('The AI response is not a supported image type.');
}

/* ── Capabilities request ─────────────────────────────────────────────────── */

export interface AiRequestContext {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

interface TimedFetchResult {
  response: Response;
}

async function timedFetch(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal: AbortSignal | undefined,
  timeoutMessage: string
): Promise<TimedFetchResult> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new AiClientError({
        status: 0,
        code: 'AI_CLIENT_ABORTED',
        message: 'The AI request was cancelled.',
      });
    }
    externalSignal.addEventListener('abort', onAbort);
  }

  try {
    const response = await fetchImpl(url, { ...init, signal: controller.signal });
    return { response };
  } catch (error) {
    if (timedOut) {
      throw new AiClientError({
        status: 0,
        code: 'AI_CLIENT_TIMEOUT',
        message: timeoutMessage,
        retryable: true,
        reuseIdempotencyKey: true,
      });
    }
    if (externalSignal?.aborted) {
      throw new AiClientError({
        status: 0,
        code: 'AI_CLIENT_ABORTED',
        message: 'The AI request was cancelled.',
      });
    }
    throw new AiClientError({
      status: 0,
      code: 'AI_NETWORK_ERROR',
      message:
        error instanceof Error && error.message
          ? `Could not reach the AI service: ${error.message}`
          : 'Could not reach the AI service.',
      retryable: true,
      reuseIdempotencyKey: true,
    });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

export async function getAiCapabilities(
  context: AiRequestContext = {}
): Promise<AiCapabilitiesResponse> {
  const fetchImpl = context.fetchImpl ?? fetch;
  const baseUrl = (context.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');
  const { response } = await timedFetch(
    fetchImpl,
    `${baseUrl}/api/tools/ai/capabilities`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    },
    context.timeoutMs ?? AI_CAPABILITIES_TIMEOUT_MS,
    context.signal,
    'The AI capabilities request timed out.'
  );

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }
    const details = parseAiErrorPayload(payload, response.status);
    throw new AiClientError({
      ...details,
      status: response.status,
      requestId: details.requestId ?? response.headers.get('X-Request-Id') ?? undefined,
    });
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AiClientError({
      status: response.status,
      code: 'AI_INVALID_CAPABILITIES',
      message: 'The AI capabilities response could not be read.',
    });
  }

  try {
    return parseAiCapabilities(payload);
  } catch (error) {
    throw new AiClientError({
      status: response.status,
      code: 'AI_INVALID_CAPABILITIES',
      message:
        error instanceof Error
          ? `The AI capabilities response is malformed: ${error.message}`
          : 'The AI capabilities response is malformed.',
    });
  }
}

/* ── Binary operation requests ────────────────────────────────────────────── */

interface BinaryRequestParams extends AiRequestContext {
  path: string;
  body: Blob;
  bearerToken: string;
  idempotencyKey?: string | null;
  expectedOperation: AiOperationId;
  expectedOutputFormat: AiEnhancementOutputFormat;
  expectedModel?: string;
  expectedInputWidth?: number;
  expectedInputHeight?: number;
  expectedWidth?: number;
  expectedHeight?: number;
}

async function requestAiBinary(params: BinaryRequestParams): Promise<AiBinaryResponse> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const baseUrl = (params.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');
  const headers: Record<string, string> = {
    Accept: 'image/png, image/webp, application/json',
    Authorization: `Bearer ${params.bearerToken}`,
    'Content-Type': params.body.type || 'image/png',
  };
  if (params.idempotencyKey) headers['Idempotency-Key'] = params.idempotencyKey;

  const { response } = await timedFetch(
    fetchImpl,
    `${baseUrl}${params.path}`,
    {
      method: 'POST',
      headers,
      body: params.body,
      cache: 'no-store',
    },
    params.timeoutMs ?? AI_REQUEST_TIMEOUT_MS,
    params.signal,
    'The AI request timed out before the provider answered.'
  );

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }
    const details = parseAiErrorPayload(payload, response.status);
    throw new AiClientError({
      ...details,
      status: response.status,
      requestId: details.requestId ?? response.headers.get('X-Request-Id') ?? undefined,
      reuseIdempotencyKey: details.code === 'AI_REQUEST_IN_PROGRESS',
    });
  }

  const mime = normalizeMime(response.headers.get('Content-Type'));
  const bytes = new Uint8Array(await response.arrayBuffer());
  const requestId = response.headers.get('X-Request-Id');
  const metadata = parseAiResponseMetadata(response.headers, {
    expectedOperation: params.expectedOperation,
    expectedOutputFormat: params.expectedOutputFormat,
    expectedModel: params.expectedModel,
    expectedInputWidth: params.expectedInputWidth,
    expectedInputHeight: params.expectedInputHeight,
    expectedWidth: params.expectedWidth,
    expectedHeight: params.expectedHeight,
  });
  const expectedMime = metadata.outputFormat === 'png' ? 'image/png' : 'image/webp';
  if (mime !== expectedMime) {
    throw invalidBinary('The AI response content type does not match its metadata.');
  }
  validateBinaryOutput(mime, bytes, metadata);

  return {
    blob: new Blob([bytes], { type: mime }),
    bytes,
    mime,
    requestId: requestId?.trim() || null,
    metadata,
  };
}

export interface BackgroundRemovalRequest {
  body: Blob;
  bearerToken: string;
  idempotencyKey?: string | null;
  inputWidth: number;
  inputHeight: number;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function requestBackgroundRemoval(
  request: BackgroundRemovalRequest
): Promise<AiBinaryResponse> {
  return requestAiBinary({
    path: '/api/tools/ai/background-removal',
    body: request.body,
    bearerToken: request.bearerToken,
    idempotencyKey: request.idempotencyKey,
    expectedOperation: 'background-removal',
    expectedOutputFormat: 'png',
    expectedWidth: request.inputWidth,
    expectedHeight: request.inputHeight,
    fetchImpl: request.fetchImpl,
    baseUrl: request.baseUrl,
    signal: request.signal,
    timeoutMs: request.timeoutMs,
  });
}

export interface EnhanceRequest {
  body: Blob;
  bearerToken: string;
  idempotencyKey?: string | null;
  scale: AiEnhancementScale;
  imageType: AiEnhancementImageType;
  outputFormat: AiEnhancementOutputFormat;
  inputWidth: number;
  inputHeight: number;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function requestEnhance(request: EnhanceRequest): Promise<AiBinaryResponse> {
  if (!isEnhancementCombinationSupported(request.scale, request.imageType)) {
    throw new AiClientError({
      status: 400,
      code: 'INVALID_REQUEST',
      message:
        'Anime / illustration images are only supported at 4x. Choose 4x or switch the image type to photo.',
    });
  }
  if (
    !Number.isSafeInteger(request.inputWidth) ||
    !Number.isSafeInteger(request.inputHeight) ||
    request.inputWidth < 1 ||
    request.inputHeight < 1
  ) {
    throw new AiClientError({
      status: 400,
      code: 'INVALID_REQUEST',
      message: 'The input image dimensions are invalid.',
    });
  }
  const model = resolveEnhancementModel(request.scale, request.imageType);
  if (!model) {
    throw new AiClientError({
      status: 400,
      code: 'INVALID_REQUEST',
      message: 'The selected scale and image type are not supported.',
    });
  }
  const query = new URLSearchParams({
    scale: String(request.scale),
    imageType: request.imageType,
    outputFormat: request.outputFormat,
  });
  return requestAiBinary({
    path: `/api/tools/ai/enhance?${query.toString()}`,
    body: request.body,
    bearerToken: request.bearerToken,
    idempotencyKey: request.idempotencyKey,
    expectedOperation: 'enhance',
    expectedOutputFormat: request.outputFormat,
    expectedModel: model,
    expectedInputWidth: request.inputWidth,
    expectedInputHeight: request.inputHeight,
    expectedWidth: request.inputWidth * request.scale,
    expectedHeight: request.inputHeight * request.scale,
    fetchImpl: request.fetchImpl,
    baseUrl: request.baseUrl,
    signal: request.signal,
    timeoutMs: request.timeoutMs,
  });
}

/* ── Input validation ─────────────────────────────────────────────────────── */

const EXTENSION_MIME: Record<string, AiInputMimeType> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

/**
 * The browser sometimes reports an empty or non-standard MIME type. Fall back to the
 * filename extension, but never claim a type the AI contract does not accept.
 */
export function resolveDeclaredAiMime(
  fileName: string,
  declaredMime: string | null
): string | null {
  const normalized = normalizeMime(declaredMime);
  if ((AI_INPUT_MIME_TYPES as readonly string[]).includes(normalized)) return normalized;
  const extension = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (extension && EXTENSION_MIME[extension]) return EXTENSION_MIME[extension];
  return normalized || null;
}

export type AiInputProblem =
  | 'empty'
  | 'unsupported_type'
  | 'too_large_bytes'
  | 'too_large_dimensions';

export type AiInputValidation =
  | { ok: true }
  | { ok: false; problem: AiInputProblem; message: string };

export function validateAiInput(params: {
  mime: string | null;
  /** Encoded body size. Pass null while only the decoded preview is known. */
  byteLength: number | null;
  width: number;
  height: number;
  capability: AiBackgroundRemovalCapability | null;
}): AiInputValidation {
  const { capability } = params;
  const limits = capability?.limits ?? AI_LIMITS;
  const allowed = (capability?.inputMimeTypes ?? AI_INPUT_MIME_TYPES).map((value) =>
    normalizeMime(value)
  );
  const mime = normalizeMime(params.mime);

  if (params.byteLength !== null) {
    if (!Number.isFinite(params.byteLength) || params.byteLength <= 0) {
      return { ok: false, problem: 'empty', message: 'The image is empty.' };
    }
    if (params.byteLength > limits.maxInputBytes) {
      return {
        ok: false,
        problem: 'too_large_bytes',
        message: `The image is larger than the ${Math.round(
          limits.maxInputBytes / (1024 * 1024)
        )} MB AI limit.`,
      };
    }
  }

  if (!mime || !allowed.includes(mime)) {
    return {
      ok: false,
      problem: 'unsupported_type',
      message: `AI background removal accepts ${allowed.join(', ')}. Convert the image first.`,
    };
  }
  if (
    !Number.isFinite(params.width) ||
    !Number.isFinite(params.height) ||
    params.width < 1 ||
    params.height < 1
  ) {
    return { ok: false, problem: 'empty', message: 'The image has no pixels.' };
  }
  if (
    params.width > limits.maxEdge ||
    params.height > limits.maxEdge ||
    params.width * params.height > limits.maxPixels
  ) {
    return {
      ok: false,
      problem: 'too_large_dimensions',
      message: `AI background removal accepts up to ${limits.maxEdge}px per edge and ${(
        limits.maxPixels / 1_000_000
      ).toFixed(0)} megapixels.`,
    };
  }
  return { ok: true };
}

/* ── Capability gating ────────────────────────────────────────────────────── */

export type AiCapabilityGateKind =
  | 'loading'
  | 'available'
  | 'disabled'
  | 'pricing_not_configured'
  | 'provider_not_configured'
  | 'provider_unavailable'
  | 'unsupported_input';

export interface AiCapabilityGate {
  kind: AiCapabilityGateKind;
  reason?: AiCapabilityReason;
  message: string;
  capability: AiBackgroundRemovalCapability | null;
}

export function resolveBackgroundRemovalGate(params: {
  capability: AiBackgroundRemovalCapability | null;
  loading: boolean;
  error: string | null;
  input: {
    mime: string | null;
    byteLength: number | null;
    width: number;
    height: number;
  } | null;
}): AiCapabilityGate {
  const { capability, loading, error, input } = params;

  if (loading || (!capability && !error)) {
    return {
      kind: 'loading',
      message: 'Checking whether AI background removal is available…',
      capability: null,
    };
  }

  if (error || !capability) {
    return {
      kind: 'provider_unavailable',
      message:
        error ||
        'The AI service could not be reached, so AI background removal is unavailable right now.',
      capability: capability ?? null,
    };
  }

  switch (capability.reason) {
    case 'disabled':
      return {
        kind: 'disabled',
        reason: capability.reason,
        message: 'AI background removal is currently disabled. Local Color Key still works.',
        capability,
      };
    case 'pricing_not_configured':
      return {
        kind: 'pricing_not_configured',
        reason: capability.reason,
        message:
          'AI background removal is waiting for credit pricing to be configured. No AI request can run yet.',
        capability,
      };
    case 'provider_not_configured':
      return {
        kind: 'provider_not_configured',
        reason: capability.reason,
        message:
          'AI background removal is waiting for an inference provider to be configured. No AI request can run yet.',
        capability,
      };
    case 'available':
    default:
      break;
  }

  if (input) {
    const validation = validateAiInput({ ...input, capability });
    if (!validation.ok) {
      return {
        kind: 'unsupported_input',
        reason: capability.reason,
        message: validation.message,
        capability,
      };
    }
  }

  return {
    kind: 'available',
    reason: capability.reason,
    message: 'AI background removal is available. Review the disclosure before sending an image.',
    capability,
  };
}

/* ── Idempotency planning ─────────────────────────────────────────────────── */

export type AiIdempotencyOutcome = 'unknown' | 'in_progress' | 'settled' | 'failed';

export interface AiIdempotencyState {
  key: string;
  signature: string;
  outcome: AiIdempotencyOutcome;
}

export function createAiIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function planAiRequestKey(params: {
  previous: AiIdempotencyState | null;
  signature: string;
  createKey?: () => string;
}): { key: string; reuse: boolean; state: AiIdempotencyState } {
  const createKey = params.createKey ?? createAiIdempotencyKey;
  const previous = params.previous;
  // Reuse whenever the previous attempt's final state is unknown: it may still be
  // running, or the charge may already have been reserved. A new key is only safe once
  // the previous operation is known to be settled or failed, or the input changed.
  const canReuse =
    previous !== null &&
    previous.signature === params.signature &&
    (previous.outcome === 'unknown' || previous.outcome === 'in_progress');

  if (canReuse && previous) {
    return {
      key: previous.key,
      reuse: true,
      state: { ...previous, outcome: previous.outcome },
    };
  }

  const key = createKey();
  return {
    key,
    reuse: false,
    state: { key, signature: params.signature, outcome: 'unknown' },
  };
}

/* ── Consent storage ──────────────────────────────────────────────────────── */

export const AI_CONSENT_STORAGE_KEY = 'nyrven.ai.background-removal.consent.v1';
export const AI_CONSENT_POLICY_VERSION = 1;

export interface AiConsentStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AiConsentRecord {
  version: typeof AI_CONSENT_POLICY_VERSION;
  operation: 'background-removal';
  acceptedAt: string;
}

export function getAiConsentStorage(): AiConsentStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readAiConsent(storage: AiConsentStorage | null): AiConsentRecord | null {
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(AI_CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.version !== AI_CONSENT_POLICY_VERSION) return null;
    if (parsed.operation !== 'background-removal') return null;
    if (typeof parsed.acceptedAt !== 'string' || !parsed.acceptedAt) return null;
    return {
      version: AI_CONSENT_POLICY_VERSION,
      operation: 'background-removal',
      acceptedAt: parsed.acceptedAt,
    };
  } catch {
    return null;
  }
}

export function hasAiConsent(storage: AiConsentStorage | null): boolean {
  return readAiConsent(storage) !== null;
}

export function grantAiConsent(
  storage: AiConsentStorage | null,
  acceptedAt: string = new Date().toISOString()
): AiConsentRecord | null {
  if (!storage) return null;
  const record: AiConsentRecord = {
    version: AI_CONSENT_POLICY_VERSION,
    operation: 'background-removal',
    acceptedAt,
  };
  try {
    storage.setItem(AI_CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    return null;
  }
  return record;
}

export function revokeAiConsent(storage: AiConsentStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(AI_CONSENT_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private modes; the in-memory state is still reset.
  }
}

/* ── Image Enhancer input validation + output preflight ───────────────────── */

export type AiEnhanceInputProblem =
  | 'empty'
  | 'unsupported_type'
  | 'invalid_image'
  | 'mime_mismatch'
  | 'too_large_bytes'
  | 'too_large_dimensions';

export interface ValidEnhanceInput {
  mime: AiInputMimeType;
  format: AiImageFormat;
  width: number;
  height: number;
  byteLength: number;
}

export type AiEnhanceInputValidation =
  | ({ ok: true } & ValidEnhanceInput)
  | { ok: false; problem: AiEnhanceInputProblem; message: string };

export function validateEnhanceInput(params: {
  mime: string | null;
  bytes: Uint8Array;
  capability: AiEnhanceCapability | null;
}): AiEnhanceInputValidation {
  const { bytes, capability } = params;
  const limits = capability?.limits ?? AI_LIMITS;
  const allowed = (capability?.inputMimeTypes ?? AI_INPUT_MIME_TYPES).map((value) =>
    normalizeMime(value)
  );
  const mime = normalizeMime(params.mime);

  if (!bytes || bytes.byteLength === 0) {
    return { ok: false, problem: 'empty', message: 'The image is empty.' };
  }
  if (
    !mime ||
    !allowed.includes(mime) ||
    !(AI_INPUT_MIME_TYPES as readonly string[]).includes(mime)
  ) {
    return {
      ok: false,
      problem: 'unsupported_type',
      message: `AI image enhancement accepts ${allowed.join(', ')}. Convert the image first.`,
    };
  }
  if (bytes.byteLength > limits.maxInputBytes) {
    return {
      ok: false,
      problem: 'too_large_bytes',
      message: `The image is larger than the ${Math.round(
        limits.maxInputBytes / (1024 * 1024)
      )} MB AI limit.`,
    };
  }
  const detected = detectAiImage(bytes);
  if (!detected) {
    return {
      ok: false,
      problem: 'invalid_image',
      message: 'The file is not a valid PNG, JPEG, or WebP image.',
    };
  }
  if (detected.mime !== mime) {
    return {
      ok: false,
      problem: 'mime_mismatch',
      message: `The file contents are ${detected.mime}, which does not match the declared type ${mime}.`,
    };
  }
  if (
    detected.width > limits.maxEdge ||
    detected.height > limits.maxEdge ||
    detected.width * detected.height > limits.maxPixels
  ) {
    return {
      ok: false,
      problem: 'too_large_dimensions',
      message: `AI image enhancement accepts up to ${limits.maxEdge}px per edge and ${(
        limits.maxPixels / 1_000_000
      ).toFixed(0)} megapixels.`,
    };
  }
  return {
    ok: true,
    mime: detected.mime,
    format: detected.format,
    width: detected.width,
    height: detected.height,
    byteLength: bytes.byteLength,
  };
}

export interface AiEnhanceOutputPreflight {
  width: number;
  height: number;
  pixels: number;
  withinLimits: boolean;
  exceeded: 'invalid_input' | 'edge' | 'pixels' | null;
  maxEdge: number;
  maxPixels: number;
  message: string | null;
}

export function preflightEnhanceOutput(params: {
  inputWidth: number;
  inputHeight: number;
  scale: AiEnhancementScale;
  limits?: AiLimits | null;
}): AiEnhanceOutputPreflight {
  const limits = params.limits ?? AI_LIMITS;
  const { inputWidth, inputHeight, scale } = params;
  if (
    !Number.isFinite(inputWidth) ||
    !Number.isFinite(inputHeight) ||
    !Number.isFinite(scale) ||
    inputWidth < 1 ||
    inputHeight < 1 ||
    scale < 1
  ) {
    return {
      width: 0,
      height: 0,
      pixels: 0,
      withinLimits: false,
      exceeded: 'invalid_input',
      maxEdge: limits.maxEdge,
      maxPixels: limits.maxPixels,
      message: 'The input dimensions are invalid.',
    };
  }
  const width = inputWidth * scale;
  const height = inputHeight * scale;
  const pixels = width * height;
  const exceeded: AiEnhanceOutputPreflight['exceeded'] =
    width > limits.maxEdge || height > limits.maxEdge
      ? 'edge'
      : pixels > limits.maxPixels
        ? 'pixels'
        : null;
  return {
    width,
    height,
    pixels,
    withinLimits: exceeded === null,
    exceeded,
    maxEdge: limits.maxEdge,
    maxPixels: limits.maxPixels,
    message:
      exceeded === 'edge'
        ? `The ${scale}× output would be ${width} × ${height} px, exceeding the ${limits.maxEdge}px per-edge AI limit.`
        : exceeded === 'pixels'
          ? `The ${scale}× output would be ${width} × ${height} px (${(
              pixels / 1_000_000
            ).toFixed(1)} MP), exceeding the ${(limits.maxPixels / 1_000_000).toFixed(
              0
            )} MP AI limit.`
          : null,
  };
}

/* ── Image Enhancer capability gating ─────────────────────────────────────── */

export type AiEnhanceGateKind =
  | 'loading'
  | 'available'
  | 'disabled'
  | 'pricing_not_configured'
  | 'provider_not_configured'
  | 'provider_unavailable'
  | 'unsupported_input'
  | 'model_unavailable'
  | 'output_too_large';

export interface AiEnhanceGate {
  kind: AiEnhanceGateKind;
  reason?: AiCapabilityReason;
  message: string;
  capability: AiEnhanceCapability | null;
  model: AiEnhancementModel | null;
  modelKey: AiEnhancementModelKey | null;
  input: ValidEnhanceInput | null;
  output: AiEnhanceOutputPreflight | null;
}

export function resolveEnhanceGate(params: {
  capability: AiEnhanceCapability | null;
  loading: boolean;
  error: string | null;
  input: { mime: string | null; bytes: Uint8Array } | null;
  scale: AiEnhancementScale;
  imageType: AiEnhancementImageType;
  outputFormat: AiEnhancementOutputFormat;
}): AiEnhanceGate {
  const { capability, loading, error, input, scale, imageType, outputFormat } = params;
  const choice = resolveEnhanceModelChoice({ scale, imageType, capability });
  const base = {
    capability,
    model: choice.model,
    modelKey: choice.modelKey,
    input: null,
    output: null,
  };

  if (loading || (!capability && !error)) {
    return {
      ...base,
      kind: 'loading',
      message: 'Checking whether AI image enhancement is available…',
    };
  }

  if (error || !capability) {
    return {
      ...base,
      kind: 'provider_unavailable',
      message:
        error ||
        'The AI service could not be reached, so AI image enhancement is unavailable right now.',
    };
  }

  switch (capability.reason) {
    case 'disabled':
      return {
        ...base,
        kind: 'disabled',
        reason: capability.reason,
        message: 'AI image enhancement is currently disabled. No image can be sent yet.',
      };
    case 'pricing_not_configured':
      return {
        ...base,
        kind: 'pricing_not_configured',
        reason: capability.reason,
        message:
          'AI image enhancement is waiting for credit pricing to be configured. No AI request can run yet.',
      };
    case 'provider_not_configured':
      return {
        ...base,
        kind: 'provider_not_configured',
        reason: capability.reason,
        message:
          'AI image enhancement is waiting for an inference provider to be configured. No AI request can run yet.',
      };
    case 'available':
    default:
      break;
  }

  if (!choice.supported) {
    return {
      ...base,
      kind: 'unsupported_input',
      reason: capability.reason,
      message: choice.message,
    };
  }
  if (!choice.available) {
    return {
      ...base,
      kind: 'model_unavailable',
      reason: capability.reason,
      message: choice.message,
    };
  }
  const formats = resolveEnhanceOutputFormats(capability);
  if (!formats.includes(outputFormat)) {
    return {
      ...base,
      kind: 'unsupported_input',
      reason: capability.reason,
      message:
        formats.length > 0
          ? `The current AI service does not support ${outputFormat.toUpperCase()} output. Choose ${formats
              .map((format) => format.toUpperCase())
              .join(' or ')}.`
          : 'The current AI service does not report a supported output format.',
    };
  }

  let validatedInput: ValidEnhanceInput | null = null;
  if (input) {
    const validation = validateEnhanceInput({
      mime: input.mime,
      bytes: input.bytes,
      capability,
    });
    if (!validation.ok) {
      return {
        ...base,
        kind: 'unsupported_input',
        reason: capability.reason,
        message: validation.message,
      };
    }
    const { ok: _ok, ...valid } = validation;
    validatedInput = valid;
  }

  let output: AiEnhanceOutputPreflight | null = null;
  if (validatedInput) {
    output = preflightEnhanceOutput({
      inputWidth: validatedInput.width,
      inputHeight: validatedInput.height,
      scale,
      limits: capability.limits,
    });
    if (!output.withinLimits) {
      return {
        ...base,
        kind: 'output_too_large',
        reason: capability.reason,
        message: output.message || 'The requested output dimensions exceed the AI limits.',
        input: validatedInput,
        output,
      };
    }
  }

  return {
    ...base,
    kind: 'available',
    reason: capability.reason,
    message:
      'AI image enhancement is available. Review the cloud processing disclosure before sending an image.',
    input: validatedInput,
    output,
  };
}

/* ── Image Enhancer consent (separate from Background Remover) ────────────── */

export const AI_ENHANCE_CONSENT_STORAGE_KEY = 'nyrven.ai.image-enhancer.consent.v1';

export interface AiEnhanceConsentRecord {
  version: typeof AI_CONSENT_POLICY_VERSION;
  operation: 'enhance';
  acceptedAt: string;
}

export function readAiEnhanceConsent(
  storage: AiConsentStorage | null
): AiEnhanceConsentRecord | null {
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(AI_ENHANCE_CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.version !== AI_CONSENT_POLICY_VERSION) return null;
    if (parsed.operation !== 'enhance') return null;
    if (typeof parsed.acceptedAt !== 'string' || !parsed.acceptedAt) return null;
    return {
      version: AI_CONSENT_POLICY_VERSION,
      operation: 'enhance',
      acceptedAt: parsed.acceptedAt,
    };
  } catch {
    return null;
  }
}

export function hasAiEnhanceConsent(storage: AiConsentStorage | null): boolean {
  return readAiEnhanceConsent(storage) !== null;
}

export function grantAiEnhanceConsent(
  storage: AiConsentStorage | null,
  acceptedAt: string = new Date().toISOString()
): AiEnhanceConsentRecord | null {
  if (!storage) return null;
  const record: AiEnhanceConsentRecord = {
    version: AI_CONSENT_POLICY_VERSION,
    operation: 'enhance',
    acceptedAt,
  };
  try {
    storage.setItem(AI_ENHANCE_CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    return null;
  }
  return record;
}

export function revokeAiEnhanceConsent(storage: AiConsentStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(AI_ENHANCE_CONSENT_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private modes; the in-memory state is still reset.
  }
}

/* ── Image Enhancer request fingerprint ───────────────────────────────────── */

async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to the deterministic fingerprint below.
    }
  }
  let hash = 0x811c9dc5;
  for (let index = 0; index < bytes.length; index += 1) {
    hash ^= bytes[index];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `fnv-${hash.toString(16)}-${bytes.length}`;
}

/**
 * Fingerprints the original file bytes plus the selected operation settings so
 * retries of the same logical operation reuse the same Idempotency-Key.
 */
export async function computeEnhanceRequestSignature(params: {
  bytes: Uint8Array;
  scale: AiEnhancementScale;
  imageType: AiEnhancementImageType;
  outputFormat: AiEnhancementOutputFormat;
  model?: string | null;
}): Promise<string> {
  const model =
    params.model ?? resolveEnhancementModel(params.scale, params.imageType) ?? 'unsupported';
  const header = `${params.scale}:${params.imageType}:${params.outputFormat}:${model}:${params.bytes.byteLength}:`;
  const headerBytes = new TextEncoder().encode(header);
  const combined = new Uint8Array(headerBytes.byteLength + params.bytes.byteLength);
  combined.set(headerBytes, 0);
  combined.set(params.bytes, headerBytes.byteLength);
  return sha256HexBytes(combined);
}

/** Download filename for a verified enhancement result; extension matches the returned format. */
export function buildEnhanceOutputFilename(
  originalName: string,
  scale: AiEnhancementScale,
  format: AiEnhancementOutputFormat
): string {
  const base =
    originalName.replace(/\.[^.]+$/, '').trim() || originalName.trim() || 'image';
  return `${base}-${scale}x.${format}`;
}
