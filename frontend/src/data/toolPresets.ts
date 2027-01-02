import type { ToolCategory } from './types';

export type ToolWorkspaceFamily = 'image' | 'document' | 'video' | 'audio' | 'dev-text';

export type SettingControlType = 'select' | 'number' | 'range' | 'text' | 'toggle' | 'color' | 'multiselect';

export interface SettingOptionChoice {
  label: string;
  value: string;
}

export interface ToolSettingField {
  key: string;
  label: string;
  group: string;
  type: SettingControlType;
  defaultValue: string | number | boolean | string[];
  description?: string;
  placeholder?: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: SettingOptionChoice[];
  /** Optional predicate to hide/show dependent settings cleanly */
  when?: { key: string; equals: string | boolean };
}

export interface ToolWorkspaceProfile {
  family: ToolWorkspaceFamily;
  mode: 'browser' | 'hybrid' | 'engine';
  sourceFormat?: string;
  targetFormat?: string;
  accept: string;
  acceptLabel: string;
  multiple: boolean;
  maxSizeMb: number;
  actionLabel: string;
  fields: ToolSettingField[];
  engineLabel: string;
  /** Optional format/feature hint shown in the tool header when no source→target pair exists */
  formatHint?: string;
  /** Identifies specialized sub-views within a family */
  specialKind?:
    | 'palette'
    | 'favicon'
    | 'color-picker'
    | 'enhancer'
    | 'bg-eraser'
    | 'bg-remover'
    | 'image-to-svg'
    | 'pdf-merge'
    | 'pdf-split'
    | 'pdf-rotate'
    | 'pdf-watermark'
    | 'pdf-numbers'
    | 'pdf-meta'
    | 'pdf-text'
    | 'diff'
    | 'uuid'
    | 'regex'
    | 'timestamp'
    | 'md-preview'
    | 'color-convert'
    | 'svg'
    | 'svg-to-xml';
}

const IMAGE_FORMATS = new Set(['JPG', 'JPEG', 'PNG', 'WEBP', 'ICO', 'AVIF', 'BMP', 'SVG', 'GIF', 'TIFF', 'HEIC']);
const AUDIO_FORMATS = new Set(['MP3', 'WAV', 'M4A', 'FLAC', 'OGG', 'AAC', 'OPUS']);

const FORMAT_ACCEPT_MAP: Record<string, string> = {
  JPG: 'image/jpeg,.jpg,.jpeg',
  JPEG: 'image/jpeg,.jpg,.jpeg',
  PNG: 'image/png,.png',
  WEBP: 'image/webp,.webp',
  AVIF: 'image/avif,.avif',
  BMP: 'image/bmp,.bmp',
  SVG: 'image/svg+xml,.svg',
  GIF: 'image/gif,.gif',
  TIFF: 'image/tiff,.tif,.tiff',
  HEIC: 'image/heic,image/heif,.heic,.heif',
  ICO: 'image/x-icon,.ico',
  PDF: 'application/pdf,.pdf',
  DOCX: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  PPTX: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
  XLSX: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  CSV: 'text/csv,.csv',
  TXT: 'text/plain,.txt',
  MD: 'text/markdown,.md,.markdown',
  MARKDOWN: 'text/markdown,.md,.markdown',
  HTML: 'text/html,.html,.htm',
  MP4: 'video/mp4,.mp4',
  WEBM: 'video/webm,.webm',
  MOV: 'video/quicktime,.mov',
  MKV: 'video/x-matroska,.mkv',
  AVI: 'video/x-msvideo,.avi',
  MP3: 'audio/mpeg,.mp3',
  WAV: 'audio/wav,.wav',
  M4A: 'audio/mp4,.m4a',
  FLAC: 'audio/flac,.flac',
  OGG: 'audio/ogg,.ogg',
};

function parsePair(name: string): { source?: string; target?: string } {
  const match = name.match(/^([A-Za-z0-9]+)\s+to\s+([A-Za-z0-9]+)$/i);
  if (!match) return {};
  return {
    source: match[1].toUpperCase(),
    target: match[2].toUpperCase(),
  };
}

