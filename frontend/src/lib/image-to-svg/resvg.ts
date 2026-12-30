import { Resvg, initWasm } from '@resvg/resvg-wasm';
import resvgWasmUrl from '@resvg/resvg-wasm/index_bg.wasm?url';
import { unpremultiplyRgba } from './color';

let initPromise: Promise<void> | null = null;

/** Initialize resvg-wasm once per worker/runtime. */
export function initResvgRenderer(wasmUrl: string | URL = resvgWasmUrl): Promise<void> {
  if (!initPromise) {
    initPromise = initWasm(wasmUrl).catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}

/**
 * Rasterize an SVG at its original dimensions with resvg-wasm and return
 * straight (unpremultiplied) RGBA8. resvg/tiny-skia emits premultiplied pixels,
 * so the conversion is required before any fidelity comparison.
 */
export function renderSvgToStraightRgba(svg: string, width: number, height: number): Uint8Array {
  if (typeof Resvg !== 'function') {
    throw new Error('resvg-wasm is not initialized.');
  }
  const renderer = new Resvg(svg, { fitTo: { mode: 'original' } });
  let rendered: { width: number; height: number; pixels: Uint8Array; free(): void } | null = null;
  try {
    rendered = renderer.render();
    if (rendered.width !== width || rendered.height !== height) {
      throw new Error(
        `Renderer returned ${rendered.width}x${rendered.height} instead of ${width}x${height}.`,
      );
    }
    return unpremultiplyRgba(rendered.pixels);
  } finally {
    rendered?.free();
    renderer.free();
  }
}
