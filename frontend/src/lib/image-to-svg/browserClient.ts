import { PipelineError, toPipelineErrorPayload } from './errors';
import { HARD_LIMITS } from './presets';
import { detectRasterMime } from './rasterFormat';
import type { PipelineErrorPayload } from './errors';
import type { PipelineResult, PipelineSettings } from './types';

export interface RunImageToSvgOptions {
  file: File;
  settings: PipelineSettings;
  signal?: AbortSignal;
  onProgress?: (stage: string, message: string, progress: number) => void;
}

type WorkerResponse =
  | { type: 'progress'; id: string; stage: string; message: string; progress: number }
  | { type: 'result'; id: string; result: PipelineResult }
  | { type: 'error'; id: string; error: PipelineErrorPayload };

function makeId(): string {
  return `nyrven-svg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Run one image-to-SVG job in a fresh module Web Worker. The worker is always
 * terminated on completion, error or abort so its WASM memory is released.
 */
export async function runImageToSvgInWorker({
  file,
  settings,
  signal,
  onProgress,
}: RunImageToSvgOptions): Promise<PipelineResult> {
  if (signal?.aborted) {
    throw new PipelineError('cancelled', 'Processing was cancelled.');
  }
  if (file.size > HARD_LIMITS.maxFileMb * 1024 * 1024) {
    throw new PipelineError(
      'limit-pixels',
      `${file.name} is ${(file.size / (1024 * 1024)).toFixed(1)} MB, above the ${HARD_LIMITS.maxFileMb} MB limit.`,
      { hint: 'Compress or resize the file before tracing.' },
    );
  }

  const bytes = await file.arrayBuffer();
  const head = new Uint8Array(bytes, 0, Math.min(32, bytes.byteLength));
  const mime = detectRasterMime(head);
  if (!mime) {
    throw new PipelineError(
      'unsupported-input',
      'Unsupported image format. This tool accepts PNG, JPEG, WebP, GIF, BMP and AVIF raster input.',
      {
        hint: 'SVG, TIFF and HEIC are not raster inputs for this workspace. Convert them to PNG first.',
      },
    );
  }

  return new Promise<PipelineResult>((resolve, reject) => {
    const id = makeId();
    const worker = new Worker(new URL('../../workers/imageToSvg.worker.ts', import.meta.url), {
      type: 'module',
    });
    let settled = false;

    const cleanup = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      worker.terminate();
      signal?.removeEventListener('abort', handleAbort);
    };
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };
    const handleAbort = () => {
      finish(() => reject(new PipelineError('cancelled', 'Processing was cancelled.')));
    };
    signal?.addEventListener('abort', handleAbort, { once: true });

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (!message || message.id !== id) return;
      if (message.type === 'progress') {
        onProgress?.(message.stage, message.message, message.progress);
        return;
      }
      if (message.type === 'result') {
        finish(() => resolve(message.result));
        return;
      }
      const payload = message.error ?? toPipelineErrorPayload('Worker returned an unknown error.');
      finish(() => reject(new PipelineError(payload.code, payload.message, { hint: payload.hint, details: payload.details })));
    };
    worker.onerror = (event) => {
      const detail = event.message || 'Unknown worker failure';
      finish(() => reject(new PipelineError('internal-error', `Processing worker failed: ${detail}`)));
    };
    worker.onmessageerror = () => {
      finish(() => reject(new PipelineError('internal-error', 'Processing worker returned an unreadable message.')));
    };

    worker.postMessage({ type: 'run', id, bytes, mime, fileName: file.name, settings }, [bytes]);
  });
}
