'use strict';

/**
 * Isolated HEIC decoder worker. Runs the libheif-js WASM decoder off the main
 * processor thread so memory limits and decode timeouts are enforceable.
 * This file is plain CommonJS and is loaded from both `src/` (tsx dev) and
 * `dist/` (compiled production build).
 */
const fs = require('node:fs');
const { parentPort, workerData } = require('node:worker_threads');

let decode;
try {
  decode = require('heic-decode');
} catch (error) {
  parentPort.postMessage({
    ok: false,
    code: 'HEIC_DECODER_UNAVAILABLE',
    message: 'HEIC decoder is not installed in this processor runtime.',
  });
  process.exit(0);
}

function sendFailure(code, message) {
  parentPort.postMessage({ ok: false, code, message });
}

(async () => {
  const inputPath = workerData && workerData.inputPath;
  const maxPixels = workerData && workerData.maxPixels;
  const maxDimension = workerData && workerData.maxDimension;
  if (typeof inputPath !== 'string' || !Number.isFinite(maxPixels) || !Number.isFinite(maxDimension)) {
    sendFailure('INTERNAL_ERROR', 'HEIC decoder worker received invalid input.');
    return;
  }

  let buffer;
  try {
    buffer = await fs.promises.readFile(inputPath);
  } catch {
    sendFailure('INVALID_INPUT', 'HEIC input file could not be read.');
    return;
  }

  let image;
  try {
    image = await decode({ buffer });
  } catch (error) {
    const message = error && typeof error.message === 'string' ? error.message : '';
    if (/memory|alloc|out of bounds|grow/i.test(message)) {
      sendFailure('PAYLOAD_TOO_LARGE', 'HEIC image exceeded decoder memory limits.');
    } else {
      sendFailure('INVALID_INPUT', 'The HEIC image is corrupt or could not be decoded.');
    }
    return;
  }

  const width = image && image.width;
  const height = image && image.height;
  const data = image && image.data;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    sendFailure('INVALID_INPUT', 'HEIC decoder returned invalid image dimensions.');
    return;
  }
  if (width > maxDimension || height > maxDimension || width * height > maxPixels) {
    sendFailure('PAYLOAD_TOO_LARGE', 'HEIC decoded dimensions exceed the processing pixel limit.');
    return;
  }
  if (!data || data.byteLength !== width * height * 4) {
    sendFailure('INVALID_INPUT', 'HEIC decoder returned an unexpected pixel buffer.');
    return;
  }

  let hasAlpha = false;
  for (let index = 3; index < data.byteLength; index += 4) {
    if (data[index] !== 255) {
      hasAlpha = true;
      break;
    }
  }

  // Copy out of the WASM heap into a standalone ArrayBuffer before transferring
  // ownership to the parent thread (pooled Buffers cannot be transferred).
  const rgba = new ArrayBuffer(data.byteLength);
  new Uint8Array(rgba).set(data);
  parentPort.postMessage(
    { ok: true, width, height, hasAlpha, rgba },
    [rgba]
  );
})().catch(() => {
  sendFailure('INVALID_INPUT', 'The HEIC image could not be decoded.');
});
