/**
 * Client-side browser processors for NYRVEN Useful Tools.
 * Zero eval, zero raw HTML injection, zero server uploads for local-first utilities.
 */

export type SettingValues = Record<string, string | number | boolean | string[]>;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildEngineCommandPreview(
  family: string,
  targetFormat: string | undefined,
  settings: SettingValues,
  fileName: string,
): string {
  const outExt = (targetFormat || 'out').toLowerCase();
  const safeInput = fileName || 'input';
  const baseName = safeInput.replace(/\.[^.]+$/, '') || 'output';

  if (family === 'video') {
    const args: string[] = ['ffmpeg', '-i', `"${safeInput}"`];
    if (settings.trimStart && String(settings.trimStart) !== '00:00:00') {
      args.push('-ss', String(settings.trimStart));
    }
    if (settings.trimEnd) args.push('-to', String(settings.trimEnd));
    if (outExt === 'gif') {
      const fps = settings.fps || '12';
      const width = settings.width || '480';
      args.push('-vf', `"fps=${fps},scale=${width}:-1:flags=lanczos"`);
      args.push('-loop', String(settings.loop ?? '0'));
    } else {
      const codec =
        settings.videoCodec === 'copy'
          ? 'copy'
          : settings.videoCodec === 'h265'
            ? 'libx265'
            : settings.videoCodec === 'vp9'
              ? 'libvpx-vp9'
              : settings.videoCodec === 'av1'
                ? 'libaom-av1'
                : 'libx264';
      args.push('-c:v', codec);
      if (codec !== 'copy') {
        args.push('-crf', String(settings.crf ?? 23));
        if (settings.preset) args.push('-preset', String(settings.preset));
      }
      if (settings.resolution && settings.resolution !== 'original') {
        const h = String(settings.resolution).replace('p', '');
        args.push('-vf', `scale=-2:${h}`);
      }
      if (settings.fps && settings.fps !== 'original') args.push('-r', String(settings.fps));
      if (settings.audioCodec === 'none') args.push('-an');
      else if (settings.audioCodec) {
        args.push('-c:a', String(settings.audioCodec));
        if (settings.audioCodec !== 'copy' && settings.audioBitrate) {
          args.push('-b:a', `${settings.audioBitrate}k`);
        }
      }
      if (settings.faststart) args.push('-movflags', '+faststart');
      if (settings.stripMetadata) args.push('-map_metadata', '-1');
    }
    args.push(`"${baseName}.${outExt}"`);
    return args.join(' ');
  }

  if (family === 'audio') {
    const args: string[] = ['ffmpeg', '-i', `"${safeInput}"`, '-vn'];
    if (settings.trimStart && String(settings.trimStart) !== '00:00:00') {
      args.push('-ss', String(settings.trimStart));
    }
    if (settings.trimEnd) args.push('-to', String(settings.trimEnd));
    if (settings.audioCodec) args.push('-c:a', String(settings.audioCodec));
    if (settings.bitrate && settings.bitrateMode !== 'lossless') {
      args.push('-b:a', `${settings.bitrate}k`);
    }
    if (settings.sampleRate && settings.sampleRate !== 'original') {
      args.push('-ar', String(settings.sampleRate));
    }
    if (settings.channels && settings.channels !== 'original') {
      args.push('-ac', String(settings.channels));
    }
    const filters: string[] = [];
    if (Number(settings.volumeDb) !== 0 && Number.isFinite(Number(settings.volumeDb))) {
      filters.push(`volume=${settings.volumeDb}dB`);
    }
    if (settings.normalize) filters.push('loudnorm');
    if (filters.length > 0) args.push('-af', `"${filters.join(',')}"`);
    if (settings.stripMetadata) args.push('-map_metadata', '-1');
    args.push(`"${baseName}.${outExt}"`);
    return args.join(' ');
  }

  return JSON.stringify(
    {
      input: safeInput,
      targetFormat: outExt.toUpperCase(),
      engine: family,
      options: settings,
    },
    null,
    2,
  );
}

/* ── IMAGE BROWSER PROCESSING ─────────────────────────────────────────────── */

