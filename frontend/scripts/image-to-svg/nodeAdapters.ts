import fs from 'node:fs';
import { createRequire } from 'node:module';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { Resvg, initWasm } from '@resvg/resvg-wasm';
import { unpremultiplyRgba } from '../../src/lib/image-to-svg/color';
import { detectRasterMime } from '../../src/lib/image-to-svg/rasterFormat';
import type { PipelineAdapters, VtracerConfig } from '../../src/lib/image-to-svg/types';

const require = createRequire(import.meta.url);
const vtracer = require('@visioncortex/vtracer') as {
  convertPixels(rgba: Uint8Array, width: number, height: number, options: unknown): string;
};

let resvgReady: Promise<void> | null = null;

export function initNodeResvg(): Promise<void> {
  if (!resvgReady) {
    const wasmPath = require.resolve('@resvg/resvg-wasm/index_bg.wasm');
    resvgReady = initWasm(fs.readFileSync(wasmPath));
  }
  return resvgReady;
}

export function decodeRaster(bytes: Uint8Array): { rgba: Uint8Array; width: number; height: number } {
  const mime = detectRasterMime(bytes);
  if (mime === 'image/png') {
    const png = PNG.sync.read(Buffer.from(bytes));
    return { rgba: new Uint8Array(png.data), width: png.width, height: png.height };
  }
  if (mime === 'image/jpeg') {
    const decoded = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
    return { rgba: new Uint8Array(decoded.data), width: decoded.width, height: decoded.height };
  }
  throw new Error(`Node benchmark decoder supports PNG and JPEG only, received ${mime ?? 'unknown format'}.`);
}

export function renderSvgNode(svg: string, width: number, height: number): Uint8Array {
  const renderer = new Resvg(svg, { fitTo: { mode: 'original' } });
  let rendered: { width: number; height: number; pixels: Uint8Array; free(): void } | null = null;
  try {
    rendered = renderer.render();
    if (rendered.width !== width || rendered.height !== height) {
      throw new Error(`resvg returned ${rendered.width}x${rendered.height}, expected ${width}x${height}.`);
    }
    return unpremultiplyRgba(rendered.pixels);
  } finally {
    rendered?.free();
    renderer.free();
  }
}

export function createNodeAdapters(extra?: Partial<PipelineAdapters>): PipelineAdapters {
  return {
    vectorize: (rgba, width, height, config: VtracerConfig) => {
      const result = vtracer.convertPixels(rgba, width, height, config);
      if (typeof result !== 'string') throw new Error('VTracer did not return an SVG string.');
      return result;
    },
    rasterize: (svg, width, height) => renderSvgNode(svg, width, height),
    ...extra,
  };
}
