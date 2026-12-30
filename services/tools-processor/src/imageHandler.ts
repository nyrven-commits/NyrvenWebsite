import { open, readFile, stat } from 'node:fs/promises';
import sharp from 'sharp';
import {
  OUTPUT_FORMATS,
  TOOL_ERROR_CODES,
  getToolDefinition,
  normalizeImageSettings,
  type ImageSettings,
  type ServerToolId,
} from '@nyrven/tools-contract';
import { ProcessorError } from './errors.js';
import { detectImageFormat } from './fileSignature.js';
import { validateHeicContainer } from './heicContainer.js';
import { decodeHeicToRgba } from './heicDecoder.js';

export interface ImageHandlerLimits {
  maxInputPixels: number;
  maxOutputPixels: number;
  maxOutputDimension: number;
  maxOutputBytes: number;
  maxInputBytes?: number;
}

export interface ConvertImageInput {
  inputPath: string;
  outputPath: string;
  toolId: ServerToolId;
  settings: ImageSettings | unknown;
  limits: ImageHandlerLimits;
  signal?: AbortSignal;
}

export interface ConvertedImage {
  width: number;
  height: number;
  size: number;
  mime: string;
  ext: string;
  format: 'png' | 'jpg' | 'avif';
}

const SEPIA_MATRIX: [[number, number, number], [number, number, number], [number, number, number]] = [
  [0.393, 0.769, 0.189],
  [0.349, 0.686, 0.168],
  [0.272, 0.534, 0.131],
];

const PNG_COMPRESSION_LEVEL: Record<ImageSettings['compressionLevel'], number> = {
  fast: 4,
  balanced: 7,
  max: 9,
};

const AVIF_EFFORT: Record<ImageSettings['compressionLevel'], number> = {
  fast: 2,
  balanced: 4,
  max: 6,
};

const SHARP_FIT: Record<ImageSettings['fit'], 'inside' | 'cover' | 'fill' | 'contain'> = {
  max: 'inside',
  crop: 'cover',
  scale: 'fill',
  pad: 'contain',
};

/** Outputs up to 25 MP are fully decoded once more to prove the bytes are a real image. */
export const FULL_DECODE_MAX_PIXELS = 25_000_000;

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace('#', '');
  return {
    r: Number.parseInt(cleaned.slice(0, 2), 16),
    g: Number.parseInt(cleaned.slice(2, 4), 16),
    b: Number.parseInt(cleaned.slice(4, 6), 16),
  };
}

function sourceSharpFormat(format: string): string {
  if (format === 'jpg') return 'jpeg';
  if (format === 'avif') return 'heif';
  return format;
}

function mapSharpError(error: unknown): ProcessorError {
  if (error instanceof ProcessorError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  if (/pixel limit|exceeds pixel|too large/.test(lower)) {
    return new ProcessorError(
      TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
      'Image dimensions exceed the processing pixel limit.',
      false
    );
  }
  if (
    /unsupported image format|corrupt|premature end|input file|input buffer|bad seek|truncated|invalid|vipsforeignload|pngload|jpegload|tiffload|heifload/.test(
      lower
    )
  ) {
    return new ProcessorError(
      TOOL_ERROR_CODES.INVALID_INPUT,
      'The input image is corrupt or could not be decoded.',
      false
    );
  }
  return new ProcessorError(TOOL_ERROR_CODES.INTERNAL_ERROR, 'Image conversion failed unexpectedly.', true);
}

async function readHead(filePath: string, length: number): Promise<Uint8Array> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

function computeTargetDimensions(
  probe: { width: number; height: number; orientation?: number },
  settings: ImageSettings
): { width: number; height: number } {
  let baseWidth = probe.width;
  let baseHeight = probe.height;
  if (settings.autoOrient && (probe.orientation ?? 1) >= 5) {
    [baseWidth, baseHeight] = [baseHeight, baseWidth];
  }
  if (settings.rotate === 90 || settings.rotate === 270) {
    [baseWidth, baseHeight] = [baseHeight, baseWidth];
  }

  const boundWidth = settings.width;
  const boundHeight = settings.height;
  if (boundWidth === null && boundHeight === null) {
    return { width: baseWidth, height: baseHeight };
  }

  if (settings.fit === 'max') {
    const scaleWidth = boundWidth !== null ? boundWidth / baseWidth : Number.POSITIVE_INFINITY;
    const scaleHeight = boundHeight !== null ? boundHeight / baseHeight : Number.POSITIVE_INFINITY;
    const scale = Math.min(scaleWidth, scaleHeight);
    return {
      width: Math.max(1, Math.round(baseWidth * scale)),
      height: Math.max(1, Math.round(baseHeight * scale)),
    };
  }

  // crop/pad/scale: missing bounds are derived from the source aspect ratio.
  if (boundWidth !== null && boundHeight !== null) {
    return { width: boundWidth, height: boundHeight };
  }
  if (boundWidth !== null) {
    return {
      width: boundWidth,
      height: Math.max(1, Math.round((baseHeight * boundWidth) / baseWidth)),
    };
  }
  return {
    width: Math.max(1, Math.round((baseWidth * (boundHeight as number)) / baseHeight)),
    height: boundHeight as number,
  };
}

function assertOutputWithinLimits(
  width: number,
  height: number,
  limits: ImageHandlerLimits,
  errorCode: string = TOOL_ERROR_CODES.INVALID_SETTINGS
): void {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    width > limits.maxOutputDimension ||
    height > limits.maxOutputDimension ||
    width * height > limits.maxOutputPixels
  ) {
    throw new ProcessorError(
      errorCode,
      `Requested output dimensions exceed the ${limits.maxOutputDimension}px / ${Math.floor(
        limits.maxOutputPixels / 1_000_000
      )}MP limit.`,
      false
    );
  }
}

