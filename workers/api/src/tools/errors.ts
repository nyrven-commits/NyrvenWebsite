import { TOOL_ERROR_CODES, type ToolErrorCode } from '@nyrven/tools-contract';

export class ToolsError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;

  constructor(code: ToolErrorCode | string, status: number, message: string, retryable = false) {
    super(message);
    this.name = 'ToolsError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export function isToolsError(error: unknown): error is ToolsError {
  return error instanceof ToolsError;
}

export { TOOL_ERROR_CODES };
