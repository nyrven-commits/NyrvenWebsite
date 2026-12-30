import { ApiClientError, apiRequest } from '@/services/apiClient';
import type { SettingValues } from '@/utils/toolProcessors';

/* â”€â”€ Phase 1 server tools â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export const PHASE1_TOOL_IDS = [
  'png-to-avif',
  'jpg-to-avif',
  'avif-to-png',
  'avif-to-jpg',
  'tiff-to-png',
  'tiff-to-jpg',
] as const;

export type Phase1ToolId = (typeof PHASE1_TOOL_IDS)[number];

/** Phase 2A adds the HEIC decoder tools on the same managed server pipeline. */
export const PHASE2A_TOOL_IDS = ['heic-to-jpg', 'heic-to-png'] as const;

export type Phase2AToolId = (typeof PHASE2A_TOOL_IDS)[number];
export type ServerToolId = Phase1ToolId | Phase2AToolId;

export const SERVER_TOOL_IDS: readonly ServerToolId[] = [...PHASE1_TOOL_IDS, ...PHASE2A_TOOL_IDS];

export function isPhase1ToolId(value: string): value is Phase1ToolId {
  return (PHASE1_TOOL_IDS as readonly string[]).includes(value);
}

export function isServerToolId(value: string): value is ServerToolId {
  return (SERVER_TOOL_IDS as readonly string[]).includes(value);
}

export type ImageSourceFormat = 'png' | 'jpg' | 'avif' | 'tiff' | 'heic';

const SOURCE_FORMAT_BY_TOOL: Record<ServerToolId, ImageSourceFormat> = {
  'png-to-avif': 'png',
  'jpg-to-avif': 'jpg',
  'avif-to-png': 'avif',
  'avif-to-jpg': 'avif',
  'tiff-to-png': 'tiff',
  'tiff-to-jpg': 'tiff',
  'heic-to-jpg': 'heic',
  'heic-to-png': 'heic',
};

const ACCEPTED_MIMES: Record<ImageSourceFormat, readonly string[]> = {
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  avif: ['image/avif'],
  tiff: ['image/tiff', 'image/tif', 'image/x-tiff'],
  heic: ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'],
};

const FALLBACK_MIME: Record<ImageSourceFormat, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  avif: 'image/avif',
  tiff: 'image/tiff',
  heic: 'image/heic',
};

const EXTENSION_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  pjpeg: 'image/pjpeg',
  avif: 'image/avif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  heic: 'image/heic',
  heif: 'image/heif',
};

export function sourceFormatForTool(toolId: ServerToolId): ImageSourceFormat {
  return SOURCE_FORMAT_BY_TOOL[toolId];
}

/**
 * Resolves the MIME type declared to the Worker. Real declared image types are
 * forwarded untouched so the server can reject the wrong format with a clear
 * INVALID_FILE_TYPE error; missing/octet-stream types fall back to the
 * extension, then to the tool's expected source format.
 */
export function resolveInputMime(toolId: ServerToolId, file: { name: string; type: string }): string {
  const source = SOURCE_FORMAT_BY_TOOL[toolId];
  const declared = (file.type || '').split(';')[0].trim().toLowerCase();
  if (declared && declared !== 'application/octet-stream') {
    return declared;
  }
  const ext = file.name.includes('.') ? file.name.split('.').pop()?.toLowerCase() ?? '' : '';
  const fromExt = EXTENSION_MIME[ext];
  if (fromExt && ACCEPTED_MIMES[source].includes(fromExt)) {
    return fromExt;
  }
  if (fromExt) return fromExt;
  return FALLBACK_MIME[source];
}

