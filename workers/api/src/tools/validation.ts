import { TOOL_ERROR_CODES, type ToolDefinition } from '@nyrven/tools-contract';
import { ToolsError } from './errors';

export const MAX_JSON_BODY_BYTES = 64 * 1024;
export const MAX_ACTIVE_UPLOADS_PER_USER = 10;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export async function readJsonBody(request: Request, maxBytes = MAX_JSON_BODY_BYTES): Promise<unknown> {
  const contentLength = request.headers.get('Content-Length');
  if (contentLength) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new ToolsError(TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE, 413, 'Request body is too large.');
    }
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_JSON, 400, 'Request body could not be read.');
  }
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new ToolsError(TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE, 413, 'Request body is too large.');
  }
  if (!text.trim()) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_JSON, 400, 'Request body must be valid JSON.');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_JSON, 400, 'Request body must be valid JSON.');
  }
}

export function validateToolIdInput(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'toolId must be a string.');
  }
  const toolId = raw.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(toolId) || toolId.length > 80) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'toolId is invalid.');
  }
  return toolId;
}

export function validateIdentifier(raw: unknown, field: string, min = 8, max = 80): string {
  if (typeof raw !== 'string') {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, `${field} must be a string.`);
  }
  const value = raw.trim();
  if (!new RegExp(`^[A-Za-z0-9_-]{${min},${max}}$`).test(value)) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, `${field} is invalid.`);
  }
  return value;
}

export function validateUid(uid: string): string {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_TOKEN, 401, 'Authorization token subject is invalid.');
  }
  return uid;
}

export function digestUid(uid: string): string {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return 'invalid';
  return uid;
}

/** Removes path components, control characters, and unsafe filename characters. */
export function sanitizeInputName(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'File name must be a string.');
  }
  const withoutPaths = raw.replace(/\\/g, '/').split('/').pop() ?? '';
  const cleaned = withoutPaths
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"|?*]/g, '_')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'File name is invalid.');
  }
  if (cleaned.length > 160) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'File name is too long.');
  }
  return cleaned;
}

export function buildOutputFilename(params: {
  originalName: string;
  suffix: string;
  ext: string;
  fallbackBase?: string;
}): string {
  const withoutExt = params.originalName.replace(/\.[^./\\]*$/, '');
  let base = withoutExt
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
    .slice(0, 60);
  if (!base) base = params.fallbackBase ?? 'output';
  const suffix = params.suffix.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40);
  const safeExt = params.ext.replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
  return `${base}${suffix}.${safeExt}`;
}

export interface UploadFileInput {
  name: string;
  size: number;
  mime: string;
}

export function validateUploadRequest(
  body: unknown,
  definition: ToolDefinition
): { toolId: string; files: UploadFileInput[] } {
  if (!isPlainObject(body)) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'Request body must be a JSON object.');
  }
  const toolId = validateToolIdInput(body.toolId);
  if (!Array.isArray(body.files)) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'files must be an array.');
  }
  const limits = definition.limits;
  if (body.files.length < limits.minFiles || body.files.length > limits.maxFiles) {
    throw new ToolsError(
      TOOL_ERROR_CODES.INVALID_REQUEST,
      400,
      `This tool accepts exactly ${limits.maxFiles} file${limits.maxFiles === 1 ? '' : 's'}.`
    );
  }

  const allowedMimes = new Set(definition.inputMimeTypes.map((item) => item.toLowerCase()));
  let totalBytes = 0;
  const files: UploadFileInput[] = [];
  for (const rawFile of body.files) {
    if (!isPlainObject(rawFile)) {
      throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'Each file entry must be an object.');
    }
    const name = sanitizeInputName(rawFile.name);
    const size = Number(rawFile.size);
    if (!Number.isInteger(size) || size <= 0) {
      throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'File size must be a positive whole number.');
    }
    if (size > limits.maxBytesPerFile) {
      throw new ToolsError(
        TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
        413,
        `File exceeds the ${Math.floor(limits.maxBytesPerFile / (1024 * 1024))} MB limit.`
      );
    }
    totalBytes += size;
    if (totalBytes > limits.maxTotalBytes) {
      throw new ToolsError(TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE, 413, 'Total upload size exceeds the limit.');
    }
    let mime = '';
    if (rawFile.mime !== undefined && rawFile.mime !== null) {
      if (typeof rawFile.mime !== 'string' || rawFile.mime.length > 120) {
        throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'File MIME type is invalid.');
      }
      mime = rawFile.mime.split(';')[0].trim().toLowerCase();
    }
    if (mime && mime !== 'application/octet-stream' && !allowedMimes.has(mime)) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INVALID_FILE_TYPE,
        415,
        `This tool accepts ${definition.sourceFormat.toUpperCase()} images only.`
      );
    }
    files.push({ name, size, mime });
  }
  return { toolId, files };
}

export function validateJobRequest(body: unknown): {
  toolId: string;
  uploadIds: string[];
  settings: unknown;
} {
  if (!isPlainObject(body)) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'Request body must be a JSON object.');
  }
  const toolId = validateToolIdInput(body.toolId);
  if (!Array.isArray(body.uploads) || body.uploads.length === 0 || body.uploads.length > 1) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'Exactly one upload is required for this tool.');
  }
  const uploadIds: string[] = [];
  for (const raw of body.uploads) {
    if (!isPlainObject(raw)) {
      throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'Each upload entry must be an object.');
    }
    const uploadId = validateIdentifier(raw.uploadId, 'uploadId', 8, 80);
    if (!uploadIds.includes(uploadId)) uploadIds.push(uploadId);
  }
  if (uploadIds.length !== body.uploads.length) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'Duplicate upload entries are not allowed.');
  }
  if (body.settings === undefined) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_SETTINGS, 400, 'settings must be an object.');
  }
  return { toolId, uploadIds, settings: body.settings };
}

export function validateIdempotencyKey(raw: string | null): string {
  if (!raw || !raw.trim()) {
    throw new ToolsError(
      TOOL_ERROR_CODES.IDEMPOTENCY_KEY_REQUIRED,
      400,
      'The Idempotency-Key header is required.'
    );
  }
  const key = raw.trim();
  if (key.length < 8 || key.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(key)) {
    throw new ToolsError(
      TOOL_ERROR_CODES.INVALID_REQUEST,
      400,
      'Idempotency-Key must be 8-128 characters using letters, numbers, dot, underscore, colon, or hyphen.'
    );
  }
  return key;
}

export function sanitizeErrorMessage(raw: unknown, fallback: string, maxLength = 200): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function randomHex(byteCount = 12): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}
