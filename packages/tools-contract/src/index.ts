/**
 * Shared contract between the Cloudflare Worker control plane and the
 * containerized tools processor. Keep this package free of runtime dependencies.
 */

export const TOOLS_CONTRACT_VERSION = 1;
export const IMAGE_SETTINGS_SCHEMA_VERSION = 1;

export const TOOL_ERROR_CODES = {
  TOOL_NOT_AVAILABLE: 'TOOL_NOT_AVAILABLE',
  TOOL_NOT_FOUND: 'TOOL_NOT_FOUND',
  SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  ACCOUNT_RESTRICTED: 'ACCOUNT_RESTRICTED',
  USER_PROFILE_NOT_FOUND: 'USER_PROFILE_NOT_FOUND',
  INVALID_REQUEST: 'INVALID_REQUEST',
  INVALID_JSON: 'INVALID_JSON',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  INVALID_SETTINGS: 'INVALID_SETTINGS',
  INVALID_UPLOAD: 'INVALID_UPLOAD',
  IDEMPOTENCY_KEY_REQUIRED: 'IDEMPOTENCY_KEY_REQUIRED',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
  INSUFFICIENT_CREDITS: 'INSUFFICIENT_CREDITS',
  TOO_MANY_ACTIVE_JOBS: 'TOO_MANY_ACTIVE_JOBS',
  TOO_MANY_UPLOADS: 'TOO_MANY_UPLOADS',
  JOB_NOT_FOUND: 'JOB_NOT_FOUND',
  JOB_NOT_READY: 'JOB_NOT_READY',
  JOB_NOT_CANCELLABLE: 'JOB_NOT_CANCELLABLE',
  JOB_OUTPUT_EXPIRED: 'JOB_OUTPUT_EXPIRED',
  JOB_TIMEOUT: 'JOB_TIMEOUT',
  INVALID_FILE_TYPE: 'INVALID_FILE_TYPE',
  INVALID_INPUT: 'INVALID_INPUT',
  UNSUPPORTED_FORMAT: 'UNSUPPORTED_FORMAT',
  TOOL_TIMEOUT: 'TOOL_TIMEOUT',
  PROCESSOR_UNAVAILABLE: 'PROCESSOR_UNAVAILABLE',
  OUTPUT_TOO_LARGE: 'OUTPUT_TOO_LARGE',
  OUTPUT_INVALID: 'OUTPUT_INVALID',
  LEASE_EXPIRED: 'LEASE_EXPIRED',
  LEASE_MISMATCH: 'LEASE_MISMATCH',
  UNAUTHORIZED_PROCESSOR: 'UNAUTHORIZED_PROCESSOR',
  PROCESSOR_AUTH_NOT_CONFIGURED: 'PROCESSOR_AUTH_NOT_CONFIGURED',
  TOOLS_MISCONFIGURED: 'TOOLS_MISCONFIGURED',
  AI_DISABLED: 'AI_DISABLED',
  AI_PRICING_NOT_CONFIGURED: 'AI_PRICING_NOT_CONFIGURED',
  AI_PROVIDER_NOT_CONFIGURED: 'AI_PROVIDER_NOT_CONFIGURED',
  AI_RATE_LIMITED: 'AI_RATE_LIMITED',
  AI_REQUEST_IN_PROGRESS: 'AI_REQUEST_IN_PROGRESS',
  AI_PROVIDER_FAILED: 'AI_PROVIDER_FAILED',
  AI_PROVIDER_TIMEOUT: 'AI_PROVIDER_TIMEOUT',
  AI_PROVIDER_OUTPUT_INVALID: 'AI_PROVIDER_OUTPUT_INVALID',
  IMAGE_DIMENSIONS_TOO_LARGE: 'IMAGE_DIMENSIONS_TOO_LARGE',
  ENHANCEMENT_OUTPUT_TOO_LARGE: 'ENHANCEMENT_OUTPUT_TOO_LARGE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ToolErrorCode = (typeof TOOL_ERROR_CODES)[keyof typeof TOOL_ERROR_CODES];

export type ToolModule = 'image' | 'document' | 'media' | 'ai';
export type ImageSourceFormat = 'png' | 'jpg' | 'avif' | 'tiff' | 'heic';
export type ImageOutputFormat = 'png' | 'jpg' | 'avif';

export type Phase1ToolId =
  | 'png-to-avif'
  | 'jpg-to-avif'
  | 'avif-to-png'
  | 'avif-to-jpg'
  | 'tiff-to-png'
  | 'tiff-to-jpg';

/** Phase 2A adds the HEIC decoder tools without changing the Phase 1 surface. */
export type Phase2AToolId = 'heic-to-jpg' | 'heic-to-png';

/** Every tool id backed by the managed server image pipeline. */
export type ServerToolId = Phase1ToolId | Phase2AToolId;

export const PHASE1_TOOL_IDS: readonly Phase1ToolId[] = [
  'png-to-avif',
  'jpg-to-avif',
  'avif-to-png',
  'avif-to-jpg',
  'tiff-to-png',
  'tiff-to-jpg',
];

export const PHASE2A_TOOL_IDS: readonly Phase2AToolId[] = ['heic-to-jpg', 'heic-to-png'];

export const SERVER_TOOL_IDS: readonly ServerToolId[] = [...PHASE1_TOOL_IDS, ...PHASE2A_TOOL_IDS];

export type ImageFit = 'max' | 'crop' | 'scale' | 'pad';
export type ImageColorSpace = 'srgb' | 'grayscale' | 'sepia' | 'bw';
export type ImageCompressionLevel = 'fast' | 'balanced' | 'max';
export type ImageDensity = 72 | 96 | 150 | 300 | 600;
export type ImageRotate = 0 | 90 | 180 | 270;

export interface ImageSettings {
  width: number | null;
  height: number | null;
  fit: ImageFit;
  density: ImageDensity;
  quality: number;
  colorSpace: ImageColorSpace;
  background: string;
  compressionLevel: ImageCompressionLevel;
  rotate: ImageRotate;
  flipH: boolean;
  flipV: boolean;
  autoOrient: boolean;
  sharpen: boolean;
  stripMetadata: boolean;
  progressive: boolean;
  filenameSuffix: string;
}

export type ImageSettingKey = keyof ImageSettings;

export interface SettingIssue {
  field: string;
  message: string;
}

export interface ToolLimits {
  minFiles: number;
  maxFiles: number;
  maxBytesPerFile: number;
  maxTotalBytes: number;
  timeoutMs: number;
  attempts: number;
  maxConcurrentPerUser: number;
  maxOutputBytes: number;
  maxInputPixels: number;
  maxOutputPixels: number;
  maxOutputDimension: number;
}

export interface ToolDefinition {
  toolId: ServerToolId;
  name: string;
  module: ToolModule;
  handler: 'image.convert';
  enabled: boolean;
  sourceFormat: ImageSourceFormat;
  outputFormat: ImageOutputFormat;
  inputMimeTypes: readonly string[];
  output: {
    ext: string;
    mime: string;
    maxBytes: number;
  };
  limits: ToolLimits;
  defaultCreditCost: number;
  xpReward: number;
  creditCategory: 'image';
  settingsSchemaVersion: number;
}

const MB = 1024 * 1024;

const SHARED_LIMITS: ToolLimits = {
  minFiles: 1,
  maxFiles: 1,
  maxBytesPerFile: 50 * MB,
  maxTotalBytes: 50 * MB,
  timeoutMs: 45_000,
  attempts: 2,
  maxConcurrentPerUser: 3,
  maxOutputBytes: 100 * MB,
  maxInputPixels: 50_000_000,
  maxOutputPixels: 50_000_000,
  maxOutputDimension: 10_000,
};

export const OUTPUT_FORMATS: Record<
  ImageOutputFormat,
  { ext: string; mime: string; sharpFormat: 'png' | 'jpeg' | 'heif' }
> = {
  png: { ext: 'png', mime: 'image/png', sharpFormat: 'png' },
  jpg: { ext: 'jpg', mime: 'image/jpeg', sharpFormat: 'jpeg' },
  // Sharp reports AVIF (AV1 in HEIF container) as format "heif".
  avif: { ext: 'avif', mime: 'image/avif', sharpFormat: 'heif' },
};

const INPUT_MIME_TYPES: Record<ImageSourceFormat, readonly string[]> = {
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  avif: ['image/avif'],
  tiff: ['image/tiff', 'image/tif', 'image/x-tiff'],
  heic: ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'],
};

interface ToolSeed {
  toolId: ServerToolId;
  name: string;
  sourceFormat: ImageSourceFormat;
  outputFormat: ImageOutputFormat;
}

const TOOL_SEEDS: readonly ToolSeed[] = [
  { toolId: 'png-to-avif', name: 'PNG to AVIF', sourceFormat: 'png', outputFormat: 'avif' },
  { toolId: 'jpg-to-avif', name: 'JPG to AVIF', sourceFormat: 'jpg', outputFormat: 'avif' },
  { toolId: 'avif-to-png', name: 'AVIF to PNG', sourceFormat: 'avif', outputFormat: 'png' },
  { toolId: 'avif-to-jpg', name: 'AVIF to JPG', sourceFormat: 'avif', outputFormat: 'jpg' },
  { toolId: 'tiff-to-png', name: 'TIFF to PNG', sourceFormat: 'tiff', outputFormat: 'png' },
  { toolId: 'tiff-to-jpg', name: 'TIFF to JPG', sourceFormat: 'tiff', outputFormat: 'jpg' },
  { toolId: 'heic-to-jpg', name: 'HEIC to JPG', sourceFormat: 'heic', outputFormat: 'jpg' },
  { toolId: 'heic-to-png', name: 'HEIC to PNG', sourceFormat: 'heic', outputFormat: 'png' },
];

export const TOOL_DEFINITIONS: readonly ToolDefinition[] = TOOL_SEEDS.map((seed) => ({
  toolId: seed.toolId,
  name: seed.name,
  module: 'image' as const,
  handler: 'image.convert' as const,
  enabled: true,
  sourceFormat: seed.sourceFormat,
  outputFormat: seed.outputFormat,
  inputMimeTypes: INPUT_MIME_TYPES[seed.sourceFormat],
  output: {
    ext: OUTPUT_FORMATS[seed.outputFormat].ext,
    mime: OUTPUT_FORMATS[seed.outputFormat].mime,
    maxBytes: SHARED_LIMITS.maxOutputBytes,
  },
  limits: { ...SHARED_LIMITS },
  defaultCreditCost: 10,
  xpReward: 5,
  creditCategory: 'image' as const,
  settingsSchemaVersion: IMAGE_SETTINGS_SCHEMA_VERSION,
}));

const TOOL_BY_ID = new Map<string, ToolDefinition>(
  TOOL_DEFINITIONS.map((definition) => [definition.toolId, definition])
);

/** True for Phase 1 tools only; kept for callers that enumerate the six Phase 1 converters. */
export function isPhase1ToolId(value: unknown): value is Phase1ToolId {
  return typeof value === 'string' && (PHASE1_TOOL_IDS as readonly string[]).includes(value);
}

/** True for every server-backed image tool (Phase 1 + Phase 2A HEIC). */
export function isServerToolId(value: unknown): value is ServerToolId {
  return typeof value === 'string' && TOOL_BY_ID.has(value);
}

export function getToolDefinition(toolId: unknown): ToolDefinition | null {
  if (typeof toolId !== 'string') return null;
  return TOOL_BY_ID.get(toolId) ?? null;
}

export function requireToolDefinition(toolId: unknown): ToolDefinition {
  const definition = getToolDefinition(toolId);
  if (!definition) {
    throw new Error(`Unsupported tool id: ${String(toolId)}`);
  }
  return definition;
}

export function isLossyOutput(toolId: string): boolean {
  const definition = getToolDefinition(toolId);
  return definition ? definition.outputFormat === 'avif' || definition.outputFormat === 'jpg' : false;
}

export function defaultSettingsForTool(toolId: string): ImageSettings {
  const definition = getToolDefinition(toolId);
  const outputFormat = definition?.outputFormat ?? 'png';
  return {
    width: null,
    height: null,
    fit: 'max',
    density: 96,
    quality: outputFormat === 'avif' || outputFormat === 'jpg' ? 86 : 95,
    colorSpace: 'srgb',
    background: '#FFFFFF',
    compressionLevel: 'balanced',
    rotate: 0,
    flipH: false,
    flipV: false,
    autoOrient: true,
    sharpen: false,
    stripMetadata: true,
    progressive: outputFormat === 'jpg' || outputFormat === 'png',
    filenameSuffix: '',
  };
}

export const IMAGE_SETTING_KEYS: readonly ImageSettingKey[] = [
  'width',
  'height',
  'fit',
  'density',
  'quality',
  'colorSpace',
  'background',
  'compressionLevel',
  'rotate',
  'flipH',
  'flipV',
  'autoOrient',
  'sharpen',
  'stripMetadata',
  'progressive',
  'filenameSuffix',
];

const FIT_VALUES: readonly ImageFit[] = ['max', 'crop', 'scale', 'pad'];
const DENSITY_VALUES: readonly ImageDensity[] = [72, 96, 150, 300, 600];
const COLOR_SPACE_VALUES: readonly ImageColorSpace[] = ['srgb', 'grayscale', 'sepia', 'bw'];
const COMPRESSION_VALUES: readonly ImageCompressionLevel[] = ['fast', 'balanced', 'max'];
const ROTATE_VALUES: readonly ImageRotate[] = [0, 90, 180, 270];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SUFFIX_RE = /^[A-Za-z0-9._-]*$/;

export type NormalizeSettingsResult =
  | { ok: true; settings: ImageSettings }
  | { ok: false; issues: SettingIssue[] };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseOptionalInt(
  value: unknown,
  field: string,
  min: number,
  max: number,
  issues: SettingIssue[]
): number | null {
  if (value === null || value === undefined || value === '') return null;
  let parsed: number;
  if (typeof value === 'number') {
    parsed = value;
  } else if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    parsed = Number(value.trim());
  } else {
    issues.push({ field, message: `${field} must be a whole number or empty.` });
    return null;
  }
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    issues.push({ field, message: `${field} must be an integer between ${min} and ${max}.` });
    return null;
  }
  return parsed;
}

