import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useToast } from '@/app/ToastProvider';
import { buildDefaultSettingValues, type ToolWorkspaceProfile } from '@/data/toolPresets';
import { type SettingValues } from '@/utils/toolProcessors';
import {
  applyMaskToAlpha,
  cropToBounds,
  floodSelectColor,
  paintBrush,
  summarizeAlpha,
  type AlphaStats,
  type RgbaImage,
} from '@/utils/backgroundCutout';
import {
  buildOutputName,
  downloadBlob,
  encodeRgbaImage,
  formatFileSize,
  loadRgbaFromFile,
  sharedImageData,
} from '@/utils/backgroundCutoutClient';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';
import { ToolRangeSlider, ToolSelect } from './ToolControls';
import {
  FileDropZone,
  FileInfo,
  ToolPanel,
  ToolSection,
  ToolWorkspaceLayout,
} from '@/components/tools';

interface BackgroundEraserWorkspaceProps {
  profile: ToolWorkspaceProfile;
  availability: string;
}

type EraserMode = 'erase' | 'restore' | 'magic';
type BackdropMode = 'checker' | 'dark' | 'light' | 'magenta';

const MODE_OPTIONS: Array<[EraserMode, string, string]> = [
  ['erase', 'ink_eraser', 'Erase Brush'],
  ['restore', 'brush', 'Restore Brush'],
  ['magic', 'auto_fix_high', 'Magic Eraser'],
] as const;

const BACKDROP_OPTIONS: Array<[BackdropMode, string]> = [
  ['checker', 'Grid'],
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['magenta', 'Mask'],
] as const;

const ZOOM_OPTIONS = [
  { label: '75%', value: '75' },
  { label: '100% (Fit)', value: '100' },
  { label: '150%', value: '150' },
  { label: '200%', value: '200' },
];

/** Alpha snapshots cost `width * height` bytes each; cap the whole stack at this budget. */
const HISTORY_BUDGET_BYTES = 96 * 1024 * 1024;
const HISTORY_MIN_ENTRIES = 4;

interface ExportResult {
  url: string;
  filename: string;
  size: number;
  width: number;
  height: number;
}

function checkerStyle(alpha: number) {
  return {
    backgroundImage: `linear-gradient(45deg, rgba(126,134,146,${alpha}) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,${alpha}) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,${alpha}) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,${alpha}) 75%)`,
    backgroundSize: '18px 18px',
    backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
  };
}

