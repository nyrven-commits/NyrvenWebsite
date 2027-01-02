import { fitWithinLimits, type RgbaImage } from './backgroundCutout';

/**
 * Canvas / DOM plumbing for the background tools. Kept separate from the pure pixel
 * algorithms so those stay testable in Node.
 */

export interface LoadedRgbaImage {
  image: RgbaImage;
  sourceWidth: number;
  sourceHeight: number;
  /** True when the source was downscaled to respect the interactive budgets. */
  scaled: boolean;
}

interface DecodedSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function decodeFile(file: Blob): Promise<DecodedSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Fall through to the <img> decoder (older Safari, some SVG inputs).
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const width = img.naturalWidth || 1024;
    const height = img.naturalHeight || 1024;
    return {
      source: img,
      width,
      height,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function loadRgbaFromFile(file: File): Promise<LoadedRgbaImage> {
  const decoded = await decodeFile(file);
  try {
    const target = fitWithinLimits(decoded.width, decoded.height);
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, target.width, target.height);
    const data = ctx.getImageData(0, 0, target.width, target.height);
    return {
      image: { width: data.width, height: data.height, data: data.data },
      sourceWidth: decoded.width,
      sourceHeight: decoded.height,
      scaled: target.scale < 1,
    };
  } finally {
    decoded.release();
  }
}

/**
 * Decodes an already-validated AI output blob without resizing it.
 *
 * The provider preserves the submitted dimensions, so any scaling here would desync the
 * alpha mask from the reported metadata.
 */
export async function loadRgbaFromBlob(blob: Blob): Promise<RgbaImage> {
  const decoded = await decodeFile(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(decoded.source, 0, 0, decoded.width, decoded.height);
    const data = ctx.getImageData(0, 0, decoded.width, decoded.height);
    return { width: data.width, height: data.height, data: data.data };
  } finally {
    decoded.release();
  }
}

/** ImageData view over the same buffer, so painting writes straight into the canvas. */
export function sharedImageData(image: RgbaImage): ImageData {
  return new ImageData(image.data, image.width, image.height);
}

export async function encodeRgbaImage(
  image: RgbaImage,
  mimeType: 'image/png' | 'image/webp',
  quality = 0.95,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), mimeType, mimeType === 'image/webp' ? quality : undefined);
  });
  if (!blob) throw new Error('The browser could not encode the image.');
  if (mimeType === 'image/webp' && blob.type !== 'image/webp') {
    throw new Error('This browser cannot encode WebP. Choose PNG instead.');
  }
  return blob;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Give the browser a tick to start the download before releasing the URL.
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function buildOutputName(originalName: string, suffix: string, extension: string): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'cutout';
  const cleanSuffix = suffix.trim();
  return `${base}${cleanSuffix}.${extension}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const power = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** power;
  return `${value >= 10 || power === 0 ? Math.round(value) : value.toFixed(1)} ${units[power]}`;
}