function parseRequiredInt(
  value: unknown,
  field: string,
  allowed: readonly number[],
  issues: SettingIssue[]
): number | null {
  let parsed: number;
  if (typeof value === 'number') {
    parsed = value;
  } else if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    parsed = Number(value.trim());
  } else {
    issues.push({ field, message: `${field} must be one of: ${allowed.join(', ')}.` });
    return null;
  }
  if (!Number.isInteger(parsed) || !allowed.includes(parsed)) {
    issues.push({ field, message: `${field} must be one of: ${allowed.join(', ')}.` });
    return null;
  }
  return parsed;
}

function parseEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
  issues: SettingIssue[]
): T | null {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    issues.push({ field, message: `${field} must be one of: ${allowed.join(', ')}.` });
    return null;
  }
  return value as T;
}

function parseBoolean(value: unknown, field: string, issues: SettingIssue[]): boolean | null {
  if (typeof value !== 'boolean') {
    issues.push({ field, message: `${field} must be true or false.` });
    return null;
  }
  return value;
}

/**
 * Strictly validates and normalizes client-provided settings against the
 * server-owned allowlist. Unknown keys are rejected instead of forwarded.
 */
export function normalizeImageSettings(toolId: string, raw: unknown): NormalizeSettingsResult {
  if (!isServerToolId(toolId)) {
    return { ok: false, issues: [{ field: 'toolId', message: 'Unknown or unsupported tool.' }] };
  }
  if (!isPlainObject(raw)) {
    return { ok: false, issues: [{ field: 'settings', message: 'settings must be an object.' }] };
  }

  const defaults = defaultSettingsForTool(toolId);
  const issues: SettingIssue[] = [];
  const allowedKeys = new Set<string>(IMAGE_SETTING_KEYS);

  for (const key of Object.keys(raw)) {
    if (!allowedKeys.has(key)) {
      issues.push({ field: key, message: `Unknown setting "${key}".` });
    }
  }

  const has = (key: ImageSettingKey) => Object.prototype.hasOwnProperty.call(raw, key);
  const pick = (key: ImageSettingKey): unknown => (has(key) ? raw[key] : defaults[key]);

  const width = has('width') ? parseOptionalInt(raw.width, 'width', 1, 10_000, issues) : defaults.width;
  const height = has('height')
    ? parseOptionalInt(raw.height, 'height', 1, 10_000, issues)
    : defaults.height;
  const fit = has('fit') ? parseEnum(raw.fit, 'fit', FIT_VALUES, issues) : defaults.fit;
  const density = has('density')
    ? parseRequiredInt(raw.density, 'density', DENSITY_VALUES, issues)
    : defaults.density;
  const quality = has('quality')
    ? parseRequiredInt(
        raw.quality,
        'quality',
        Array.from({ length: 100 }, (_, index) => index + 1),
        issues
      )
    : defaults.quality;
  const colorSpace = has('colorSpace')
    ? parseEnum(raw.colorSpace, 'colorSpace', COLOR_SPACE_VALUES, issues)
    : defaults.colorSpace;
  const compressionLevel = has('compressionLevel')
    ? parseEnum(raw.compressionLevel, 'compressionLevel', COMPRESSION_VALUES, issues)
    : defaults.compressionLevel;
  const rotate = has('rotate')
    ? (parseRequiredInt(raw.rotate, 'rotate', ROTATE_VALUES, issues) as ImageRotate | null)
    : defaults.rotate;

  let background = defaults.background;
  if (has('background')) {
    const rawBackground = pick('background');
    if (typeof rawBackground !== 'string' || !HEX_COLOR_RE.test(rawBackground.trim())) {
      issues.push({ field: 'background', message: 'background must be a hex color like #FFFFFF.' });
    } else {
      background = rawBackground.trim().toUpperCase();
    }
  }

  const flipH = has('flipH') ? parseBoolean(raw.flipH, 'flipH', issues) : defaults.flipH;
  const flipV = has('flipV') ? parseBoolean(raw.flipV, 'flipV', issues) : defaults.flipV;
  const autoOrient = has('autoOrient')
    ? parseBoolean(raw.autoOrient, 'autoOrient', issues)
    : defaults.autoOrient;
  const sharpen = has('sharpen') ? parseBoolean(raw.sharpen, 'sharpen', issues) : defaults.sharpen;
  const stripMetadata = has('stripMetadata')
    ? parseBoolean(raw.stripMetadata, 'stripMetadata', issues)
    : defaults.stripMetadata;
  const progressive = has('progressive')
    ? parseBoolean(raw.progressive, 'progressive', issues)
    : defaults.progressive;

  let filenameSuffix = defaults.filenameSuffix;
  if (has('filenameSuffix')) {
    const rawSuffix = pick('filenameSuffix');
    if (typeof rawSuffix !== 'string') {
      issues.push({ field: 'filenameSuffix', message: 'filenameSuffix must be text.' });
    } else {
      const trimmed = rawSuffix.trim();
      if (trimmed.length > 40) {
        issues.push({ field: 'filenameSuffix', message: 'filenameSuffix must be 40 characters or fewer.' });
      } else if (!SUFFIX_RE.test(trimmed)) {
        issues.push({
          field: 'filenameSuffix',
          message: 'filenameSuffix may only contain letters, numbers, dots, underscores, and hyphens.',
        });
      } else {
        filenameSuffix = trimmed;
      }
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    settings: {
      width,
      height,
      fit: fit as ImageFit,
      density: density as ImageDensity,
      quality: quality as number,
      colorSpace: colorSpace as ImageColorSpace,
      background,
      compressionLevel: compressionLevel as ImageCompressionLevel,
      rotate: rotate as ImageRotate,
      flipH: flipH as boolean,
      flipV: flipV as boolean,
      autoOrient: autoOrient as boolean,
      sharpen: sharpen as boolean,
      stripMetadata: stripMetadata as boolean,
      progressive: progressive as boolean,
      filenameSuffix,
    },
  };
}

/** Internal processing job handed from the Worker claim endpoint to the processor. */
export interface ProcessorClaimJob {
  jobId: string;
  toolId: ServerToolId;
  handler: 'image.convert';
  attempt: number;
  maxAttempts: number;
  leaseId: string;
  leaseExpiresAtMs: number;
  timeoutMs: number;
  input: {
    downloadUrl: string;
    size: number;
    mimeTypes: string[];
  };
  output: {
    uploadUrl: string;
    objectKey: string;
    mime: string;
    ext: string;
    maxBytes: number;
  };
  settings: ImageSettings;
  limits: {
    maxInputPixels: number;
    maxOutputPixels: number;
    maxOutputDimension: number;
  };
}

export interface ProcessorClaimResponse {
  ok: true;
  job: ProcessorClaimJob | null;
}

export interface ProcessorProgressPayload {
  attempt: number;
  leaseId: string;
  progress: number;
  stage?: string;
}

export interface ProcessorCompletePayload {
  attempt: number;
  leaseId: string;
  output: {
    objectKey: string;
    size: number;
    mime: string;
    ext: string;
    width: number;
    height: number;
  };
}

export interface ProcessorFailPayload {
  attempt: number;
  leaseId: string;
  error: {
    code: string;
    message: string;
    retryable: boolean;
  };
}

/* AI operations (Phase 2D background removal, Phase 2E image enhancement) */

export const AI_CONTRACT_VERSION = 1;
export const AI_MAX_EDGE = 4096;
export const AI_MAX_PIXELS = 16_000_000;
export const AI_MAX_INPUT_BYTES = 25 * 1024 * 1024;
export const AI_MAX_OUTPUT_BYTES = 50 * 1024 * 1024;

export const AI_OPERATION_IDS = ['background-removal', 'enhance'] as const;
export type AiOperationId = (typeof AI_OPERATION_IDS)[number];

export const AI_TOOL_IDS: Record<AiOperationId, string> = {
  'background-removal': 'background-remover',
  enhance: 'image-enhancer',
};

export const AI_BACKGROUND_REMOVAL_MODEL = 'bria/rmbg-3.0';

export const AI_ENHANCEMENT_SCALES = [2, 4] as const;
export type AiEnhancementScale = (typeof AI_ENHANCEMENT_SCALES)[number];

export const AI_ENHANCEMENT_IMAGE_TYPES = ['photo', 'illustration'] as const;
export type AiEnhancementImageType = (typeof AI_ENHANCEMENT_IMAGE_TYPES)[number];

export const AI_ENHANCEMENT_OUTPUT_FORMATS = ['png', 'webp'] as const;
export type AiEnhancementOutputFormat = (typeof AI_ENHANCEMENT_OUTPUT_FORMATS)[number];

export const AI_ENHANCEMENT_MODELS = {
  scale2: 'RealESRGAN_x2plus',
  photo4x: 'RealESRGAN_x4plus',
  illustration4x: 'RealESRGAN_x4plus_anime_6B',
} as const;
export type AiEnhancementModel =
  (typeof AI_ENHANCEMENT_MODELS)[keyof typeof AI_ENHANCEMENT_MODELS];

/**
 * Approved model matrix. Anime / illustration input is only supported at 4x;
 * 2x is photo-only. Callers must reject unsupported combinations before
 * resolving the model.
 */
export function isEnhancementCombinationSupported(
  scale: AiEnhancementScale,
  imageType: AiEnhancementImageType
): boolean {
  if (scale === 2) return imageType === 'photo';
  return true;
}

export function resolveEnhancementModel(
  scale: AiEnhancementScale,
  imageType: AiEnhancementImageType
): AiEnhancementModel | null {
  if (scale === 2) {
    return imageType === 'photo' ? AI_ENHANCEMENT_MODELS.scale2 : null;
  }
  return imageType === 'illustration'
    ? AI_ENHANCEMENT_MODELS.illustration4x
    : AI_ENHANCEMENT_MODELS.photo4x;
}

export function isAiEnhancementScale(value: unknown): value is AiEnhancementScale {
  return value === 2 || value === 4;
}

export function isAiEnhancementImageType(value: unknown): value is AiEnhancementImageType {
  return value === 'photo' || value === 'illustration';
}

export function isAiEnhancementOutputFormat(value: unknown): value is AiEnhancementOutputFormat {
  return value === 'png' || value === 'webp';
}

export const AI_INPUT_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type AiInputMimeType = (typeof AI_INPUT_MIME_TYPES)[number];

export const AI_OUTPUT_MIME_BY_FORMAT: Record<
  AiEnhancementOutputFormat,
  { mime: string; ext: string }
> = {
  png: { mime: 'image/png', ext: 'png' },
  webp: { mime: 'image/webp', ext: 'webp' },
};

export const AI_LIMITS = {
  maxEdge: AI_MAX_EDGE,
  maxPixels: AI_MAX_PIXELS,
  maxInputBytes: AI_MAX_INPUT_BYTES,
  maxOutputBytes: AI_MAX_OUTPUT_BYTES,
} as const;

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
  limits: typeof AI_LIMITS;
}

export interface AiEnhanceCapability extends AiOperationCapability {
  operation: 'enhance';
  models: typeof AI_ENHANCEMENT_MODELS;
  scales: readonly AiEnhancementScale[];
  imageTypes: readonly AiEnhancementImageType[];
  outputFormats: readonly AiEnhancementOutputFormat[];
}

export interface AiBackgroundRemovalCapability extends AiOperationCapability {
  operation: 'background-removal';
  model: typeof AI_BACKGROUND_REMOVAL_MODEL;
}

export interface AiCapabilitiesResponse {
  ok: true;
  contractVersion: number;
  limits: typeof AI_LIMITS;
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

export const AI_EXPOSED_HEADERS: readonly string[] = [
  'X-Request-Id',
  ...Object.values(AI_HEADER_NAMES),
];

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
