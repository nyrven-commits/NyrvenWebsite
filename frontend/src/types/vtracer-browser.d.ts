declare module 'virtual:vtracer-browser' {
  import type { VtracerConfig } from '@/lib/image-to-svg/types';

  export function initVtracer(wasmUrl: string | URL): Promise<void>;
  export function vectorize_rgba(
    data: Uint8Array | number[],
    width: number,
    height: number,
    options: VtracerConfig,
  ): string;
  export function vectorize_bytes(data: Uint8Array | number[], options: VtracerConfig): string;
}
