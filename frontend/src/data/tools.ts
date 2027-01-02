// Standalone Useful Tools catalog — every format conversion & operation has its own searchable entry.
import type { ToolCategory, ToolItem } from './types';

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const RAW_TOOLS: Array<{ name: string; category: ToolCategory; icon: string; description: string }> = [
  // =========================================================================
  // IMAGE (40 tools) — individual format pairs & standalone utilities
  // =========================================================================
  { name: 'JPG to PNG', category: 'image', icon: 'image', description: 'Convert JPG photos to lossless PNG images.' },
  { name: 'PNG to JPG', category: 'image', icon: 'image', description: 'Convert PNG images to smaller JPG files.' },
  { name: 'PNG to WebP', category: 'image', icon: 'image', description: 'Convert PNG images to modern WebP format.' },
  { name: 'JPG to WebP', category: 'image', icon: 'image', description: 'Convert JPG photos to lightweight WebP files.' },
  { name: 'WebP to PNG', category: 'image', icon: 'image', description: 'Convert WebP images back to lossless PNG.' },
  { name: 'WebP to JPG', category: 'image', icon: 'image', description: 'Convert WebP images to widely supported JPG.' },
  { name: 'PNG to ICO', category: 'image', icon: 'web_asset', description: 'Convert PNG icons to Windows ICO format.' },
  { name: 'JPG to ICO', category: 'image', icon: 'web_asset', description: 'Convert JPG images to multi-size ICO icons.' },
  { name: 'WebP to ICO', category: 'image', icon: 'web_asset', description: 'Convert WebP graphics to ICO favicon files.' },
  { name: 'PNG to AVIF', category: 'image', icon: 'image', description: 'Convert PNG images to compact AVIF format.' },
  { name: 'JPG to AVIF', category: 'image', icon: 'image', description: 'Convert JPG photos to high-efficiency AVIF.' },
  { name: 'AVIF to PNG', category: 'image', icon: 'image', description: 'Convert AVIF images to lossless PNG files.' },
  { name: 'AVIF to JPG', category: 'image', icon: 'image', description: 'Convert AVIF images to universal JPG format.' },
  { name: 'BMP to PNG', category: 'image', icon: 'image', description: 'Convert BMP bitmaps to compressed PNG.' },
  { name: 'BMP to JPG', category: 'image', icon: 'image', description: 'Convert BMP bitmaps to lightweight JPG.' },
  { name: 'PNG to BMP', category: 'image', icon: 'image', description: 'Convert PNG images to uncompressed BMP.' },
  { name: 'SVG to PNG', category: 'image', icon: 'polyline', description: 'Rasterize SVG vectors to crisp PNG images.' },
  { name: 'SVG to JPG', category: 'image', icon: 'polyline', description: 'Export SVG vector graphics as JPG images.' },
  { name: 'SVG to WebP', category: 'image', icon: 'polyline', description: 'Rasterize SVG vectors directly to WebP.' },
  { name: 'GIF to PNG', category: 'image', icon: 'gif_box', description: 'Extract a GIF frame as a PNG image.' },
  { name: 'GIF to WebP', category: 'image', icon: 'gif_box', description: 'Convert GIF graphics to animated WebP.' },
  { name: 'TIFF to PNG', category: 'image', icon: 'image', description: 'Convert TIFF scans to web-ready PNG files.' },
  { name: 'TIFF to JPG', category: 'image', icon: 'image', description: 'Convert TIFF files to compact JPG photos.' },
  { name: 'HEIC to JPG', category: 'image', icon: 'photo_camera', description: 'Convert iPhone HEIC photos to JPG format.' },
  { name: 'HEIC to PNG', category: 'image', icon: 'photo_camera', description: 'Convert HEIC photos to lossless PNG files.' },
  { name: 'PNG to PDF', category: 'image', icon: 'picture_as_pdf', description: 'Pack one or more PNG images into a PDF.' },
  { name: 'JPG to PDF', category: 'image', icon: 'picture_as_pdf', description: 'Combine JPG photos into a single PDF file.' },
  { name: 'WebP to PDF', category: 'image', icon: 'picture_as_pdf', description: 'Export WebP images into a printable PDF.' },
  { name: 'Image Compressor', category: 'image', icon: 'compress', description: 'Reduce image file size with quality control.' },
  { name: 'Image Resizer', category: 'image', icon: 'photo_size_select_large', description: 'Resize images by pixels or percentage.' },
  { name: 'Image Cropper', category: 'image', icon: 'crop', description: 'Crop images using preset or custom ratios.' },
  { name: 'Image Rotator', category: 'image', icon: 'rotate_right', description: 'Rotate images by 90°, 180°, or custom angle.' },
  { name: 'Image Flipper', category: 'image', icon: 'flip', description: 'Flip images horizontally or vertically.' },
  { name: 'Image Enhancer', category: 'image', icon: 'auto_fix_high', description: 'Cloud AI super-resolution with Real-ESRGAN models at native 2× or 4× for photos and anime-style illustrations.' },
  { name: 'Background Remover', category: 'image', icon: 'layers_clear', description: 'Remove photo backgrounds with the browser-local Color Key engine, or switch to optional cloud AI segmentation.' },
  { name: 'Background Eraser', category: 'image', icon: 'ink_eraser', description: 'Erase backgrounds manually with a pixel brush, restore tool, and color-region magic erase — all locally in your browser.' },
  { name: 'Image to SVG', category: 'image', icon: 'gesture', description: 'Trace raster images into scalable vector SVG graphics.' },
  { name: 'Color Palette Extractor', category: 'image', icon: 'palette', description: 'Extract dominant HEX colors from an image.' },
  { name: 'Color Picker', category: 'image', icon: 'colorize', description: 'Pick, tune, and copy colors across HEX, RGB, HSL, HSV, and CMYK.' },
  { name: 'Favicon Generator', category: 'image', icon: 'web_asset', description: 'Generate full favicon icon sets from an image.' },

  // =========================================================================
  // DOCUMENT & PDF (23 tools)
  // =========================================================================
  { name: 'PDF to PNG', category: 'document', icon: 'burst_mode', description: 'Export PDF pages as sharp PNG images.' },
  { name: 'PDF to JPG', category: 'document', icon: 'burst_mode', description: 'Convert PDF pages into compact JPG images.' },
  { name: 'PDF to WebP', category: 'document', icon: 'burst_mode', description: 'Render PDF pages directly to WebP images.' },
  { name: 'DOCX to PDF', category: 'document', icon: 'description', description: 'Convert Word DOCX documents to PDF.' },
  { name: 'PPTX to PDF', category: 'document', icon: 'slideshow', description: 'Convert PowerPoint PPTX slides to PDF.' },
  { name: 'XLSX to PDF', category: 'document', icon: 'table_view', description: 'Convert Excel XLSX spreadsheets to PDF.' },
  { name: 'Markdown to PDF', category: 'document', icon: 'markdown', description: 'Render Markdown notes into styled PDFs.' },
  { name: 'HTML to PDF', category: 'document', icon: 'code', description: 'Convert HTML pages into downloadable PDFs.' },
  { name: 'TXT to PDF', category: 'document', icon: 'article', description: 'Export plain text files into formatted PDFs.' },
  { name: 'PDF to DOCX', category: 'document', icon: 'description', description: 'Convert PDF files to editable Word DOCX.' },
  { name: 'PDF to TXT', category: 'document', icon: 'text_snippet', description: 'Convert PDF content into plain text files.' },
  { name: 'PDF to Markdown', category: 'document', icon: 'markdown', description: 'Extract PDF text as clean Markdown.' },
  { name: 'CSV to XLSX', category: 'document', icon: 'table_view', description: 'Convert CSV datasets to Excel XLSX sheets.' },
  { name: 'XLSX to CSV', category: 'document', icon: 'table_view', description: 'Export Excel XLSX sheets as CSV files.' },
  { name: 'PDF Merger', category: 'document', icon: 'merge', description: 'Combine multiple PDFs in custom order.' },
  { name: 'PDF Splitter', category: 'document', icon: 'call_split', description: 'Split a PDF by page ranges or single pages.' },
  { name: 'PDF Compressor', category: 'document', icon: 'folder_zip', description: 'Shrink PDF file size for fast sharing.' },
  { name: 'PDF Page Rotator', category: 'document', icon: 'rotate_90_degrees_cw', description: 'Rotate selected pages inside a PDF.' },
  { name: 'PDF Page Extractor', category: 'document', icon: 'file_copy', description: 'Pull specific pages into a new PDF file.' },
  { name: 'PDF Page Numbering', category: 'document', icon: 'format_list_numbered', description: 'Stamp page numbers across a PDF document.' },
  { name: 'PDF Watermark', category: 'document', icon: 'branding_watermark', description: 'Overlay text or logo watermarks on PDFs.' },
  { name: 'PDF Text Extractor', category: 'document', icon: 'text_snippet', description: 'Extract selectable text from PDF pages.' },
  { name: 'PDF Metadata Viewer', category: 'document', icon: 'info', description: 'Inspect author, title, and PDF properties.' },

  // =========================================================================
  // VIDEO & AUDIO (27 tools)
  // =========================================================================
  { name: 'MP4 to WebM', category: 'media', icon: 'video_file', description: 'Convert MP4 video to web-friendly WebM.' },
  { name: 'WebM to MP4', category: 'media', icon: 'video_file', description: 'Convert WebM clips to universal MP4.' },
  { name: 'MOV to MP4', category: 'media', icon: 'video_file', description: 'Convert Apple MOV videos to MP4 format.' },
  { name: 'MKV to MP4', category: 'media', icon: 'video_file', description: 'Remux or convert MKV videos to MP4.' },
  { name: 'AVI to MP4', category: 'media', icon: 'video_file', description: 'Convert legacy AVI videos to modern MP4.' },
  { name: 'MP4 to MOV', category: 'media', icon: 'video_file', description: 'Convert MP4 video files to QuickTime MOV.' },
  { name: 'MP4 to GIF', category: 'media', icon: 'gif_box', description: 'Turn an MP4 video clip into an animated GIF.' },
  { name: 'WebM to GIF', category: 'media', icon: 'gif_box', description: 'Create an animated GIF from a WebM clip.' },
  { name: 'MOV to GIF', category: 'media', icon: 'gif_box', description: 'Convert a MOV clip into a looping GIF.' },
  { name: 'GIF to MP4', category: 'media', icon: 'video_file', description: 'Convert heavy GIF animations into tiny MP4s.' },
  { name: 'GIF to WebM', category: 'media', icon: 'video_file', description: 'Convert animated GIFs to efficient WebM.' },
  { name: 'MP4 to MP3', category: 'media', icon: 'music_note', description: 'Extract MP3 audio track from an MP4 video.' },
  { name: 'MP4 to WAV', category: 'media', icon: 'music_note', description: 'Extract uncompressed WAV audio from MP4.' },
  { name: 'MKV to MP3', category: 'media', icon: 'music_note', description: 'Extract MP3 audio track from an MKV video.' },
  { name: 'WebM to MP3', category: 'media', icon: 'music_note', description: 'Extract MP3 audio track from a WebM video.' },
  { name: 'MP3 to WAV', category: 'media', icon: 'audio_file', description: 'Convert MP3 audio into uncompressed WAV.' },
  { name: 'WAV to MP3', category: 'media', icon: 'audio_file', description: 'Compress WAV audio into standard MP3.' },
  { name: 'M4A to MP3', category: 'media', icon: 'audio_file', description: 'Convert M4A voice memos or audio to MP3.' },
  { name: 'FLAC to MP3', category: 'media', icon: 'audio_file', description: 'Convert lossless FLAC tracks to MP3.' },
  { name: 'FLAC to WAV', category: 'media', icon: 'audio_file', description: 'Convert FLAC audio to uncompressed WAV.' },
  { name: 'OGG to MP3', category: 'media', icon: 'audio_file', description: 'Convert OGG audio files into MP3 format.' },
  { name: 'MP3 to OGG', category: 'media', icon: 'audio_file', description: 'Convert MP3 audio into compact OGG files.' },
  { name: 'MP3 to M4A', category: 'media', icon: 'audio_file', description: 'Convert MP3 audio to AAC M4A format.' },
  { name: 'Video Compressor', category: 'media', icon: 'video_settings', description: 'Reduce video file size and bitrate cleanly.' },
  { name: 'Video Trimmer', category: 'media', icon: 'content_cut', description: 'Trim start and end points of a video clip.' },
  { name: 'Audio Compressor', category: 'media', icon: 'graphic_eq', description: 'Shrink audio size by adjusting bitrate.' },
  { name: 'GIF Optimizer', category: 'media', icon: 'animation', description: 'Reduce GIF size, frame rate, or dimensions.' },

  // =========================================================================
  // DEVELOPER & TEXT (30 tools)
  // =========================================================================
  { name: 'Base64 Encoder', category: 'developer', icon: 'key', description: 'Encode plain text or strings into Base64.' },
  { name: 'Base64 Decoder', category: 'developer', icon: 'key_off', description: 'Decode Base64 strings back to readable text.' },
  { name: 'URL Encoder', category: 'developer', icon: 'link', description: 'Percent-encode text for safe URL queries.' },
  { name: 'URL Decoder', category: 'developer', icon: 'link_off', description: 'Decode percent-encoded URL components.' },
  { name: 'HTML Entity Encoder', category: 'developer', icon: 'code', description: 'Escape special characters as HTML entities.' },
  { name: 'HTML Entity Decoder', category: 'developer', icon: 'code_off', description: 'Unescape HTML entities into plain text.' },
  { name: 'JWT Decoder', category: 'developer', icon: 'token', description: 'Inspect JWT header and payload locally.' },
  { name: 'JSON Formatter', category: 'developer', icon: 'data_object', description: 'Beautify, indent, and validate JSON data.' },
  { name: 'JSON Minifier', category: 'developer', icon: 'compress', description: 'Strip whitespace from JSON payloads.' },
  { name: 'JSON to YAML', category: 'developer', icon: 'swap_horiz', description: 'Convert JSON objects into clean YAML.' },
  { name: 'YAML to JSON', category: 'developer', icon: 'swap_horiz', description: 'Convert YAML config files into JSON.' },
  { name: 'JSON to CSV', category: 'developer', icon: 'table_view', description: 'Flatten JSON arrays into downloadable CSV.' },
  { name: 'CSV to JSON', category: 'developer', icon: 'data_object', description: 'Parse CSV rows into structured JSON.' },
  { name: 'JSON to XML', category: 'developer', icon: 'swap_horiz', description: 'Convert JSON structures into XML markup.' },
  { name: 'XML to JSON', category: 'developer', icon: 'swap_horiz', description: 'Parse XML documents into JSON objects.' },
  { name: 'Markdown to HTML', category: 'developer', icon: 'markdown', description: 'Compile Markdown text into HTML markup.' },
  { name: 'HTML to Markdown', category: 'developer', icon: 'markdown', description: 'Convert HTML snippets into clean Markdown.' },
  { name: 'HEX to RGB', category: 'developer', icon: 'colorize', description: 'Convert HEX color codes to RGB values.' },
  { name: 'RGB to HEX', category: 'developer', icon: 'colorize', description: 'Convert RGB color values to HEX codes.' },
  { name: 'HEX to HSL', category: 'developer', icon: 'colorize', description: 'Convert HEX color codes to HSL values.' },
  { name: 'HSL to HEX', category: 'developer', icon: 'colorize', description: 'Convert HSL color values to HEX codes.' },
  { name: 'UUID Generator', category: 'developer', icon: 'fingerprint', description: 'Generate random v4 UUID identifiers.' },
  { name: 'Unix Timestamp to Date', category: 'developer', icon: 'schedule', description: 'Convert Unix epoch timestamps to dates.' },
  { name: 'Date to Unix Timestamp', category: 'developer', icon: 'schedule', description: 'Convert human dates to Unix timestamps.' },
  { name: 'Text Diff Checker', category: 'developer', icon: 'difference', description: 'Compare two texts and highlight changes.' },
  { name: 'Markdown Previewer', category: 'developer', icon: 'preview', description: 'Write Markdown with live rendered preview.' },
  { name: 'SVG Formatter', category: 'developer', icon: 'polyline', description: 'Pretty-print raw SVG markup cleanly.' },
  { name: 'SVG Optimizer', category: 'developer', icon: 'polyline', description: 'Minify SVG paths and remove extra metadata.' },
  { name: 'SVG to XML', category: 'developer', icon: 'code', description: 'Serialize SVG markup into well-formed XML with CDATA and formatting.' },
  { name: 'Regex Tester', category: 'developer', icon: 'regular_expression', description: 'Test regex patterns against sample text.' },
];

