import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useToast } from '@/app/ToastProvider';
import { buildDefaultSettingValues, type ToolWorkspaceProfile } from '@/data/toolPresets';
import { formatBytes, type SettingValues } from '@/utils/toolProcessors';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';
import {
  HARD_LIMITS,
  OUTPUT_MODES,
  PRESETS,
  resolvePipelineSettings,
} from '@/lib/image-to-svg/presets';
import { analyzeImage } from '@/lib/image-to-svg/analysis';
import { runImageToSvgInWorker } from '@/lib/image-to-svg/browserClient';
import { PipelineError, toPipelineErrorPayload } from '@/lib/image-to-svg/errors';
import type {
  ImageAnalysis,
  OutputMode,
  PipelineResult,
  PipelineSettings,
  PresetId,
} from '@/lib/image-to-svg/types';

interface ImageToSvgWorkspaceProps {
  slug: string;
  name: string;
  profile: ToolWorkspaceProfile;
  availability: string;
}

type ViewMode = 'split' | 'wipe' | 'raster' | 'svg';
type CanvasBg = 'checker' | 'dark' | 'light';
type InspectorTab = 'controls' | 'stats';
type ReportTab = 'overview' | 'metrics' | 'criteria' | 'attempts';

const CHECKER_STYLE: CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, rgba(126,134,146,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,0.16) 75%)',
  backgroundSize: '20px 20px',
  backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
};

const EXACT_MODE_CODES = new Set(['complexity-limit', 'primitive-limit', 'no-valid-candidate']);

const VIEW_MODES: Array<{ id: ViewMode; label: string; icon: string }> = [
  { id: 'split', label: 'Split', icon: 'view_column' },
  { id: 'wipe', label: 'Wipe', icon: 'compare' },
  { id: 'raster', label: 'Raster', icon: 'image' },
  { id: 'svg', label: 'SVG', icon: 'polyline' },
];

function clampPanTo(
  px: number,
  py: number,
  cw: number,
  ch: number,
  zoom: number,
): { x: number; y: number } {
  if (cw <= 0 || ch <= 0 || zoom <= 1) return { x: 0, y: 0 };
  const maxX = ((zoom - 1) * cw) / 2;
  const maxY = ((zoom - 1) * ch) / 2;
  return {
    x: Math.max(-maxX, Math.min(maxX, px)),
    y: Math.max(-maxY, Math.min(maxY, py)),
  };
}