function buildImageFields(slug: string, source?: string, target?: string): ToolSettingField[] {
  const outFmt = target || source || 'PNG';
  const isPdfTarget = outFmt === 'PDF';
  const isIco = outFmt === 'ICO' || slug === 'favicon-generator';
  const isLossy = outFmt === 'JPG' || outFmt === 'JPEG' || outFmt === 'WEBP' || outFmt === 'AVIF';
  const isPalette = slug === 'color-palette-extractor';

  if (slug === 'image-enhancer') {
    return [
      {
        key: 'upscaleFactor',
        label: 'Upscale Factor',
        group: 'Enhancement',
        type: 'select',
        defaultValue: '2x',
        options: [
          { label: '1× (Denoise & Sharpen only)', value: '1x' },
          { label: '2× Resolution', value: '2x' },
          { label: '4× Super-Resolution', value: '4x' },
          { label: '6× High-Detail Upscale', value: '6x' },
          { label: '8× Ultra-Resolution', value: '8x' },
          { label: '12× Extreme Upscale', value: '12x' },
          { label: '16× Maximum Upscale', value: '16x' },
        ],
      },
      {
        key: 'enhanceProfile',
        label: 'Enhancement Profile',
        group: 'Enhancement',
        type: 'select',
        defaultValue: 'auto',
        options: [
          { label: 'Auto Detect (Recommended)', value: 'auto' },
          { label: 'Photo / Realistic', value: 'photo' },
          { label: 'Illustration / Anime', value: 'art' },
          { label: 'Text & Documents', value: 'text' },
        ],
      },
      {
        key: 'denoiseStrength',
        label: 'Denoise Strength',
        group: 'Enhancement',
        type: 'range',
        min: 0,
        max: 100,
        step: 5,
        defaultValue: 25,
        unit: '%',
      },
      {
        key: 'sharpenStrength',
        label: 'Sharpen Strength',
        group: 'Enhancement',
        type: 'range',
        min: 0,
        max: 100,
        step: 5,
        defaultValue: 40,
        unit: '%',
      },
      {
        key: 'detailRecovery',
        label: 'Detail Recovery',
        group: 'Enhancement',
        type: 'range',
        min: 0,
        max: 100,
        step: 5,
        defaultValue: 35,
        unit: '%',
      },
      {
        key: 'faceRestore',
        label: 'Face & Portrait Restore',
        group: 'Enhancement',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'colorEnhance',
        label: 'Auto Color & Contrast',
        group: 'Enhancement',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'outputFormat',
        label: 'Output Format',
        group: 'Output',
        type: 'select',
        defaultValue: 'png',
        options: [
          { label: 'PNG (Lossless)', value: 'png' },
          { label: 'JPG (Compact)', value: 'jpg' },
          { label: 'WebP (Modern)', value: 'webp' },
        ],
      },
      {
        key: 'quality',
        label: 'Output Quality',
        group: 'Output',
        type: 'range',
        min: 10,
        max: 100,
        step: 1,
        defaultValue: 92,
        unit: '%',
        description: 'Applies to JPG and WebP output.',
      },
      {
        key: 'preserveTransparency',
        label: 'Preserve transparent background',
        group: 'Output',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'filenameSuffix',
        label: 'Filename Suffix',
        group: 'Output',
        type: 'text',
        defaultValue: '-enhanced',
        placeholder: '-enhanced',
      },
    ];
  }

  if (slug === 'background-eraser') {
    return [
      {
        key: 'outputFormat',
        label: 'Output Format',
        group: 'Export',
        type: 'select',
        defaultValue: 'png',
        options: [
          { label: 'PNG (Transparent)', value: 'png' },
          { label: 'WebP (Transparent)', value: 'webp' },
        ],
      },
      {
        key: 'trimTransparent',
        label: 'Trim transparent edges on export',
        group: 'Export',
        type: 'toggle',
        defaultValue: false,
      },
      {
        key: 'filenameSuffix',
        label: 'Filename Suffix',
        group: 'Export',
        type: 'text',
        defaultValue: '-erased',
        placeholder: '-erased',
      },
    ];
  }

  if (slug === 'image-to-svg') {
    // Output mode and quality preset are chosen in the workspace itself
    // (mode cards + preset chips); these fields are the pipeline budget
    // overrides passed to resolvePipelineSettings. Empty values fall back
    // to the selected preset's calibrated defaults.
    return [
      {
        key: 'maxRects',
        label: 'Rectangle Budget',
        group: 'Pixel-Perfect Geometry',
        type: 'number',
        min: 1000,
        max: 4000000,
        defaultValue: '',
        placeholder: 'Preset default',
        unit: 'rects',
        description: 'Hard ceiling for exact rectangles. Images that need more fail honestly instead of being downscaled.',
      },
      {
        key: 'maxSvgMb',
        label: 'SVG Size Budget',
        group: 'Pixel-Perfect Geometry',
        type: 'number',
        min: 1,
        max: 200,
        defaultValue: '',
        placeholder: 'Preset default',
        unit: 'MB',
      },
      {
        key: 'maxPaths',
        label: 'Path Budget',
        group: 'Editable Vector',
        type: 'number',
        min: 500,
        max: 200000,
        defaultValue: '',
        placeholder: 'Preset default',
        unit: 'paths',
        description: 'Ceiling for traced paths per candidate. Photographs deliberately stay bounded.',
      },
      {
        key: 'pathPrecision',
        label: 'Coordinate Precision',
        group: 'Editable Vector',
        type: 'number',
        min: 1,
        max: 5,
        defaultValue: '',
        placeholder: 'Preset default',
        unit: 'decimals',
        description: 'Decimal places kept in traced path coordinates (1-5).',
      },
      {
        key: 'maxAttempts',
        label: 'Candidate Attempts',
        group: 'Budgets & Verification',
        type: 'number',
        min: 1,
        max: 8,
        defaultValue: '',
        placeholder: 'Preset default',
        description: 'How many VTracer configurations are traced, rendered and compared before giving up (1-8).',
      },
      {
        key: 'timeBudgetSec',
        label: 'Time Budget',
        group: 'Budgets & Verification',
        type: 'number',
        min: 5,
        max: 180,
        defaultValue: '',
        placeholder: 'Preset default',
        unit: 's',
      },
      {
        key: 'filenameSuffix',
        label: 'Filename Suffix',
        group: 'Download',
        type: 'text',
        defaultValue: '-vector',
        placeholder: '-vector',
      },
    ];
  }

  if (slug === 'color-picker') {
    return [
      {
        key: 'defaultFormat',
        label: 'Primary Format',
        group: 'Picker Output',
        type: 'select',
        defaultValue: 'hex',
        options: [
          { label: 'HEX (#RRGGBB)', value: 'hex' },
          { label: 'RGB (r, g, b)', value: 'rgb' },
          { label: 'HSL (h, s%, l%)', value: 'hsl' },
          { label: 'HSV (h, s%, v%)', value: 'hsv' },
          { label: 'CMYK (c, m, y, k)', value: 'cmyk' },
        ],
      },
      {
        key: 'uppercaseHex',
        label: 'Uppercase HEX codes',
        group: 'Picker Output',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'includeAlpha',
        label: 'Include alpha channel',
        group: 'Picker Output',
        type: 'toggle',
        defaultValue: false,
      },
      {
        key: 'cssVarPrefix',
        label: 'CSS Variable Prefix',
        group: 'Picker Output',
        type: 'text',
        defaultValue: '--color-',
        placeholder: '--brand-',
      },
    ];
  }

  if (isPalette) {
    return [
      {
        key: 'colorCount',
        label: 'Palette Size',
        group: 'Extraction',
        type: 'range',
        min: 3,
        max: 16,
        step: 1,
        defaultValue: 6,
        unit: ' colors',
      },
      {
        key: 'format',
        label: 'Output Format',
        group: 'Extraction',
        type: 'select',
        defaultValue: 'hex',
        options: [
          { label: 'HEX (#RRGGBB)', value: 'hex' },
          { label: 'RGB (r, g, b)', value: 'rgb' },
          { label: 'HSL (h, s%, l%)', value: 'hsl' },
          { label: 'CSS Variables', value: 'css' },
        ],
      },
      {
        key: 'sortBy',
        label: 'Sort Colors',
        group: 'Extraction',
        type: 'select',
        defaultValue: 'dominance',
        options: [
          { label: 'Most Dominant', value: 'dominance' },
          { label: 'Brightness (Light → Dark)', value: 'luminance' },
        ],
      },
      {
        key: 'ignoreExtremes',
        label: 'Ignore near-white / near-black',
        group: 'Extraction',
        type: 'toggle',
        defaultValue: false,
      },
    ];
  }

  const fields: ToolSettingField[] = [];

  if (isPdfTarget) {
    fields.push(
      {
        key: 'pageSize',
        label: 'Page Size',
        group: 'PDF Layout',
        type: 'select',
        defaultValue: 'fit',
        options: [
          { label: 'Fit to Image', value: 'fit' },
          { label: 'A4 (210 × 297 mm)', value: 'a4' },
          { label: 'US Letter (8.5 × 11 in)', value: 'letter' },
          { label: 'Legal (8.5 × 14 in)', value: 'legal' },
          { label: 'A3 (297 × 420 mm)', value: 'a3' },
        ],
      },
      {
        key: 'orientation',
        label: 'Orientation',
        group: 'PDF Layout',
        type: 'select',
        defaultValue: 'auto',
        options: [
          { label: 'Auto Detect', value: 'auto' },
          { label: 'Portrait', value: 'portrait' },
          { label: 'Landscape', value: 'landscape' },
        ],
      },
      {
        key: 'margin',
        label: 'Page Margin',
        group: 'PDF Layout',
        type: 'select',
        defaultValue: 'none',
        options: [
          { label: 'No Margin (0 mm)', value: 'none' },
          { label: 'Narrow (6 mm)', value: 'narrow' },
          { label: 'Normal (15 mm)', value: 'normal' },
          { label: 'Wide (25 mm)', value: 'wide' },
        ],
      },
      {
        key: 'mergeAll',
        label: 'Merge all images into one PDF',
        group: 'PDF Layout',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'quality',
        label: 'Image Quality',
        group: 'Compression & Quality',
        type: 'range',
        min: 10,
        max: 100,
        step: 1,
        defaultValue: 88,
        unit: '%',
      },
      {
        key: 'stripMetadata',
        label: 'Strip EXIF / ICC Metadata',
        group: 'Metadata & Output',
        type: 'toggle',
        defaultValue: true,
      },
    );
    return fields;
  }

  if (isIco) {
    fields.push(
      {
        key: 'icoSizes',
        label: 'Icon Sizes (px)',
        group: 'Icon Output',
        type: 'multiselect',
        defaultValue: slug === 'favicon-generator' ? ['16', '32', '48', '180', '192', '512'] : ['16', '32', '48', '64', '128', '256'],
        options: [
          { label: '16×16', value: '16' },
          { label: '32×32', value: '32' },
          { label: '48×48', value: '48' },
          { label: '64×64', value: '64' },
          { label: '128×128', value: '128' },
          { label: '180×180', value: '180' },
          { label: '192×192', value: '192' },
          { label: '256×256', value: '256' },
          { label: '512×512', value: '512' },
        ],
      },
      {
        key: 'fit',
        label: 'Fit Mode',
        group: 'Icon Output',
        type: 'select',
        defaultValue: 'pad',
        options: [
          { label: 'Contain (Pad)', value: 'pad' },
          { label: 'Crop (Cover)', value: 'crop' },
          { label: 'Stretch (Scale)', value: 'scale' },
        ],
      },
      {
        key: 'background',
        label: 'Background Fill',
        group: 'Icon Output',
        type: 'color',
        defaultValue: '#000000',
        description: 'Applied when padding transparent edges.',
      },
      {
        key: 'transparentBg',
        label: 'Keep transparent background',
        group: 'Icon Output',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'rounding',
        label: 'Corner Radius',
        group: 'Icon Output',
        type: 'range',
        min: 0,
        max: 50,
        step: 2,
        defaultValue: 0,
        unit: '%',
      },
    );
    return fields;
  }

  // Standard CloudConvert-style Image Options
  fields.push(
    {
      key: 'width',
      label: 'Width',
      group: 'Dimensions & Resize',
      type: 'number',
      min: 1,
      max: 10000,
      defaultValue: '',
      placeholder: 'Auto',
      unit: 'px',
    },
    {
      key: 'height',
      label: 'Height',
      group: 'Dimensions & Resize',
      type: 'number',
      min: 1,
      max: 10000,
      defaultValue: '',
      placeholder: 'Auto',
      unit: 'px',
    },
    {
      key: 'fit',
      label: 'Fit Mode',
      group: 'Dimensions & Resize',
      type: 'select',
      defaultValue: slug === 'image-cropper' ? 'crop' : 'max',
      options: [
        { label: 'Max (Keep Aspect)', value: 'max' },
        { label: 'Crop (Fill & Center)', value: 'crop' },
        { label: 'Scale (Force Size)', value: 'scale' },
        { label: 'Pad (Letterbox)', value: 'pad' },
      ],
    },
    {
      key: 'density',
      label: 'Pixel Density (DPI)',
      group: 'Dimensions & Resize',
      type: 'select',
      defaultValue: '96',
      options: [
        { label: '72 DPI (Screen)', value: '72' },
        { label: '96 DPI (Web)', value: '96' },
        { label: '150 DPI (Draft Print)', value: '150' },
        { label: '300 DPI (High Print)', value: '300' },
        { label: '600 DPI (Archive)', value: '600' },
      ],
    },
    {
      key: 'quality',
      label: 'Output Quality',
      group: 'Compression & Encoding',
      type: 'range',
      min: 1,
      max: 100,
      step: 1,
      defaultValue: slug === 'image-compressor' ? 72 : isLossy ? 86 : 95,
      unit: '%',
    },
    {
      key: 'colorSpace',
      label: 'Color Space',
      group: 'Compression & Encoding',
      type: 'select',
      defaultValue: 'srgb',
      options: [
        { label: 'sRGB (Standard Web)', value: 'srgb' },
        { label: 'Grayscale', value: 'grayscale' },
        { label: 'Sepia Tone', value: 'sepia' },
        { label: 'High Contrast B&W', value: 'bw' },
      ],
    },
    {
      key: 'background',
      label: 'Background Fill',
      group: 'Compression & Encoding',
      type: 'color',
      defaultValue: '#FFFFFF',
      description: 'Used when flattening transparency or padding.',
    },
    {
      key: 'compressionLevel',
      label: 'Subsampling / Effort',
      group: 'Compression & Encoding',
      type: 'select',
      defaultValue: 'balanced',
      options: [
        { label: 'Fast (Lower effort)', value: 'fast' },
        { label: 'Balanced (Default)', value: 'balanced' },
        { label: 'Maximum Compression', value: 'max' },
      ],
    },
    {
      key: 'rotate',
      label: 'Rotate',
      group: 'Transform & Enhancement',
      type: 'select',
      defaultValue: slug === 'image-rotator' ? '90' : '0',
      options: [
        { label: '0° (Original)', value: '0' },
        { label: '90° Clockwise', value: '90' },
        { label: '180°', value: '180' },
        { label: '270° (90° CCW)', value: '270' },
      ],
    },
    {
      key: 'flipH',
      label: 'Flip Horizontal',
      group: 'Transform & Enhancement',
      type: 'toggle',
      defaultValue: slug === 'image-flipper',
    },
    {
      key: 'flipV',
      label: 'Flip Vertical',
      group: 'Transform & Enhancement',
      type: 'toggle',
      defaultValue: false,
    },
    {
      key: 'autoOrient',
      label: 'Auto-orient from EXIF',
      group: 'Transform & Enhancement',
      type: 'toggle',
      defaultValue: true,
    },
    {
      key: 'sharpen',
      label: 'Apply gentle sharpen',
      group: 'Transform & Enhancement',
      type: 'toggle',
      defaultValue: slug === 'image-enhancer',
    },
    {
      key: 'stripMetadata',
      label: 'Strip EXIF / GPS / ICC metadata',
      group: 'Metadata & Output',
      type: 'toggle',
      defaultValue: true,
    },
    {
      key: 'progressive',
      label: 'Progressive / Interlaced encoding',
      group: 'Metadata & Output',
      type: 'toggle',
      defaultValue: outFmt === 'JPG' || outFmt === 'JPEG' || outFmt === 'PNG',
    },
    {
      key: 'filenameSuffix',
      label: 'Filename Suffix',
      group: 'Metadata & Output',
      type: 'text',
      defaultValue: '',
      placeholder: 'e.g. -optimized',
    },
  );

  if (slug === 'background-remover') {
    fields.unshift(
      {
        key: 'bgOutputMode',
        label: 'Replacement Background',
        group: 'Subject & Mask',
        type: 'select',
        defaultValue: 'transparent',
        options: [
          { label: 'Transparent (PNG/WebP)', value: 'transparent' },
          { label: 'Solid Color', value: 'solid' },
          { label: 'Soft White Studio', value: 'white' },
        ],
      },
      {
        key: 'edgeFeather',
        label: 'Edge Feathering',
        group: 'Subject & Mask',
        type: 'range',
        min: 0,
        max: 10,
        step: 1,
        defaultValue: 2,
        unit: 'px',
      },
      {
        key: 'subjectTrim',
        label: 'Auto-crop to subject bounds',
        group: 'Subject & Mask',
        type: 'toggle',
        defaultValue: false,
      },
      {
        key: 'outputFormat',
        label: 'Output Format',
        group: 'Export',
        type: 'select',
        defaultValue: 'png',
        options: [
          { label: 'PNG (Lossless)', value: 'png' },
          { label: 'WebP (Smaller)', value: 'webp' },
        ],
      },
    );
  }

  if (slug === 'image-cropper') {
    fields.unshift({
      key: 'aspectRatio',
      label: 'Aspect Ratio Preset',
      group: 'Dimensions & Resize',
      type: 'select',
      defaultValue: '1:1',
      options: [
        { label: 'Freeform', value: 'free' },
        { label: '1:1 (Square)', value: '1:1' },
        { label: '16:9 (Widescreen)', value: '16:9' },
        { label: '4:3 (Classic)', value: '4:3' },
        { label: '3:2 (DSLR)', value: '3:2' },
        { label: '9:16 (Portrait / Story)', value: '9:16' },
      ],
    });
  }

  if (slug === 'image-resizer') {
    fields.unshift({
      key: 'resizeMode',
      label: 'Resize Mode',
      group: 'Dimensions & Resize',
      type: 'select',
      defaultValue: 'dimensions',
      options: [
        { label: 'Exact Width / Height (px)', value: 'dimensions' },
        { label: 'Percentage Scale (%)', value: 'percent' },
      ],
    }, {
      key: 'scalePercent',
      label: 'Scale Percentage',
      group: 'Dimensions & Resize',
      type: 'range',
      min: 5,
      max: 400,
      step: 5,
      defaultValue: 50,
      unit: '%',
      when: { key: 'resizeMode', equals: 'percent' },
    });
  }

  return fields;
}

