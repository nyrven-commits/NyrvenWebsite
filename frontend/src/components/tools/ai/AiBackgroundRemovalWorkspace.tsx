import { useEffect, useState } from 'react';
import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import { formatFileSize } from '@/utils/backgroundCutoutClient';
import { FileDropZone, FileInfo } from '../FileDropZone';
import { ToolRangeSlider } from '../ToolControls';
import { ToolSection } from '../ToolWorkspaceLayout';
import { AiCutoutEditor, type AiBackdropMode, type AiBrushMode } from './AiCutoutEditor';
import type { AiBackgroundRemovalController } from './useAiBackgroundRemoval';

interface AiBackgroundRemovalWorkspaceProps {
  ai: AiBackgroundRemovalController;
  profile: ToolWorkspaceProfile;
  disabled: boolean;
  backdrop: AiBackdropMode;
  brushMode: AiBrushMode;
  brushSize: number;
  brushHardness: number;
  showSplit: boolean;
  splitPos: number;
  onToggleSplit: () => void;
  onSplitChange: (value: number) => void;
}

function checkerStyle(alpha: number) {
  return {
    backgroundImage: `linear-gradient(45deg, rgba(126,134,146,${alpha}) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,${alpha}) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,${alpha}) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,${alpha}) 75%)`,
    backgroundSize: '18px 18px',
    backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
  };
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const GATE_MESSAGE: Record<string, { title: string; icon: string }> = {
  loading: { title: 'Checking AI availability', icon: 'hourglass_top' },
  disabled: { title: 'AI background removal is disabled', icon: 'block' },
  pricing_not_configured: {
    title: 'AI credit pricing is not configured',
    icon: 'sell',
  },
  provider_not_configured: {
    title: 'No inference provider is configured',
    icon: 'cloud_off',
  },
  provider_unavailable: { title: 'AI service unavailable', icon: 'cloud_off' },
  unsupported_input: { title: 'This image cannot be sent to AI', icon: 'image_not_supported' },
};

export function AiBackgroundRemovalWorkspace({
  ai,
  profile,
  disabled,
  backdrop,
  brushMode,
  brushSize,
  brushHardness,
  showSplit,
  splitPos,
  onToggleSplit,
  onSplitChange,
}: AiBackgroundRemovalWorkspaceProps) {
  const { gate, source, phase, cutout } = ai;
  const processing = phase === 'processing';
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!processing) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [processing]);

  const gateInfo = GATE_MESSAGE[gate.kind];
  const showGateBanner = Boolean(source) && gate.kind !== 'available';
  const dimensions = source ? `${source.image.width} × ${source.image.height}` : '';

  return (
    <div className="flex min-w-0 flex-col gap-lg">
      <ToolSection
        title="AI cutout preview"
        description="The returned PNG is checked against its metadata headers before it is shown."
        action={
          source ? (
            <div className="flex flex-wrap items-center gap-xs">
              {cutout ? (
                <button
                  type="button"
                  aria-pressed={showSplit}
                  onClick={onToggleSplit}
                  className={`inline-flex h-7 items-center gap-1 rounded-sm border px-2 font-mono text-[10px] transition-colors ${
                    showSplit
                      ? 'border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                      : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted'
                  }`}
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    compare
                  </span>
                  {showSplit ? 'Split on' : 'Result only'}
                </button>
              ) : null}
              <span className="inline-flex items-center rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
                {dimensions}
              </span>
            </div>
          ) : null
        }
      >
        {!source ? (
          <FileDropZone
            accept={profile.accept}
            maxSizeMb={profile.maxSizeMb}
            disabled={disabled || phase === 'decoding'}
            buttonLabel="Choose image"
            onFile={(incoming) => void ai.loadFile(incoming)}
            placeholder={
              <>
                <div className="flex flex-col items-center justify-center gap-sm">
                  <div className="flex items-center gap-sm">
                    <div className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border-strong bg-light-background shadow-sm dark:border-dark-border-strong dark:bg-dark-surface">
                      <span
                        className="material-symbols-outlined text-[24px] text-accent-cyan"
                        aria-hidden="true"
                      >
                        auto_awesome
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-md border border-light-border bg-light-background px-2.5 py-1.5 font-mono text-[11px] font-medium dark:border-dark-border dark:bg-dark-surface">
                      <span className="text-light-on-background dark:text-dark-primary">PHOTO</span>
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
                      {phase === 'decoding' ? 'Opening image…' : 'Drop an image for AI background removal'}
                    </p>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Complex scenes, hair, and soft edges handled by a segmentation model. The
                      image uploads only after you consent and press run.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      hard_drive
                    </span>
                    Max {profile.maxSizeMb} MB source
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-sm border border-accent-cyan/30 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] text-accent-cyan">
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      cloud
                    </span>
                    Cloud AI · credits per run
                  </span>
                </div>
              </>
            }
          />
        ) : (
          <>
            <FileInfo
              name={source.file.name}
              size={source.file.size}
              dims={{ w: source.image.width, h: source.image.height }}
              onRemove={ai.clearFile}
            />

            {source.scaled ? (
              <div className="flex items-start gap-2 rounded-sm border border-spectral-orange/40 bg-spectral-orange/10 px-md py-2 text-[11.5px] leading-snug text-spectral-orange">
                <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
                  info
                </span>
                <span>
                  Source is {source.sourceWidth} × {source.sourceHeight} px; the working preview
                  processed and uploaded is {dimensions} px (max edge 4096 px, 16 MP).
                </span>
              </div>
            ) : null}

            {showGateBanner && gateInfo ? (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-md border px-md py-3 text-[12px] leading-snug ${
                  gate.kind === 'loading'
                    ? 'border-light-border bg-light-background/60 text-light-text-secondary dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-secondary'
                    : 'border-spectral-orange/40 bg-spectral-orange/10 text-spectral-orange'
                }`}
              >
                <span className="material-symbols-outlined mt-0.5 shrink-0 text-[17px]" aria-hidden="true">
                  {gateInfo.icon}
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="font-label text-[12px] font-semibold">{gateInfo.title}</p>
                  <p>{gate.message}</p>
                  {gate.kind === 'unsupported_input' ? (
                    <p className="opacity-80">
                      Local Color Key can still process this image offline. Switch the engine above.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {processing && !cutout ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-[300px] flex-col items-center justify-center gap-md rounded-md border border-light-border bg-light-background/50 p-lg text-center dark:border-dark-border dark:bg-dark-background/30"
              >
                <span className="relative flex h-12 w-12 items-center justify-center">
                  <span className="absolute inset-0 animate-spin rounded-full border-2 border-accent-cyan/25 border-t-accent-cyan" />
                  <span className="material-symbols-outlined text-[20px] text-accent-cyan" aria-hidden="true">
                    auto_awesome
                  </span>
                </span>
                <div className="space-y-1">
                  <p className="font-label text-label-md font-medium text-light-on-background dark:text-dark-primary">
                    Removing the background…
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-light-text-muted dark:text-dark-text-muted">
                    {formatElapsed(elapsed)} elapsed · waiting for the inference provider
                  </p>
                  <p className="font-body text-[11.5px] text-light-text-muted dark:text-dark-text-muted">
                    No result is shown until the backend returns a verified PNG.
                  </p>
                </div>
              </div>
            ) : null}

            {phase === 'error' && !cutout && ai.failure ? (
              <div
                role="alert"
                className="rounded-md border border-error/35 bg-error/10 p-md text-[12px] leading-snug text-error"
              >
                <p className="font-label text-[12.5px] font-semibold">AI request failed</p>
                <p className="mt-1">{ai.failure.message}</p>
                <p className="mt-1.5 font-mono text-[10px] opacity-80">
                  {ai.failure.code}
                  {ai.failure.requestId ? ` · request ${ai.failure.requestId}` : ''}
                  {ai.failure.retryable ? ' · retryable' : ''}
                </p>
              </div>
            ) : null}

            {cutout ? (
              <div className="relative">
                <AiCutoutEditor
                  cutout={cutout}
                  revision={ai.revision}
                  feather={ai.feather}
                  background={ai.exportSettings.background}
                  solidColor={ai.exportSettings.solidColor}
                  brushMode={brushMode}
                  brushSize={brushSize}
                  brushHardness={brushHardness}
                  backdrop={backdrop}
                  showSplit={showSplit}
                  splitPos={splitPos}
                  disabled={disabled || processing}
                  onStroke={ai.applyMaskStroke}
                  onStrokeEnd={ai.finishMaskStroke}
                />
                {processing ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-sm rounded-md bg-[#08090B]/70 text-center backdrop-blur-[2px]"
                  >
                    <span className="h-8 w-8 animate-spin rounded-full border-2 border-accent-cyan/25 border-t-accent-cyan" />
                    <p className="font-mono text-[11px] tabular-nums text-accent-cyan">
                      Running a new AI request · {formatElapsed(elapsed)}
                    </p>
                    <p className="max-w-[260px] font-body text-[11px] text-white/80">
                      Your current result stays editable below once the new run completes.
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {cutout && showSplit ? (
              <div className="flex items-center gap-md">
                <span className="shrink-0 font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                  Compare
                </span>
                <div className="min-w-0 flex-1">
                  <ToolRangeSlider
                    id="ai-split"
                    min={0}
                    max={100}
                    step={1}
                    value={splitPos}
                    unit="%"
                    onChange={onSplitChange}
                  />
                </div>
                <span className="w-10 shrink-0 text-right font-mono text-[10.5px] tabular-nums text-accent-cyan">
                  {splitPos}%
                </span>
              </div>
            ) : null}

            {cutout ? (
              <div className="space-y-md">
                <div className="grid grid-cols-2 gap-xs sm:grid-cols-4">
                  {[
                    ['Removed', ai.maskStats ? `${(ai.maskStats.transparentRatio * 100).toFixed(1)}%` : '—'],
                    [
                      'Kept pixels',
                      ai.maskStats ? (ai.maskStats.opaque + ai.maskStats.partial).toLocaleString('en-US') : '—',
                    ],
                    [
                      'Subject box',
                      ai.maskStats?.bounds
                        ? `${ai.maskStats.bounds.width} × ${ai.maskStats.bounds.height}`
                        : 'Empty',
                    ],
                    ['Edits', ai.maskEdited ? 'Manual' : 'AI only'],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="min-w-0 rounded-sm border border-light-border bg-light-background px-2.5 py-2 dark:border-dark-border dark:bg-dark-background"
                    >
                      <p className="truncate font-label text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                        {label}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[12px] tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>

                {ai.exportError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-sm border border-error/35 bg-error/10 px-md py-2 text-[11.5px] leading-snug text-error"
                  >
                    <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
                      error
                    </span>
                    <span>{ai.exportError}</span>
                  </div>
                ) : null}

                <button
                  type="button"
                  disabled={disabled || ai.exporting || processing}
                  onClick={() => void ai.exportCutout()}
                  className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-light-primary px-lg font-label text-[13.5px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {ai.exporting ? 'hourglass_top' : 'download'}
                  </span>
                  <span>
                    {ai.exporting
                      ? 'Encoding…'
                      : `Export edited cutout (${ai.exportSettings.format.toUpperCase()})`}
                  </span>
                </button>

                {ai.exportResult ? (
                  <div className="flex flex-wrap items-center gap-md rounded-md border border-spectral-green/30 bg-spectral-green/10 p-md">
                    <div
                      style={checkerStyle(0.18)}
                      className="h-14 w-14 shrink-0 overflow-hidden rounded-sm border border-light-border dark:border-dark-border"
                    >
                      <img src={ai.exportResult.url} alt="" className="h-full w-full object-contain" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-label text-label-md font-medium text-light-on-background dark:text-dark-primary">
                        {ai.exportResult.filename}
                      </p>
                      <p className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                        {ai.exportResult.width} × {ai.exportResult.height} px ·{' '}
                        {formatFileSize(ai.exportResult.size)} · saved to your downloads
                      </p>
                    </div>
                    <a
                      href={ai.exportResult.url}
                      download={ai.exportResult.filename}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-sm border border-accent-cyan/50 bg-accent-cyan/10 px-2.5 font-label text-[11.5px] text-accent-cyan transition-colors hover:bg-accent-cyan/20"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        download
                      </span>
                      Save again
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </ToolSection>

      {ai.receipt ? (
        <ToolSection
          title="AI operation receipt"
          description="Reported by the Worker in X-Nyrven-* response headers."
          action={
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-label text-[10px] uppercase tracking-wider text-accent-cyan">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
              {ai.receipt.metadata.creditState}
            </span>
          }
        >
          <div className="divide-y divide-light-border font-mono text-[11px] dark:divide-dark-border">
            {[
              ['Operation', ai.receipt.metadata.operation],
              ['Operation ID', ai.receipt.metadata.operationId],
              ['Request ID', ai.receipt.requestId ?? '—'],
              ['Model', ai.receipt.metadata.model],
              [
                'Output',
                `${ai.receipt.metadata.outputFormat.toUpperCase()} · ${ai.receipt.metadata.outputWidth} × ${ai.receipt.metadata.outputHeight} px · ${formatFileSize(ai.receipt.bytes)}`,
              ],
              [
                'Credits',
                `cost ${ai.receipt.metadata.creditCost} · charged ${ai.receipt.metadata.creditsCharged} · ${ai.receipt.metadata.walletSource}`,
              ],
              [
                'Flags',
                `${ai.receipt.metadata.replayed ? 'replayed' : 'new'}${ai.receipt.metadata.tiled ? ' · tiled' : ''}`,
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-md py-2">
                <span className="shrink-0 text-light-text-muted dark:text-dark-text-muted">{label}</span>
                <span className="min-w-0 break-all text-right text-light-on-surface dark:text-dark-on-surface">
                  {value}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 font-body text-[11px] leading-snug text-light-text-muted dark:text-dark-text-muted">
            Your wallet balance is re-read from your account after each charge or refund. Manual
            mask edits and export stay local and never cost credits.
          </p>
        </ToolSection>
      ) : null}
    </div>
  );
}