/**
 * Applies an EXIF orientation (1-8) to raw Sharp pixels. heic-decode/libheif
 * applies HEIF irot/imir transforms itself but does not rotate by EXIF.
 */
function applyExifOrientation(pipeline: sharp.Sharp, orientation: number): sharp.Sharp {
  switch (orientation) {
    case 2:
      return pipeline.flop();
    case 3:
      return pipeline.rotate(180);
    case 4:
      return pipeline.flip();
    case 5:
      return pipeline.rotate(270).flop();
    case 6:
      return pipeline.rotate(90);
    case 7:
      return pipeline.rotate(90).flop();
    case 8:
      return pipeline.rotate(270);
    default:
      return pipeline;
  }
}

const DEFAULT_MAX_INPUT_BYTES = 50 * 1024 * 1024;

/**
 * Real Sharp conversion pipeline for server image tools (Phase 1 + HEIC).
 * Validates the source container, applies the normalized settings, writes the
 * output, then verifies the output magic bytes, Sharp metadata, dimensions,
 * decoded pixel buffer, and size.
 */
export async function convertImage(input: ConvertImageInput): Promise<ConvertedImage> {
  const definition = getToolDefinition(input.toolId);
  if (!definition || definition.handler !== 'image.convert') {
    throw new ProcessorError(TOOL_ERROR_CODES.TOOL_NOT_FOUND, 'Tool is not registered for image processing.', false);
  }
  const normalized = normalizeImageSettings(input.toolId, input.settings);
  if (!normalized.ok) {
    const first = normalized.issues[0];
    throw new ProcessorError(
      TOOL_ERROR_CODES.INVALID_SETTINGS,
      first ? `Invalid setting "${first.field}": ${first.message}` : 'Invalid tool settings.',
      false
    );
  }
  const settings = normalized.settings;
  const outputFormat = definition.outputFormat;
  const limits = input.limits;

  try {
    let probe: { width: number; height: number; orientation?: number };
    let pipeline: sharp.Sharp;
    const isHeic = definition.sourceFormat === 'heic';
    let heicHasAlpha = false;

    if (isHeic) {
      const maxInputBytes = limits.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES;
      const containerBytes = await readFile(input.inputPath);
      if (containerBytes.byteLength > maxInputBytes) {
        throw new ProcessorError(
          TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
          'Input file exceeds the processing size limit.',
          false
        );
      }
      if (input.signal?.aborted) {
        throw new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'HEIC decoding timed out.', true);
      }
      const container = validateHeicContainer(containerBytes, {
        maxInputPixels: limits.maxInputPixels,
        maxInputDimension: limits.maxOutputDimension,
      });
      const decoded = await decodeHeicToRgba({
        inputPath: input.inputPath,
        maxPixels: limits.maxInputPixels,
        maxDimension: limits.maxOutputDimension,
        signal: input.signal,
      });
      if (decoded.width * decoded.height > limits.maxInputPixels) {
        throw new ProcessorError(
          TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
          'Input image exceeds the processing pixel limit.',
          false
        );
      }
      heicHasAlpha = decoded.hasAlpha;
      probe = { width: decoded.width, height: decoded.height, orientation: container.orientation };
      pipeline = sharp(decoded.rgba, {
        raw: { width: decoded.width, height: decoded.height, channels: 4 },
        limitInputPixels: limits.maxInputPixels,
      });
      if (settings.autoOrient) {
        pipeline = applyExifOrientation(pipeline, container.orientation);
      }
    } else {
      const sharpProbe = await sharp(input.inputPath, {
        failOn: 'error',
        limitInputPixels: limits.maxInputPixels,
        animated: false,
        pages: 1,
      }).metadata();

      if (sharpProbe.format !== sourceSharpFormat(definition.sourceFormat)) {
        throw new ProcessorError(
          TOOL_ERROR_CODES.INVALID_FILE_TYPE,
          `File content is not a valid ${definition.sourceFormat.toUpperCase()} image.`,
          false
        );
      }
      if (!sharpProbe.width || !sharpProbe.height) {
        throw new ProcessorError(TOOL_ERROR_CODES.INVALID_INPUT, 'Input image has no readable dimensions.', false);
      }
      if (sharpProbe.width * sharpProbe.height > limits.maxInputPixels) {
        throw new ProcessorError(
          TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
          'Input image exceeds the processing pixel limit.',
          false
        );
      }
      probe = sharpProbe;
      pipeline = sharp(input.inputPath, {
        failOn: 'error',
        limitInputPixels: limits.maxInputPixels,
        animated: false,
        pages: 1,
        sequentialRead: true,
      });

      if (!settings.autoOrient && outputFormat === 'avif' && probe.orientation && probe.orientation !== 1) {
        // Sharp's libheif encoder otherwise carries the source EXIF orientation into
        // the AVIF irot property even when autoOrient is disabled.
        pipeline = pipeline.withMetadata({ orientation: 1 });
      }
      if (settings.autoOrient) {
        pipeline = pipeline.autoOrient();
      }
    }

    const target = computeTargetDimensions(probe, settings);
    assertOutputWithinLimits(target.width, target.height, limits);

    const background = hexToRgb(settings.background);

    if (settings.rotate !== 0) {
      pipeline = pipeline.rotate(settings.rotate);
    }
    if (settings.flipH) {
      pipeline = pipeline.flop();
    }
    if (settings.flipV) {
      pipeline = pipeline.flip();
    }
    if (settings.width !== null || settings.height !== null) {
      pipeline = pipeline.resize({
        width: settings.width ?? undefined,
        height: settings.height ?? undefined,
        fit: SHARP_FIT[settings.fit],
        position: 'centre',
        background,
      });
    }

    switch (settings.colorSpace) {
      case 'grayscale':
        pipeline = pipeline.grayscale();
        break;
      case 'sepia':
        // Convert to 3+ band sRGB first so recomb works for 1-band grayscale sources.
        pipeline = pipeline.toColourspace('srgb').grayscale().recomb(SEPIA_MATRIX);
        break;
      case 'bw':
        pipeline = pipeline.grayscale().linear(1.6, -64);
        break;
      case 'srgb':
      default:
        break;
    }

    if (settings.sharpen) {
      pipeline = pipeline.sharpen({ sigma: 0.8 });
    }

    if (!settings.stripMetadata) {
      // HEIC pixels come from the decoder without source metadata, so there is
      // nothing to keep except the normalized orientation and chosen density.
      pipeline = (isHeic ? pipeline : pipeline.keepMetadata()).withMetadata({
        density: settings.density,
        orientation: 1,
      });
    } else if (outputFormat === 'png' || outputFormat === 'jpg') {
      // Honours the DPI selector without carrying over source EXIF/XMP/IPTC.
      pipeline = pipeline.withMetadata({ density: settings.density });
    }

    if (outputFormat === 'jpg') {
      pipeline = pipeline.flatten({ background });
    }

    switch (outputFormat) {
      case 'png':
        if (isHeic && !heicHasAlpha) {
          pipeline = pipeline.removeAlpha();
        }
        pipeline = pipeline.png({
          progressive: settings.progressive,
          compressionLevel: PNG_COMPRESSION_LEVEL[settings.compressionLevel],
          adaptiveFiltering: settings.compressionLevel !== 'fast',
        });
        break;
      case 'jpg':
        // mozjpeg defaults force progressive scans, which would ignore progressive=false.
        pipeline = pipeline.jpeg({
          quality: settings.quality,
          progressive: settings.progressive,
          mozjpeg: false,
          optimiseCoding: settings.compressionLevel !== 'fast',
          trellisQuantisation: settings.compressionLevel === 'max',
          overshootDeringing: settings.compressionLevel === 'max',
          chromaSubsampling: settings.compressionLevel === 'max' ? '4:4:4' : '4:2:0',
        });
        break;
      case 'avif':
        pipeline = pipeline.avif({
          quality: settings.quality,
          effort: AVIF_EFFORT[settings.compressionLevel],
          chromaSubsampling: settings.compressionLevel === 'max' ? '4:4:4' : '4:2:0',
          bitdepth: 8,
        });
        break;
      default:
        throw new ProcessorError(TOOL_ERROR_CODES.UNSUPPORTED_FORMAT, 'Unsupported output format.', false);
    }

    await pipeline.toFile(input.outputPath);
    return await verifyOutput({
      outputPath: input.outputPath,
      expectedFormat: outputFormat,
      limits,
    });
  } catch (error) {
    throw mapSharpError(error);
  }
}