function buildVideoFields(slug: string, target?: string): ToolSettingField[] {
  const isGif = target === 'GIF' || slug === 'gif-optimizer';
  if (isGif) {
    return [
      {
        key: 'width',
        label: 'Max Width',
        group: 'GIF Output',
        type: 'number',
        min: 64,
        max: 1920,
        defaultValue: 480,
        unit: 'px',
      },
      {
        key: 'fps',
        label: 'Frame Rate',
        group: 'GIF Output',
        type: 'select',
        defaultValue: '12',
        options: [
          { label: '8 FPS (Smallest)', value: '8' },
          { label: '10 FPS', value: '10' },
          { label: '12 FPS (Balanced)', value: '12' },
          { label: '15 FPS (Smooth)', value: '15' },
          { label: '24 FPS', value: '24' },
        ],
      },
      {
        key: 'colors',
        label: 'Color Palette',
        group: 'GIF Output',
        type: 'select',
        defaultValue: '128',
        options: [
          { label: '32 colors', value: '32' },
          { label: '64 colors', value: '64' },
          { label: '128 colors (Balanced)', value: '128' },
          { label: '256 colors (Max)', value: '256' },
        ],
      },
      {
        key: 'dither',
        label: 'Dithering',
        group: 'GIF Output',
        type: 'select',
        defaultValue: 'bayer',
        options: [
          { label: 'Bayer (Clean)', value: 'bayer' },
          { label: 'Floyd-Steinberg', value: 'floyd' },
          { label: 'None (Flat)', value: 'none' },
        ],
      },
      {
        key: 'loop',
        label: 'Loop Count',
        group: 'Timing & Loop',
        type: 'select',
        defaultValue: '0',
        options: [
          { label: 'Infinite Loop', value: '0' },
          { label: 'Play Once', value: '1' },
          { label: 'Loop 3 Times', value: '3' },
        ],
      },
      {
        key: 'trimStart',
        label: 'Trim Start',
        group: 'Timing & Loop',
        type: 'text',
        defaultValue: '00:00:00',
        placeholder: '00:00:00',
      },
      {
        key: 'trimEnd',
        label: 'Trim End',
        group: 'Timing & Loop',
        type: 'text',
        defaultValue: '',
        placeholder: 'End of clip',
      },
      {
        key: 'lossyLevel',
        label: 'Lossy Compression',
        group: 'Timing & Loop',
        type: 'range',
        min: 0,
        max: 200,
        step: 10,
        defaultValue: slug === 'gif-optimizer' ? 80 : 30,
      },
    ];
  }

  return [
    {
      key: 'videoCodec',
      label: 'Video Codec',
      group: 'Video Stream',
      type: 'select',
      defaultValue: target === 'WEBM' ? 'vp9' : 'h264',
      options:
        target === 'WEBM'
          ? [
              { label: 'VP9 (Recommended)', value: 'vp9' },
              { label: 'AV1 (Ultra Compact)', value: 'av1' },
              { label: 'VP8 (Legacy)', value: 'vp8' },
            ]
          : [
              { label: 'H.264 / AVC (Universal)', value: 'h264' },
              { label: 'H.265 / HEVC (Compact)', value: 'h265' },
              { label: 'AV1 (Next-Gen)', value: 'av1' },
              { label: 'Copy Stream (No Re-encode)', value: 'copy' },
            ],
    },
    {
      key: 'crf',
      label: 'Constant Quality (CRF)',
      group: 'Video Stream',
      type: 'range',
      min: 0,
      max: 51,
      step: 1,
      defaultValue: slug === 'video-compressor' ? 28 : 23,
      description: 'Lower = sharper & larger file. 18–28 recommended.',
    },
    {
      key: 'preset',
      label: 'Encoding Preset',
      group: 'Video Stream',
      type: 'select',
      defaultValue: 'medium',
      options: [
        { label: 'Ultrafast', value: 'ultrafast' },
        { label: 'Fast', value: 'fast' },
        { label: 'Medium (Default)', value: 'medium' },
        { label: 'Slow (Smaller file)', value: 'slow' },
        { label: 'Very Slow (Best ratio)', value: 'veryslow' },
      ],
    },
    {
      key: 'profile',
      label: 'Codec Profile',
      group: 'Video Stream',
      type: 'select',
      defaultValue: 'high',
      options: [
        { label: 'Baseline (Old devices)', value: 'baseline' },
        { label: 'Main', value: 'main' },
        { label: 'High (Recommended)', value: 'high' },
      ],
    },
    {
      key: 'resolution',
      label: 'Resolution',
      group: 'Scale & Frame Rate',
      type: 'select',
      defaultValue: 'original',
      options: [
        { label: 'No Change (Original)', value: 'original' },
        { label: '2160p (4K UHD)', value: '2160p' },
        { label: '1440p (2K QHD)', value: '1440p' },
        { label: '1080p (Full HD)', value: '1080p' },
        { label: '720p (HD)', value: '720p' },
        { label: '480p (SD)', value: '480p' },
      ],
    },
    {
      key: 'aspectRatio',
      label: 'Aspect Ratio',
      group: 'Scale & Frame Rate',
      type: 'select',
      defaultValue: 'original',
      options: [
        { label: 'Keep Original', value: 'original' },
        { label: '16:9', value: '16:9' },
        { label: '9:16 (Vertical)', value: '9:16' },
        { label: '1:1 (Square)', value: '1:1' },
        { label: '4:3', value: '4:3' },
      ],
    },
    {
      key: 'fps',
      label: 'Frame Rate (FPS)',
      group: 'Scale & Frame Rate',
      type: 'select',
      defaultValue: 'original',
      options: [
        { label: 'No Change', value: 'original' },
        { label: '60 FPS', value: '60' },
        { label: '30 FPS', value: '30' },
        { label: '24 FPS (Cinema)', value: '24' },
        { label: '15 FPS', value: '15' },
      ],
    },
    {
      key: 'videoBitrate',
      label: 'Max Video Bitrate',
      group: 'Scale & Frame Rate',
      type: 'number',
      min: 200,
      max: 50000,
      defaultValue: '',
      placeholder: 'Auto (CRF)',
      unit: 'kbps',
    },
    {
      key: 'audioCodec',
      label: 'Audio Codec',
      group: 'Audio Track',
      type: 'select',
      defaultValue: target === 'WEBM' ? 'opus' : 'aac',
      options:
        target === 'WEBM'
          ? [
              { label: 'Opus', value: 'opus' },
              { label: 'Vorbis', value: 'vorbis' },
              { label: 'Mute / Remove Audio', value: 'none' },
            ]
          : [
              { label: 'AAC', value: 'aac' },
              { label: 'Copy Audio Stream', value: 'copy' },
              { label: 'MP3', value: 'mp3' },
              { label: 'Mute / Remove Audio', value: 'none' },
            ],
    },
    {
      key: 'audioBitrate',
      label: 'Audio Bitrate',
      group: 'Audio Track',
      type: 'select',
      defaultValue: '128',
      options: [
        { label: '96 kbps', value: '96' },
        { label: '128 kbps', value: '128' },
        { label: '192 kbps', value: '192' },
        { label: '256 kbps', value: '256' },
        { label: '320 kbps', value: '320' },
      ],
    },
    {
      key: 'trimStart',
      label: 'Trim Start',
      group: 'Trim & Flags',
      type: 'text',
      defaultValue: '00:00:00',
      placeholder: '00:00:00',
    },
    {
      key: 'trimEnd',
      label: 'Trim End',
      group: 'Trim & Flags',
      type: 'text',
      defaultValue: '',
      placeholder: 'End of video',
    },
    {
      key: 'faststart',
      label: 'Optimize for Web Streaming (+faststart)',
      group: 'Trim & Flags',
      type: 'toggle',
      defaultValue: target !== 'WEBM',
    },
    {
      key: 'deinterlace',
      label: 'Deinterlace frames',
      group: 'Trim & Flags',
      type: 'toggle',
      defaultValue: false,
    },
    {
      key: 'stripMetadata',
      label: 'Strip container metadata',
      group: 'Trim & Flags',
      type: 'toggle',
      defaultValue: true,
    },
  ];
}

