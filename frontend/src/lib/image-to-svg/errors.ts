export type PipelineErrorCode =
  | 'unsupported-input'
  | 'decode-failed'
  | 'invalid-request'
  | 'limit-pixels'
  | 'limit-dimensions'
  | 'primitive-limit'
  | 'size-limit'
  | 'complexity-limit'
  | 'no-valid-candidate'
  | 'time-limit'
  | 'svg-invalid'
  | 'cancelled'
  | 'internal-error';

export interface PipelineErrorPayload {
  code: PipelineErrorCode;
  message: string;
  hint?: string;
  details?: Record<string, unknown>;
}

export class PipelineError extends Error {
  readonly code: PipelineErrorCode;
  readonly hint?: string;
  readonly details?: Record<string, unknown>;

  constructor(
    code: PipelineErrorCode,
    message: string,
    options?: { hint?: string; details?: Record<string, unknown> },
  ) {
    super(message);
    this.name = 'PipelineError';
    this.code = code;
    this.hint = options?.hint;
    this.details = options?.details;
  }
}

export function toPipelineErrorPayload(error: unknown): PipelineErrorPayload {
  if (error instanceof PipelineError) {
    return { code: error.code, message: error.message, hint: error.hint, details: error.details };
  }
  return {
    code: 'internal-error',
    message: error instanceof Error ? error.message : String(error),
  };
}