export interface ImageProcessOutput {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  ext: string;
  mime: string;
  palette?: string[];
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode this image format in the browser.'));
    img.src = src;
  });
}

function wrapSinglePngInIco(pngBytes: Uint8Array, width: number, height: number): Blob {
  const header = new Uint8Array(22);
  const view = new DataView(header.buffer);
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // icon type
  view.setUint16(4, 1, true); // 1 image
  header[6] = width >= 256 ? 0 : width;
  header[7] = height >= 256 ? 0 : height;
  header[8] = 0; // palette count
  header[9] = 0; // reserved
  view.setUint16(10, 1, true); // planes
  view.setUint16(12, 32, true); // bpp
  view.setUint32(14, pngBytes.byteLength, true);
  view.setUint32(18, 22, true); // offset
  const combined = new Uint8Array(header.byteLength + pngBytes.byteLength);
  combined.set(header, 0);
  combined.set(pngBytes, header.byteLength);
  return new Blob([combined], { type: 'image/x-icon' });
}

function buildMinimalPdfFromJpeg(jpegBytes: Uint8Array, imgW: number, imgH: number, pageSize: string, marginKey: string, orientation: string): Blob {
  const ptPerMm = 72 / 25.4;
  const presets: Record<string, [number, number]> = {
    a4: [210 * ptPerMm, 297 * ptPerMm],
    letter: [8.5 * 72, 11 * 72],
    legal: [8.5 * 72, 14 * 72],
    a3: [297 * ptPerMm, 420 * ptPerMm],
  };
  const marginPt =
    marginKey === 'wide' ? 25 * ptPerMm : marginKey === 'normal' ? 15 * ptPerMm : marginKey === 'narrow' ? 6 * ptPerMm : 0;

  let pageW = imgW;
  let pageH = imgH;
  if (pageSize !== 'fit' && presets[pageSize]) {
    [pageW, pageH] = presets[pageSize];
    const shouldLandscape =
      orientation === 'landscape' || (orientation === 'auto' && imgW > imgH);
    if (shouldLandscape && pageW < pageH) [pageW, pageH] = [pageH, pageW];
    if (!shouldLandscape && pageW > pageH) [pageW, pageH] = [pageH, pageW];
  }

  const availW = Math.max(10, pageW - marginPt * 2);
  const availH = Math.max(10, pageH - marginPt * 2);
  const scale = Math.min(availW / imgW, availH / imgH);
  const drawW = pageSize === 'fit' ? imgW : imgW * scale;
  const drawH = pageSize === 'fit' ? imgH : imgH * scale;
  const drawX = (pageW - drawW) / 2;
  const drawY = (pageH - drawH) / 2;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    cursor += b.byteLength;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.byteLength;
  };
  const startObj = (n: number) => {
    offsets[n] = cursor;
    pushStr(`${n} 0 obj\n`);
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  startObj(2);
  pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  startObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );
  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');
  const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  startObj(5);
  pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefStart = cursor;
  pushStr(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export async function processImageInBrowser(
  file: File,
  targetFormat: string | undefined,
  settings: SettingValues,
  isPalette = false,
  isFavicon = false,
): Promise<ImageProcessOutput> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || 512;
    const srcH = img.naturalHeight || 512;

    if (isPalette) {
      const sample = document.createElement('canvas');
      sample.width = 64;
      sample.height = 64;
      const sctx = sample.getContext('2d');
      if (!sctx) throw new Error('Canvas 2D context unavailable.');
      sctx.drawImage(img, 0, 0, 64, 64);
      const data = sctx.getImageData(0, 0, 64, 64).data;
      const ignoreExt = Boolean(settings.ignoreExtremes);
      const buckets = new Map<string, number>();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = Math.round(data[i] / 24) * 24;
        const g = Math.round(data[i + 1] / 24) * 24;
        const b = Math.round(data[i + 2] / 24) * 24;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (ignoreExt && (lum < 22 || lum > 234)) continue;
        const hex = rgbToHex(r, g, b);
        buckets.set(hex, (buckets.get(hex) || 0) + 1);
      }
      const count = Math.max(3, Math.min(16, Number(settings.colorCount) || 6));
      let palette = Array.from(buckets.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, count)
        .map(([hex]) => hex);
      if (settings.sortBy === 'luminance') {
        palette = palette.sort((a, b) => {
          const lum = (h: string) =>
            parseInt(h.slice(1, 3), 16) * 0.299 +
            parseInt(h.slice(3, 5), 16) * 0.587 +
            parseInt(h.slice(5, 7), 16) * 0.114;
          return lum(b) - lum(a);
        });
      }
      const jsonBlob = new Blob([JSON.stringify({ file: file.name, palette }, null, 2)], {
        type: 'application/json',
      });
      return {
        blob: jsonBlob,
        url: URL.createObjectURL(jsonBlob),
        width: srcW,
        height: srcH,
        ext: 'json',
        mime: 'application/json',
        palette,
      };
    }

    const fmt = (targetFormat || (file.type === 'image/jpeg' ? 'JPG' : file.type === 'image/webp' ? 'WEBP' : 'PNG')).toUpperCase();
    let outW = srcW;
    let outH = srcH;

    if (fmt === 'ICO' || isFavicon) {
      const sizes = Array.isArray(settings.icoSizes) ? settings.icoSizes.map(Number).filter(Boolean) : [256];
      const maxSize = Math.min(256, Math.max(32, Math.max(...sizes, 256)));
      outW = maxSize;
      outH = maxSize;
    } else if (settings.resizeMode === 'percent' && Number(settings.scalePercent) > 0) {
      const ratio = Number(settings.scalePercent) / 100;
      outW = Math.max(1, Math.round(srcW * ratio));
      outH = Math.max(1, Math.round(srcH * ratio));
    } else {
      const reqW = Number(settings.width) || 0;
      const reqH = Number(settings.height) || 0;
      if (reqW > 0 && reqH > 0) {
        outW = reqW;
        outH = reqH;
      } else if (reqW > 0) {
        outW = reqW;
        outH = Math.max(1, Math.round((srcH * reqW) / srcW));
      } else if (reqH > 0) {
        outH = reqH;
        outW = Math.max(1, Math.round((srcW * reqH) / srcH));
      }
    }

    const rotate = Number(settings.rotate) || 0;
    const swapped = rotate === 90 || rotate === 270;
    const canvas = document.createElement('canvas');
    canvas.width = swapped ? outH : outW;
    canvas.height = swapped ? outW : outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const needsSolidBg =
      fmt === 'JPG' ||
      fmt === 'JPEG' ||
      fmt === 'BMP' ||
      fmt === 'PDF' ||
      (fmt === 'ICO' && !settings.transparentBg) ||
      settings.fit === 'pad';

    if (needsSolidBg) {
      ctx.fillStyle = String(settings.background || '#FFFFFF');
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    if (settings.colorSpace === 'grayscale') ctx.filter = 'grayscale(100%)';
    else if (settings.colorSpace === 'sepia') ctx.filter = 'sepia(100%)';
    else if (settings.colorSpace === 'bw') ctx.filter = 'grayscale(100%) contrast(180%)';
    else if (settings.sharpen) ctx.filter = 'contrast(1.06) saturate(1.05)';

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    if (rotate) ctx.rotate((rotate * Math.PI) / 180);
    ctx.scale(settings.flipH ? -1 : 1, settings.flipV ? -1 : 1);

    const fit = String(settings.fit || 'max');
    if (fit === 'crop') {
      const scale = Math.max(outW / srcW, outH / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      ctx.beginPath();
      ctx.rect(-outW / 2, -outH / 2, outW, outH);
      ctx.clip();
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    } else if (fit === 'pad' || fit === 'max') {
      const scale = Math.min(outW / srcW, outH / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    } else {
      ctx.drawImage(img, -outW / 2, -outH / 2, outW, outH);
    }
    ctx.restore();

    const quality = Math.max(0.05, Math.min(1, (Number(settings.quality) || 88) / 100));

    if (fmt === 'PDF') {
      const jpegBlob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode PDF image.'))), 'image/jpeg', quality),
      );
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const pdfBlob = buildMinimalPdfFromJpeg(
        jpegBytes,
        canvas.width,
        canvas.height,
        String(settings.pageSize || 'fit'),
        String(settings.margin || 'none'),
        String(settings.orientation || 'auto'),
      );
      return {
        blob: pdfBlob,
        url: URL.createObjectURL(pdfBlob),
        width: canvas.width,
        height: canvas.height,
        ext: 'pdf',
        mime: 'application/pdf',
      };
    }

    if (fmt === 'ICO' || isFavicon) {
      const pngBlob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode ICO.'))), 'image/png'),
      );
      const icoBlob = wrapSinglePngInIco(new Uint8Array(await pngBlob.arrayBuffer()), canvas.width, canvas.height);
      return {
        blob: icoBlob,
        url: URL.createObjectURL(icoBlob),
        width: canvas.width,
        height: canvas.height,
        ext: 'ico',
        mime: 'image/x-icon',
      };
    }

    const mime =
      fmt === 'JPG' || fmt === 'JPEG'
        ? 'image/jpeg'
        : fmt === 'WEBP'
          ? 'image/webp'
          : fmt === 'BMP'
            ? 'image/bmp'
            : 'image/png';
    const ext = fmt === 'JPEG' ? 'jpg' : fmt.toLowerCase();

    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode output image.'))), mime, quality),
    );
    return {
      blob,
      url: URL.createObjectURL(blob),
      width: canvas.width,
      height: canvas.height,
      ext,
      mime,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/* ── DEVELOPER & TEXT LIVE PROCESSORS ─────────────────────────────────────── */

function sortObjectKeys(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortObjectKeys);
  if (val && typeof val === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      sorted[k] = sortObjectKeys((val as Record<string, unknown>)[k]);
    }
    return sorted;
  }
  return val;
}

