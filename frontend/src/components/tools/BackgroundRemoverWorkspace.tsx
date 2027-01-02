import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { buildDefaultSettingValues, type ToolWorkspaceProfile } from '@/data/toolPresets';
import { type SettingValues } from '@/utils/toolProcessors';
import {
  applyMaskToAlpha,
  averageColor,
  buildBackgroundMask,
  cloneRgbaImage,
  cropToBounds,
  featherAlpha,
  flattenOnColor,
  hexToRgb,
  summarizeAlpha,
  type AlphaStats,
  type RgbColor,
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
import { AiBackgroundRemoval } from './AiBackgroundRemoval';
import { ToolRangeSlider, ToolSelect, ToolToggleSwitch } from './ToolControls';
import {
  FileDropZone,
  FileInfo,
  ToolPanel,
  ToolSection,
  ToolWorkspaceLayout,
} from '@/components/tools';

interface BackgroundRemoverWorkspaceProps {
  profile: ToolWorkspaceProfile;
  availability: string;
}

type DetectionMode = 'edge-connected' | 'global';
type EngineMode = 'local' | 'ai';
type BackdropMode = 'checker' | 'dark' | 'light';

const ENGINE_OPTIONS: Array<{ id: EngineMode; label: string; icon: string; hint: string }> = [
  { id: 'local', label: 'Local Color Key', icon: 'palette', hint: 'Offline · no upload · free' },
  { id: 'ai', label: 'AI Background Removal', icon: 'auto_awesome', hint: 'Cloud AI · credits per run' },
];

interface ExportResult {
  url: string;
  filename: string;
  size: number;
  width: number;
  height: number;
}

const MODE_OPTIONS: Array<{ label: string; value: DetectionMode }> = [
  { label: 'Connected to border (Recommended)', value: 'edge-connected' },
  { label: 'Every matching colour in frame', value: 'global' },
];

const BACKDROP_OPTIONS: Array<[BackdropMode, string]> = [
  ['checker', 'Grid'],
  ['dark', 'Dark'],
  ['light', 'Light'],
] as const;

function checkerStyle(alpha: number) {
  return {
    backgroundImage: `linear-gradient(45deg, rgba(126,134,146,${alpha}) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,${alpha}) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,${alpha}) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,${alpha}) 75%)`,
    backgroundSize: '18px 18px',
    backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
  };
}

function rgbToHex(color: RgbColor): string {
  const part = (value: number) => Math.min(255, Math.max(0, Math.round(value))).toString(16).padStart(2, '0');
  return `#${part(color.r)}${part(color.g)}${part(color.b)}`.toUpperCase();
}

export function BackgroundRemoverWorkspace({
  profile,
  availability,
}: BackgroundRemoverWorkspaceProps) {
  const { pushToast } = useToast();
  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState<SettingValues>(defaults);
  const [engine, setEngine] = useState<EngineMode>('local');
  const [aiMounted, setAiMounted] = useState(false);

  const selectEngine = useCallback((next: EngineMode) => {
    setEngine(next);
    if (next === 'ai') setAiMounted(true);
  }, []);

  const [file, setFile] = useState<File | null>(null);
  const [sourceImage, setSourceImage] = useState<RgbaImage | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [downscaled, setDownscaled] = useState(false);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<DetectionMode>('edge-connected');
  const [tolerance, setTolerance] = useState(24);
  const [sampledColor, setSampledColor] = useState<RgbColor | null>(null);
  const [detectedColor, setDetectedColor] = useState<RgbColor | null>(null);
  const [picking, setPicking] = useState(false);
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker');
  const [splitPos, setSplitPos] = useState(55);
  const [showOriginalSplit, setShowOriginalSplit] = useState(true);

  const [stats, setStats] = useState<AlphaStats | null>(null);
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [stageWidth, setStageWidth] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cutoutRef = useRef<RgbaImage | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  const disabled = availability === 'MAINTENANCE';

  const edgeFeather = Math.max(0, Math.min(10, Number(settings.edgeFeather ?? 2)));
  const bgOutputMode = String(settings.bgOutputMode ?? 'transparent');
  const solidHex = String(settings.background ?? '#FFFFFF');
  const subjectTrim = Boolean(settings.subjectTrim);
  const outputFormat = String(settings.outputFormat ?? 'png').toLowerCase() === 'webp' ? 'webp' : 'png';

  const clearResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
  }, []);

  useEffect(() => clearResult, [clearResult]);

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
        clearResult();
        setFile(incoming);
        setSourceDims({ w: loaded.sourceWidth, h: loaded.sourceHeight });
        setDownscaled(loaded.scaled);
        setSampledColor(null);
        setPicking(false);
        setSourceImage(loaded.image);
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
    [clearResult, disabled, profile.maxSizeMb, pushToast],
  );

  const clearFile = useCallback(() => {
    clearResult();
    cutoutRef.current = null;
    setFile(null);
    setSourceImage(null);
    setSourceDims(null);
    setDownscaled(false);
    setSampledColor(null);
    setDetectedColor(null);
    setStats(null);
    setPicking(false);
  }, [clearResult]);

  /* ── Recompute mask whenever source or parameters change ─────────────────── */

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !sourceImage) return;
    const observer = new ResizeObserver((entries) => {
      setStageWidth(entries[0]?.contentRect.width ?? 0);
    });
    observer.observe(stage);
    setStageWidth(stage.clientWidth);
    return () => observer.disconnect();
  }, [sourceImage]);

  /** Explicit display box keeps the split overlay aligned with real pixels (no letterboxing). */
  const display = useMemo(() => {
    if (!sourceImage) return { width: 0, height: 0 };
    const available = Math.max(160, (stageWidth || 640) - 24);
    const scale = Math.min(available / sourceImage.width, 460 / sourceImage.height, 1);
    return {
      width: Math.max(24, Math.round(sourceImage.width * scale)),
      height: Math.max(24, Math.round(sourceImage.height * scale)),
    };
  }, [sourceImage, stageWidth]);

  useEffect(() => {
    const beforeCanvas = beforeCanvasRef.current;
    if (!beforeCanvas || !sourceImage) return;
    beforeCanvas.width = sourceImage.width;
    beforeCanvas.height = sourceImage.height;
    beforeCanvas.getContext('2d')?.putImageData(sharedImageData(sourceImage), 0, 0);
  }, [sourceImage]);

  useEffect(() => {
    if (!sourceImage) return;

    const working = cloneRgbaImage(sourceImage);
    const { mask, reference } = buildBackgroundMask(working, {
      tolerance,
      mode,
      reference: sampledColor ?? undefined,
    });
    applyMaskToAlpha(working, mask);
    if (edgeFeather > 0) featherAlpha(working, edgeFeather);

    const alphaStats = summarizeAlpha(working);
    cutoutRef.current = working;
    setDetectedColor(reference);
    setStats(alphaStats);

    const preview =
      bgOutputMode === 'white'
        ? flattenOnColor(working, { r: 248, g: 249, b: 250 })
        : bgOutputMode === 'solid'
          ? flattenOnColor(working, hexToRgb(solidHex))
          : working;

    const afterCanvas = afterCanvasRef.current;
    if (afterCanvas) {
      afterCanvas.width = preview.width;
      afterCanvas.height = preview.height;
      afterCanvas.getContext('2d')?.putImageData(sharedImageData(preview), 0, 0);
    }
  }, [bgOutputMode, edgeFeather, mode, sampledColor, solidHex, sourceImage, tolerance]);

  /* ── Eyedropper on preview ───────────────────────────────────────────────── */

  const handleCanvasClick = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!picking || !sourceImage) return;
      const canvas = afterCanvasRef.current ?? beforeCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = Math.round(((event.clientX - rect.left) / rect.width) * (sourceImage.width - 1));
      const y = Math.round(((event.clientY - rect.top) / rect.height) * (sourceImage.height - 1));
      const picked = averageColor(sourceImage, x, y, 2);
      setSampledColor(picked);
      setPicking(false);
      pushToast({
        title: `Background colour set to ${rgbToHex(picked)}`,
        description: 'Adjust tolerance if too much or too little was keyed out.',
        variant: 'info',
      });
    },
    [picking, pushToast, sourceImage],
  );

  /* ── Export ──────────────────────────────────────────────────────────────── */

  const exportCutout = useCallback(async () => {
    const working = cutoutRef.current;
    if (!working || !file || exporting) return;

    setExporting(true);
    try {
      let output = cloneRgbaImage(working);
      if (subjectTrim) {
        const bounds = summarizeAlpha(output).bounds;
        if (!bounds) {
          pushToast({
            title: 'Everything was removed',
            description: 'Lower the tolerance or switch back to border-connected mode.',
            variant: 'warning',
          });
          return;
        }
        output = cropToBounds(output, bounds);
      }

      if (bgOutputMode === 'white') {
        output = flattenOnColor(output, { r: 248, g: 249, b: 250 });
      } else if (bgOutputMode === 'solid') {
        output = flattenOnColor(output, hexToRgb(solidHex));
      }

      const quality = Math.max(0.1, Math.min(1, Number(settings.quality ?? 95) / 100));
      const blob = await encodeRgbaImage(
        output,
        outputFormat === 'webp' ? 'image/webp' : 'image/png',
        quality,
      );
      const suffix = String(settings.filenameSuffix ?? '-nobg') || '-nobg';
      const filename = buildOutputName(file.name, suffix, outputFormat);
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
  }, [bgOutputMode, exporting, file, outputFormat, pushToast, settings, solidHex, subjectTrim]);

  /* ── Derived values ──────────────────────────────────────────────────────── */

  const activeColor = sampledColor ?? detectedColor;
  const activeHex = activeColor ? rgbToHex(activeColor) : '#FFFFFF';
  const backdropStyle =
    backdrop === 'checker'
      ? checkerStyle(0.22)
      : backdrop === 'dark'
        ? { backgroundColor: '#0A0C10' }
        : { backgroundColor: '#F4F5F7' };

  const controls = (
    <ToolPanel>
      <ToolSection
        title="Color keying"
        description="Samples the backdrop colour and peels away matching pixels."
      >
        <div className="space-y-md">
          <div className="space-y-1.5">
            <label
              htmlFor="remover-mode"
              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
            >
              Detection mode
            </label>
            <ToolSelect
              id="remover-mode"
              value={mode}
              onChange={(value) => setMode(value as DetectionMode)}
              options={MODE_OPTIONS}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="remover-tolerance"
                className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
              >
                Color tolerance
              </label>
              <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                {tolerance}%
              </span>
            </div>
            <ToolRangeSlider
              id="remover-tolerance"
              min={0}
              max={100}
              step={1}
              value={tolerance}
              unit="%"
              onChange={setTolerance}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="remover-feather"
                className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
              >
                Edge feather
              </label>
              <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                {edgeFeather}px
              </span>
            </div>
            <ToolRangeSlider
              id="remover-feather"
              min={0}
              max={10}
              step={1}
              value={edgeFeather}
              unit="px"
              onChange={(value) => setSettings((prev) => ({ ...prev, edgeFeather: value }))}
            />
          </div>

          <div className="space-y-1.5">
            <span className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary">
              Target colour
            </span>
            <div className="flex flex-wrap items-center gap-xs">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-sm border border-light-border bg-light-surface px-2.5 py-1.5 dark:border-dark-border dark:bg-dark-surface">
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: activeHex }}
                  className="h-4 w-4 shrink-0 rounded-sm border border-light-border-strong dark:border-dark-border-strong"
                />
                <span className="truncate font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface">
                  {activeColor ? activeHex : 'Auto border'}
                </span>
                <span className="ml-auto font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                  {sampledColor ? 'Sampled' : 'Border'}
                </span>
              </div>
              <button
                type="button"
                disabled={!sourceImage || disabled}
                aria-pressed={picking}
                onClick={() => setPicking((current) => !current)}
                className={`inline-flex h-8 items-center gap-1 rounded-sm border px-2.5 font-label text-[11.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  picking
                    ? 'border-accent-cyan/70 bg-accent-cyan/15 font-medium text-accent-cyan'
                    : 'border-light-border bg-light-surface text-light-text-secondary hover:border-accent-cyan/50 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  colorize
                </span>
                <span>{picking ? 'Click image' : 'Pick'}</span>
              </button>
              {sampledColor ? (
                <button
                  type="button"
                  onClick={() => setSampledColor(null)}
                  className="inline-flex h-8 items-center rounded-sm border border-light-border bg-light-surface px-2 font-label text-[11px] text-light-text-muted hover:border-accent-cyan/50 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted"
                >
                  Auto
                </button>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary">
              Preview backdrop
            </span>
            <div className="grid grid-cols-3 gap-xs" role="group" aria-label="Preview backdrop">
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
          </div>
        </div>
      </ToolSection>

      <ToolSection title="Output options" description="Pick transparent cutout or flatten on a colour.">
        <div className="space-y-md">
          <div className="space-y-1.5">
            <label
              htmlFor="remover-bg-mode"
              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
            >
              Background
            </label>
            <ToolSelect
              id="remover-bg-mode"
              value={bgOutputMode}
              onChange={(value) => setSettings((prev) => ({ ...prev, bgOutputMode: value }))}
              options={[
                { label: 'Transparent (PNG/WebP)', value: 'transparent' },
                { label: 'Solid Color', value: 'solid' },
                { label: 'Soft White Studio', value: 'white' },
              ]}
            />
          </div>

          {bgOutputMode === 'solid' ? (
            <div className="flex items-center justify-between gap-sm">
              <label
                htmlFor="remover-solid-color"
                className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
              >
                Fill colour
              </label>
              <div className="flex items-center gap-xs">
                <input
                  id="remover-solid-color"
                  type="color"
                  value={solidHex}
                  onChange={(event) =>
                    setSettings((prev) => ({ ...prev, background: event.target.value }))
                  }
                  className="h-8 w-10 cursor-pointer rounded-sm border border-light-border bg-transparent p-0.5 dark:border-dark-border"
                />
                <span className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  {solidHex}
                </span>
              </div>
            </div>
          ) : null}

          <ToolToggleSwitch
            label="Trim empty border to subject"
            checked={subjectTrim}
            onChange={(checked) => setSettings((prev) => ({ ...prev, subjectTrim: checked }))}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="remover-format"
              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
            >
              Export format
            </label>
            <ToolSelect
              id="remover-format"
              value={outputFormat}
              onChange={(value) => setSettings((prev) => ({ ...prev, outputFormat: value }))}
              options={[
                { label: 'PNG (Lossless)', value: 'png' },
                { label: 'WebP (Smaller)', value: 'webp' },
              ]}
            />
          </div>
        </div>
      </ToolSection>

      <AdvancedSettingsPanel
        fields={profile.fields.filter(
          (field) =>
            field.key !== 'bgOutputMode' &&
            field.key !== 'edgeFeather' &&
            field.key !== 'subjectTrim' &&
            field.key !== 'outputFormat',
        )}
        values={settings}
        defaults={defaults}
        onChange={(key, value) => setSettings((prev) => ({ ...prev, [key]: value }))}
        onReset={() => setSettings(defaults)}
        defaultOpen={false}
        compact
        title="More export options"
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
            <span className="text-light-text-muted dark:text-dark-text-muted">Removed</span>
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
            <span className="text-light-text-muted dark:text-dark-text-muted">Subject box</span>
            <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {stats?.bounds ? `${stats.bounds.width} × ${stats.bounds.height}` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Export</span>
            <span className="uppercase text-light-on-surface dark:text-dark-on-surface">
              {outputFormat}
              {subjectTrim ? ' · trimmed' : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={!sourceImage || disabled || exporting}
          onClick={() => void exportCutout()}
          className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-light-primary px-lg font-label text-[13.5px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {exporting ? 'hourglass_top' : 'download'}
          </span>
          <span>{exporting ? 'Encoding…' : profile.actionLabel || 'Export Cutout'}</span>
        </button>

        <Link
          to="/tools/background-eraser"
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm border border-light-border bg-light-surface px-md font-label text-[12px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 hover:text-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            ink_eraser
          </span>
          <span>Need manual touch-up? Open Background Eraser</span>
        </Link>
      </ToolSection>

      <div className="flex items-start gap-2 rounded-md border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
        <span
          className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan"
          aria-hidden="true"
        >
          info
        </span>
        <span>
          Algorithmic colour-based removal running locally in your browser — no upload and no credits.
          Works best on solid, studio, or soft gradient backgrounds; complex scenes may need manual
          cleanup.
        </span>
      </div>
    </ToolPanel>
  );

  const workspace = (
    <div className="flex min-w-0 flex-col gap-lg">
      <ToolSection
        title="Cutout preview"
        description="Updates live as you adjust tolerance, feathering, or the sampled colour."
        action={
          sourceImage ? (
            <div className="flex items-center gap-xs">
              <button
                type="button"
                aria-pressed={showOriginalSplit}
                onClick={() => setShowOriginalSplit((value) => !value)}
                className={`inline-flex h-7 items-center gap-1 rounded-sm border px-2 font-mono text-[10px] transition-colors ${
                  showOriginalSplit
                    ? 'border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                    : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted'
                }`}
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  compare
                </span>
                {showOriginalSplit ? 'Split on' : 'Result only'}
              </button>
              <span className="inline-flex items-center rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
                {sourceImage.width} × {sourceImage.height}
              </span>
            </div>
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
                        auto_fix_high
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-md border border-light-border bg-light-background px-2.5 py-1.5 font-mono text-[11px] font-medium dark:border-dark-border dark:bg-dark-surface">
                      <span className="text-light-on-background dark:text-dark-primary">BACKDROP</span>
                      <span
                        className="material-symbols-outlined text-[14px] text-accent-cyan"
                        aria-hidden="true"
                      >
                        east
                      </span>
                      <span className="text-accent-cyan">CUTOUT</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="font-title-lg font-semibold text-light-on-background dark:text-dark-primary">
                      {loading ? 'Opening image…' : 'Drop an image to strip its background'}
                    </p>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Automatic border colour detection with live edge feathering — runs locally in your
                      browser.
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
                    Color-key engine
                  </span>
                </div>
              </>
            }
          />
        ) : (
          <>
            <FileInfo name={file.name} size={file.size} dims={sourceDims} onRemove={clearFile} />

            {downscaled && sourceImage ? (
              <div className="flex items-start gap-2 rounded-sm border border-spectral-orange/40 bg-spectral-orange/10 px-md py-2 text-[11.5px] leading-snug text-spectral-orange">
                <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
                  info
                </span>
                <span>
                  Processed at {sourceImage.width} × {sourceImage.height} px (max edge 4096 px, 16 MP).
                </span>
              </div>
            ) : null}

            <div
              onPointerDown={handleCanvasClick}
              style={backdropStyle}
              className={`relative flex min-h-[340px] items-center justify-center overflow-hidden rounded-md border border-light-border-strong p-sm dark:border-dark-border-strong ${
                picking ? 'cursor-crosshair ring-2 ring-accent-cyan/70' : ''
              }`}
            >
              <div ref={stageRef} className="flex w-full justify-center">
                <div
                  className="relative shrink-0"
                  style={{ width: display.width, height: display.height }}
                >
                  <canvas
                    ref={afterCanvasRef}
                    style={{ width: '100%', height: '100%' }}
                    className="block rounded shadow-lg"
                  />
                  <canvas
                    ref={beforeCanvasRef}
                    style={{
                      width: '100%',
                      height: '100%',
                      clipPath:
                        showOriginalSplit && !picking
                          ? `inset(0 ${100 - splitPos}% 0 0)`
                          : 'inset(0 100% 0 0)',
                    }}
                    className="pointer-events-none absolute inset-0 block rounded"
                  />
                  {showOriginalSplit && !picking ? (
                    <div
                      aria-hidden="true"
                      style={{ left: `${splitPos}%` }}
                      className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-accent-cyan shadow-[0_0_8px_rgba(54,215,232,0.8)]"
                    />
                  ) : null}
                </div>
              </div>

              {showOriginalSplit && !picking ? (
                <>
                  <span className="pointer-events-none absolute left-3 top-3 rounded-sm border border-light-border bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white/90">
                    Original
                  </span>
                  <span className="pointer-events-none absolute right-3 top-3 rounded-sm border border-accent-cyan/40 bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                    Cutout
                  </span>
                </>
              ) : null}

              {picking ? (
                <span className="pointer-events-none absolute bottom-3 left-3 rounded-sm border border-accent-cyan/50 bg-[#08090B]/85 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  Click anywhere on the image to sample the background colour
                </span>
              ) : null}
            </div>

            {showOriginalSplit && !picking ? (
              <div className="flex items-center gap-md">
                <span className="shrink-0 font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                  Compare
                </span>
                <div className="min-w-0 flex-1">
                  <ToolRangeSlider
                    id="remover-split"
                    min={0}
                    max={100}
                    step={1}
                    value={splitPos}
                    unit="%"
                    onChange={setSplitPos}
                  />
                </div>
                <span className="w-10 shrink-0 text-right font-mono text-[10.5px] tabular-nums text-accent-cyan">
                  {splitPos}%
                </span>
              </div>
            ) : null}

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

  return (
    <div className="min-w-0 space-y-lg">
      <div className="flex flex-col gap-md rounded-md border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className="material-symbols-outlined mt-0.5 shrink-0 text-[18px] text-accent-cyan"
            aria-hidden="true"
          >
            layers
          </span>
          <div className="min-w-0">
            <p className="font-label text-label-md font-semibold text-light-on-background dark:text-dark-primary">
              Removal engine
            </p>
            <p className="font-body text-[11.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
              Local Color Key runs offline in your browser with no upload and no credits. AI
              Background Removal uses cloud inference and charges credits per run.
            </p>
          </div>
        </div>
        <div
          role="group"
          aria-label="Background removal engine"
          className="grid shrink-0 grid-cols-1 gap-xs sm:grid-cols-2"
        >
          {ENGINE_OPTIONS.map((option) => {
            const active = engine === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => selectEngine(option.id)}
                className={`flex min-w-0 items-center gap-2 rounded-sm border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'border-accent-cyan/60 bg-accent-cyan/10'
                    : 'border-light-border bg-light-background hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-background'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[17px] ${
                    active ? 'text-accent-cyan' : 'text-light-text-muted dark:text-dark-text-muted'
                  }`}
                  aria-hidden="true"
                >
                  {option.icon}
                </span>
                <span className="min-w-0">
                  <span
                    className={`block truncate font-label text-[12px] font-medium ${
                      active
                        ? 'text-accent-cyan'
                        : 'text-light-on-background dark:text-dark-primary'
                    }`}
                  >
                    {option.label}
                  </span>
                  <span className="block truncate font-mono text-[9.5px] text-light-text-muted dark:text-dark-text-muted">
                    {option.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={engine === 'local' ? '' : 'hidden'}>
        <ToolWorkspaceLayout controls={controls} workspace={workspace} stickyControls />
      </div>

      {aiMounted ? (
        <div className={engine === 'ai' ? '' : 'hidden'}>
          <AiBackgroundRemoval
            profile={profile}
            availability={availability}
            enabled={engine === 'ai'}
          />
        </div>
      ) : null}
    </div>
  );
}