/* â”€â”€ Output settings â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export type ServerImageFit = 'max' | 'crop' | 'scale' | 'pad';
export type ServerImageColorSpace = 'srgb' | 'grayscale' | 'sepia' | 'bw';
export type ServerImageCompressionLevel = 'fast' | 'balanced' | 'max';
export type ServerImageDensity = 72 | 96 | 150 | 300 | 600;
export type ServerImageRotate = 0 | 90 | 180 | 270;

export interface ServerImageSettings {
  width: number | null;
  height: number | null;
  fit: ServerImageFit;
  density: ServerImageDensity;
  quality: number;
  colorSpace: ServerImageColorSpace;
  background: string;
  compressionLevel: ServerImageCompressionLevel;
  rotate: ServerImageRotate;
  flipH: boolean;
  flipV: boolean;
  autoOrient: boolean;
  sharpen: boolean;
  stripMetadata: boolean;
  progressive: boolean;
  filenameSuffix: string;
}

function parseOptionalDimension(raw: unknown, label: string): number | null {
  if (raw === '' || raw === null || raw === undefined) return null;
  const value = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isInteger(value) || value < 1 || value > 10000) {
    throw new Error(`${label} must be a whole number between 1 and 10000 px.`);
  }
  return value;
}

function parseEnumValue<T extends string>(raw: unknown, allowed: readonly T[], label: string): T {
  if (typeof raw === 'string' && (allowed as readonly string[]).includes(raw)) {
    return raw as T;
  }
  throw new Error(`${label} is invalid.`);
}

function parseBooleanValue(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  return raw === 'true';
}

function parseNumberChoice<T extends number>(raw: unknown, allowed: readonly T[], label: string): T {
  const value = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  if (!Number.isInteger(value) || !(allowed as readonly number[]).includes(value)) {
    throw new Error(`${label} must be one of: ${allowed.join(', ')}.`);
  }
  return value as T;
}

/** Validates and normalizes UI setting values into the 16-key server contract. */
export function buildServerImageSettings(values: SettingValues): ServerImageSettings {
  const width = parseOptionalDimension(values.width, 'Width');
  const height = parseOptionalDimension(values.height, 'Height');
  const fit = parseEnumValue<ServerImageFit>(values.fit, ['max', 'crop', 'scale', 'pad'], 'Fit mode');
  const density = parseNumberChoice<ServerImageDensity>(values.density, [72, 96, 150, 300, 600], 'Pixel density');
  const qualityRaw = typeof values.quality === 'number' ? values.quality : Number(String(values.quality ?? '').trim());
  if (!Number.isInteger(qualityRaw) || qualityRaw < 1 || qualityRaw > 100) {
    throw new Error('Output quality must be a whole number between 1 and 100.');
  }
  const colorSpace = parseEnumValue<ServerImageColorSpace>(
    values.colorSpace,
    ['srgb', 'grayscale', 'sepia', 'bw'],
    'Color space',
  );
  const compressionLevel = parseEnumValue<ServerImageCompressionLevel>(
    values.compressionLevel,
    ['fast', 'balanced', 'max'],
    'Compression level',
  );
  const rotate = parseNumberChoice<ServerImageRotate>(values.rotate, [0, 90, 180, 270], 'Rotation');

  const backgroundRaw = typeof values.background === 'string' ? values.background.trim() : '';
  if (!/^#[0-9a-fA-F]{6}$/.test(backgroundRaw)) {
    throw new Error('Background fill must be a hex color like #FFFFFF.');
  }

  const suffixRaw = typeof values.filenameSuffix === 'string' ? values.filenameSuffix.trim() : '';
  if (suffixRaw.length > 40) {
    throw new Error('Filename suffix must be 40 characters or fewer.');
  }
  if (!/^[A-Za-z0-9._-]*$/.test(suffixRaw)) {
    throw new Error('Filename suffix may only contain letters, numbers, dots, underscores, and hyphens.');
  }

  return {
    width,
    height,
    fit,
    density,
    quality: qualityRaw,
    colorSpace,
    background: backgroundRaw.toUpperCase(),
    compressionLevel,
    rotate,
    flipH: parseBooleanValue(values.flipH),
    flipV: parseBooleanValue(values.flipV),
    autoOrient: parseBooleanValue(values.autoOrient),
    sharpen: parseBooleanValue(values.sharpen),
    stripMetadata: parseBooleanValue(values.stripMetadata),
    progressive: parseBooleanValue(values.progressive),
    filenameSuffix: suffixRaw,
  };
}

/** Human-readable plan of the real managed server pipeline (no fake CLI spec). */
export function describeServerPipelinePlan(toolId: ServerToolId, values: SettingValues): string {
  const target = toolId.split('-to-')[1]?.toUpperCase() ?? 'OUTPUT';
  const lines = [
    `tool: ${toolId}`,
    'engine: managed server image worker (Sharp), pull-claimed by a private processor',
    'storage: private temporary object storage via short-lived signed direct URLs',
    'flow: signed upload -> reserve credits & queue job -> validate file signature -> transform -> encode & verify decoded output -> signed download',
    `target: ${target}`,
  ];
  try {
    const settings = buildServerImageSettings(values);
    lines.push(
      `output: quality ${settings.quality}, color ${settings.colorSpace}, effort ${settings.compressionLevel}, progressive ${settings.progressive ? 'on' : 'off'}`,
      `resize: ${settings.width ?? 'auto'}x${settings.height ?? 'auto'} (fit ${settings.fit}, ${settings.density} DPI), rotate ${settings.rotate}deg, flips H:${settings.flipH ? 'on' : 'off'} V:${settings.flipV ? 'on' : 'off'}`,
      `metadata: ${settings.stripMetadata ? 'strip EXIF/GPS/ICC' : 'keep metadata'}, auto-orient ${settings.autoOrient ? 'on' : 'off'}, sharpen ${settings.sharpen ? 'on' : 'off'}`,
      `output filename suffix: ${settings.filenameSuffix || '(none)'}`,
      'credits: reserved by the server before the job starts; failed or cancelled jobs are refunded automatically',
    );
  } catch (err) {
    lines.push(`settings: ${err instanceof Error ? err.message : 'Invalid output settings.'}`);
  }
  return lines.join('\n');
}