function buildAudioFields(slug: string, target?: string): ToolSettingField[] {
  const out = target || 'MP3';
  const isLossless = out === 'WAV' || out === 'FLAC';
  return [
    {
      key: 'audioCodec',
      label: 'Audio Codec',
      group: 'Encoding',
      type: 'select',
      defaultValue:
        out === 'WAV'
          ? 'pcm_s16le'
          : out === 'FLAC'
            ? 'flac'
            : out === 'OGG'
              ? 'libvorbis'
              : out === 'M4A'
                ? 'aac'
                : 'libmp3lame',
      options:
        out === 'WAV'
          ? [
              { label: 'PCM 16-bit', value: 'pcm_s16le' },
              { label: 'PCM 24-bit', value: 'pcm_s24le' },
              { label: 'PCM 32-bit float', value: 'pcm_f32le' },
            ]
          : out === 'FLAC'
            ? [{ label: 'FLAC Lossless', value: 'flac' }]
            : out === 'OGG'
              ? [
                  { label: 'Vorbis', value: 'libvorbis' },
                  { label: 'Opus', value: 'libopus' },
                ]
              : out === 'M4A'
                ? [
                    { label: 'AAC-LC', value: 'aac' },
                    { label: 'ALAC (Lossless)', value: 'alac' },
                  ]
                : [
                    { label: 'MP3 (LAME)', value: 'libmp3lame' },
                    { label: 'MP3 VBR (High)', value: 'mp3_vbr' },
                  ],
    },
    {
      key: 'bitrateMode',
      label: 'Bitrate Mode',
      group: 'Encoding',
      type: 'select',
      defaultValue: isLossless ? 'lossless' : 'cbr',
      options: [
        { label: 'Constant (CBR)', value: 'cbr' },
        { label: 'Variable (VBR)', value: 'vbr' },
        { label: 'Lossless', value: 'lossless' },
      ],
    },
    {
      key: 'bitrate',
      label: 'Audio Bitrate',
      group: 'Encoding',
      type: 'select',
      defaultValue: slug === 'audio-compressor' ? '96' : '192',
      options: [
        { label: '64 kbps (Voice)', value: '64' },
        { label: '96 kbps (Compact)', value: '96' },
        { label: '128 kbps (Standard)', value: '128' },
        { label: '192 kbps (High)', value: '192' },
        { label: '256 kbps', value: '256' },
        { label: '320 kbps (Max)', value: '320' },
      ],
    },
    {
      key: 'sampleRate',
      label: 'Sample Rate',
      group: 'Format & Channels',
      type: 'select',
      defaultValue: '44100',
      options: [
        { label: 'No Change', value: 'original' },
        { label: '22050 Hz', value: '22050' },
        { label: '44100 Hz (CD)', value: '44100' },
        { label: '48000 Hz (Video/Studio)', value: '48000' },
        { label: '96000 Hz (Hi-Res)', value: '96000' },
      ],
    },
    {
      key: 'channels',
      label: 'Channels',
      group: 'Format & Channels',
      type: 'select',
      defaultValue: 'original',
      options: [
        { label: 'No Change', value: 'original' },
        { label: 'Mono (1 ch)', value: '1' },
        { label: 'Stereo (2 ch)', value: '2' },
      ],
    },
    {
      key: 'volumeDb',
      label: 'Volume Gain',
      group: 'Effects & Trim',
      type: 'range',
      min: -20,
      max: 20,
      step: 1,
      defaultValue: 0,
      unit: ' dB',
    },
    {
      key: 'trimStart',
      label: 'Trim Start',
      group: 'Effects & Trim',
      type: 'text',
      defaultValue: '00:00:00',
      placeholder: '00:00:00',
    },
    {
      key: 'trimEnd',
      label: 'Trim End',
      group: 'Effects & Trim',
      type: 'text',
      defaultValue: '',
      placeholder: 'End of track',
    },
    {
      key: 'normalize',
      label: 'Normalize Loudness (EBU R128)',
      group: 'Effects & Trim',
      type: 'toggle',
      defaultValue: false,
    },
    {
      key: 'fadeIn',
      label: 'Fade In',
      group: 'Effects & Trim',
      type: 'number',
      min: 0,
      max: 30,
      defaultValue: 0,
      unit: 's',
    },
    {
      key: 'fadeOut',
      label: 'Fade Out',
      group: 'Effects & Trim',
      type: 'number',
      min: 0,
      max: 30,
      defaultValue: 0,
      unit: 's',
    },
    {
      key: 'stripMetadata',
      label: 'Strip ID3 tags & cover art',
      group: 'Metadata',
      type: 'toggle',
      defaultValue: false,
    },
  ];
}