function toYaml(value: unknown, indent = 0): string {
  const pad = ' '.repeat(indent);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    return /[:#\n"']/.test(value) || value === '' ? JSON.stringify(value) : value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item && typeof item === 'object') {
          const inner = toYaml(item, indent + 2);
          return `${pad}- ${inner.trimStart()}`;
        }
        return `${pad}- ${toYaml(item, indent + 2)}`;
      })
      .join('\n');
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return '{}';
  return entries
    .map(([k, v]) => {
      if (v && typeof v === 'object') return `${pad}${k}:\n${toYaml(v, indent + 2)}`;
      return `${pad}${k}: ${toYaml(v, indent + 2)}`;
    })
    .join('\n');
}

function toXml(value: unknown, tag = 'root', indent = 0): string {
  const pad = ' '.repeat(indent);
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (Array.isArray(value)) {
    return value.map((item) => toXml(item, 'item', indent)).join('\n');
  }
  if (value && typeof value === 'object') {
    const inner = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => toXml(v, k.replace(/[^a-zA-Z0-9_-]/g, '_'), indent + 2))
      .join('\n');
    return `${pad}<${tag}>\n${inner}\n${pad}</${tag}>`;
  }
  return `${pad}<${tag}>${esc(String(value ?? ''))}</${tag}>`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = s / 100;
  const ln = l / 100;
  if (sn === 0) {
    const v = Math.round(ln * 255);
    return [v, v, v];
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  const hue = (t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  return [Math.round(hue(hn + 1 / 3) * 255), Math.round(hue(hn) * 255), Math.round(hue(hn - 1 / 3) * 255)];
}

export function getSampleInputForDevTool(slug: string): string {
  if (slug.startsWith('json-')) return '{\n  "studio": "NYRVEN",\n  "tools": 120,\n  "active": true\n}';
  if (slug === 'yaml-to-json') return 'studio: NYRVEN\ntools: 120\nactive: true';
  if (slug === 'csv-to-json') return 'name,category,mode\nJPG to PNG,image,browser\nMP4 to WebM,media,engine';
  if (slug === 'xml-to-json') return '<studio><name>NYRVEN</name><tools>120</tools></studio>';
  if (slug === 'base64-decoder') return 'TllSVkVOIC0gUHJvZHVjdGlvbiBGb3IgRXZlcnl0aGluZy4=';
  if (slug === 'url-decoder') return 'https%3A%2F%2Fnyrven.studio%2Ftools%3Fq%3Dpng%20to%20webp';
  if (slug === 'html-entity-decoder') return '&lt;div class=&quot;nyrven&quot;&gt;Hello &amp; Welcome&lt;/div&gt;';
  if (slug === 'html-entity-encoder' || slug === 'html-to-markdown') return '<h1>NYRVEN</h1>\n<p>Build with <strong>curiosity</strong>.</p>';
  if (slug === 'jwt-decoder') return 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJueXJ2ZW4iLCJyb2xlIjoic3R1ZGlvIiwiaWF0IjoxNzM1NDY0MDAwfQ.signature';
  if (slug === 'markdown-to-html' || slug === 'markdown-previewer') return '# NYRVEN\n\nBuild with **curiosity** and *logic*.\n\n- Fast utilities\n- Local-first';
  if (slug === 'hex-to-rgb' || slug === 'hex-to-hsl') return '#36D7E8';
  if (slug === 'rgb-to-hex') return '54, 215, 232';
  if (slug === 'hsl-to-hex') return '186, 80%, 56%';
  if (slug === 'unix-timestamp-to-date') return String(Math.floor(Date.now() / 1000));
  if (slug === 'date-to-unix-timestamp') return new Date().toISOString();
  if (slug === 'svg-formatter' || slug === 'svg-optimizer' || slug === 'svg-to-xml') {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><!-- icon --><circle cx="12" cy="12" r="10" stroke="#36D7E8" stroke-width="2"/><path d="M12 7v5l3 2" stroke="#36D7E8" stroke-width="2" stroke-linecap="round"/></svg>';
  }
  if (slug === 'regex-tester') return 'Contact nyrven.project@gmail.com or visit https://nyrven.studio today.';
  return 'NYRVEN — Production For Everything.';
}

export function runDevTool(
  slug: string,
  input: string,
  settings: SettingValues,
  secondaryInput = '',
): { output: string; error?: string; meta?: string } {
  try {
    const indent = settings.indent === 'tab' ? '\t' : Number(settings.indent) || 2;

    switch (slug) {
      case 'base64-encoder': {
        const bytes = new TextEncoder().encode(input);
        let bin = '';
        bytes.forEach((b) => { bin += String.fromCharCode(b); });
        let out = btoa(bin);
        if (settings.urlSafe) out = out.replace(/\+/g, '-').replace(/\//g, '_');
        if (settings.stripPadding) out = out.replace(/=+$/, '');
        return { output: out };
      }
      case 'base64-decoder': {
        let clean = input.trim().replace(/\s+/g, '');
        if (settings.urlSafe) clean = clean.replace(/-/g, '+').replace(/_/g, '/');
        while (clean.length % 4) clean += '=';
        const bin = atob(clean);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        return { output: new TextDecoder().decode(bytes) };
      }
      case 'url-encoder':
        return { output: encodeURIComponent(input) };
      case 'url-decoder':
        return { output: decodeURIComponent(input.replace(/\+/g, ' ')) };
      case 'html-entity-encoder':
        return {
          output: input
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;'),
        };
      case 'html-entity-decoder':
        return {
          output: input
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&amp;/g, '&'),
        };
      case 'jwt-decoder': {
        const parts = input.trim().split('.');
        if (parts.length < 2) throw new Error('JWT must contain at least header.payload');
        const dec = (seg: string) => {
          let b = seg.replace(/-/g, '+').replace(/_/g, '/');
          while (b.length % 4) b += '=';
          return JSON.parse(atob(b));
        };
        return {
          output: JSON.stringify(
            { header: dec(parts[0]), payload: dec(parts[1]), signaturePresent: Boolean(parts[2]) },
            null,
            2,
          ),
          meta: 'Decoded locally (signature not verified).',
        };
      }
      case 'json-formatter': {
        const parsed = JSON.parse(input);
        const finalVal = settings.sortKeys ? sortObjectKeys(parsed) : parsed;
        return { output: JSON.stringify(finalVal, null, indent) };
      }
      case 'json-minifier':
        return { output: JSON.stringify(JSON.parse(input)) };
      case 'json-to-yaml': {
        const parsed = JSON.parse(input);
        const finalVal = settings.sortKeys ? sortObjectKeys(parsed) : parsed;
        return { output: toYaml(finalVal) };
      }
      case 'yaml-to-json': {
        const obj: Record<string, unknown> = {};
        input.split(/\r?\n/).forEach((line) => {
          const t = line.trim();
          if (!t || t.startsWith('#')) return;
          const idx = t.indexOf(':');
          if (idx === -1) return;
          const key = t.slice(0, idx).trim();
          const raw = t.slice(idx + 1).trim();
          if (raw === 'true' || raw === 'false') obj[key] = raw === 'true';
          else if (raw !== '' && !Number.isNaN(Number(raw))) obj[key] = Number(raw);
          else obj[key] = raw.replace(/^["']|["']$/g, '');
        });
        return { output: JSON.stringify(obj, null, indent) };
      }
      case 'json-to-csv': {
        const raw = JSON.parse(input);
        const arr = Array.isArray(raw) ? raw : [raw];
        const delim = String(settings.delimiter || ',');
        const keys = Array.from(new Set(arr.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : []))));
        const esc = (v: unknown) => {
          const s = String(v ?? '');
          return s.includes(delim) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const rows = [keys.join(delim), ...arr.map((row) => keys.map((k) => esc((row as Record<string, unknown>)[k])).join(delim))];
        return { output: rows.join('\n') };
      }
      case 'csv-to-json': {
        const delim = String(settings.delimiter || ',');
        const lines = input.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length === 0) return { output: '[]' };
        const headers = lines[0].split(delim).map((h) => h.trim().replace(/^"|"$/g, ''));
        const rows = lines.slice(1).map((line) => {
          const cols = line.split(delim).map((c) => c.trim().replace(/^"|"$/g, ''));
          const obj: Record<string, string> = {};
          headers.forEach((h, i) => { obj[h || `col_${i + 1}`] = cols[i] ?? ''; });
          return obj;
        });
        return { output: JSON.stringify(rows, null, 2) };
      }
      case 'json-to-xml': {
        const parsed = JSON.parse(input);
        return { output: `<?xml version="1.0" encoding="UTF-8"?>\n${toXml(parsed, 'root', 0)}` };
      }
      case 'xml-to-json': {
        const doc = new DOMParser().parseFromString(input, 'application/xml');
        const err = doc.querySelector('parsererror');
        if (err) throw new Error('Invalid XML markup.');
        const walk = (el: Element): unknown => {
          if (el.children.length === 0) return el.textContent ?? '';
          const out: Record<string, unknown> = {};
          Array.from(el.children).forEach((child) => {
            const val = walk(child);
            if (out[child.tagName] !== undefined) {
              out[child.tagName] = Array.isArray(out[child.tagName])
                ? [...(out[child.tagName] as unknown[]), val]
                : [out[child.tagName], val];
            } else {
              out[child.tagName] = val;
            }
          });
          return out;
        };
        return { output: JSON.stringify({ [doc.documentElement.tagName]: walk(doc.documentElement) }, null, 2) };
      }
      case 'markdown-to-html': {
        const html = input
          .split(/\r?\n/)
          .map((line) => {
            const esc = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            if (esc.startsWith('### ')) return `<h3>${esc.slice(4)}</h3>`;
            if (esc.startsWith('## ')) return `<h2>${esc.slice(3)}</h2>`;
            if (esc.startsWith('# ')) return `<h1>${esc.slice(2)}</h1>`;
            if (esc.startsWith('- ')) return `<li>${esc.slice(2)}</li>`;
            if (!esc.trim()) return '';
            return `<p>${esc.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')}</p>`;
          })
          .filter(Boolean)
          .join('\n');
        return { output: html };
      }
      case 'html-to-markdown': {
        const md = input
          .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n')
          .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n')
          .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n')
          .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
          .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
          .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
          .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n')
          .replace(/<[^>]+>/g, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        return { output: md };
      }
      case 'hex-to-rgb':
      case 'hex-to-hsl': {
        const clean = input.trim().replace(/^#/, '');
        const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
        if (!/^[0-9a-fA-F]{6}$/.test(full)) throw new Error('Enter a valid HEX color like #36D7E8.');
        const r = parseInt(full.slice(0, 2), 16);
        const g = parseInt(full.slice(2, 4), 16);
        const b = parseInt(full.slice(4, 6), 16);
        if (slug === 'hex-to-rgb') return { output: `rgb(${r}, ${g}, ${b})` };
        const [h, s, l] = rgbToHsl(r, g, b);
        return { output: `hsl(${h}, ${s}%, ${l}%)` };
      }
      case 'rgb-to-hex': {
        const nums = input.match(/\d+/g);
        if (!nums || nums.length < 3) throw new Error('Enter RGB values like 54, 215, 232.');
        return { output: rgbToHex(Number(nums[0]), Number(nums[1]), Number(nums[2])) };
      }
      case 'hsl-to-hex': {
        const nums = input.match(/\d+(\.\d+)?/g);
        if (!nums || nums.length < 3) throw new Error('Enter HSL values like 186, 80%, 56%.');
        const [r, g, b] = hslToRgb(Number(nums[0]), Number(nums[1]), Number(nums[2]));
        return { output: rgbToHex(r, g, b) };
      }
      case 'uuid-generator': {
        const count = Math.max(1, Math.min(50, Number(settings.count) || 5));
        const list = Array.from({ length: count }, () => {
          let u: string = crypto.randomUUID();
          if (!settings.hyphens) u = u.replace(/-/g, '');
          if (settings.uppercase) u = u.toUpperCase();
          return u;
        });
        return { output: list.join('\n'), meta: `${count} UUID v4 values generated` };
      }
      case 'unix-timestamp-to-date': {
        const n = Number(input.trim());
        if (!Number.isFinite(n)) throw new Error('Enter a valid numeric Unix timestamp.');
        const ms = settings.unit === 'ms' || Math.abs(n) > 1e12 ? n : n * 1000;
        const d = new Date(ms);
        return {
          output: `ISO UTC : ${d.toISOString()}\nWIB     : ${d.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}\nLocal   : ${d.toLocaleString()}`,
        };
      }
      case 'date-to-unix-timestamp': {
        const ts = Date.parse(input.trim());
        if (Number.isNaN(ts)) throw new Error('Enter a valid date (e.g. 2026-12-29T10:00:00Z).');
        return {
          output: settings.unit === 'ms' ? String(ts) : String(Math.floor(ts / 1000)),
          meta: `Seconds: ${Math.floor(ts / 1000)} · Milliseconds: ${ts}`,
        };
      }
      case 'svg-optimizer': {
        let out = input;
        if (settings.removeComments !== false) out = out.replace(/<!--[\s\S]*?-->/g, '');
        if (settings.collapseWhitespace !== false) out = out.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
        const saved = Math.max(0, input.length - out.length);
        return { output: out, meta: `Saved ${saved} bytes (${input.length ? Math.round((saved / input.length) * 100) : 0}%)` };
      }
      case 'svg-formatter': {
        const space = settings.indent === 'tab' ? '\t' : ' '.repeat(Number(settings.indent) || 2);
        const tokens = input.replace(/>\s*</g, '><').split(/(?=<)|(?<=>)/).filter((t) => t.trim());
        let depth = 0;
        const lines: string[] = [];
        tokens.forEach((tok) => {
          const t = tok.trim();
          if (t.startsWith('</')) depth = Math.max(0, depth - 1);
          lines.push(`${space.repeat(depth)}${t}`);
          if (t.startsWith('<') && !t.startsWith('</') && !t.endsWith('/>') && !t.startsWith('<?') && !t.startsWith('<!--')) {
            depth += 1;
          }
        });
        return { output: lines.join('\n') };
      }
      case 'svg-to-xml': {
        let body = input.trim();
        if (settings.stripComments) {
          body = body.replace(/<!--[\s\S]*?-->/g, '');
        }
        const indentSetting = String(settings.indent ?? '2');
        if (indentSetting === '0') {
          body = body.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
        } else if (body) {
          const space = indentSetting === 'tab' ? '\t' : ' '.repeat(Number(indentSetting) || 2);
          const tokens = body.replace(/>\s+</g, '><').split(/(?=<)|(?<=>)/).filter((t) => t.trim());
          let depth = 0;
          const lines: string[] = [];
          tokens.forEach((tok) => {
            const t = tok.trim();
            if (t.startsWith('</')) depth = Math.max(0, depth - 1);
            lines.push(`${space.repeat(depth)}${t}`);
            if (t.startsWith('<') && !t.startsWith('</') && !t.endsWith('/>') && !t.startsWith('<?') && !t.startsWith('<!--')) {
              depth += 1;
            }
          });
          body = lines.join('\n');
        }
        const headerParts: string[] = [];
        if (settings.xmlDeclaration !== false) {
          const enc = String(settings.encoding || 'UTF-8');
          const standalone = String(settings.standalone || 'yes');
          const standaloneAttr = standalone === 'omit' ? '' : ` standalone="${standalone}"`;
          headerParts.push(`<?xml version="1.0" encoding="${enc}"${standaloneAttr}?>`);
        }
        if (settings.includeDoctype) {
          headerParts.push('<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">');
        }
        const payload = settings.wrapCdata
          ? `<svgDocument>\n  <![CDATA[\n${body}\n  ]]>\n</svgDocument>`
          : body;
        const output = [...headerParts, payload].filter(Boolean).join('\n');
        return {
          output,
          meta: settings.wrapCdata ? 'XML + CDATA preview' : 'XML workspace preview',
        };
      }
      case 'regex-tester': {
        const pattern = secondaryInput;
        if (!pattern) return { output: 'Enter a regex pattern above to test matches.' };
        const flagsArr = Array.isArray(settings.flags) ? settings.flags : ['g', 'i'];
        const flags = Array.from(new Set(flagsArr)).join('');
        const re = new RegExp(pattern, flags);
        const sample = input.slice(0, 50000);
        const matches = flags.includes('g')
          ? Array.from(sample.matchAll(re)).map((m, idx) => `#${idx + 1} [index ${m.index ?? 0}]: ${m[0]}`)
          : (() => {
              const m = sample.match(re);
              return m ? [`#1 [index ${m.index ?? 0}]: ${m[0]}`] : [];
            })();
        return {
          output: matches.length > 0 ? matches.join('\n') : 'No matches found.',
          meta: `${matches.length} match${matches.length === 1 ? '' : 'es'}`,
        };
      }
      case 'text-diff-checker': {
        const norm = (l: string) => {
          let s = settings.trimLines ? l.trim() : l;
          if (settings.ignoreCase) s = s.toLowerCase();
          return s;
        };
        const a = input.split(/\r?\n/);
        const b = secondaryInput.split(/\r?\n/);
        const max = Math.max(a.length, b.length);
        const lines: string[] = [];
        let changed = 0;
        for (let i = 0; i < max; i += 1) {
          const la = a[i];
          const lb = b[i];
          if (la !== undefined && lb !== undefined && norm(la) === norm(lb)) {
            lines.push(`  ${la}`);
          } else {
            changed += 1;
            if (la !== undefined) lines.push(`- ${la}`);
            if (lb !== undefined) lines.push(`+ ${lb}`);
          }
        }
        return { output: lines.join('\n'), meta: `${changed} differing line${changed === 1 ? '' : 's'}` };
      }
      case 'markdown-previewer':
        return { output: input };
      default:
        return { output: input };
    }
  } catch (err) {
    return {
      output: '',
      error: err instanceof Error ? err.message : 'Unable to process input.',
    };
  }
}
