import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { TOOL_ERROR_CODES } from '@nyrven/tools-contract';
import { ProcessorError } from './errors.js';

export interface DecodeHeicInput {
  inputPath: string;
  maxPixels: number;
  maxDimension: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface DecodedHeic {
  width: number;
  height: number;
  rgba: Buffer;
  hasAlpha: boolean;
}

const WORKER_PATH = fileURLToPath(new URL('../heic-decode.worker.cjs', import.meta.url));
export const HEIC_DECODE_TIMEOUT_MS = 20_000;

interface WorkerMessage {
  ok?: boolean;
  code?: string;
  message?: string;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  rgba?: Uint8Array;
}

/**
 * Decodes HEIC bytes with libheif-js inside a short-lived worker thread. The
 * worker gets bounded V8 heap/stack, a hard timeout, and abort support so a
 * malicious or slow file can never block or exhaust the processor process.
 */
export function decodeHeicToRgba(input: DecodeHeicInput): Promise<DecodedHeic> {
  const timeoutMs = input.timeoutMs ?? HEIC_DECODE_TIMEOUT_MS;
  if (input.signal?.aborted) {
    return Promise.reject(new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'HEIC decoding was cancelled.', true));
  }

  return new Promise<DecodedHeic>((resolve, reject) => {
    let settled = false;
    let worker: Worker;
    try {
      worker = new Worker(WORKER_PATH, {
        workerData: {
          inputPath: input.inputPath,
          maxPixels: input.maxPixels,
          maxDimension: input.maxDimension,
        },
        resourceLimits: {
          maxOldGenerationSizeMb: 384,
          maxYoungGenerationSizeMb: 64,
          stackSizeMb: 8,
        },
      });
    } catch {
      reject(
        new ProcessorError(
          TOOL_ERROR_CODES.INTERNAL_ERROR,
          'HEIC decoder worker could not be started.',
          true
        )
      );
      return;
    }

    const cleanup = () => {
      clearTimeout(timer);
      input.signal?.removeEventListener('abort', onAbort);
    };
    const finish = (handler: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      void worker.terminate().catch(() => undefined);
      handler();
    };
    const onAbort = () => {
      finish(() =>
        reject(new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'HEIC decoding timed out.', true))
      );
    };
    const timer = setTimeout(() => {
      finish(() =>
        reject(new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'HEIC decoding timed out.', true))
      );
    }, Math.max(250, timeoutMs));
    timer.unref?.();
    input.signal?.addEventListener('abort', onAbort, { once: true });

    worker.on('message', (message: WorkerMessage) => {
      if (!message?.ok) {
        const code =
          message?.code === 'PAYLOAD_TOO_LARGE'
            ? TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE
            : message?.code === 'HEIC_DECODER_UNAVAILABLE' || message?.code === 'INTERNAL_ERROR'
              ? TOOL_ERROR_CODES.INTERNAL_ERROR
              : TOOL_ERROR_CODES.INVALID_INPUT;
        finish(() =>
          reject(
            new ProcessorError(
              code,
              message?.message || 'The HEIC image could not be decoded.',
              code === TOOL_ERROR_CODES.INTERNAL_ERROR
            )
          )
        );
        return;
      }
      const width = message.width;
      const height = message.height;
      const rgbaBytes = message.rgba;
      if (
        !Number.isInteger(width) ||
        !Number.isInteger(height) ||
        !rgbaBytes ||
        rgbaBytes.byteLength !== (width as number) * (height as number) * 4
      ) {
        finish(() =>
          reject(
            new ProcessorError(
              TOOL_ERROR_CODES.INVALID_INPUT,
              'HEIC decoder returned an unexpected pixel buffer.',
              false
            )
          )
        );
        return;
      }
      finish(() => {
        const buffer = Buffer.isBuffer(rgbaBytes)
          ? rgbaBytes
          : ArrayBuffer.isView(rgbaBytes)
            ? Buffer.from(rgbaBytes.buffer, rgbaBytes.byteOffset, rgbaBytes.byteLength)
            : Buffer.from(rgbaBytes as ArrayBuffer);
        resolve({
          width: width as number,
          height: height as number,
          rgba: buffer,
          hasAlpha: Boolean(message.hasAlpha),
        });
      });
    });

    worker.on('error', (error: Error & { code?: string }) => {
      if (error?.code === 'ERR_WORKER_OUT_OF_MEMORY') {
        finish(() =>
          reject(
            new ProcessorError(
              TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
              'HEIC image exceeded decoder memory limits.',
              false
            )
          )
        );
        return;
      }
      finish(() =>
        reject(
          new ProcessorError(
            TOOL_ERROR_CODES.INVALID_INPUT,
            'The HEIC image is corrupt or could not be decoded.',
            false
          )
        )
      );
    });

    worker.on('exit', (exitCode) => {
      if (exitCode !== 0) {
        finish(() =>
          reject(
            new ProcessorError(
              TOOL_ERROR_CODES.INVALID_INPUT,
              'HEIC decoder stopped before producing an image.',
              false
            )
          )
        );
      }
    });
  });
}