function buildDocumentFields(slug: string, source?: string, target?: string): ToolSettingField[] {
  const isPdfToImg = source === 'PDF' && Boolean(target && IMAGE_FORMATS.has(target));
  const isSpreadsheet = source === 'CSV' || target === 'CSV' || target === 'XLSX';

  if (isPdfToImg) {
    return [
      {
        key: 'dpi',
        label: 'Render Density (DPI)',
        group: 'Rendering',
        type: 'select',
        defaultValue: '150',
        options: [
          { label: '72 DPI (Preview)', value: '72' },
          { label: '150 DPI (Web / Balanced)', value: '150' },
          { label: '300 DPI (Print Quality)', value: '300' },
          { label: '600 DPI (Archive)', value: '600' },
        ],
      },
      {
        key: 'pages',
        label: 'Page Range',
        group: 'Rendering',
        type: 'text',
        defaultValue: '',
        placeholder: 'All pages (or e.g. 1-3, 5)',
      },
      {
        key: 'quality',
        label: 'Image Quality',
        group: 'Rendering',
        type: 'range',
        min: 10,
        max: 100,
        step: 1,
        defaultValue: 90,
        unit: '%',
      },
      {
        key: 'colorSpace',
        label: 'Color Space',
        group: 'Rendering',
        type: 'select',
        defaultValue: 'rgb',
        options: [
          { label: 'Color (sRGB)', value: 'rgb' },
          { label: 'Grayscale', value: 'grayscale' },
        ],
      },
      {
        key: 'transparentBg',
        label: 'Transparent page background',
        group: 'Rendering',
        type: 'toggle',
        defaultValue: false,
      },
    ];
  }

  if (isSpreadsheet) {
    return [
      {
        key: 'delimiter',
        label: 'CSV Delimiter',
        group: 'Spreadsheet Options',
        type: 'select',
        defaultValue: ',',
        options: [
          { label: 'Comma (,)', value: ',' },
          { label: 'Semicolon (;)', value: ';' },
          { label: 'Tab (\\t)', value: '\t' },
          { label: 'Pipe (|)', value: '|' },
        ],
      },
      {
        key: 'encoding',
        label: 'Character Encoding',
        group: 'Spreadsheet Options',
        type: 'select',
        defaultValue: 'utf-8',
        options: [
          { label: 'UTF-8 (Recommended)', value: 'utf-8' },
          { label: 'UTF-8 with BOM (Excel)', value: 'utf-8-bom' },
          { label: 'Windows-1252', value: 'windows-1252' },
        ],
      },
      {
        key: 'sheetName',
        label: 'Sheet Name / Index',
        group: 'Spreadsheet Options',
        type: 'text',
        defaultValue: 'Sheet1',
        placeholder: 'Sheet1',
      },
      {
        key: 'includeHeader',
        label: 'First row as column headers',
        group: 'Spreadsheet Options',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'trimWhitespace',
        label: 'Trim cell whitespace',
        group: 'Spreadsheet Options',
        type: 'toggle',
        defaultValue: true,
      },
    ];
  }

  const fields: ToolSettingField[] = [
    {
      key: 'pdfStandard',
      label: 'PDF Standard',
      group: 'Document Output',
      type: 'select',
      defaultValue: '1.7',
      options: [
        { label: 'PDF 1.7 (Standard)', value: '1.7' },
        { label: 'PDF 1.4 (Maximum Compatibility)', value: '1.4' },
        { label: 'PDF 2.0', value: '2.0' },
        { label: 'PDF/A-2b (Long-term Archive)', value: 'pdfa' },
      ],
    },
    {
      key: 'compressionPreset',
      label: 'Compression Preset',
      group: 'Document Output',
      type: 'select',
      defaultValue: slug === 'pdf-compressor' ? 'ebook' : 'printer',
      options: [
        { label: 'Screen (72 DPI — Smallest)', value: 'screen' },
        { label: 'Ebook (150 DPI — Balanced)', value: 'ebook' },
        { label: 'Printer (300 DPI — Sharp)', value: 'printer' },
        { label: 'Prepress (Lossless)', value: 'prepress' },
      ],
    },
    {
      key: 'pages',
      label: 'Page Range',
      group: 'Page & Layout',
      type: 'text',
      defaultValue: '',
      placeholder: 'All pages (e.g. 1-4, 7)',
    },
    {
      key: 'pageSize',
      label: 'Page Size',
      group: 'Page & Layout',
      type: 'select',
      defaultValue: 'original',
      options: [
        { label: 'Keep Original', value: 'original' },
        { label: 'A4', value: 'a4' },
        { label: 'US Letter', value: 'letter' },
        { label: 'Legal', value: 'legal' },
        { label: 'A3', value: 'a3' },
      ],
    },
    {
      key: 'orientation',
      label: 'Orientation',
      group: 'Page & Layout',
      type: 'select',
      defaultValue: 'auto',
      options: [
        { label: 'Auto', value: 'auto' },
        { label: 'Portrait', value: 'portrait' },
        { label: 'Landscape', value: 'landscape' },
      ],
    },
    {
      key: 'margin',
      label: 'Page Margins',
      group: 'Page & Layout',
      type: 'select',
      defaultValue: 'normal',
      options: [
        { label: 'None (0 mm)', value: 'none' },
        { label: 'Narrow (12.7 mm)', value: 'narrow' },
        { label: 'Normal (20 mm)', value: 'normal' },
        { label: 'Wide (25.4 mm)', value: 'wide' },
      ],
    },
    {
      key: 'embedFonts',
      label: 'Embed fonts in output',
      group: 'Advanced',
      type: 'toggle',
      defaultValue: true,
    },
    {
      key: 'flattenForms',
      label: 'Flatten annotations & forms',
      group: 'Advanced',
      type: 'toggle',
      defaultValue: false,
    },
    {
      key: 'ocrLang',
      label: 'OCR Language',
      group: 'Advanced',
      type: 'select',
      defaultValue: 'off',
      options: [
        { label: 'Off (Text Layer Only)', value: 'off' },
        { label: 'Auto Detect', value: 'auto' },
        { label: 'English', value: 'eng' },
        { label: 'Indonesian', value: 'ind' },
      ],
    },
    {
      key: 'stripMetadata',
      label: 'Strip author & XMP metadata',
      group: 'Advanced',
      type: 'toggle',
      defaultValue: false,
    },
  ];

  if (slug === 'pdf-page-rotator') {
    fields.unshift({
      key: 'rotateAngle',
      label: 'Rotation Angle',
      group: 'Rotation',
      type: 'select',
      defaultValue: '90',
      options: [
        { label: '90° Clockwise', value: '90' },
        { label: '180°', value: '180' },
        { label: '270° (90° CCW)', value: '270' },
      ],
    });
  }

  if (slug === 'pdf-watermark') {
    fields.unshift(
      {
        key: 'watermarkText',
        label: 'Watermark Text',
        group: 'Watermark',
        type: 'text',
        defaultValue: 'CONFIDENTIAL',
        placeholder: 'Text to stamp',
      },
      {
        key: 'watermarkOpacity',
        label: 'Opacity',
        group: 'Watermark',
        type: 'range',
        min: 5,
        max: 100,
        step: 5,
        defaultValue: 25,
        unit: '%',
      },
      {
        key: 'watermarkPosition',
        label: 'Position',
        group: 'Watermark',
        type: 'select',
        defaultValue: 'diagonal',
        options: [
          { label: 'Center Diagonal', value: 'diagonal' },
          { label: 'Center Straight', value: 'center' },
          { label: 'Top Right', value: 'top-right' },
          { label: 'Bottom Right', value: 'bottom-right' },
        ],
      },
    );
  }

  if (slug === 'pdf-page-numbering') {
    fields.unshift(
      {
        key: 'numberFormat',
        label: 'Number Format',
        group: 'Numbering',
        type: 'select',
        defaultValue: 'page_of_total',
        options: [
          { label: 'Page 1 of N', value: 'page_of_total' },
          { label: '1 / N', value: 'slash' },
          { label: '1', value: 'simple' },
        ],
      },
      {
        key: 'numberPosition',
        label: 'Placement',
        group: 'Numbering',
        type: 'select',
        defaultValue: 'bottom-center',
        options: [
          { label: 'Bottom Center', value: 'bottom-center' },
          { label: 'Bottom Right', value: 'bottom-right' },
          { label: 'Bottom Left', value: 'bottom-left' },
          { label: 'Top Right', value: 'top-right' },
        ],
      },
      {
        key: 'startNumber',
        label: 'Start At',
        group: 'Numbering',
        type: 'number',
        min: 1,
        max: 9999,
        defaultValue: 1,
      },
    );
  }

  if (slug === 'pdf-splitter') {
    fields.unshift({
      key: 'splitMode',
      label: 'Split Mode',
      group: 'Split Options',
      type: 'select',
      defaultValue: 'ranges',
      options: [
        { label: 'By Page Ranges', value: 'ranges' },
        { label: 'Every Single Page', value: 'single' },
        { label: 'Fixed Chunks (Every N Pages)', value: 'chunks' },
      ],
    });
  }

  return fields;
}

