// Placeholder local dataset — will be replaced by Cloudflare Worker + Firestore data in later phases.
import type { ToolCategory, ToolItem } from './types';

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const RAW_TOOLS: Array<{ name: string; category: ToolCategory; icon: string; description: string }> = [
  // Image
  { name: 'Image Converter', category: 'image', icon: 'image', description: 'Convert between supported image formats such as PNG, JPG, and WebP.' },
  { name: 'Image Compressor', category: 'image', icon: 'compress', description: 'Reduce image file size with adjustable quality.' },
  { name: 'Image Resizer', category: 'image', icon: 'photo_size_select_large', description: 'Resize by dimensions or percentage.' },
  { name: 'Image Cropper', category: 'image', icon: 'crop', description: 'Crop images using preset or custom ratios.' },
  { name: 'Image Rotator', category: 'image', icon: 'rotate_right', description: 'Rotate and flip images cleanly.' },
  { name: 'Image to PDF', category: 'image', icon: 'picture_as_pdf', description: 'Combine images into a PDF document.' },
  { name: 'Image Enhancer', category: 'image', icon: 'auto_fix_high', description: 'Improve image clarity with supported upscaling workflows.' },
  { name: 'Background Remover', category: 'image', icon: 'layers_clear', description: 'Remove image backgrounds using segmentation.' },
  { name: 'Color Palette Extractor', category: 'image', icon: 'palette', description: 'Extract dominant colors from an image.' },
  { name: 'Favicon Generator', category: 'image', icon: 'web_asset', description: 'Generate favicon assets from an image.' },
  // Document & PDF
  { name: 'PDF Merger', category: 'document', icon: 'merge', description: 'Combine multiple PDF files in custom order.' },
  { name: 'PDF Splitter', category: 'document', icon: 'call_split', description: 'Extract selected pages or ranges.' },
  { name: 'PDF Compressor', category: 'document', icon: 'folder_zip', description: 'Reduce PDF file size where feasible.' },
  { name: 'PDF to Images', category: 'document', icon: 'burst_mode', description: 'Export PDF pages as images.' },
  { name: 'PDF Page Rotator', category: 'document', icon: 'rotate_90_degrees_cw', description: 'Rotate selected PDF pages.' },
  { name: 'PDF Watermark', category: 'document', icon: 'branding_watermark', description: 'Add a text or image watermark.' },
  { name: 'DOCX to PDF', category: 'document', icon: 'description', description: 'Convert Word documents to PDF.' },
  { name: 'PPTX to PDF', category: 'document', icon: 'slideshow', description: 'Convert presentations to PDF.' },
  { name: 'XLSX to PDF', category: 'document', icon: 'table_view', description: 'Convert spreadsheets to PDF.' },
  { name: 'Markdown to PDF', category: 'document', icon: 'markdown', description: 'Render Markdown into a downloadable PDF.' },
  { name: 'PDF Text Extractor', category: 'document', icon: 'text_snippet', description: 'Extract selectable text from PDF files.' },
  // Video & Audio
  { name: 'Video Converter', category: 'media', icon: 'video_file', description: 'Convert between supported video formats.' },
  { name: 'Video Compressor', category: 'media', icon: 'video_settings', description: 'Reduce video file size with output settings.' },
  { name: 'Video Trimmer', category: 'media', icon: 'content_cut', description: 'Trim a selected segment of a video.' },
  { name: 'Video to GIF', category: 'media', icon: 'gif_box', description: 'Create a GIF from a video segment.' },
  { name: 'Audio Converter', category: 'media', icon: 'audio_file', description: 'Convert supported audio formats.' },
  { name: 'Audio Compressor', category: 'media', icon: 'graphic_eq', description: 'Reduce audio file size or bitrate.' },
  { name: 'Extract Audio', category: 'media', icon: 'music_note', description: 'Extract an audio track from a video.' },
  { name: 'GIF Optimizer', category: 'media', icon: 'animation', description: 'Reduce GIF file size and optimize dimensions.' },
  // Developer & Text
  { name: 'JSON Formatter', category: 'developer', icon: 'data_object', description: 'Format and validate JSON.' },
  { name: 'JSON to YAML', category: 'developer', icon: 'swap_horiz', description: 'Convert JSON to YAML.' },
  { name: 'Base64 Encoder / Decoder', category: 'developer', icon: 'key', description: 'Encode or decode Base64 text.' },
  { name: 'URL Encoder / Decoder', category: 'developer', icon: 'link', description: 'Encode or decode URL components.' },
  { name: 'UUID Generator', category: 'developer', icon: 'fingerprint', description: 'Generate UUID values.' },
  { name: 'Timestamp Converter', category: 'developer', icon: 'schedule', description: 'Convert Unix timestamps to readable dates.' },
  { name: 'Text Diff Checker', category: 'developer', icon: 'difference', description: 'Compare two text inputs and highlight differences.' },
  { name: 'Markdown Previewer', category: 'developer', icon: 'preview', description: 'Write Markdown and preview the rendered result.' },
  { name: 'HTML Entity Encoder / Decoder', category: 'developer', icon: 'code', description: 'Encode or decode HTML entities.' },
  { name: 'Color Converter', category: 'developer', icon: 'colorize', description: 'Convert HEX, RGB, and HSL values.' },
  { name: 'SVG Optimizer / Formatter', category: 'developer', icon: 'polyline', description: 'Format or optimize SVG markup.' },
  { name: 'Regex Tester', category: 'developer', icon: 'regular_expression', description: 'Test regular expressions against sample text.' },
];

const PROCESSING_NOTE: Record<ToolCategory, string> = {
  image: 'Browser-local where supported; heavier enhancement/segmentation runs will use separate managed processing in Phase 5.',
  document: 'Client-side where supported; office document conversion engines will be wired in Phase 5.',
  media: 'Dedicated workspace & encoding engine planned for Phase 5.',
  developer: 'Designed to run locally in your browser with zero server upload in Phase 5.',
};

export const TOOL_CATEGORIES: Array<{ id: 'all' | ToolCategory; label: string }> = [
  { id: 'all', label: 'All Tools' },
  { id: 'image', label: 'Image' },
  { id: 'document', label: 'Document & PDF' },
  { id: 'media', label: 'Video & Audio' },
  { id: 'developer', label: 'Developer & Text' },
];

export const TOOLS: ToolItem[] = RAW_TOOLS.map((tool) => ({
  ...tool,
  slug: toSlug(tool.name),
  processingNote: PROCESSING_NOTE[tool.category],
}));

export function getToolBySlug(slug: string): ToolItem | undefined {
  return TOOLS.find((t) => t.slug === slug);
}