export const DEPRECATED_TOOL_SLUGS = new Set([
  'image-converter',
  'image-to-pdf',
  'pdf-to-images',
  'video-converter',
  'video-to-gif',
  'audio-converter',
  'extract-audio',
  'base64-encoder-decoder',
  'url-encoder-decoder',
  'html-entity-encoder-decoder',
  'timestamp-converter',
  'color-converter',
  'svg-optimizer-formatter',
]);

const PROCESSING_NOTE: Record<ToolCategory, string> = {
  image: 'Browser-local engines; cloud AI background removal and super-resolution use managed processing only when enabled.',
  document: 'Client-side where supported; office conversions use dedicated document engines.',
  media: 'Dedicated workspace & encoding runner planned for Phase 5.',
  developer: 'Runs locally in your browser with zero server upload.',
};

export const TOOL_CATEGORIES: Array<{ id: 'all' | ToolCategory; label: string }> = [
  { id: 'all', label: 'All Tools' },
  { id: 'image', label: 'Image' },
  { id: 'document', label: 'Document & PDF' },
  { id: 'media', label: 'Video & Audio' },
  { id: 'developer', label: 'Developer & Text' },
];

/**
 * Per-tool overrides for tools whose real processing location differs from the
 * category note. The Image Enhancer never runs locally: its super-resolution is
 * a cloud AI operation on the managed worker service, offered only when the
 * backend reports the enhance capability as enabled and configured.
 */
const PROCESSING_NOTE_OVERRIDES: Partial<Record<string, string>> = {
  'image-enhancer':
    'Cloud AI super-resolution via the managed worker service; offered only when the AI capability is enabled and configured.',
};

export const TOOLS: ToolItem[] = RAW_TOOLS.map((tool) => ({
  ...tool,
  slug: toSlug(tool.name),
  processingNote:
    PROCESSING_NOTE_OVERRIDES[toSlug(tool.name)] ?? PROCESSING_NOTE[tool.category],
}));

export function getToolBySlug(slug: string): ToolItem | undefined {
  return TOOLS.find((t) => t.slug === slug);
}