export function BackgroundEraserWorkspace({
  profile,
  availability,
}: BackgroundEraserWorkspaceProps) {
  const { pushToast } = useToast();
  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState<SettingValues>(defaults);

  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState<RgbaImage | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [downscaled, setDownscaled] = useState(false);
  const [loading, setLoading] = useState(false);

  const [toolMode, setToolMode] = useState<EraserMode>('erase');
  const [brushSize, setBrushSize] = useState(48);
  const [hardness, setHardness] = useState(80);
  const [tolerance, setTolerance] = useState(28);
  const [contiguous, setContiguous] = useState(true);
  const [zoom, setZoom] = useState('100');
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker');

  const [stats, setStats] = useState<AlphaStats | null>(null);
  const [strokes, setStrokes] = useState(0);
  const [historyInfo, setHistoryInfo] = useState({ index: -1, length: 0 });
  const [result, setResult] = useState<ExportResult | null>(null);
  const [exporting, setExporting] = useState(false);
  const [stageWidth, setStageWidth] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ringRef = useRef<HTMLSpanElement | null>(null);
  const imageRef = useRef<RgbaImage | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const baseAlphaRef = useRef<Uint8ClampedArray | null>(null);
  const historyRef = useRef<Uint8ClampedArray[]>([]);
  const historyIndexRef = useRef(-1);
  const maxHistoryRef = useRef(HISTORY_MIN_ENTRIES);
  const strokeChangedRef = useRef(0);
  /** Alpha when the current stroke started; keeps the stroke idempotent across pointer samples. */
  const strokeStartRef = useRef<Uint8ClampedArray | null>(null);
  /** Strongest brush weight per pixel for the current stroke. */
  const strokeWeightsRef = useRef<Uint8Array | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const paintingRef = useRef(false);
  const resultUrlRef = useRef<string | null>(null);

  const disabled = availability === 'MAINTENANCE';

  /* ── Canvas plumbing ─────────────────────────────────────────────────────── */

  const syncHistoryInfo = useCallback(() => {
    setHistoryInfo({ index: historyIndexRef.current, length: historyRef.current.length });
  }, []);

  const repaintAll = useCallback(() => {
    const canvas = canvasRef.current;
    const data = imageDataRef.current;
    if (!canvas || !data) return;
    canvas.getContext('2d')?.putImageData(data, 0, 0);
  }, []);

  const repaintRect = useCallback(
    (rect: { left: number; top: number; width: number; height: number }) => {
      const canvas = canvasRef.current;
      const data = imageDataRef.current;
      const target = imageRef.current;
      if (!canvas || !data || !target) return;
      const left = Math.max(0, Math.min(target.width - 1, rect.left));
      const top = Math.max(0, Math.min(target.height - 1, rect.top));
      const width = Math.min(target.width - left, rect.width);
      const height = Math.min(target.height - top, rect.height);
      if (width <= 0 || height <= 0) return;
      canvas.getContext('2d')?.putImageData(data, 0, 0, left, top, width, height);
    },
    [],
  );

  const readAlpha = useCallback((): Uint8ClampedArray | null => {
    const target = imageRef.current;
    if (!target) return null;
    const alpha = new Uint8ClampedArray(target.width * target.height);
    for (let index = 0; index < alpha.length; index += 1) {
      alpha[index] = target.data[index * 4 + 3];
    }
    return alpha;
  }, []);

  const writeAlpha = useCallback(
    (alpha: Uint8ClampedArray) => {
      const target = imageRef.current;
      if (!target) return;
      for (let index = 0; index < alpha.length; index += 1) {
        target.data[index * 4 + 3] = alpha[index];
      }
      repaintAll();
    },
    [repaintAll],
  );

  /** Records the current alpha as the newest history state, dropping any redo branch. */
  const commitHistory = useCallback(() => {
    const snapshot = readAlpha();
    if (!snapshot) return;
    const history = historyRef.current.slice(0, historyIndexRef.current + 1);
    history.push(snapshot);
    while (history.length > maxHistoryRef.current) history.shift();
    historyRef.current = history;
    historyIndexRef.current = history.length - 1;
    syncHistoryInfo();
  }, [readAlpha, syncHistoryInfo]);

  const refreshStats = useCallback(() => {
    const target = imageRef.current;
    if (!target) return;
    setStats(summarizeAlpha(target));
  }, []);

  /* ── Stage sizing ────────────────────────────────────────────────────────── */

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !image) return;
    const observer = new ResizeObserver((entries) => {
      setStageWidth(entries[0]?.contentRect.width ?? 0);
    });
    observer.observe(stage);
    setStageWidth(stage.clientWidth);
    return () => observer.disconnect();
  }, [image]);

  const display = useMemo(() => {
    if (!image) return { width: 0, height: 0 };
    const available = Math.max(160, (stageWidth || 480) - 8);
    const fit = Math.min(available, image.width);
    const width = Math.max(24, Math.round(fit * (Number(zoom) / 100)));
    return { width, height: Math.max(24, Math.round((image.height / image.width) * width)) };
  }, [image, stageWidth, zoom]);

  /** Brush radius in image pixels, derived from the on-screen size so it feels identical at any zoom. */
  const brushRadius = useMemo(() => {
    if (!image || display.width === 0) return Math.max(0.5, brushSize / 2);
    return Math.max(0.5, (brushSize / 2) * (image.width / display.width));
  }, [brushSize, display.width, image]);

  /* ── File loading ────────────────────────────────────────────────────────── */

  const clearResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
  }, []);

  const resetWorkspace = useCallback(() => {
    imageRef.current = null;
    imageDataRef.current = null;
    baseAlphaRef.current = null;
    historyRef.current = [];
    historyIndexRef.current = -1;
    strokeChangedRef.current = 0;
    strokeStartRef.current = null;
    strokeWeightsRef.current = null;
    lastPointRef.current = null;
    paintingRef.current = false;
    clearResult();
    setImage(null);
    setStats(null);
    setStrokes(0);
    setSourceDims(null);
    setDownscaled(false);
    setHistoryInfo({ index: -1, length: 0 });
  }, [clearResult]);

  const handleFile = useCallback(
    async (incoming: File) => {
      if (disabled) return;
      if (incoming.size > profile.maxSizeMb * 1024 * 1024) {
        pushToast({
          title: `${incoming.name} is larger than ${profile.maxSizeMb} MB`,
          description: 'Pick a smaller file, or shrink it first with an image resize tool.',
          variant: 'warning',
        });
        return;
      }
      setLoading(true);
      try {
        const loaded = await loadRgbaFromFile(incoming);
        resetWorkspace();
        const alpha = new Uint8ClampedArray(loaded.image.width * loaded.image.height);
        for (let index = 0; index < alpha.length; index += 1) {
          alpha[index] = loaded.image.data[index * 4 + 3];
        }
        imageRef.current = loaded.image;
        baseAlphaRef.current = new Uint8ClampedArray(alpha);
        historyRef.current = [alpha];
        historyIndexRef.current = 0;
        maxHistoryRef.current = Math.max(
          HISTORY_MIN_ENTRIES,
          Math.floor(HISTORY_BUDGET_BYTES / Math.max(1, alpha.length)),
        );
        setFile(incoming);
        setSourceDims({ w: loaded.sourceWidth, h: loaded.sourceHeight });
        setDownscaled(loaded.scaled);
        setStats(summarizeAlpha(loaded.image));
        setStrokes(0);
        setImage(loaded.image);
        syncHistoryInfo();
      } catch (error) {
        pushToast({
          title: 'Could not open this image',
          description:
            error instanceof Error ? error.message : 'The browser could not decode this file.',
          variant: 'error',
        });
      } finally {
        setLoading(false);
      }
    },
    [disabled, profile.maxSizeMb, pushToast, resetWorkspace, syncHistoryInfo],
  );

  // The canvas mounts only after `image` exists, so bind the buffer here.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    canvas.width = image.width;
    canvas.height = image.height;
    imageDataRef.current = sharedImageData(image);
    repaintAll();
  }, [image, repaintAll]);

  useEffect(() => clearResult, [clearResult]);

  const clearFile = useCallback(() => {
    setFile(null);
    resetWorkspace();
  }, [resetWorkspace]);

  /* ── Painting ────────────────────────────────────────────────────────────── */

  const toImagePoint = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const target = imageRef.current;
    if (!canvas || !target) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((event.clientX - rect.left) / rect.width) * target.width,
      y: ((event.clientY - rect.top) / rect.height) * target.height,
    };
  }, []);

  const paintSegment = useCallback(
    (from: { x: number; y: number }, to: { x: number; y: number }) => {
      const target = imageRef.current;
      if (!target) return;
      const mode = toolMode === 'restore' ? 'restore' : 'erase';
      const outcome = paintBrush(target, from, to, {
        mode,
        radius: brushRadius,
        hardness,
        baseAlpha: mode === 'restore' ? (baseAlphaRef.current ?? undefined) : undefined,
        reference: strokeStartRef.current ?? undefined,
        weights: strokeWeightsRef.current ?? undefined,
      });
      if (outcome.bounds) repaintRect(outcome.bounds);
      strokeChangedRef.current += outcome.changed;
    },
    [brushRadius, hardness, repaintRect, toolMode],
  );

  const runMagic = useCallback(
    (point: { x: number; y: number }) => {
      const target = imageRef.current;
      if (!target) return;
      const selection = floodSelectColor(target, point, { tolerance, contiguous });
      if (selection.seedTransparent) {
        pushToast({ title: 'That area is already transparent', variant: 'info' });
        return;
      }
      if (applyMaskToAlpha(target, selection.mask) === 0) {
        pushToast({
          title: 'No pixels matched',
          description: 'Raise the magic color tolerance and click again.',
          variant: 'warning',
        });
        return;
      }
      repaintAll();
      commitHistory();
      setStrokes((count) => count + 1);
      refreshStats();
    },
    [commitHistory, contiguous, pushToast, refreshStats, repaintAll, tolerance],
  );

  const showRing = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => {
    const ring = ringRef.current;
    const canvas = canvasRef.current;
    if (!ring || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    ring.style.transform = `translate(${event.clientX - rect.left}px, ${event.clientY - rect.top}px) translate(-50%, -50%)`;
    ring.style.opacity = '1';
  }, []);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if (disabled || !imageRef.current) return;
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const point = toImagePoint(event);
      if (!point) return;
      event.preventDefault();
      showRing(event);

      if (toolMode === 'magic') {
        runMagic(point);
        return;
      }

      const target = imageRef.current;
      const start = readAlpha();
      if (!target || !start) return;
      strokeChangedRef.current = 0;
      strokeStartRef.current = start;
      strokeWeightsRef.current = new Uint8Array(target.width * target.height);
      lastPointRef.current = point;
      paintingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      paintSegment(point, point);
    },
    [disabled, paintSegment, readAlpha, runMagic, showRing, toImagePoint, toolMode],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      showRing(event);
      if (!paintingRef.current || toolMode === 'magic') return;
      const point = toImagePoint(event);
      if (!point) return;
      const previous = lastPointRef.current ?? point;
      paintSegment(previous, point);
      lastPointRef.current = point;
    },
    [paintSegment, showRing, toImagePoint, toolMode],
  );

  const endStroke = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      paintingRef.current = false;
      lastPointRef.current = null;
      strokeStartRef.current = null;
      strokeWeightsRef.current = null;
      if (strokeChangedRef.current === 0) return;
      strokeChangedRef.current = 0;
      commitHistory();
      setStrokes((count) => count + 1);
      refreshStats();
    },
    [commitHistory, refreshStats],
  );

  const hideRing = useCallback(() => {
    if (ringRef.current) ringRef.current.style.opacity = '0';
  }, []);

  /* ── Undo / redo / reset ─────────────────────────────────────────────────── */

  const undo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    writeAlpha(historyRef.current[historyIndexRef.current]);
    syncHistoryInfo();
    refreshStats();
  }, [refreshStats, syncHistoryInfo, writeAlpha]);

  const redo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1 || historyIndexRef.current < 0) return;
    historyIndexRef.current += 1;
    writeAlpha(historyRef.current[historyIndexRef.current]);
    syncHistoryInfo();
    refreshStats();
  }, [refreshStats, syncHistoryInfo, writeAlpha]);

  const resetMask = useCallback(() => {
    const base = baseAlphaRef.current;
    if (!base) return;
    const current = readAlpha();
    if (current && current.every((value, index) => value === base[index])) {
      pushToast({
        title: 'Nothing to reset',
        description: 'The image is already untouched.',
        variant: 'info',
      });
      return;
    }
    writeAlpha(base);
    commitHistory();
    setStrokes(0);
    refreshStats();
    pushToast({ title: 'Mask cleared', description: 'The original alpha channel is back.', variant: 'info' });
  }, [commitHistory, pushToast, readAlpha, refreshStats, writeAlpha]);

  /* ── Export ──────────────────────────────────────────────────────────────── */

  const exportCutout = useCallback(async () => {
    const target = imageRef.current;
    if (!target || !file || exporting) return;

    const format = String(settings.outputFormat ?? 'png').toLowerCase() === 'webp' ? 'webp' : 'png';
    const suffix = String(settings.filenameSuffix ?? '-erased');
    const trim = Boolean(settings.trimTransparent);

    setExporting(true);
    try {
      let output: RgbaImage = target;
      if (trim) {
        const bounds = summarizeAlpha(output).bounds;
        if (!bounds) {
          pushToast({
            title: 'Nothing left to export',
            description: 'The whole canvas is transparent. Undo a step or reset the mask first.',
            variant: 'warning',
          });
          return;
        }
        output = cropToBounds(output, bounds);
      }

      const blob = await encodeRgbaImage(
        output,
        format === 'webp' ? 'image/webp' : 'image/png',
        0.95,
      );
      const filename = buildOutputName(file.name, suffix, format);
      downloadBlob(blob, filename);

      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = URL.createObjectURL(blob);
      setResult({
        url: resultUrlRef.current,
        filename,
        size: blob.size,
        width: output.width,
        height: output.height,
      });
      pushToast({
        title: 'Cutout exported',
        description: `${filename} · ${formatFileSize(blob.size)}`,
        variant: 'success',
      });
    } catch (error) {
      pushToast({
        title: 'Export failed',
        description:
          error instanceof Error ? error.message : 'The browser could not encode this image.',
        variant: 'error',
      });
    } finally {
      setExporting(false);
    }
  }, [exporting, file, pushToast, settings]);

  /* ── Derived display values ──────────────────────────────────────────────── */

  const backdropStyle =
    backdrop === 'checker'
      ? checkerStyle(0.22)
      : backdrop === 'dark'
        ? { backgroundColor: '#0A0C10' }
        : backdrop === 'light'
          ? { backgroundColor: '#F4F5F7' }
          : { backgroundColor: '#FF2F9D' };

  const canUndo = historyInfo.index > 0;
  const canRedo = historyInfo.index >= 0 && historyInfo.index < historyInfo.length - 1;

  /* ── Controls ────────────────────────────────────────────────────────────── */

  const controls = (
    <ToolPanel>
      <ToolSection title="Brush mode" description="Paint the mask, then export a transparent cutout.">
        <div className="grid grid-cols-1 gap-xs" role="group" aria-label="Eraser mode">
          {MODE_OPTIONS.map(([id, icon, label]) => {
            const active = toolMode === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => setToolMode(id)}
                className={`inline-flex h-9 w-full items-center gap-2 rounded-sm border px-3 font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? 'border-accent-cyan/60 bg-accent-cyan/15 font-medium text-accent-cyan'
                    : 'border-light-border bg-light-surface text-light-text-secondary hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:border-accent-cyan/40'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {icon}
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-xs pt-xs">
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-sm border border-light-border bg-light-surface px-2.5 font-label text-[11.5px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              undo
            </span>
            <span>Undo</span>
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-sm border border-light-border bg-light-surface px-2.5 font-label text-[11.5px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              redo
            </span>
            <span>Redo</span>
          </button>
          <button
            type="button"
            disabled={!image}
            onClick={resetMask}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-sm border border-light-border bg-light-surface px-2.5 font-label text-[11.5px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              restart_alt
            </span>
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={!file}
            onClick={clearFile}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-sm border border-light-border bg-light-surface px-2.5 font-label text-[11.5px] text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              delete_sweep
            </span>
            <span>Clear</span>
          </button>
        </div>
      </ToolSection>

      <ToolSection
        title="Brush & selection"
        description="The brush keeps its on-screen size; the mask is always written at full resolution."
      >
        <div className="space-y-md">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="eraser-size"
                className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
              >
                Brush size
              </label>
              <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                {brushSize}px
              </span>
            </div>
            <ToolRangeSlider
              id="eraser-size"
              min={4}
              max={400}
              step={2}
              value={brushSize}
              unit="px"
              onChange={setBrushSize}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="eraser-hardness"
                className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
              >
                Edge hardness
              </label>
              <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                {hardness}%
              </span>
            </div>
            <ToolRangeSlider
              id="eraser-hardness"
              min={0}
              max={100}
              step={5}
              value={hardness}
              unit="%"
              onChange={setHardness}
            />
            <p className="font-body text-[11px] leading-snug text-light-text-muted dark:text-dark-text-muted">
              Lower values fade the mask edge for a softer cutout.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="eraser-tolerance"
                className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
              >
                Magic color tolerance
              </label>
              <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                {tolerance}%
              </span>
            </div>
            <ToolRangeSlider
              id="eraser-tolerance"
              min={0}
              max={100}
              step={1}
              value={tolerance}
              unit="%"
              onChange={setTolerance}
            />
            <label className="flex cursor-pointer items-center gap-2 pt-1 font-label text-[11.5px] text-light-text-secondary dark:text-dark-text-secondary">
              <input
                type="checkbox"
                checked={contiguous}
                onChange={(event) => setContiguous(event.target.checked)}
                className="h-3.5 w-3.5 accent-accent-cyan"
              />
              Connected area only
            </label>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="eraser-zoom"
              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
            >
              Preview zoom
            </label>
            <ToolSelect id="eraser-zoom" value={zoom} onChange={setZoom} options={ZOOM_OPTIONS} />
          </div>

          <div className="space-y-1.5">
            <span className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary">
              Canvas backdrop
            </span>
            <div className="grid grid-cols-4 gap-xs" role="group" aria-label="Canvas backdrop">
              {BACKDROP_OPTIONS.map(([id, label]) => {
                const active = backdrop === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBackdrop(id)}
                    className={`inline-flex h-8 items-center justify-center rounded-sm border px-2 font-label text-[11.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                      active
                        ? 'border-accent-cyan/60 bg-accent-cyan/15 font-medium text-accent-cyan'
                        : 'border-light-border bg-light-surface text-light-text-secondary hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:border-accent-cyan/40'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="font-body text-[11px] leading-snug text-light-text-muted dark:text-dark-text-muted">
              Backdrop only affects the preview. Exports always keep real transparency.
            </p>
          </div>
        </div>
      </ToolSection>

      <AdvancedSettingsPanel
        fields={profile.fields}
        values={settings}
        defaults={defaults}
        onChange={(key, value) => setSettings((prev) => ({ ...prev, [key]: value }))}
        onReset={() => setSettings(defaults)}
        defaultOpen={false}
        compact
        title="Export options"
      />

      <ToolSection
        title="Mask summary"
        action={
          <span className="inline-flex items-center gap-1.5 rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-label text-[10px] uppercase tracking-wider text-accent-cyan">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
            Live
          </span>
        }
      >
        <div className="divide-y divide-light-border font-mono text-[11px] dark:divide-dark-border">
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Transparent</span>
            <span className="tabular-nums text-accent-cyan">
              {stats ? `${(stats.transparentRatio * 100).toFixed(1)}%` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Kept pixels</span>
            <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {stats ? (stats.opaque + stats.partial).toLocaleString('en-US') : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Soft edge px</span>
            <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {stats ? stats.partial.toLocaleString('en-US') : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Undo steps</span>
            <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {Math.max(0, historyInfo.index)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Strokes</span>
            <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">{strokes}</span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Export</span>
            <span className="uppercase text-light-on-surface dark:text-dark-on-surface">
              {String(settings.outputFormat ?? 'png')}
              {settings.trimTransparent ? ' · trimmed' : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={!image || disabled || exporting}
          onClick={() => void exportCutout()}
          className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-light-primary px-lg font-label text-[13.5px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {exporting ? 'hourglass_top' : 'download'}
          </span>
          <span>{exporting ? 'Encoding…' : profile.actionLabel || 'Export'}</span>
        </button>
      </ToolSection>

      <div className="flex items-start gap-2 rounded-md border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
        <span
          className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan"
          aria-hidden="true"
        >
          shield
        </span>
        <span>
          Runs entirely in this tab. No upload, no credits, no server round trip — the pixels never leave
          your device.
        </span>
      </div>
    </ToolPanel>
  );

  /* ── Workspace ───────────────────────────────────────────────────────────── */

  const workspace = (
    <div className="flex min-w-0 flex-col gap-lg">
      <ToolSection
        title="Eraser canvas"
        description="Erase, restore, or click a colour to key it out. Every stroke is undoable."
        action={
          file ? (
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
              {image ? `${image.width} × ${image.height}` : '—'}
            </span>
          ) : null
        }
      >
        {!file ? (
          <FileDropZone
            accept={profile.accept}
            maxSizeMb={profile.maxSizeMb}
            disabled={loading || disabled}
            buttonLabel="Choose image"
            onFile={(incoming) => void handleFile(incoming)}
            placeholder={
              <>
                <div className="flex flex-col items-center justify-center gap-sm">
                  <div className="flex items-center gap-sm">
                    <div className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border-strong bg-light-background shadow-sm dark:border-dark-border-strong dark:bg-dark-surface">
                      <span
                        className="material-symbols-outlined text-[24px] text-accent-cyan"
                        aria-hidden="true"
                      >
                        ink_eraser
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-md border border-light-border bg-light-background px-2.5 py-1.5 font-mono text-[11px] font-medium dark:border-dark-border dark:bg-dark-surface">
                      <span className="text-light-on-background dark:text-dark-primary">IMAGE</span>
                      <span
                        className="material-symbols-outlined text-[14px] text-accent-cyan"
                        aria-hidden="true"
                      >
                        east
                      </span>
                      <span className="text-accent-cyan">PNG MASK</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="font-title-lg font-semibold text-light-on-background dark:text-dark-primary">
                      {loading ? 'Opening image…' : 'Drop an image to open the eraser canvas'}
                    </p>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Transparent PNG or WebP out, painted locally in your browser.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      hard_drive
                    </span>
                    Max {profile.maxSizeMb} MB
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
                    Max edge 4096 px
                  </span>
                </div>
              </>
            }
          />
        ) : (
          <>
            <FileInfo name={file.name} size={file.size} dims={sourceDims} onRemove={clearFile} />

            {downscaled && image ? (
              <div className="flex items-start gap-2 rounded-sm border border-spectral-orange/40 bg-spectral-orange/10 px-md py-2 text-[11.5px] leading-snug text-spectral-orange">
                <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
                  info
                </span>
                <span>
                  Edited at {image.width} × {image.height} px (max edge 4096 px, 16 MP). The export uses
                  this working resolution.
                </span>
              </div>
            ) : null}

            <div
              ref={stageRef}
              style={backdropStyle}
              className="relative flex max-h-[520px] min-h-[320px] w-full items-center justify-center overflow-auto rounded-md border border-light-border-strong p-sm dark:border-dark-border-strong"
            >
              <div
                className="relative m-auto shrink-0"
                style={{ width: display.width, height: display.height }}
              >
                <canvas
                  ref={canvasRef}
                  width={image?.width ?? 1}
                  height={image?.height ?? 1}
                  tabIndex={0}
                  aria-label={`Eraser canvas in ${toolMode} mode. Drag to paint the mask.`}
                  style={{ width: '100%', height: '100%' }}
                  className={`block touch-none rounded shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                    toolMode === 'magic' ? 'cursor-pointer' : 'cursor-crosshair'
                  }`}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={endStroke}
                  onPointerCancel={endStroke}
                  onPointerLeave={hideRing}
                />
                <span
                  ref={ringRef}
                  aria-hidden="true"
                  style={{ width: brushSize, height: brushSize, opacity: 0 }}
                  className="pointer-events-none absolute left-0 top-0 rounded-full border border-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.55)] will-change-transform"
                />
              </div>
              <span className="pointer-events-none absolute bottom-2 left-2 rounded-sm border border-accent-cyan/40 bg-[#08090B]/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan backdrop-blur-sm">
                {toolMode === 'magic'
                  ? `Click to key out ${tolerance}% · ${contiguous ? 'connected' : 'global'}`
                  : `${toolMode} · ${brushSize}px · ${hardness}%`}
              </span>
            </div>

            {result ? (
              <div className="flex flex-wrap items-center gap-md rounded-md border border-spectral-green/30 bg-spectral-green/10 p-md">
                <div
                  style={checkerStyle(0.18)}
                  className="h-14 w-14 shrink-0 overflow-hidden rounded-sm border border-light-border dark:border-dark-border"
                >
                  <img src={result.url} alt="" className="h-full w-full object-contain" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-label text-label-md font-medium text-light-on-background dark:text-dark-primary">
                    {result.filename}
                  </p>
                  <p className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                    {result.width} × {result.height} px · {formatFileSize(result.size)} · saved to your
                    downloads
                  </p>
                </div>
                <a
                  href={result.url}
                  download={result.filename}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-sm border border-accent-cyan/50 bg-accent-cyan/10 px-2.5 font-label text-[11.5px] text-accent-cyan transition-colors hover:bg-accent-cyan/20"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    download
                  </span>
                  Save again
                </a>
              </div>
            ) : null}
          </>
        )}
      </ToolSection>
    </div>
  );

  return <ToolWorkspaceLayout controls={controls} workspace={workspace} stickyControls />;
}