function buildDevFields(slug: string): ToolSettingField[] {
  if (slug === 'json-formatter' || slug === 'json-to-yaml' || slug === 'json-to-xml' || slug === 'svg-formatter') {
    return [
      {
        key: 'indent',
        label: 'Indent',
        group: 'Formatting',
        type: 'select',
        defaultValue: '2',
        options: [
          { label: '2 spaces', value: '2' },
          { label: '4 spaces', value: '4' },
          { label: 'Tab', value: 'tab' },
        ],
      },
      {
        key: 'sortKeys',
        label: 'Sort object keys alphabetically',
        group: 'Formatting',
        type: 'toggle',
        defaultValue: false,
      },
    ];
  }
  if (slug === 'base64-encoder' || slug === 'base64-decoder') {
    return [
      {
        key: 'urlSafe',
        label: 'URL-safe Base64 (- and _)',
        group: 'Encoding',
        type: 'toggle',
        defaultValue: false,
      },
      {
        key: 'stripPadding',
        label: 'Strip trailing "=" padding',
        group: 'Encoding',
        type: 'toggle',
        defaultValue: false,
      },
    ];
  }
  if (slug === 'uuid-generator') {
    return [
      {
        key: 'count',
        label: 'Quantity',
        group: 'Generator',
        type: 'range',
        min: 1,
        max: 50,
        step: 1,
        defaultValue: 5,
      },
      {
        key: 'uppercase',
        label: 'Uppercase',
        group: 'Generator',
        type: 'toggle',
        defaultValue: false,
      },
      {
        key: 'hyphens',
        label: 'Include hyphens',
        group: 'Generator',
        type: 'toggle',
        defaultValue: true,
      },
    ];
  }
  if (slug === 'json-to-csv' || slug === 'csv-to-json') {
    return [
      {
        key: 'delimiter',
        label: 'Delimiter',
        group: 'CSV Options',
        type: 'select',
        defaultValue: ',',
        options: [
          { label: 'Comma (,)', value: ',' },
          { label: 'Semicolon (;)', value: ';' },
          { label: 'Tab', value: '\t' },
        ],
      },
    ];
  }
  if (slug === 'regex-tester') {
    return [
      {
        key: 'flags',
        label: 'Flags',
        group: 'Regex',
        type: 'multiselect',
        defaultValue: ['g', 'i'],
        options: [
          { label: 'g (global)', value: 'g' },
          { label: 'i (ignoreCase)', value: 'i' },
          { label: 'm (multiline)', value: 'm' },
          { label: 's (dotAll)', value: 's' },
        ],
      },
    ];
  }
  if (slug === 'text-diff-checker') {
    return [
      {
        key: 'ignoreCase',
        label: 'Ignore letter case',
        group: 'Compare',
        type: 'toggle',
        defaultValue: false,
      },
      {
        key: 'trimLines',
        label: 'Trim line whitespace',
        group: 'Compare',
        type: 'toggle',
        defaultValue: false,
      },
    ];
  }
  if (slug === 'unix-timestamp-to-date' || slug === 'date-to-unix-timestamp') {
    return [
      {
        key: 'unit',
        label: 'Epoch Unit',
        group: 'Timestamp',
        type: 'select',
        defaultValue: 'seconds',
        options: [
          { label: 'Seconds (10 digits)', value: 'seconds' },
          { label: 'Milliseconds (13 digits)', value: 'ms' },
        ],
      },
    ];
  }
  if (slug === 'svg-optimizer') {
    return [
      {
        key: 'removeComments',
        label: 'Remove XML comments',
        group: 'Optimize',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'collapseWhitespace',
        label: 'Collapse extra whitespace',
        group: 'Optimize',
        type: 'toggle',
        defaultValue: true,
      },
    ];
  }
  if (slug === 'svg-to-xml') {
    return [
      {
        key: 'xmlDeclaration',
        label: 'Include XML declaration',
        group: 'XML Output',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'encoding',
        label: 'Encoding',
        group: 'XML Output',
        type: 'select',
        defaultValue: 'UTF-8',
        options: [
          { label: 'UTF-8', value: 'UTF-8' },
          { label: 'ISO-8859-1', value: 'ISO-8859-1' },
        ],
      },
      {
        key: 'standalone',
        label: 'Standalone attribute',
        group: 'XML Output',
        type: 'select',
        defaultValue: 'yes',
        options: [
          { label: 'standalone="yes"', value: 'yes' },
          { label: 'standalone="no"', value: 'no' },
          { label: 'Omit', value: 'omit' },
        ],
      },
      {
        key: 'indent',
        label: 'Indentation',
        group: 'XML Output',
        type: 'select',
        defaultValue: '2',
        options: [
          { label: '2 spaces', value: '2' },
          { label: '4 spaces', value: '4' },
          { label: 'Tab', value: 'tab' },
          { label: 'Minified', value: '0' },
        ],
      },
      {
        key: 'includeDoctype',
        label: 'Include SVG 1.1 DOCTYPE',
        group: 'XML Output',
        type: 'toggle',
        defaultValue: false,
      },
      {
        key: 'wrapCdata',
        label: 'Wrap output in CDATA envelope',
        group: 'XML Output',
        type: 'toggle',
        defaultValue: false,
      },
      {
        key: 'stripComments',
        label: 'Strip XML comments',
        group: 'XML Output',
        type: 'toggle',
        defaultValue: false,
      },
    ];
  }
  return [];
}