export async function verifyOutput(input: {
  outputPath: string;
  expectedFormat: 'png' | 'jpg' | 'avif';
  limits: ImageHandlerLimits;
  signal?: AbortSignal;
}): Promise<ConvertedImage> {
  const outputTarget = OUTPUT_FORMATS[input.expectedFormat];
  const head = await readHead(input.outputPath, 64);
  const detected = detectImageFormat(head);
  if (detected !== input.expectedFormat) {
    throw new ProcessorError(
      TOOL_ERROR_CODES.OUTPUT_INVALID,
      'Output file content does not match the requested format.',
      false
    );
  }

  const fileStat = await sharp(input.outputPath, { failOn: 'error' }).metadata();
  if (fileStat.format !== outputTarget.sharpFormat) {
    throw new ProcessorError(TOOL_ERROR_CODES.OUTPUT_INVALID, 'Output image format verification failed.', false);
  }
  const width = fileStat.width;
  const height = fileStat.height;
  if (!width || !height) {
    throw new ProcessorError(TOOL_ERROR_CODES.OUTPUT_INVALID, 'Output image has no readable dimensions.', false);
  }
  if (
    width > input.limits.maxOutputDimension ||
    height > input.limits.maxOutputDimension ||
    width * height > input.limits.maxOutputPixels
  ) {
    throw new ProcessorError(
      TOOL_ERROR_CODES.OUTPUT_INVALID,
      'Output dimensions exceed the processing limit.',
      false
    );
  }
  const { size } = await stat(input.outputPath);
  if (!Number.isFinite(size) || size <= 0) {
    throw new ProcessorError(TOOL_ERROR_CODES.OUTPUT_INVALID, 'Output file is empty.', false);
  }
  if (size > input.limits.maxOutputBytes) {
    throw new ProcessorError(TOOL_ERROR_CODES.OUTPUT_TOO_LARGE, 'Output file exceeds the size limit.', false);
  }

  if (width * height <= FULL_DECODE_MAX_PIXELS) {
    const decoded = await sharp(input.outputPath, {
      failOn: 'error',
      limitInputPixels: input.limits.maxOutputPixels,
    })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const expectedBytes = width * height * decoded.info.channels;
    if (
      decoded.info.width !== width ||
      decoded.info.height !== height ||
      decoded.data.byteLength < expectedBytes
    ) {
      throw new ProcessorError(
        TOOL_ERROR_CODES.OUTPUT_INVALID,
        'Output image failed full decode verification.',
        false
      );
    }
  }

  return {
    width,
    height,
    size,
    mime: outputTarget.mime,
    ext: outputTarget.ext,
    format: input.expectedFormat,
  };
}