function formatMetric(label: string, value: number | null): string {
  if (value === null) return 'Lossless';
  if (label === 'Oklab ΔE') return `${value.toFixed(3)} ΔE`;
  if (label === 'PSNR') return `${value.toFixed(1)} dB`;
  if (label === 'Exact pixel match') return `${(value * 100).toFixed(2)}%`;
  if (['SSIM', 'SSIM α', 'Edge similarity'].includes(label)) return value.toFixed(3);
  return value.toFixed(2);
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function formatCompactCount(value: number): string {
  return value.toLocaleString('en-US');
}

export function ImageToSvgWorkspace({
  slug,
  name,
  profile,
  availability,
}: ImageToSvgWorkspaceProps) {
  const { pushToast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wipeBoxRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);
  const wipeDraggingRef = useRef(false);

  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState<SettingValues>(defaults);

  const [file, setFile] = useState<File | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [outputMode, setOutputMode] = useState<OutputMode>('editable-vector');
  const [presetId, setPresetId] = useState<PresetId>('maximum-fidelity');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ stage: '', message: '', value: 0 });
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [error, setError] = useState<{ code: string; message: string; hint?: string } | null>(null);
  const [previewUrl, setPreviewUrlState] = useState<string | null>(null);
  const [svgUrl, setSvgUrlState] = useState<string | null>(null);
  const [reportUrl, setReportUrlState] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [canvasBg, setCanvasBg] = useState<CanvasBg>('checker');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('controls');
  const [reportTab, setReportTab] = useState<ReportTab>('overview');
  const [wipePercent, setWipePercent] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const urlsRef = useRef<{ preview: string | null; svg: string | null; report: string | null }>({
    preview: null,
    svg: null,
    report: null,
  });

  const setUrl = useCallback((kind: 'preview' | 'svg' | 'report', next: string | null) => {
    const prev = urlsRef.current[kind];
    if (prev && prev !== next) URL.revokeObjectURL(prev);
    urlsRef.current[kind] = next;
    if (kind === 'preview') setPreviewUrlState(next);
    else if (kind === 'svg') setSvgUrlState(next);
    else setReportUrlState(next);
  }, []);

  const clearUrls = useCallback(() => {
    setUrl('preview', null);
    setUrl('svg', null);
    setUrl('report', null);
  }, [setUrl]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      const urls = urlsRef.current;
      if (urls.preview) URL.revokeObjectURL(urls.preview);
      if (urls.svg) URL.revokeObjectURL(urls.svg);
      if (urls.report) URL.revokeObjectURL(urls.report);
      urlsRef.current = { preview: null, svg: null, report: null };
    };
  }, []);

  useEffect(() => {
    abortRef.current?.abort();
    setSettings(buildDefaultSettingValues(profile.fields));
    clearUrls();
    setFile(null);
    setDims(null);
    setAnalysis(null);
    setResult(null);
    setError(null);
    setRunning(false);
    setViewMode('split');
    setInspectorTab('controls');
    setReportTab('overview');
    setWipePercent(50);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, profile.fields]);

  const handleFile = useCallback(
    async (list: FileList | null) => {
      const incoming = list?.[0];
      if (!incoming) return;
      if (incoming.size > profile.maxSizeMb * 1024 * 1024) {
        pushToast({
          title: `${incoming.name} exceeds ${profile.maxSizeMb} MB limit`,
          variant: 'warning',
        });
        return;
      }
      const seq = ++loadSeqRef.current;
      abortRef.current?.abort();
      setRunning(false);
      clearUrls();
      setFile(incoming);
      setDims(null);
      setAnalysis(null);
      setResult(null);
      setError(null);
      setViewMode('split');
      setWipePercent(50);
      setZoom(1);
      setPan({ x: 0, y: 0 });

      setUrl('preview', URL.createObjectURL(incoming));

      try {
        const bitmap = await createImageBitmap(incoming);
        if (seq !== loadSeqRef.current) {
          bitmap.close();
          return;
        }
        const { width, height } = bitmap;
        if (width > HARD_LIMITS.maxDimension || height > HARD_LIMITS.maxDimension) {
          bitmap.close();
          throw new PipelineError(
            'limit-dimensions',
            `${width} × ${height} px exceeds the ${HARD_LIMITS.maxDimension} px maximum dimension.`,
            { hint: 'Resize the image before loading it.' },
          );
        }
        if (width * height > HARD_LIMITS.maxPixels) {
          bitmap.close();
          throw new PipelineError(
            'limit-pixels',
            `${((width * height) / 1_000_000).toFixed(2)} MP exceeds the ${(HARD_LIMITS.maxPixels / 1_000_000).toFixed(0)} MP pixel limit.`,
            { hint: 'Resize the image or switch to Exact Appearance, which still embeds the file unchanged.' },
          );
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          bitmap.close();
          throw new Error('Could not create canvas context.');
        }
        ctx.drawImage(bitmap, 0, 0);
        const clamped = ctx.getImageData(0, 0, width, height).data;
        const data = new Uint8Array(clamped.buffer, clamped.byteOffset, clamped.byteLength);
        const an = analyzeImage(data, width, height);
        bitmap.close();
        if (seq !== loadSeqRef.current) return;
        setDims({ w: width, h: height });
        setAnalysis(an);
        setOutputMode(an.recommendedMode);
        setPresetId(an.recommendedPreset);
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        const payload =
          err instanceof PipelineError
            ? { code: err.code, message: err.message, hint: err.hint }
            : toPipelineErrorPayload(err);
        setError(payload);
        pushToast({ title: 'Could not load image', description: payload.message, variant: 'error' });
      }
    },
    [profile.maxSizeMb, clearUrls, setUrl, pushToast],
  );

  const clearFile = useCallback(() => {
    loadSeqRef.current += 1;
    abortRef.current?.abort();
    setRunning(false);
    clearUrls();
    setFile(null);
    setDims(null);
    setAnalysis(null);
    setResult(null);
    setError(null);
    setViewMode('split');
    setWipePercent(50);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [clearUrls]);

  const handleDragOver = useCallback((e: ReactDragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragActive(true);
  }, []);

  const handleDragLeave = useCallback((e: ReactDragEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragActive(false);
  }, []);

  const handleDrop = useCallback(
    (e: ReactDragEvent<HTMLElement>) => {
      e.preventDefault();
      setDragActive(false);
      void handleFile(e.dataTransfer.files);
    },
    [handleFile],
  );

  const openPicker = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const pipelineSettings = useMemo((): PipelineSettings => {
    const values: Record<string, unknown> = {
      outputMode,
      qualityPreset: presetId,
    };
    for (const [key, value] of Object.entries(settings)) {
      if (value === '' || value === undefined || value === null) continue;
      values[key] = value;
    }
    return resolvePipelineSettings(values);
  }, [outputMode, presetId, settings]);

  const commandPreview = useMemo(
    () => JSON.stringify(pipelineSettings, null, 2),
    [pipelineSettings],
  );

  const presetMeta = useMemo(
    () => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0],
    [presetId],
  );
  const modeMeta = useMemo(
    () => OUTPUT_MODES.find((m) => m.id === outputMode) ?? OUTPUT_MODES[0],
    [outputMode],
  );

  const isCustomModeOrPreset =
    Boolean(analysis && (outputMode !== analysis.recommendedMode || presetId !== analysis.recommendedPreset));

  const applyRecommended = useCallback(() => {
    if (!analysis) return;
    setOutputMode(analysis.recommendedMode);
    setPresetId(analysis.recommendedPreset);
  }, [analysis]);

  const handleRun = useCallback(async () => {
    if (!file || !dims) return;
    if (availability === 'MAINTENANCE') {
      pushToast({ title: 'Image-to-SVG is in maintenance mode', variant: 'warning' });
      return;
    }
    setError(null);
    setResult(null);
    setUrl('svg', null);
    setUrl('report', null);
    setViewMode((prev) => (prev === 'svg' || prev === 'wipe' ? 'split' : prev));
    setProgress({ stage: 'starting', message: 'Initializing Web Worker...', value: 2 });
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await runImageToSvgInWorker({
        file,
        settings: pipelineSettings,
        signal: controller.signal,
        onProgress: (stage, message, value) => setProgress({ stage, message, value }),
      });
      setResult(res);
      setReportTab('overview');
      setUrl('svg', URL.createObjectURL(new Blob([res.svg], { type: 'image/svg+xml' })));
      setUrl(
        'report',
        URL.createObjectURL(
          new Blob([JSON.stringify(res.report, null, 2)], { type: 'application/json' }),
        ),
      );
      setProgress({ stage: 'done', message: 'Conversion complete', value: 100 });
    } catch (err) {
      const payload =
        err instanceof PipelineError
          ? { code: err.code, message: err.message, hint: err.hint }
          : toPipelineErrorPayload(err);
      if (payload.code === 'cancelled') {
        pushToast({
          title: 'Conversion cancelled',
          description: 'The worker was terminated and its memory released.',
          variant: 'info',
        });
        return;
      }
      setError(payload);
      pushToast({ title: 'Trace failed', description: payload.message, variant: 'error' });
    } finally {
      setRunning(false);
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, [file, dims, pipelineSettings, availability, pushToast, setUrl]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    setRunning(false);
  }, []);

  const switchToExactAppearance = useCallback(() => {
    setOutputMode('exact-appearance');
    setError(null);
  }, []);

  const baseName = useMemo(() => {
    if (!file) return 'image';
    return file.name.replace(/\.[^/.]+$/, '') || 'image';
  }, [file]);

  const downloadSvg = useCallback(() => {
    if (!svgUrl || !file) return;
    const suffix = String(settings.filenameSuffix || '-vector');
    const link = document.createElement('a');
    link.href = svgUrl;
    link.download = `${baseName}${suffix}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [svgUrl, file, baseName, settings.filenameSuffix]);

  const downloadReport = useCallback(() => {
    if (!reportUrl || !file) return;
    const link = document.createElement('a');
    link.href = reportUrl;
    link.download = `${baseName}-report.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [reportUrl, file, baseName]);

  const clampPan = useCallback(
    (px: number, py: number, z: number) => {
      const el = stageRef.current;
      const rawW = el?.clientWidth ?? 0;
      const rawH = el?.clientHeight ?? 0;
      const isSideBySide = viewMode === 'split' && rawW >= 640;
      const paneW = isSideBySide ? rawW / 2 : rawW;
      return clampPanTo(px, py, paneW, rawH, z);
    },
    [viewMode],
  );

  const applyZoom = useCallback(
    (nextZoom: number) => {
      const clamped = Math.min(8, Math.max(1, Math.round(nextZoom * 4) / 4));
      setZoom(clamped);
      setPan((prev) => (clamped <= 1 ? { x: 0, y: 0 } : clampPan(prev.x, prev.y, clamped)));
    },
    [clampPan],
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      applyZoom(zoom + (e.deltaY < 0 ? 0.5 : -0.5));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyZoom, zoom, file, viewMode]);

  const handleStagePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!previewUrl && !svgUrl) return;
      if (wipeDraggingRef.current) return;
      if (zoom <= 1) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragStart({ x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y });
    },
    [previewUrl, svgUrl, zoom, pan],
  );

  const handleStagePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragStart) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      setPan(clampPan(dragStart.panX + dx, dragStart.panY + dy, zoom));
    },
    [dragStart, clampPan, zoom],
  );

  const handleStagePointerUp = useCallback(() => {
    setDragStart(null);
  }, []);

  const updateWipeFromClient = useCallback((clientX: number) => {
    const box = wipeBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setWipePercent(Math.max(0, Math.min(100, Math.round(pct * 10) / 10)));
  }, []);

  const handleWipePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.preventDefault();
      wipeDraggingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      updateWipeFromClient(e.clientX);
    },
    [updateWipeFromClient],
  );

  const handleWipePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (!wipeDraggingRef.current) return;
      updateWipeFromClient(e.clientX);
    },
    [updateWipeFromClient],
  );

  const handleWipePointerUp = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    wipeDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const handleWipeKeyDown = useCallback((e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setWipePercent((prev) => Math.max(0, prev - step));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setWipePercent((prev) => Math.min(100, prev + step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setWipePercent(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setWipePercent(100);
    }
  }, []);

  const report = result?.report;
  const metrics = report?.metrics ?? null;
  const threshold = report?.threshold;
  const criteria = useMemo(() => (threshold ? threshold.criteria : []), [threshold]);
  const passedCriteriaCount = useMemo(
    () => criteria.filter((c) => c.passed).length,
    [criteria],
  );
  const attempts = useMemo(() => report?.attempts ?? [], [report]);

  const metricRows = useMemo(() => {
    if (!metrics) return [];
    return [
      { label: 'SSIM', value: metrics.ssim },
      { label: 'SSIM α', value: metrics.ssimAlpha },
      { label: 'Oklab ΔE', value: metrics.oklabDeltaE },
      { label: 'MAE', value: metrics.mae },
      { label: 'α MAE', value: metrics.alphaError },
      { label: 'Edge similarity', value: metrics.edgeSimilarity },
      { label: 'PSNR', value: metrics.psnr },
      { label: 'Exact pixel match', value: metrics.exactPixelMatchRatio },
    ];
  }, [metrics]);

  const fileExtension = useMemo(() => {
    if (!file) return 'RASTER';
    const ext = file.name.split('.').pop();
    return (ext || 'RASTER').toUpperCase().slice(0, 5);
  }, [file]);

  const customOverrideCount = useMemo(() => {
    let count = 0;
    for (const f of profile.fields) {
      if (f.group === 'Download') continue;
      const cur = settings[f.key];
      const def = defaults[f.key];
      if (cur !== def && cur !== '') count += 1;
    }
    return count;
  }, [profile.fields, settings, defaults]);

  const runDisabled = running || !file || !dims || availability === 'MAINTENANCE';
  const panTransformStyle: CSSProperties = {
    transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
    transformOrigin: 'center center',
    transition: dragStart ? 'none' : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
  };

  const stageBgStyle: CSSProperties | undefined =
    canvasBg === 'checker'
      ? CHECKER_STYLE
      : canvasBg === 'dark'
        ? { backgroundColor: '#0A0C10' }
        : { backgroundColor: '#F3F4F6' };

  return (
    <div className="space-y-lg">
      <input
        ref={inputRef}
        type="file"
        accept={profile.accept}
        onChange={(e) => {
          void handleFile(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* ── STUDIO WORKBENCH: CANVAS LEFT + INSPECTOR RIGHT ── */}
      <div className="grid grid-cols-1 items-start gap-lg xl:grid-cols-12">
        {/* LEFT: Primary Interactive Canvas + Result Dock */}
        <div className="min-w-0 space-y-lg xl:col-span-8">
          <section
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative overflow-hidden rounded-lg border transition-all duration-200 ${
              dragActive
                ? 'border-accent-cyan bg-accent-cyan/[0.06] shadow-[0_0_0_3px_rgba(54,215,232,0.14)]'
                : !file
                  ? 'hero-grid-bg border-dashed border-light-border-strong bg-light-surface hover:border-accent-cyan/60 dark:border-dark-border-strong dark:bg-[#0D1016] dark:hover:border-accent-cyan/50'
                  : 'border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface'
            }`}
          >
            {!file ? (
              <>
                <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 rounded-tl-sm border-l-2 border-t-2 border-accent-cyan/50" />
                <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 rounded-tr-sm border-r-2 border-t-2 border-accent-cyan/50" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 rounded-bl-sm border-b-2 border-l-2 border-accent-cyan/50" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 rounded-br-sm border-b-2 border-r-2 border-accent-cyan/50" />

                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Upload an image to convert to SVG"
                  onClick={openPicker}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openPicker();
                    }
                  }}
                  className="relative z-10 flex min-h-[420px] cursor-pointer flex-col items-center justify-center gap-md px-xl py-2xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-cyan sm:min-h-[520px]"
                >
                  <div className="flex items-center gap-sm">
                    <div className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border-strong bg-light-background shadow-sm transition-transform duration-200 dark:border-dark-border-strong dark:bg-dark-surface">
                      <span className="material-symbols-outlined text-[24px] text-[#087A8A] dark:text-accent-cyan" aria-hidden="true">
                        {dragActive ? 'downloading' : 'polyline'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-md border border-light-border bg-light-background px-2.5 py-1.5 font-mono text-[11px] font-medium dark:border-dark-border dark:bg-dark-surface">
                      <span className="text-light-on-background dark:text-dark-primary">RASTER</span>
                      <span className="material-symbols-outlined text-[14px] text-[#087A8A] dark:text-accent-cyan" aria-hidden="true">
                        east
                      </span>
                      <span className="text-[#087A8A] dark:text-accent-cyan">SVG</span>
                    </div>
                  </div>

                  <div className="max-w-md space-y-1.5">
                    <p className="font-headline text-[20px] font-semibold text-light-on-background dark:text-dark-primary">
                      {dragActive ? 'Release to load image' : 'Drop an image to convert to SVG'}
                    </p>
                    <p className="font-body text-[13px] leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                      Choose Exact Appearance, Pixel-Perfect Geometry, or traced Editable Vector paths. Runs locally in a Web Worker.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openPicker();
                    }}
                    className="nyrven-primary-btn inline-flex h-11 items-center gap-2 rounded-md bg-light-primary px-xl font-label text-label-md text-light-on-primary shadow-sm dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      folder_open
                    </span>
                    <span>Choose Image</span>
                  </button>

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/90 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/90 dark:text-dark-text-muted">
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                        hard_drive
                      </span>
                      Max {profile.maxSizeMb} MB
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/90 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/90 dark:text-dark-text-muted">
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                        aspect_ratio
                      </span>
                      Up to {HARD_LIMITS.maxDimension} px
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/90 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/90 dark:text-dark-text-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-spectral-green" aria-hidden="true" />
                      Zero Upload
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div className="panel-enter">
                {/* Compact File Header + Canvas Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-sm border-b border-light-border px-md py-sm dark:border-dark-border sm:px-lg">
                  <div className="flex min-w-0 items-center gap-sm">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-light-border bg-light-background text-[#087A8A] dark:border-dark-border dark:bg-dark-background-elevated dark:text-accent-cyan">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        image
                      </span>
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-label text-[13px] font-semibold text-light-on-background dark:text-dark-primary">
                        {file.name}
                      </div>
                      <div className="font-mono text-[10.5px] tabular-nums text-light-text-muted dark:text-dark-text-muted">
                        {formatBytes(file.size)}
                        {dims ? ` · ${dims.w} × ${dims.h} px` : ' · Analyzing...'}
                        {analysis ? ` · ${analysis.categoryLabel}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-xs">
                    <button
                      type="button"
                      onClick={openPicker}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-light-border-strong bg-light-background px-2.5 font-mono text-[11px] text-light-on-background transition-colors hover:border-accent-cyan/60 hover:text-[#087A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border-strong dark:bg-dark-background-elevated dark:text-dark-primary dark:hover:border-accent-cyan/60 dark:hover:text-accent-cyan"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        swap_horiz
                      </span>
                      <span>Replace</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Remove image"
                      onClick={clearFile}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-light-border bg-light-background text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-[#C42544] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted dark:hover:border-spectral-red/50 dark:hover:text-spectral-red"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>
                </div>

                {/* View Mode + Canvas Surface + Zoom Controls */}
                <div className="flex flex-wrap items-center justify-between gap-sm border-b border-light-border bg-light-surface-raised/60 px-md py-xs dark:border-dark-border dark:bg-dark-background-elevated/60 sm:px-lg">
                  <div
                    role="group"
                    aria-label="Preview mode"
                    className="inline-flex flex-wrap rounded-md border border-light-border bg-light-background p-0.5 dark:border-dark-border dark:bg-dark-surface"
                  >
                    {VIEW_MODES.map((mode) => {
                      const needsSvg = mode.id === 'svg' || mode.id === 'wipe';
                      const disabled = needsSvg && !svgUrl;
                      const active = viewMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          aria-pressed={active}
                          disabled={disabled}
                          onClick={() => {
                            setViewMode(mode.id);
                            setPan((prev) => {
                              const el = stageRef.current;
                              const rawW = el?.clientWidth ?? 0;
                              const rawH = el?.clientHeight ?? 0;
                              const paneW = mode.id === 'split' && rawW >= 640 ? rawW / 2 : rawW;
                              return clampPanTo(prev.x, prev.y, paneW, rawH, zoom);
                            });
                          }}
                          className={`inline-flex h-7 items-center gap-1 rounded-sm px-2.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 ${
                            active
                              ? 'bg-accent-cyan/15 font-medium text-[#087A8A] dark:text-accent-cyan'
                              : 'text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            {mode.icon}
                          </span>
                          <span>{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-sm">
                    {/* Backdrop toggle for checking transparent / white SVGs */}
                    <div
                      role="group"
                      aria-label="Canvas background"
                      className="inline-flex items-center gap-0.5 rounded-md border border-light-border bg-light-background p-0.5 dark:border-dark-border dark:bg-dark-surface"
                    >
                      {(
                        [
                          { id: 'checker', label: 'Grid', icon: 'grid_on' },
                          { id: 'dark', label: 'Dark', icon: 'dark_mode' },
                          { id: 'light', label: 'Light', icon: 'light_mode' },
                        ] as Array<{ id: CanvasBg; label: string; icon: string }>
                      ).map((bg) => (
                        <button
                          key={bg.id}
                          type="button"
                          title={`${bg.label} background`}
                          aria-label={`${bg.label} background`}
                          aria-pressed={canvasBg === bg.id}
                          onClick={() => setCanvasBg(bg.id)}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                            canvasBg === bg.id
                              ? 'bg-accent-cyan/15 text-[#087A8A] dark:text-accent-cyan'
                              : 'text-light-text-muted hover:text-light-on-background dark:text-dark-text-muted dark:hover:text-dark-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            {bg.icon}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Zoom out"
                        onClick={() => applyZoom(zoom - 0.5)}
                        disabled={zoom <= 1}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-light-border bg-light-background text-light-on-background transition-colors hover:border-accent-cyan/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-primary"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          zoom_out
                        </span>
                      </button>
                      <span className="w-11 text-center font-mono text-[11px] tabular-nums text-light-on-background dark:text-dark-primary">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        aria-label="Zoom in"
                        onClick={() => applyZoom(zoom + 0.5)}
                        disabled={zoom >= 8}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-light-border bg-light-background text-light-on-background transition-colors hover:border-accent-cyan/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-primary"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          zoom_in
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label="Reset zoom"
                        onClick={resetView}
                        disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
                        className="inline-flex h-7 items-center rounded-sm border border-light-border bg-light-background px-2 font-mono text-[10.5px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 hover:text-light-on-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:text-dark-primary"
                      >
                        100%
                      </button>
                    </div>
                  </div>
                </div>

                {/* Comparison Canvas Stage */}
                <div className="p-md">
                  <div
                    ref={stageRef}
                    aria-label={`${name} comparison stage`}
                    style={{
                      ...stageBgStyle,
                      touchAction: zoom > 1 ? 'none' : 'pan-y',
                      cursor: zoom > 1 ? (dragStart ? 'grabbing' : 'grab') : 'zoom-in',
                    }}
                    onPointerDown={handleStagePointerDown}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={handleStagePointerUp}
                    onPointerLeave={handleStagePointerUp}
                    onDoubleClick={() => applyZoom(zoom > 1 ? 1 : 2)}
                    className="relative flex min-h-[420px] w-full overflow-hidden rounded-md border border-light-border-strong transition-colors duration-200 sm:min-h-[500px] dark:border-dark-border-strong"
                  >
                    {viewMode === 'split' ? (
                      <div className="grid w-full grid-cols-1 divide-y divide-light-border-strong sm:grid-cols-2 sm:divide-x sm:divide-y-0 dark:divide-dark-border-strong">
                        <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden p-md sm:min-h-[500px]">
                          <span
                            className="pointer-events-none absolute left-3 top-3 z-10 rounded-sm border border-white/15 bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white/90 backdrop-blur-sm"
                            aria-hidden="true"
                          >
                            Raster · {fileExtension}
                          </span>
                          {previewUrl ? (
                            <img
                              src={previewUrl}
                              alt={`Original raster image ${file.name}`}
                              draggable={false}
                              style={panTransformStyle}
                              className="block max-h-[440px] max-w-full select-none object-contain"
                            />
                          ) : null}
                        </div>

                        <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden p-md sm:min-h-[500px]">
                          <span
                            className="pointer-events-none absolute left-3 top-3 z-10 rounded-sm border border-accent-cyan/35 bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan backdrop-blur-sm"
                            aria-hidden="true"
                          >
                            SVG · {modeMeta.shortLabel}
                          </span>
                          {svgUrl ? (
                            <img
                              src={svgUrl}
                              alt={`Converted SVG output using ${modeMeta.shortLabel}`}
                              draggable={false}
                              style={panTransformStyle}
                              className="block max-h-[440px] max-w-full select-none object-contain"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-light-border-strong bg-light-surface/85 px-lg py-xl text-center backdrop-blur-sm dark:border-dark-border-strong dark:bg-dark-surface/85">
                              <span
                                className={`material-symbols-outlined text-[28px] text-[#087A8A] dark:text-accent-cyan ${
                                  running ? 'nyrven-spin' : ''
                                }`}
                                aria-hidden="true"
                              >
                                {running ? 'progress_activity' : 'polyline'}
                              </span>
                              <p className="mt-sm font-label text-[13px] font-medium text-light-on-background dark:text-dark-primary">
                                {running ? 'Tracing SVG output...' : 'Ready to trace'}
                              </p>
                              <p className="mt-xs max-w-[210px] font-body text-[12px] text-light-text-secondary dark:text-dark-text-secondary">
                                {running
                                  ? progress.message || 'Running in Web Worker.'
                                  : `Select mode & preset in the inspector, then click ${profile.actionLabel}.`}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : viewMode === 'wipe' && previewUrl && svgUrl ? (
                      <div className="relative flex w-full items-center justify-center overflow-hidden p-md">
                        <span
                          className="pointer-events-none absolute left-3 top-3 z-20 rounded-sm border border-white/15 bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white/90 backdrop-blur-sm"
                          aria-hidden="true"
                        >
                          Raster · {fileExtension}
                        </span>
                        <span
                          className="pointer-events-none absolute right-3 top-3 z-20 rounded-sm border border-accent-cyan/40 bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan backdrop-blur-sm"
                          aria-hidden="true"
                        >
                          SVG · {modeMeta.shortLabel}
                        </span>
                        <div
                          ref={wipeBoxRef}
                          className="relative inline-flex max-h-[440px] max-w-full items-center justify-center overflow-hidden rounded-sm shadow-[0_18px_40px_-16px_rgba(0,0,0,0.45)]"
                          style={panTransformStyle}
                        >
                          <img
                            src={previewUrl}
                            alt={`Original raster image ${file.name}`}
                            draggable={false}
                            className="block max-h-[440px] w-auto max-w-full select-none object-contain"
                          />
                          <div
                            className="pointer-events-none absolute inset-0 overflow-hidden"
                            style={{ clipPath: `inset(0 0 0 ${wipePercent}%)` }}
                          >
                            <img
                              src={svgUrl}
                              alt={`Converted SVG output using ${modeMeta.shortLabel}`}
                              draggable={false}
                              className="h-full w-full select-none object-contain"
                            />
                          </div>

                          <div
                            className="absolute inset-y-0 z-10 w-[2px] bg-accent-cyan shadow-[0_0_12px_rgba(54,215,232,0.65)]"
                            style={{ left: `${wipePercent}%` }}
                          >
                            <button
                              type="button"
                              role="slider"
                              aria-label="Raster to SVG comparison divider"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={Math.round(wipePercent)}
                              onPointerDown={handleWipePointerDown}
                              onPointerMove={handleWipePointerMove}
                              onPointerUp={handleWipePointerUp}
                              onPointerCancel={handleWipePointerUp}
                              onKeyDown={handleWipeKeyDown}
                              className="absolute left-1/2 top-1/2 inline-flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border border-accent-cyan bg-[#0B0E13]/95 text-accent-cyan shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                swap_horiz
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="relative flex w-full items-center justify-center overflow-hidden p-md">
                        <span
                          className={`pointer-events-none absolute left-3 top-3 z-10 rounded-sm border bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider backdrop-blur-sm ${
                            viewMode === 'svg'
                              ? 'border-accent-cyan/35 text-accent-cyan'
                              : 'border-white/15 text-white/90'
                          }`}
                          aria-hidden="true"
                        >
                          {viewMode === 'svg'
                            ? `SVG · ${modeMeta.shortLabel}`
                            : `Raster · ${fileExtension}`}
                        </span>
                        {viewMode === 'svg' && svgUrl ? (
                          <img
                            src={svgUrl}
                            alt={`Converted SVG output using ${modeMeta.shortLabel}`}
                            draggable={false}
                            style={panTransformStyle}
                            className="block max-h-[440px] max-w-full select-none object-contain"
                          />
                        ) : previewUrl ? (
                          <img
                            src={previewUrl}
                            alt={`Original raster image ${file.name}`}
                            draggable={false}
                            style={panTransformStyle}
                            className="block max-h-[440px] max-w-full select-none object-contain"
                          />
                        ) : null}
                      </div>
                    )}

                    <span
                      className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-sm border border-white/15 bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] tabular-nums text-white/85 backdrop-blur-sm"
                      aria-hidden="true"
                    >
                      {Math.round(zoom * 100)}% · Scroll / double-click zoom
                    </span>
                  </div>

                  {/* Quick Telemetry Bar */}
                  <div className="mt-sm flex flex-wrap items-center justify-between gap-sm font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                    <div className="flex flex-wrap items-center gap-x-md gap-y-1 tabular-nums">
                      <span>
                        Source:{' '}
                        <strong className="font-medium text-light-on-background dark:text-dark-primary">
                          {formatBytes(file.size)}
                        </strong>
                      </span>
                      {report ? (
                        <>
                          <span>
                            SVG:{' '}
                            <strong className="font-medium text-[#16794B] dark:text-spectral-green">
                              {formatBytes(report.svg.bytes)}
                            </strong>
                          </span>
                          <span>
                            Primitives:{' '}
                            <strong className="font-medium text-light-on-background dark:text-dark-primary">
                              {formatCompactCount(report.totalPrimitives)}
                            </strong>
                          </span>
                          <span>
                            Time:{' '}
                            <strong className="font-medium text-light-on-background dark:text-dark-primary">
                              {formatDuration(report.processingMs)}
                            </strong>
                          </span>
                        </>
                      ) : null}
                    </div>
                    <span>
                      {dragActive
                        ? 'Release to replace image'
                        : zoom > 1
                          ? 'Drag canvas to pan'
                          : 'Drop new image anytime to replace'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Error Panel */}
          {error ? (
            <section
              role="alert"
              className="nyrven-error-msg rounded-lg border border-spectral-red/40 bg-spectral-red/[0.08] p-lg dark:border-spectral-red/35 dark:bg-spectral-red/10"
            >
              <div className="flex items-start gap-sm">
                <span
                  className="material-symbols-outlined mt-0.5 shrink-0 text-[20px] text-[#C42544] dark:text-spectral-red"
                  aria-hidden="true"
                >
                  error
                </span>
                <div className="min-w-0 flex-1 space-y-xs">
                  <div className="flex flex-wrap items-center gap-xs">
                    <span className="font-label text-[13px] font-semibold text-[#C42544] dark:text-spectral-red">
                      Processing error
                    </span>
                    <span className="rounded-sm border border-spectral-red/30 bg-light-surface px-1.5 py-0.5 font-mono text-[10px] text-[#C42544] dark:bg-dark-surface dark:text-spectral-red">
                      {error.code}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-background dark:text-dark-on-surface">
                    {error.message}
                  </p>
                  {error.hint ? (
                    <p className="font-body text-[12px] text-light-text-secondary dark:text-dark-text-secondary">
                      {error.hint}
                    </p>
                  ) : null}
                  {EXACT_MODE_CODES.has(error.code) ? (
                    <div className="pt-xs">
                      <button
                        type="button"
                        onClick={switchToExactAppearance}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-spectral-green/45 bg-spectral-green/10 px-3 font-label text-[12px] font-medium text-[#16794B] transition-colors hover:bg-spectral-green/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:text-spectral-green"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          image
                        </span>
                        <span>Switch to Exact Appearance</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          {/* Tabbed Verification Result Dock */}
          {result && report ? (
            <section className="panel-enter overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
              <div className="flex flex-wrap items-center justify-between gap-sm border-b border-light-border px-lg py-sm dark:border-dark-border">
                <div role="tablist" aria-label="Verification report" className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'overview', label: 'Verdict' },
                      { id: 'metrics', label: `Metrics (${metricRows.length})` },
                      { id: 'criteria', label: `Criteria (${passedCriteriaCount}/${criteria.length})` },
                      ...(report.mode === 'editable-vector' && attempts.length > 0
                        ? [{ id: 'attempts' as ReportTab, label: `Attempts (${attempts.length})` }]
                        : []),
                    ] as Array<{ id: ReportTab; label: string }>
                  ).map((tab) => {
                    const active = reportTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setReportTab(tab.id)}
                        className={`rounded-md px-3 py-1.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                          active
                            ? 'bg-accent-cyan/15 font-medium text-[#087A8A] dark:text-accent-cyan'
                            : 'text-light-text-secondary hover:bg-light-surface-raised hover:text-light-on-background dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised dark:hover:text-dark-primary'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-xs">
                  <button
                    type="button"
                    onClick={downloadSvg}
                    disabled={!svgUrl}
                    className="nyrven-primary-btn inline-flex h-8 items-center gap-1.5 rounded-md bg-light-primary px-3 font-label text-[12px] text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      download
                    </span>
                    <span>SVG</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadReport}
                    disabled={!reportUrl}
                    className="nyrven-btn inline-flex h-8 items-center gap-1.5 rounded-md border border-light-border-strong bg-light-background px-3 font-label text-[12px] text-light-on-background disabled:opacity-50 dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-primary"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      description
                    </span>
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              {reportTab === 'overview' ? (
                <div className="panel-enter space-y-md p-lg">
                  <div className="flex items-start gap-sm">
                    <span
                      className={`material-symbols-outlined mt-0.5 shrink-0 text-[22px] ${
                        report.thresholdPassed
                          ? 'text-[#16794B] dark:text-spectral-green'
                          : 'text-[#9A5B06] dark:text-spectral-orange'
                      }`}
                      aria-hidden="true"
                    >
                      {report.thresholdPassed ? 'verified' : 'warning'}
                    </span>
                    <div className="space-y-0.5">
                      <h2
                        className={`font-headline text-[15px] font-semibold ${
                          report.thresholdPassed
                            ? 'text-[#16794B] dark:text-spectral-green'
                            : 'text-[#9A5B06] dark:text-spectral-orange'
                        }`}
                      >
                        {report.thresholdPassed
                          ? 'Quality verification passed'
                          : `Below target on ${criteria.length - passedCriteriaCount} of ${criteria.length} criteria`}
                      </h2>
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        {report.threshold.summary}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-sm sm:grid-cols-4">
                    {[
                      { label: 'Similarity (SSIM)', value: formatMetric('SSIM', metrics?.ssim ?? null) },
                      { label: 'Oklab ΔE', value: formatMetric('Oklab ΔE', metrics?.oklabDeltaE ?? null) },
                      { label: 'PSNR', value: formatMetric('PSNR', metrics?.psnr ?? null) },
                      {
                        label: 'Exact match',
                        value: formatMetric('Exact pixel match', metrics?.exactPixelMatchRatio ?? null),
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-md border border-light-border bg-light-background p-sm dark:border-dark-border dark:bg-dark-background-elevated"
                      >
                        <div className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          {item.label}
                        </div>
                        <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-light-on-background dark:text-dark-primary">
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {report.warnings.length > 0 ? (
                    <div className="space-y-xs rounded-md border border-spectral-orange/35 bg-spectral-orange/[0.06] p-sm">
                      {report.warnings.map((w, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2 font-body text-[12px] text-[#9A5B06] dark:text-spectral-orange"
                        >
                          <span className="material-symbols-outlined mt-0.5 shrink-0 text-[14px]" aria-hidden="true">
                            warning
                          </span>
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {reportTab === 'metrics' && metrics ? (
                <div className="panel-enter grid grid-cols-2 gap-sm p-lg sm:grid-cols-4">
                  {metricRows.map(({ label, value }) => (
                    <div
                      key={label}
                      className="rounded-md border border-light-border bg-light-background p-sm dark:border-dark-border dark:bg-dark-background-elevated"
                    >
                      <div className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                        {label}
                      </div>
                      <div className="mt-0.5 font-mono text-[12px] font-medium tabular-nums text-light-on-background dark:text-dark-primary">
                        {formatMetric(label, value)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {reportTab === 'criteria' ? (
                <div className="panel-enter divide-y divide-light-border dark:divide-dark-border">
                  {criteria.map((c) => (
                    <div key={c.label} className="flex items-center gap-sm px-lg py-sm">
                      <span
                        className={`material-symbols-outlined shrink-0 text-[16px] ${
                          c.passed
                            ? 'text-[#16794B] dark:text-spectral-green'
                            : 'text-[#C42544] dark:text-spectral-red'
                        }`}
                        aria-hidden="true"
                      >
                        {c.passed ? 'check_circle' : 'cancel'}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-body text-[13px] font-medium text-light-on-background dark:text-dark-primary">
                          {c.label}
                        </div>
                        <div className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                          Target: {c.target} · Actual: {c.actual}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase ${
                          c.passed
                            ? 'border-spectral-green/35 bg-spectral-green/10 text-[#16794B] dark:text-spectral-green'
                            : 'border-spectral-red/35 bg-spectral-red/10 text-[#C42544] dark:text-spectral-red'
                        }`}
                      >
                        {c.passed ? 'pass' : 'fail'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {reportTab === 'attempts' && report.mode === 'editable-vector' && attempts.length > 0 ? (
                <div className="panel-enter table-scroll overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-light-border bg-light-background/70 dark:border-dark-border dark:bg-dark-background-elevated/70">
                        <th className="px-md py-2 font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">#</th>
                        <th className="px-md py-2 font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Candidate</th>
                        <th className="px-md py-2 font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Status</th>
                        <th className="px-md py-2 text-right font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Paths</th>
                        <th className="px-md py-2 text-right font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Size</th>
                        <th className="px-md py-2 text-right font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">SSIM</th>
                        <th className="px-md py-2 text-right font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Time</th>
                        <th className="px-md py-2 text-right font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">Pick</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-border/70 dark:divide-dark-border/70">
                      {attempts.map((a) => (
                        <tr
                          key={a.index}
                          className={`transition-colors hover:bg-accent-cyan/[0.06] ${
                            a.selected ? 'bg-accent-cyan/[0.08]' : ''
                          }`}
                        >
                          <td className="px-md py-2 font-mono text-[11px] tabular-nums text-light-text-muted dark:text-dark-text-muted">
                            {a.index + 1}
                          </td>
                          <td className="max-w-[200px] truncate px-md py-2 font-mono text-[11px] text-light-on-background dark:text-dark-on-surface">
                            {a.label}
                          </td>
                          <td className="px-md py-2">
                            <span
                              className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 font-mono text-[10px] ${
                                a.status === 'valid'
                                  ? 'border-spectral-green/40 bg-spectral-green/10 text-[#16794B] dark:text-spectral-green'
                                  : a.status === 'budget-exceeded'
                                    ? 'border-spectral-orange/40 bg-spectral-orange/10 text-[#9A5B06] dark:text-spectral-orange'
                                    : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted'
                              }`}
                            >
                              {a.status}
                            </span>
                          </td>
                          <td className="px-md py-2 text-right font-mono text-[11px] tabular-nums text-light-on-background dark:text-dark-on-surface">
                            {a.paths != null ? formatCompactCount(a.paths) : '-'}
                          </td>
                          <td className="px-md py-2 text-right font-mono text-[11px] tabular-nums text-light-on-background dark:text-dark-on-surface">
                            {a.svgBytes != null ? formatBytes(a.svgBytes) : '-'}
                          </td>
                          <td className="px-md py-2 text-right font-mono text-[11px] tabular-nums text-light-on-background dark:text-dark-on-surface">
                            {a.metrics?.ssim != null ? a.metrics.ssim.toFixed(3) : '-'}
                          </td>
                          <td className="px-md py-2 text-right font-mono text-[11px] tabular-nums text-light-text-secondary dark:text-dark-text-secondary">
                            {formatDuration(a.tracingMs)}
                          </td>
                          <td className="px-md py-2 text-right font-mono text-[10.5px]">
                            {a.selected ? (
                              <span className="rounded-sm border border-accent-cyan/45 bg-accent-cyan/15 px-1.5 py-0.5 font-medium text-[#087A8A] dark:text-accent-cyan">
                                selected
                              </span>
                            ) : (
                              <span className="text-light-text-muted dark:text-dark-text-muted">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>

        {/* RIGHT: Sticky Studio Inspector (Mode + Preset + Run + Telemetry) */}
        <aside className="min-w-0 xl:sticky xl:top-[78px] xl:col-span-4">
          <div className="overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
            {/* Header + Worker Status */}
            <div className="flex items-center justify-between gap-sm border-b border-light-border px-lg py-md dark:border-dark-border">
              <span className="font-headline text-[15px] font-semibold text-light-on-background dark:text-dark-primary">
                Vector Inspector
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#087A8A] dark:text-accent-cyan">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    availability === 'MAINTENANCE'
                      ? 'bg-spectral-orange'
                      : running
                        ? 'bg-accent-cyan'
                        : 'bg-spectral-green'
                  }`}
                  aria-hidden="true"
                />
                {availability === 'MAINTENANCE'
                  ? 'Maintenance'
                  : running
                    ? 'Tracing'
                    : 'Web Worker'}
              </span>
            </div>

            {/* Inspector Tabs */}
            <div className="grid grid-cols-2 border-b border-light-border bg-light-surface-raised/40 p-1 dark:border-dark-border dark:bg-dark-background-elevated/40">
              <button
                type="button"
                onClick={() => setInspectorTab('controls')}
                className={`rounded-md py-1.5 font-mono text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                  inspectorTab === 'controls'
                    ? 'bg-light-surface text-[#087A8A] shadow-sm dark:bg-dark-surface dark:text-accent-cyan'
                    : 'text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary'
                }`}
              >
                Controls
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('stats')}
                className={`rounded-md py-1.5 font-mono text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                  inspectorTab === 'stats'
                    ? 'bg-light-surface text-[#087A8A] shadow-sm dark:bg-dark-surface dark:text-accent-cyan'
                    : 'text-light-text-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:text-dark-primary'
                }`}
              >
                Telemetry{customOverrideCount > 0 ? ` (${customOverrideCount})` : ''}
              </button>
            </div>

            {inspectorTab === 'controls' ? (
              <div className="panel-enter space-y-md p-lg">
                {/* Output Mode Selector */}
                <div className="space-y-xs">
                  <div className="flex items-center justify-between gap-xs">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                      Output Mode
                    </span>
                    {isCustomModeOrPreset ? (
                      <button
                        type="button"
                        onClick={applyRecommended}
                        className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#16794B] transition-opacity hover:opacity-80 dark:text-spectral-green"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          check_circle
                        </span>
                        Use recommended
                      </button>
                    ) : null}
                  </div>
                  <div role="radiogroup" aria-label="Output mode" className="space-y-xs">
                    {OUTPUT_MODES.map((mode) => {
                      const selected = mode.id === outputMode;
                      const recommended = Boolean(analysis && mode.id === analysis.recommendedMode);
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setOutputMode(mode.id);
                            if (
                              analysis &&
                              mode.id === analysis.recommendedMode &&
                              presetId !== analysis.recommendedPreset
                            ) {
                              setPresetId(analysis.recommendedPreset);
                            }
                          }}
                          className={`nyrven-card-hover flex w-full items-start gap-sm rounded-md border p-sm text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                            selected
                              ? 'border-accent-cyan bg-accent-cyan/[0.08]'
                              : 'border-light-border bg-light-background/50 hover:border-accent-cyan/45 dark:border-dark-border dark:bg-dark-background-elevated/60 dark:hover:border-accent-cyan/45'
                          }`}
                        >
                          <span
                            className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border ${
                              selected
                                ? 'border-accent-cyan/45 bg-accent-cyan/15 text-[#087A8A] dark:text-accent-cyan'
                                : 'border-light-border bg-light-surface text-light-text-muted dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              {mode.icon}
                            </span>
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-xs">
                              <span
                                className={`font-label text-[12.5px] font-semibold ${
                                  selected
                                    ? 'text-[#087A8A] dark:text-accent-cyan'
                                    : 'text-light-on-background dark:text-dark-primary'
                                }`}
                              >
                                {mode.shortLabel}
                              </span>
                              <span
                                className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9.5px] ${
                                  recommended
                                    ? 'border-spectral-green/45 bg-spectral-green/10 text-[#16794B] dark:text-spectral-green'
                                    : 'border-light-border bg-light-surface text-light-text-muted dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted'
                                }`}
                              >
                                {recommended ? 'best' : mode.editable ? 'vector' : 'raster'}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-2 font-body text-[11px] leading-snug text-light-text-secondary dark:text-dark-text-secondary">
                              {mode.summary}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quality Preset Selector */}
                <div className="space-y-xs">
                  <span className="block font-mono text-[10.5px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Quality Preset
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Quality preset"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {PRESETS.map((preset) => {
                      const selected = preset.id === presetId;
                      const recommended = Boolean(analysis && preset.id === analysis.recommendedPreset);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setPresetId(preset.id)}
                          title={preset.bestFor}
                          className={`nyrven-card-hover flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                            selected
                              ? 'border-accent-cyan bg-accent-cyan/[0.08]'
                              : 'border-light-border bg-light-background/50 hover:border-accent-cyan/45 dark:border-dark-border dark:bg-dark-background-elevated/60 dark:hover:border-accent-cyan/45'
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined shrink-0 text-[15px] ${
                              selected
                                ? 'text-[#087A8A] dark:text-accent-cyan'
                                : 'text-light-text-muted dark:text-dark-text-muted'
                            }`}
                            aria-hidden="true"
                          >
                            {preset.icon}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-label text-[11.5px] font-medium text-light-on-background dark:text-dark-primary">
                            {preset.label}
                          </span>
                          {recommended ? (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-spectral-green"
                              title="Recommended for this image"
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  <p className="font-body text-[11px] leading-snug text-light-text-muted dark:text-dark-text-muted">
                    {presetMeta.description}
                  </p>
                </div>

                {/* Limitation note */}
                <div className="flex items-start gap-2 rounded-md border border-light-border bg-light-background/70 px-sm py-xs font-body text-[11px] leading-snug text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated/60 dark:text-dark-text-secondary">
                  <span
                    className="material-symbols-outlined mt-0.5 shrink-0 text-[14px] text-light-text-muted dark:text-dark-text-muted"
                    aria-hidden="true"
                  >
                    info
                  </span>
                  <span>{modeMeta.limitation}</span>
                </div>
              </div>
            ) : (
              <div className="panel-enter">
                <div className="divide-y divide-light-border px-lg font-mono text-[11px] dark:divide-dark-border">
                  <div className="flex items-center justify-between gap-sm py-2.5">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Mode</span>
                    <span className="truncate text-right font-medium text-[#087A8A] dark:text-accent-cyan">
                      {modeMeta.shortLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-sm py-2.5">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Preset</span>
                    <span className="truncate text-right text-light-on-background dark:text-dark-primary">
                      {presetMeta.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-sm py-2.5">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Source</span>
                    <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                      {dims ? `${dims.w} × ${dims.h} px` : '-'}
                    </span>
                  </div>
                  {analysis ? (
                    <>
                      <div className="flex items-center justify-between gap-sm py-2.5">
                        <span className="text-light-text-muted dark:text-dark-text-muted">Category</span>
                        <span className="truncate text-right text-light-on-background dark:text-dark-primary">
                          {analysis.categoryLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-sm py-2.5">
                        <span className="text-light-text-muted dark:text-dark-text-muted">Colors</span>
                        <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                          {formatCompactCount(analysis.uniqueColors)}
                          {analysis.uniqueColorsExact ? '' : '+'} ({analysis.colorEntropy.toFixed(1)}b)
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-sm py-2.5">
                        <span className="text-light-text-muted dark:text-dark-text-muted">Opacity</span>
                        <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                          {Math.round(analysis.alpha.opaqueRatio * 100)}% opaque
                        </span>
                      </div>
                    </>
                  ) : null}
                  <div className="flex items-center justify-between gap-sm py-2.5">
                    <span className="text-light-text-muted dark:text-dark-text-muted">
                      {outputMode === 'pixel-perfect' ? 'Rect Budget' : 'Path Budget'}
                    </span>
                    <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                      {outputMode === 'exact-appearance'
                        ? 'N/A (embedded)'
                        : formatCompactCount(
                            outputMode === 'pixel-perfect'
                              ? pipelineSettings.maxRects
                              : pipelineSettings.maxPaths,
                          )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-sm py-2.5">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Size / Time</span>
                    <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                      {Math.round(pipelineSettings.maxSvgBytes / (1024 * 1024))} MB ·{' '}
                      {Math.round(pipelineSettings.timeBudgetMs / 1000)}s
                    </span>
                  </div>
                  {report ? (
                    <>
                      <div className="flex items-center justify-between gap-sm py-2.5">
                        <span className="text-light-text-muted dark:text-dark-text-muted">SVG Output</span>
                        <span className="tabular-nums text-[#16794B] dark:text-spectral-green">
                          {formatBytes(report.svg.bytes)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-sm py-2.5">
                        <span className="text-light-text-muted dark:text-dark-text-muted">Primitives</span>
                        <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                          {formatCompactCount(report.totalPrimitives)} ({report.colors} colors)
                        </span>
                      </div>
                    </>
                  ) : null}
                </div>

                {analysis ? (
                  <div className="space-y-sm border-t border-light-border px-lg py-md dark:border-dark-border">
                    {analysis.dominantPalette.length > 0 ? (
                      <div className="space-y-1.5">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                          Detected Palette
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {analysis.dominantPalette.slice(0, 8).map((swatch) => (
                            <span
                              key={swatch.hex}
                              title={`${swatch.hex} (${Math.round(swatch.share * 100)}%)`}
                              aria-label={`${swatch.hex} ${Math.round(swatch.share * 100)} percent`}
                              className="h-6 w-6 rounded-sm border border-black/15 dark:border-white/15"
                              style={{ backgroundColor: swatch.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    ) : null}
                    <p className="font-body text-[12px] leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                      {analysis.categoryReason}
                    </p>
                  </div>
                ) : null}
              </div>
            )}

            {/* Primary Action Footer */}
            <div className="space-y-sm border-t border-light-border bg-light-background/30 p-lg dark:border-dark-border dark:bg-dark-background/30">
              <button
                type="button"
                disabled={runDisabled}
                onClick={() => void handleRun()}
                className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-light-primary px-lg font-label text-label-md text-light-on-primary shadow-sm disabled:cursor-not-allowed disabled:opacity-45 dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${running ? 'nyrven-spin' : ''}`}
                  aria-hidden="true"
                >
                  {running ? 'progress_activity' : result ? 'refresh' : 'play_arrow'}
                </span>
                <span>
                  {running ? 'Tracing SVG...' : result ? 'Re-run conversion' : profile.actionLabel}
                </span>
              </button>

              {running ? (
                <>
                  <div className="space-y-1.5 pt-xs">
                    <div className="flex items-center justify-between gap-sm font-mono text-[10.5px]">
                      <span className="truncate text-light-text-secondary dark:text-dark-text-secondary">
                        {progress.stage || 'working'}
                      </span>
                      <span className="tabular-nums text-[#087A8A] dark:text-accent-cyan">
                        {Math.round(progress.value)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full border border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background-elevated">
                      <div
                        className="h-full bg-accent-cyan transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, progress.value))}%` }}
                      />
                    </div>
                    {progress.message ? (
                      <p className="font-body text-[11.5px] text-light-text-muted dark:text-dark-text-muted">
                        {progress.message}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-spectral-red/40 bg-spectral-red/10 px-md font-label text-[12px] font-medium text-[#C42544] transition-colors hover:bg-spectral-red/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:text-spectral-red"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      stop
                    </span>
                    <span>Cancel</span>
                  </button>
                </>
              ) : result && svgUrl ? (
                <div className="grid grid-cols-2 gap-xs">
                  <button
                    type="button"
                    onClick={downloadSvg}
                    className="nyrven-btn inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-accent-cyan/50 bg-accent-cyan/10 px-sm font-label text-[12px] font-medium text-[#087A8A] dark:text-accent-cyan"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      download
                    </span>
                    <span>SVG</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadReport}
                    disabled={!reportUrl}
                    className="nyrven-btn inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-light-border-strong bg-light-background px-sm font-label text-[12px] font-medium text-light-on-background disabled:cursor-not-allowed disabled:opacity-45 dark:border-dark-border-strong dark:bg-dark-background-elevated dark:text-dark-primary"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      description
                    </span>
                    <span>Report</span>
                  </button>
                </div>
              ) : null}

              <div className="flex items-start gap-2 pt-xs font-body text-[11.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
                <span
                  className="material-symbols-outlined mt-0.5 shrink-0 text-[14px] text-[#087A8A] dark:text-accent-cyan"
                  aria-hidden="true"
                >
                  shield
                </span>
                <span>
                  Local Web Worker execution. VTracer & resvg stay strictly on your device.
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Collapsible Advanced Overrides below the Studio */}
      <AdvancedSettingsPanel
        fields={profile.fields}
        values={settings}
        defaults={defaults}
        onChange={(key, value) => setSettings((prev) => ({ ...prev, [key]: value }))}
        onReset={() => setSettings(buildDefaultSettingValues(profile.fields))}
        commandPreview={commandPreview}
        defaultOpen={false}
        title="Budget & Download Overrides"
        previewLabel="Pipeline Spec"
        previewHideLabel="Hide Spec"
        previewTitle="Resolved Pipeline Settings"
      />
    </div>
  );
}