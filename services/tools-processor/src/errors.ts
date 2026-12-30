import { TOOL_ERROR_CODES, type ToolErrorCode } from '@nyrven/tools-contract';

export class ProcessorError extends Error {
  readonly code: string;
  readonly retryable: boolean;

  constructor(code: ToolErrorCode | string, message: string, retryable = false) {
    super(message);
    this.name = 'ProcessorError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function isProcessorError(error: unknown): error is ProcessorError {
  return error instanceof ProcessorError;
}

/** Strips URLs, control characters, and excess length so nothing sensitive reaches logs or the control plane. */
export function sanitizeErrorMessage(raw: unknown, fallback: string, maxLength = 200): string {
  if (typeof raw !== 'string') return fallback;
  const withoutUrls = raw.replace(/https?:\/\/\S+/gi, '[url]');
  const cleaned = withoutUrls
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
}

export function toProcessorError(
  error: unknown,
  fallbackCode: ToolErrorCode = TOOL_ERROR_CODES.INTERNAL_ERROR
): ProcessorError {
  if (error instanceof ProcessorError) return error;
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      return new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'The processing request timed out.', true);
    }
    return new ProcessorError(fallbackCode, sanitizeErrorMessage(error.message, 'Processing failed unexpectedly.'), true);
  }
  return new ProcessorError(fallbackCode, 'Processing failed unexpectedly.', true);
}

export function serializeProcessorError(error: unknown): {
  code: string;
  message: string;
  retryable: boolean;
} {
  const normalized = toProcessorError(error);
  return {
    code: normalized.code,
    message: sanitizeErrorMessage(normalized.message, 'Processing failed unexpectedly.'),
    retryable: normalized.retryable,
  };
}
