import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import { formatFileSize } from '@/utils/backgroundCutoutClient';
import { FileDropZone, FileInfo } from '../FileDropZone';
import { ToolRangeSlider } from '../ToolControls';
import { ToolSection } from '../ToolWorkspaceLayout';
import type { AiImageEnhancerController } from './useAiImageEnhancer';

interface AiImageEnhancerWorkspaceProps {
  ai: AiImageEnhancerController;
  profile: ToolWorkspaceProfile;
  disabled: boolean;
}

type ZoomMode = 'fit' | '100' | '200';

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const GATE_BANNER: Record<string, { title: string; icon: string }> = {
  loading: { title: 'Checking AI availability', icon: 'hourglass_top' },
  disabled: { title: 'AI image enhancement is disabled', icon: 'block' },
  pricing_not_configured: {
    title: 'AI credit pricing is not configured',
    icon: 'sell',
  },
  provider_not_configured: {
    title: 'No inference provider is configured',
    icon: 'cloud_off',
  },
  provider_unavailable: { title: 'AI service unavailable', icon: 'cloud_off' },
  unsupported_input: { title: 'This selection cannot be sent to AI', icon: 'image_not_supported' },
  model_unavailable: { title: 'Approved model is not available', icon: 'extension_off' },
  output_too_large: { title: 'Predicted output exceeds AI limits', icon: 'aspect_ratio' },
};

const ZOOM_OPTIONS: Array<[ZoomMode, string]> = [
  ['fit', 'Fit'],
  ['100', '100%'],
  ['200', '200%'],
];

