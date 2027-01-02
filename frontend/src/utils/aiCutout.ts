import {
  cloneRgbaImage,
  cropToBounds,
  featherAlpha,
  flattenOnColor,
  paintBrush,
  summarizeAlpha,
  type AlphaStats,
  type Bounds,
  type Point,
  type RgbColor,
  type RgbaImage,
} from './backgroundCutout';

/**
 * Editable state for an AI background-removal result.
 *
 * The provider returns a transparent PNG. We keep three things separate:
 *  - `source`: the original pixels, never mutated (needed for restore strokes),
 *  - `aiResult`: the untouched provider alpha, used by "reset edits",
 *  - `working`: the alpha the user is currently refining.
 */

export interface AiCutoutState {
  source: RgbaImage;
  aiResult: RgbaImage;
  working: RgbaImage;
  /** Untouched provider alpha channel. */
  aiAlpha: Uint8ClampedArray;
  /** Original source alpha channel, which a restore stroke can bring back. */
  sourceAlpha: Uint8ClampedArray;
}

export function extractAlpha(image: RgbaImage): Uint8ClampedArray<ArrayBuffer> {
  const alpha = new Uint8ClampedArray(image.width * image.height);
  for (let index = 0; index < alpha.length; index += 1) {
    alpha[index] = image.data[index * 4 + 3];
  }
  return alpha;
}

export function createAiCutoutState(source: RgbaImage, aiResult: RgbaImage): AiCutoutState {
  if (source.width !== aiResult.width || source.height !== aiResult.height) {
    throw new Error('The AI result must match the submitted image dimensions.');
  }
  return {
    source,
    aiResult,
    working: cloneRgbaImage(aiResult),
    aiAlpha: extractAlpha(aiResult),
    sourceAlpha: extractAlpha(source),
  };
}

/** Discards every manual erase/restore stroke and returns the untouched provider alpha. */
export function resetAiCutout(state: AiCutoutState): RgbaImage {
  return cloneRgbaImage(state.aiResult);
}

export interface AiBrushStroke {
  mode: 'erase' | 'restore';
  from: Point;
  to: Point;
  /** Brush radius in image pixels. */
  radius: number;
  hardness: number;
  /** Alpha when the stroke started, so overlapping samples stay idempotent. */
  reference?: Uint8ClampedArray;
  /** Strongest weight per pixel for the whole stroke. */
  weights?: Uint8Array;
}

/**
 * Applies one brush segment to the working cutout.
 *
 * Erase lowers working alpha. Restore blends toward the *source* alpha, so a subject the
 * model removed can genuinely be brought back instead of only restoring the model's own
 * transparent output.
 */
export function applyAiCutoutBrush(
  state: AiCutoutState,
  stroke: AiBrushStroke
): { changed: number; bounds: Bounds | null } {
  return paintBrush(state.working, stroke.from, stroke.to, {
    mode: stroke.mode,
    radius: stroke.radius,
    hardness: stroke.hardness,
    baseAlpha: stroke.mode === 'restore' ? state.sourceAlpha : undefined,
    reference: stroke.reference,
    weights: stroke.weights,
  });
}

/** Feather is a derived preview/export step; it never mutates the editable alpha. */
export function buildAiCutoutPreview(image: RgbaImage, featherRadius: number): RgbaImage {
  if (!Number.isFinite(featherRadius) || featherRadius <= 0) return image;
  const copy = cloneRgbaImage(image);
  featherAlpha(copy, featherRadius);
  return copy;
}

export function summarizeAiCutout(image: RgbaImage): AlphaStats {
  return summarizeAlpha(image);
}

export function isAiCutoutEmpty(image: RgbaImage): boolean {
  return summarizeAlpha(image).transparent === image.width * image.height;
}

export function trimAiCutoutToSubject(image: RgbaImage): RgbaImage | null {
  const bounds = summarizeAlpha(image).bounds;
  if (!bounds) return null;
  return cropToBounds(image, bounds);
}

export type CutoutBackgroundMode = 'transparent' | 'solid' | 'white';

export function composeAiCutout(
  image: RgbaImage,
  mode: CutoutBackgroundMode,
  solidColor: RgbColor
): RgbaImage {
  if (mode === 'white') return flattenOnColor(image, { r: 248, g: 249, b: 250 });
  if (mode === 'solid') return flattenOnColor(image, solidColor);
  return image;
}
