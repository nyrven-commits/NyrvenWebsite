/// <reference lib="webworker" />

import { initVtracer, vectorize_rgba } from 'virtual:vtracer-browser';
import vtracerWasmUrl from '@visioncortex/vtracer/pkg/vtracer_wasm_bg.wasm?url';
import { PipelineError, toPipelineErrorPayload } from '@/lib/image-to-svg/errors';
import { HARD_LIMITS } from '@/lib/image-to-svg/presets';
import { initResvgRenderer, renderSvgToStraightRgba } from '@/lib/image-to-svg/resvg';
import { runPipeline } from '@/lib/image-to-svg/pipeline';
import { detectRasterMime, isSafeRasterMime } from '@/lib/image-to-svg/rasterFormat';
import type { PipelineResult, PipelineSettings } from '@/lib/image-to-svg/types';

interface RunRequest {
  type: 'run';
  id: string;
  bytes: ArrayBuffer;
  mime: string;
  fileName?: string;
  settings: PipelineSettings;
}

type WorkerRequest = RunRequest;

type WorkerResponse =
  | { type: 'progress'; id: string; stage: string; message: string; progress: number }
  | { type: 'result'; id: string; result: PipelineResult }
  | { type: 'error'; id: string; error: ReturnType<typeof toPipelineErrorPayload> };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let wasmReady: Promise<void> | null = null;
let running = false;

function ensureWasm(): Promise<void> {
  if (!wasmReady) {
    wasmReady = Promise.all([initVtracer(vtracerWasmUrl), initResvgRenderer()]).then(() => undefined);
  }
  return wasmReady;
}

async function decodeImage(bytes: ArrayBuffer, mime: string): Promise<{
  rgba: Uint8Array;
  width: number;
  height: number;
}> {
  if (bytes.byteLength > HARD_LIMITS.maxFileMb * 1024 * 1024) {
    throw new PipelineError(
      'limit-pixels',
      `File is ${(bytes.byteLength / (1024 * 1024)).toFixed(1)} MB, above the ${HARD_LIMITS.maxFileMb} MB limit.`,
    );
  }
  const detected = detectRasterMime(new Uint8Array(bytes, 0, Math.min(32, bytes.byteLength)));
  const safeMime = detected ?? (isSafeRasterMime(mime) ? mime : null);
  if (!safeMime) {
    throw new PipelineError(
      'unsupported-input',
      'Unsupported or unsafe image format. Exact Appearance only embeds PNG, JPEG, WebP, GIF, BMP or AVIF bytes.',
      { hint: 'Convert SVG, TIFF, HEIC or other formats to PNG first.' },
    );
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes], { type: safeMime }));
  } catch (error) {
    throw new PipelineError(
      'decode-failed',
      `The browser could not decode this image: ${error instanceof Error ? error.message : String(error)}`,
      { hint: 'Try a standard PNG, JPEG or WebP file.' },
    );
  }

  try {
    if (bitmap.width > HARD_LIMITS.maxDimension || bitmap.height > HARD_LIMITS.maxDimension) {
      throw new PipelineError(
        'limit-dimensions',
        `Image dimensions ${bitmap.width} x ${bitmap.height} exceed the ${HARD_LIMITS.maxDimension} px per-side limit.`,
        { hint: 'Resize the source image before tracing. NYRVEN never downsizes images silently.' },
      );
    }
    if (bitmap.width * bitmap.height > HARD_LIMITS.maxPixels) {
      throw new PipelineError(
        'limit-pixels',
        `Image has ${(bitmap.width * bitmap.height).toLocaleString('en-US')} pixels, above the ${HARD_LIMITS.maxPixels.toLocaleString('en-US')} pixel limit.`,
        { hint: 'Resize the source image before tracing. NYRVEN never downsizes images silently.' },
      );
    }
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new PipelineError('decode-failed', '2D canvas is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0);
    const imageData = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const rgba = new Uint8Array(imageData.data.buffer, imageData.data.byteOffset, imageData.data.byteLength);
    canvas.width = 0;
    canvas.height = 0;
    return { rgba, width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}

async function handleRun(request: RunRequest) {
  const { id } = request;
  const post = (message: WorkerResponse) => ctx.postMessage(message);
  try {
    post({ type: 'progress', id, stage: 'decode', message: 'Decoding the source image', progress: 0.01 });
    const decoded = await decodeImage(request.bytes, request.mime);
    post({ type: 'progress', id, stage: 'engine', message: 'Loading VTracer and resvg WebAssembly', progress: 0.02 });
    await ensureWasm();
    const result = await runPipeline(
      {
        bytes: new Uint8Array(request.bytes),
        mime: detectRasterMime(new Uint8Array(request.bytes, 0, Math.min(32, request.bytes.byteLength))) ?? request.mime,
        rgba: decoded.rgba,
        width: decoded.width,
        height: decoded.height,
        settings: request.settings,
        fileName: request.fileName,
      },
      {
        vectorize: (rgba, width, height, config) => vectorize_rgba(rgba, width, height, config),
        rasterize: (svg, width, height) => renderSvgToStraightRgba(svg, width, height),
        onProgress: (stage, message, progress) => post({ type: 'progress', id, stage, message, progress }),
        checkAborted: () => undefined,
      },
    );
    post({ type: 'result', id, result });
  } catch (error) {
    post({ type: 'error', id, error: toPipelineErrorPayload(error) });
  } finally {
    running = false;
  }
}

ctx.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (!request || request.type !== 'run') return;
  if (running) {
    ctx.postMessage({
      type: 'error',
      id: request.id,
      error: { code: 'internal-error', message: 'Worker is already processing a job.' },
    } satisfies WorkerResponse);
    return;
  }
  running = true;
  void handleRun(request);
};