export function AiImageEnhancerWorkspace({
  ai,
  profile,
  disabled,
}: AiImageEnhancerWorkspaceProps) {
  const { gate, source, phase, result, receipt } = ai;
  const processing = phase === 'processing';
  const loadingFile = phase === 'loading';
  const [elapsed, setElapsed] = useState(0);
  const [zoom, setZoom] = useState<ZoomMode>('fit');
  const [compare, setCompare] = useState(true);
  const [split, setSplit] = useState(50);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    setZoom('fit');
    setCompare(true);
    setSplit(50);
  }, [result?.url]);

  const handleReplaceFile = (file: File | null) => {
    if (!file) return;
    if (file.size > profile.maxSizeMb * 1024 * 1024) {
      ai.rejectFile(file);
      return;
    }
    void ai.loadFile(file);
  };

  const gateInfo = GATE_BANNER[gate.kind];
  const showGateBanner = Boolean(source) && gate.kind !== 'available';
  const stageStyle: CSSProperties | null = result
    ? zoom === 'fit'
      ? { height: 'min(60vh, 520px)', width: '100%' }
      : {
          width: `${result.width * (zoom === '100' ? 1 : 2)}px`,
          height: `${result.height * (zoom === '100' ? 1 : 2)}px`,
        }
    : null;

  return (
    <div className="flex min-w-0 flex-col gap-lg">
      <input
        ref={replaceInputRef}
        type="file"
        accept={profile.accept}
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          event.target.value = '';
          handleReplaceFile(file);
        }}
      />

      <ToolSection
        title="Source image"
        description="PNG, JPEG, or WebP up to 25 MB. Original bytes are uploaded as-is — no local resize or filter is applied."
        action={
          source ? (
            <span className="inline-flex items-center rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
              {source.width > 0 && source.height > 0
                ? `${source.width} × ${source.height} px`
                : 'Dimensions unreadable'}
            </span>
          ) : null
        }
      >
        {!source ? (
          <>
            {phase === 'error' && ai.failure ? (
              <div
                role="alert"
                className="mb-md flex items-start gap-2 rounded-sm border border-error/35 bg-error/10 px-md py-2.5 text-[11.5px] leading-snug text-error"
              >
                <span
                  className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]"
                  aria-hidden="true"
                >
                  error
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">{ai.failure.message}</p>
                  <p className="font-mono text-[10px] opacity-80">{ai.failure.code}</p>
                </div>
              </div>
            ) : null}

            <FileDropZone
              accept={profile.accept}
              maxSizeMb={profile.maxSizeMb}
              multiple={false}
              disabled={disabled || loadingFile}
              buttonLabel="Choose image"
              onFile={(incoming) => void ai.loadFile(incoming)}
              onReject={(rejected) => ai.rejectFile(rejected)}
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
                        <span className="text-light-on-background dark:text-dark-primary">2×</span>
                        <span
                          className="material-symbols-outlined text-[14px] text-accent-cyan"
                          aria-hidden="true"
                        >
                          east
                        </span>
                        <span className="text-accent-cyan">4×</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="font-title-lg font-semibold text-light-on-background dark:text-dark-primary">
                        {loadingFile ? 'Reading image…' : 'Drop an image for AI enhancement'}
                      </p>
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        Real-ESRGAN super-resolution for photos and anime-style illustrations. The
                        image uploads only after you consent and press Enhance.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                        hard_drive
                      </span>
                      PNG · JPEG · WebP · Max {profile.maxSizeMb} MB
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
          </>
        ) : (
          <>
            <FileInfo
              name={source.file.name}
              size={source.file.size}
              dims={source.width > 0 ? { w: source.width, h: source.height } : null}
              onReplace={() => replaceInputRef.current?.click()}
              onRemove={ai.clearFile}
            />

            <div className="flex flex-wrap items-center gap-xs">
              <span className="inline-flex items-center rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
                MIME {source.mime ?? 'unknown'}
              </span>
              <span className="inline-flex items-center rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
                Format {source.format ? source.format.toUpperCase() : 'not detected'}
              </span>
              <span className="inline-flex items-center rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
                {formatFileSize(source.file.size)}
              </span>
            </div>

            <div className="relative flex min-h-[220px] min-w-0 items-center justify-center overflow-hidden rounded-md border border-light-border bg-light-background/60 dark:border-dark-border dark:bg-dark-background/40">
              <img
                src={source.previewUrl}
                alt={`Original preview of ${source.file.name}`}
                className="block max-h-[420px] w-full min-w-0 object-contain select-none"
                draggable={false}
              />
            </div>

            {showGateBanner && gateInfo ? (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-md border px-md py-3 text-[12px] leading-snug ${
                  gate.kind === 'loading'
                    ? 'border-light-border bg-light-background/60 text-light-text-secondary dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-secondary'
                    : 'border-spectral-orange/40 bg-spectral-orange/10 text-spectral-orange'
                }`}
              >
                <span
                  className="material-symbols-outlined mt-0.5 shrink-0 text-[17px]"
                  aria-hidden="true"
                >
                  {gateInfo.icon}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-label text-[12px] font-semibold">{gateInfo.title}</p>
                  <p>{gate.message}</p>
                  {gate.kind === 'loading' || gate.kind === 'provider_unavailable' ? (
                    <button
                      type="button"
                      onClick={ai.refreshCapabilities}
                      disabled={ai.capabilityLoading}
                      className="font-label text-[11px] text-accent-cyan underline-offset-2 hover:underline disabled:opacity-50"
                    >
                      {ai.capabilityLoading ? 'Checking availability…' : 'Re-check AI availability'}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        )}
      </ToolSection>

      {processing ? (
        <ToolSection
          title="Processing"
          description="The backend is waiting for the inference provider to return a verified image."
        >
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-[260px] flex-col items-center justify-center gap-md rounded-md border border-light-border bg-light-background/50 p-lg text-center dark:border-dark-border dark:bg-dark-background/30"
          >
            <span className="relative flex h-12 w-12 items-center justify-center">
              <span className="absolute inset-0 animate-spin rounded-full border-2 border-accent-cyan/25 border-t-accent-cyan" />
              <span
                className="material-symbols-outlined text-[20px] text-accent-cyan"
                aria-hidden="true"
              >
                auto_awesome
              </span>
            </span>
            <div className="space-y-1">
              <p className="font-label text-label-md font-medium text-light-on-background dark:text-dark-primary">
                Enhancing the image…
              </p>
              <p className="font-mono text-[11px] tabular-nums text-light-text-muted dark:text-dark-text-muted">
                {formatElapsed(elapsed)} elapsed · waiting for the inference provider
              </p>
              <p className="font-body text-[11.5px] text-light-text-muted dark:text-dark-text-muted">
                No progress percentage is shown because the provider does not report one. No result
                is shown until the backend returns a verified image.
              </p>
            </div>
          </div>
        </ToolSection>
      ) : null}

      {phase === 'error' && source && ai.failure && !result ? (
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

      {result && stageStyle ? (
        <ToolSection
          title="Enhanced result"
          description="The returned image passed format, dimension, and metadata checks before display."
          action={
            <span className="inline-flex items-center rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] text-accent-cyan">
              {result.format.toUpperCase()} · {result.width} × {result.height} px
            </span>
          }
        >
          <div className="min-w-0 max-w-full space-y-md">
            <div className="flex flex-wrap items-center justify-between gap-xs">
              <div
                className="flex flex-wrap items-center gap-xs"
                role="group"
                aria-label="Result zoom"
              >
                {ZOOM_OPTIONS.map(([value, label]) => {
                  const active = zoom === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setZoom(value)}
                      className={`inline-flex h-7 items-center rounded-sm border px-2 font-mono text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                        active
                          ? 'border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                          : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
                {source ? (
                  <button
                    type="button"
                    aria-pressed={compare}
                    onClick={() => setCompare((value) => !value)}
                    className={`inline-flex h-7 items-center gap-1 rounded-sm border px-2 font-mono text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                      compare
                        ? 'border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                        : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      compare
                    </span>
                    {compare ? 'Split compare on' : 'Result only'}
                  </button>
                ) : null}
              </div>
              <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                Zoom {zoom === 'fit' ? 'fit' : zoom === '100' ? '100%' : '200%'}
              </span>
            </div>

            <div className="min-w-0 max-w-full overflow-hidden rounded-md border border-light-border bg-[#08090B] dark:border-dark-border">
              <div className="max-w-full overflow-auto p-md">
                <div className="relative mx-auto" style={stageStyle}>
                  {compare && source ? (
                    <img
                      src={source.previewUrl}
                      alt="Original image"
                      className="absolute inset-0 h-full w-full select-none object-contain"
                      draggable={false}
                    />
                  ) : null}
                  <img
                    src={result.url}
                    alt="Enhanced result"
                    className="absolute inset-0 h-full w-full select-none object-contain"
                    style={
                      compare && source
                        ? { clipPath: `inset(0 0 0 ${split}%)` }
                        : undefined
                    }
                    draggable={false}
                  />
                  {compare && source ? (
                    <>
                      <span className="pointer-events-none absolute left-2 top-2 rounded-sm bg-black/65 px-1.5 py-0.5 font-mono text-[10px] text-white">
                        Original
                      </span>
                      <span className="pointer-events-none absolute right-2 top-2 rounded-sm bg-black/65 px-1.5 py-0.5 font-mono text-[10px] text-white">
                        Enhanced
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            </div>

            {compare && source ? (
              <div className="flex items-center gap-md">
                <span className="shrink-0 font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                  Split
                </span>
                <div className="min-w-0 flex-1">
                  <ToolRangeSlider
                    id="ai-enhance-split"
                    min={0}
                    max={100}
                    step={1}
                    value={split}
                    unit="%"
                    onChange={setSplit}
                  />
                </div>
                <span className="w-10 shrink-0 text-right font-mono text-[10.5px] tabular-nums text-accent-cyan">
                  {split}%
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-xs sm:grid-cols-4">
              {[
                ['Filename', result.filename],
                ['Dimensions', `${result.width} × ${result.height} px`],
                ['Format', `${result.format.toUpperCase()} · ${result.mime}`],
                ['Size', formatFileSize(result.bytes)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="min-w-0 rounded-sm border border-light-border bg-light-background px-2.5 py-2 dark:border-dark-border dark:bg-dark-background"
                >
                  <p className="truncate font-label text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    {label}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface">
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
                <span
                  className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]"
                  aria-hidden="true"
                >
                  error
                </span>
                <span>{ai.exportError}</span>
              </div>
            ) : null}

            <button
              type="button"
              disabled={disabled || ai.exporting}
              onClick={() => void ai.downloadResult()}
              className="nyrven-primary-btn inline-flex h-11 w-full min-w-0 items-center justify-center gap-2 rounded-sm bg-light-primary px-md font-label text-[13.5px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
            >
              <span
                className="material-symbols-outlined shrink-0 text-[18px]"
                aria-hidden="true"
              >
                {ai.exporting ? 'hourglass_top' : 'download'}
              </span>
              <span className="min-w-0 truncate">
                {ai.exporting
                  ? 'Saving…'
                  : `Download ${result.format.toUpperCase()} (${result.filename})`}
              </span>
            </button>
            <p className="text-center font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
              Saves the verified {result.format.toUpperCase()} bytes with MIME {result.mime}.
            </p>
          </div>
        </ToolSection>
      ) : null}

      {receipt ? (
        <ToolSection
          title="AI operation receipt"
          description="Reported by the Worker in X-Nyrven-* response headers."
          action={
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-label text-[10px] uppercase tracking-wider text-accent-cyan">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
              {receipt.metadata.creditState}
            </span>
          }
        >
          <div className="divide-y divide-light-border font-mono text-[11px] dark:divide-dark-border">
            {[
              ['Operation', receipt.metadata.operation],
              ['Operation ID', receipt.metadata.operationId],
              ['Request ID', receipt.requestId ?? '—'],
              ['Model', receipt.metadata.model],
              [
                'Processing input',
                `${receipt.metadata.inputWidth} × ${receipt.metadata.inputHeight} px`,
              ],
              [
                'Output',
                `${receipt.metadata.outputFormat.toUpperCase()} · ${receipt.metadata.outputWidth} × ${receipt.metadata.outputHeight} px · ${formatFileSize(receipt.bytes)}`,
              ],
              [
                'Credits',
                `cost ${receipt.metadata.creditCost} · charged ${receipt.metadata.creditsCharged} · ${receipt.metadata.walletSource}`,
              ],
              [
                'Flags',
                `${receipt.metadata.replayed ? 'replayed' : 'new'}${receipt.metadata.tiled ? ' · tiled' : ''}`,
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-md py-2">
                <span className="shrink-0 text-light-text-muted dark:text-dark-text-muted">
                  {label}
                </span>
                <span className="min-w-0 break-all text-right text-light-on-surface dark:text-dark-on-surface">
                  {value}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 font-body text-[11px] leading-snug text-light-text-muted dark:text-dark-text-muted">
            Your wallet balance is re-read from your account after every charge or refund. Retries
            of an in-progress or unknown request reuse the same Idempotency-Key; a replayed
            operation reports the original charge without running the provider again.
          </p>
        </ToolSection>
      ) : null}
    </div>
  );
}