export function getToolWorkspaceProfile(
  slug: string,
  name: string,
  category: ToolCategory,
): ToolWorkspaceProfile {
  const { source, target } = parsePair(name);

  if (category === 'developer') {
    let specialKind: ToolWorkspaceProfile['specialKind'];
    if (slug === 'text-diff-checker') specialKind = 'diff';
    else if (slug === 'uuid-generator') specialKind = 'uuid';
    else if (slug === 'regex-tester') specialKind = 'regex';
    else if (slug === 'unix-timestamp-to-date' || slug === 'date-to-unix-timestamp') specialKind = 'timestamp';
    else if (slug === 'markdown-previewer') specialKind = 'md-preview';
    else if (slug.includes('hex') || slug.includes('rgb') || slug.includes('hsl')) specialKind = 'color-convert';
    else if (slug === 'svg-to-xml') specialKind = 'svg-to-xml';
    else if (slug.startsWith('svg-')) specialKind = 'svg';

    return {
      family: 'dev-text',
      mode: 'browser',
      sourceFormat: source,
      targetFormat: target,
      accept: 'text/*,.json,.yaml,.yml,.xml,.csv,.md,.svg,.html,.txt',
      acceptLabel: 'Text / Code',
      multiple: false,
      maxSizeMb: 10,
      actionLabel: 'Process',
      fields: buildDevFields(slug),
      engineLabel: 'Local Browser Engine',
      specialKind,
    };
  }

  if (category === 'media') {
    const isAudio =
      (target && AUDIO_FORMATS.has(target)) ||
      (source && AUDIO_FORMATS.has(source)) ||
      slug === 'audio-compressor';
    const family: ToolWorkspaceFamily = isAudio ? 'audio' : 'video';
    const accept =
      source && FORMAT_ACCEPT_MAP[source]
        ? FORMAT_ACCEPT_MAP[source]
        : isAudio
          ? 'audio/*,.mp3,.wav,.m4a,.flac,.ogg'
          : 'video/*,image/gif,.mp4,.webm,.mov,.mkv,.avi,.gif';
    return {
      family,
      mode: 'engine',
      sourceFormat: source,
      targetFormat: target,
      accept,
      acceptLabel: source || (isAudio ? 'Audio Files' : 'Video / GIF Files'),
      multiple: true,
      maxSizeMb: 250,
      actionLabel: target ? `Convert to ${target}` : 'Export Settings',
      fields: isAudio ? buildAudioFields(slug, target) : buildVideoFields(slug, target),
      engineLabel: 'FFmpeg Encoding Profile',
    };
  }

  if (category === 'document') {
    const accept =
      source && FORMAT_ACCEPT_MAP[source]
        ? FORMAT_ACCEPT_MAP[source]
        : 'application/pdf,.pdf,.docx,.pptx,.xlsx,.csv,.md,.html,.txt';
    let specialKind: ToolWorkspaceProfile['specialKind'];
    if (slug === 'pdf-merger') specialKind = 'pdf-merge';
    else if (slug === 'pdf-splitter') specialKind = 'pdf-split';
    else if (slug === 'pdf-page-rotator') specialKind = 'pdf-rotate';
    else if (slug === 'pdf-watermark') specialKind = 'pdf-watermark';
    else if (slug === 'pdf-page-numbering') specialKind = 'pdf-numbers';
    else if (slug === 'pdf-metadata-viewer') specialKind = 'pdf-meta';
    else if (slug === 'pdf-text-extractor') specialKind = 'pdf-text';

    return {
      family: 'document',
      mode: slug === 'pdf-metadata-viewer' || slug === 'csv-to-xlsx' ? 'hybrid' : 'engine',
      sourceFormat: source,
      targetFormat: target,
      accept,
      acceptLabel: source || 'PDF / Office Documents',
      multiple: slug === 'pdf-merger' || !source || source === 'PDF',
      maxSizeMb: 100,
      actionLabel: target ? `Convert to ${target}` : 'Prepare Export',
      fields: buildDocumentFields(slug, source, target),
      engineLabel: 'Document / Ghostscript Profile',
      specialKind,
    };
  }

  // Image family
  const browserSupportedTargets = new Set(['PNG', 'JPG', 'JPEG', 'WEBP', 'BMP', 'ICO', 'PDF', 'SVG']);
  const browserUnsupportedSources = new Set(['HEIC', 'TIFF', 'AVIF']);
  const isBrowserLive =
    slug === 'color-palette-extractor' ||
    slug === 'color-picker' ||
    slug === 'favicon-generator' ||
    slug === 'background-eraser' ||
    slug === 'background-remover' ||
    slug === 'image-to-svg' ||
    ((!target || browserSupportedTargets.has(target)) &&
      (!source || !browserUnsupportedSources.has(source)) &&
      slug !== 'image-enhancer');

  const accept =
    source && FORMAT_ACCEPT_MAP[source]
      ? FORMAT_ACCEPT_MAP[source]
      : 'image/*,.png,.jpg,.jpeg,.webp,.avif,.bmp,.svg,.gif,.tif,.tiff,.heic';

  const specialKind: ToolWorkspaceProfile['specialKind'] =
    slug === 'color-palette-extractor'
      ? 'palette'
      : slug === 'color-picker'
        ? 'color-picker'
        : slug === 'favicon-generator'
          ? 'favicon'
          : slug === 'image-enhancer'
            ? 'enhancer'
            : slug === 'background-eraser'
              ? 'bg-eraser'
              : slug === 'background-remover'
                ? 'bg-remover'
                : slug === 'image-to-svg'
                  ? 'image-to-svg'
                  : undefined;

  return {
    family: 'image',
    mode: isBrowserLive ? 'browser' : 'engine',
    sourceFormat: source,
    targetFormat: target,
    accept,
    acceptLabel: source ? `${source} Images` : 'Image Files',
    multiple:
      slug !== 'color-palette-extractor' &&
      slug !== 'color-picker' &&
      slug !== 'background-eraser' &&
      slug !== 'background-remover' &&
      slug !== 'image-to-svg',
    maxSizeMb: 50,
    actionLabel:
      slug === 'color-palette-extractor'
        ? 'Extract Palette'
        : slug === 'color-picker'
          ? 'Pick Color'
          : slug === 'favicon-generator'
            ? 'Generate Icons'
            : slug === 'image-enhancer'
              ? 'Enhance Image'
              : slug === 'background-eraser'
                ? 'Export Cutout'
                : slug === 'background-remover'
                  ? 'Remove Background'
                  : slug === 'image-to-svg'
                  ? 'Trace to SVG'
                  : target
                    ? `Convert to ${target}`
                    : 'Process Image',
    fields: buildImageFields(slug, source, target),
    engineLabel:
      slug === 'image-enhancer'
        ? 'Managed Upscale Pipeline (1×–16×)'
        : isBrowserLive
          ? 'Live Browser Canvas'
          : 'Managed Image Pipeline',
    formatHint:
      slug === 'color-picker'
        ? 'HEX · RGB · HSL · HSV · CMYK'
        : slug === 'image-enhancer'
          ? '1× → 16×'
          : slug === 'background-eraser'
            ? 'MASK · PNG'
            : slug === 'background-remover'
              ? 'COLOR KEY · PNG'
              : slug === 'image-to-svg'
              ? 'RASTER → SVG'
              : undefined,
    specialKind,
  };
}

export function buildDefaultSettingValues(fields: ToolSettingField[]): Record<string, string | number | boolean | string[]> {
  const result: Record<string, string | number | boolean | string[]> = {};
  for (const field of fields) {
    result[field.key] = Array.isArray(field.defaultValue) ? [...field.defaultValue] : field.defaultValue;
  }
  return result;
}
