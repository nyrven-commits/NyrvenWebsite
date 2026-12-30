import { createWriteStream, openAsBlob } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { TOOL_ERROR_CODES } from '@nyrven/tools-contract';
import { ProcessorError } from './errors.js';

export interface DownloadInput {
  url: string;
  destPath: string;
  maxBytes: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (!(error instanceof Error)) return false;
  return error.name === 'AbortError' || error.name === 'TimeoutError';
}

/**
 * Streams a private object to disk via its short-lived signed URL with a hard
 * byte cap. The signed URL is never included in errors or logs.
 */
export async function downloadToFile(input: DownloadInput): Promise<number> {
  const fetchImpl = input.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(input.url, { method: 'GET', signal: input.signal, redirect: 'follow' });
  } catch (error) {
    if (isAbortError(error, input.signal)) {
      throw new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'Input download timed out.', true);
    }
    throw new ProcessorError(TOOL_ERROR_CODES.PROCESSOR_UNAVAILABLE, 'Input file could not be downloaded.', true);
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    if ([400, 401, 403, 404, 410].includes(response.status)) {
      throw new ProcessorError(
        TOOL_ERROR_CODES.INVALID_INPUT,
        `Input file download was rejected by storage (HTTP ${response.status}).`,
        false
      );
    }
    throw new ProcessorError(
      TOOL_ERROR_CODES.PROCESSOR_UNAVAILABLE,
      `Input storage returned HTTP ${response.status}.`,
      true
    );
  }

  const declaredLength = Number(response.headers.get('Content-Length') || 'NaN');
  if (Number.isFinite(declaredLength) && declaredLength > input.maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new ProcessorError(
      TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
      'Input file exceeds the size limit.',
      false
    );
  }

  if (!response.body) {
    throw new ProcessorError(TOOL_ERROR_CODES.INVALID_INPUT, 'Input file is empty.', false);
  }

  let received = 0;
  const limiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.byteLength;
      if (received > input.maxBytes) {
        callback(
          new ProcessorError(TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE, 'Input file exceeds the size limit.', false)
        );
        return;
      }
      callback(null, chunk);
    },
  });

  try {
    const source = Readable.fromWeb(response.body as unknown as import('node:stream/web').ReadableStream);
    await pipeline(source, limiter, createWriteStream(input.destPath));
  } catch (error) {
    if (error instanceof ProcessorError) throw error;
    if (isAbortError(error, input.signal)) {
      throw new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'Input download timed out.', true);
    }
    throw new ProcessorError(TOOL_ERROR_CODES.PROCESSOR_UNAVAILABLE, 'Input file stream was interrupted.', true);
  }

  if (received <= 0) {
    throw new ProcessorError(TOOL_ERROR_CODES.INVALID_INPUT, 'Input file is empty.', false);
  }
  return received;
}

export interface UploadInput {
  url: string;
  filePath: string;
  contentType: string;
  maxBytes: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

/**
 * Streams the processed file straight to private storage via the presigned PUT
 * URL. The Worker never proxies this body and R2 presigned PUTs do not sign
 * Content-Type, so the header is informational for storage metadata only.
 */
export async function uploadFile(input: UploadInput): Promise<number> {
  const fileStat = await stat(input.filePath);
  const size = fileStat.size;
  if (!Number.isFinite(size) || size <= 0) {
    throw new ProcessorError(TOOL_ERROR_CODES.OUTPUT_INVALID, 'Processed output file is empty.', false);
  }
  if (size > input.maxBytes) {
    throw new ProcessorError(
      TOOL_ERROR_CODES.OUTPUT_TOO_LARGE,
      'Processed output exceeds the size limit.',
      false
    );
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  let response: Response;
  try {
    // openAsBlob gives fetch a disk-backed Blob with a known size so a
    // Content-Length header is sent (S3/R2 presigned PUT rejects chunked bodies).
    const blob = await openAsBlob(input.filePath, { type: input.contentType });
    response = await fetchImpl(input.url, {
      method: 'PUT',
      headers: { 'Content-Type': input.contentType },
      body: blob,
      signal: input.signal,
    });
  } catch (error) {
    if (isAbortError(error, input.signal)) {
      throw new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'Output upload timed out.', true);
    }
    throw new ProcessorError(TOOL_ERROR_CODES.PROCESSOR_UNAVAILABLE, 'Processed output could not be uploaded.', true);
  }

  await response.arrayBuffer().catch(() => undefined);
  if (!response.ok) {
    throw new ProcessorError(
      TOOL_ERROR_CODES.PROCESSOR_UNAVAILABLE,
      `Output storage returned HTTP ${response.status}.`,
      true
    );
  }
  return size;
}