/* â”€â”€ API types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export interface ToolUploadSession {
  uploadId: string;
  slot: number;
  method: string;
  url: string;
  headers: Record<string, string>;
  expiresAt: string;
  expiresAtMs: number;
}

export interface CreateUploadsResponse {
  ok: true;
  toolId: string;
  uploads: ToolUploadSession[];
}

export interface ToolJobError {
  code: string;
  message: string;
  retryable?: boolean;
}

export type ToolJobStatus =
  | 'queued'
  | 'claimed'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface ToolJobOutput {
  filename: string;
  ext: string;
  mime: string;
  size: number;
  width: number;
  height: number;
}

export interface ToolJobCredits {
  cost: number;
  charged: number;
  walletSource: 'daily' | 'purchased' | 'mixed' | 'unlimited';
  state: 'reserved' | 'settled' | 'refunded' | 'none';
  refunded: boolean;
}

export interface ToolJob {
  id: string;
  toolId: string;
  toolName: string;
  status: ToolJobStatus;
  progress: number;
  stage: string;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  createdAtMs: number;
  updatedAtMs: number;
  expiresAtMs: number;
  input: { name: string; size: number };
  output: ToolJobOutput | null;
  error: ToolJobError | null;
  credits: ToolJobCredits;
}

export interface ToolDownloadLink {
  ok: true;
  url: string;
  filename: string;
  mime: string;
  size: number;
  expiresAt: string;
  expiresAtMs: number;
}

/* â”€â”€ API calls â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export function createIdempotencyKey(): string {
  let random: string;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    random = crypto.randomUUID();
  } else {
    random = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
  return `tool-${random}`;
}

export async function createToolUploadSession(params: {
  toolId: ServerToolId;
  file: File;
  token: string;
  signal?: AbortSignal;
}): Promise<ToolUploadSession> {
  const response = await apiRequest<CreateUploadsResponse>('/api/tools/uploads', {
    method: 'POST',
    bearerToken: params.token,
    signal: params.signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      toolId: params.toolId,
      files: [
        {
          name: params.file.name,
          size: params.file.size,
          mime: resolveInputMime(params.toolId, params.file),
        },
      ],
    }),
  });
  const upload = response.uploads?.[0];
  if (!upload) {
    throw new ApiClientError({
      status: 500,
      code: 'INVALID_RESPONSE_FORMAT',
      message: 'Upload session response did not include a target.',
    });
  }
  return upload;
}

export async function uploadFileToSignedTarget(
  session: ToolUploadSession,
  file: File,
  signal?: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(session.url, {
      method: session.method || 'PUT',
      headers: session.headers,
      body: file,
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiClientError({
      status: 0,
      code: 'UPLOAD_FAILED',
      message: 'Upload failed due to a network error.',
    });
  }
  if (!response.ok) {
    throw new ApiClientError({
      status: response.status,
      code: 'UPLOAD_FAILED',
      message: `Upload failed (HTTP ${response.status}).`,
    });
  }
}

export async function createToolJob(params: {
  toolId: ServerToolId;
  uploadId: string;
  settings: ServerImageSettings;
  idempotencyKey: string;
  token: string;
  signal?: AbortSignal;
}): Promise<ToolJob> {
  const response = await apiRequest<{ ok: true; job: ToolJob; replayed: boolean }>('/api/tools/jobs', {
    method: 'POST',
    bearerToken: params.token,
    signal: params.signal,
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': params.idempotencyKey,
    },
    body: JSON.stringify({
      toolId: params.toolId,
      uploads: [{ uploadId: params.uploadId }],
      settings: params.settings,
    }),
  });
  return response.job;
}

export async function getToolJob(jobId: string, token: string, signal?: AbortSignal): Promise<ToolJob> {
  const response = await apiRequest<{ ok: true; job: ToolJob }>(
    `/api/tools/jobs/${encodeURIComponent(jobId)}`,
    {
      method: 'GET',
      bearerToken: token,
      signal,
    },
  );
  return response.job;
}

export async function cancelToolJob(jobId: string, token: string): Promise<ToolJob> {
  const response = await apiRequest<{ ok: true; job: ToolJob }>(
    `/api/tools/jobs/${encodeURIComponent(jobId)}/cancel`,
    {
      method: 'POST',
      bearerToken: token,
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    },
  );
  return response.job;
}

export async function getToolDownload(
  jobId: string,
  token: string,
  signal?: AbortSignal,
): Promise<ToolDownloadLink> {
  return apiRequest<ToolDownloadLink>(`/api/tools/jobs/${encodeURIComponent(jobId)}/download`, {
    method: 'GET',
    bearerToken: token,
    signal,
  });
}

export function describeToolError(error: unknown): { code?: string; message: string } {
  if (error instanceof ApiClientError) {
    return { code: error.code, message: error.message };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  return { message: 'Something went wrong.' };
}
