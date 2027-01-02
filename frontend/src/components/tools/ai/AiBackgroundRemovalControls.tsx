import { Link } from 'react-router-dom';
import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import { formatFileSize } from '@/utils/backgroundCutoutClient';
import { ToolRangeSlider, ToolSelect } from '../ToolControls';
import { ToolPanel, ToolSection } from '../ToolWorkspaceLayout';
import type { AiBackdropMode, AiBrushMode } from './AiCutoutEditor';
import type { AiBackgroundRemovalController } from './useAiBackgroundRemoval';

interface AiBackgroundRemovalControlsProps {
  ai: AiBackgroundRemovalController;
  profile: ToolWorkspaceProfile;
  disabled: boolean;
  brushMode: AiBrushMode;
  onBrushModeChange: (mode: AiBrushMode) => void;
  brushSize: number;
  onBrushSizeChange: (size: number) => void;
  brushHardness: number;
  onBrushHardnessChange: (hardness: number) => void;
  backdrop: AiBackdropMode;
  onBackdropChange: (backdrop: AiBackdropMode) => void;
}

const GATE_LABEL: Record<string, string> = {
  loading: 'Checking',
  available: 'Available',
  disabled: 'Disabled',
  pricing_not_configured: 'Pricing Not Configured',
  provider_not_configured: 'Provider Not Configured',
  provider_unavailable: 'Provider Unavailable',
  unsupported_input: 'Unsupported Input',
};

const BACKDROP_OPTIONS: Array<[AiBackdropMode, string]> = [
  ['checker', 'Grid'],
  ['dark', 'Dark'],
  ['light', 'Light'],
];

function GateBadge({ kind }: { kind: string }) {
  const positive = kind === 'available';
  const pending = kind === 'loading';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-label text-[10px] uppercase tracking-wider ${
        positive
          ? 'border-accent-cyan/40 bg-accent-cyan/10 text-accent-cyan'
          : pending
            ? 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted'
            : 'border-spectral-orange/40 bg-spectral-orange/10 text-spectral-orange'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          positive
            ? 'bg-accent-cyan'
            : pending
              ? 'animate-pulse bg-light-text-muted dark:bg-dark-text-muted'
              : 'bg-spectral-orange'
        }`}
        aria-hidden="true"
      />
      {GATE_LABEL[kind] ?? kind}
    </span>
  );
}

export function AiBackgroundRemovalControls({
  ai,
  profile,
  disabled,
  brushMode,
  onBrushModeChange,
  brushSize,
  onBrushSizeChange,
  brushHardness,
  onBrushHardnessChange,
  backdrop,
  onBackdropChange,
}: AiBackgroundRemovalControlsProps) {
  const { gate, capability, source, phase } = ai;
  const processing = phase === 'processing';
  const busy = processing || phase === 'decoding';
  const cost = capability?.creditCost ?? null;
  const canRun =
    !disabled &&
    Boolean(source) &&
    gate.kind === 'available' &&
    Boolean(ai.consent) &&
    ai.signedIn &&
    !busy;

  const retrying = phase === 'error' && Boolean(ai.failure?.retryable);
  const runLabel = processing
    ? 'Processing…'
    : phase === 'success'
      ? 'Run again (new charge)'
      : retrying
        ? 'Retry request'
        : profile.actionLabel || 'Remove background';

  return (
    <ToolPanel>
      <ToolSection
        title="AI Background Removal"
        description="Cloud segmentation for complex scenes. Credits apply per request."
        action={<GateBadge kind={gate.kind} />}
      >
        <div className="space-y-md">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-xs">
              {capability ? (
                <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
                  {capability.model}
                </span>
              ) : null}
              {capability ? (
                <span className="inline-flex items-center gap-1 rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                  {cost === null ? 'Pricing Not Configured' : `${cost} ${cost === 1 ? 'credit' : 'credits'} / run`}
                </span>
              ) : null}
              {ai.contractVersion !== null ? (
                <span className="inline-flex items-center rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted">
                  contract v{ai.contractVersion}
                </span>
              ) : null}
            </div>
            <p className="text-[11.5px] leading-snug text-light-text-secondary dark:text-dark-text-secondary">
              {gate.message}
            </p>
            {capability ? (
              <p className="font-mono text-[10px] leading-relaxed text-light-text-muted dark:text-dark-text-muted">
                up to {capability.limits.maxEdge}px / {(capability.limits.maxPixels / 1_000_000).toFixed(0)}MP ·{' '}
                {formatFileSize(capability.limits.maxInputBytes)} in
              </p>
            ) : null}
          </div>

          {gate.kind === 'provider_unavailable' || gate.kind === 'loading' ? (
            <button
              type="button"
              onClick={ai.refreshCapabilities}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm border border-light-border bg-light-surface px-md font-label text-[12px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 hover:text-accent-cyan disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                refresh
              </span>
              {gate.kind === 'loading' ? 'Checking availability…' : 'Re-check AI availability'}
            </button>
          ) : null}

          {!ai.signedIn ? (
            <div className="flex items-start gap-2 rounded-sm border border-light-border bg-light-background/60 px-md py-2 text-[11.5px] leading-snug text-light-text-secondary dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-secondary">
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
                person
              </span>
              <span>
                AI requests need a signed-in account.{' '}
                <Link to="/login" className="font-medium text-accent-cyan hover:underline">
                  Sign in
                </Link>{' '}
                to continue. Local Color Key still runs offline in your browser.
              </span>
            </div>
          ) : null}
        </div>
      </ToolSection>

      <ToolSection
        title="Disclosure & consent"
        description="Required once before your first cloud inference."
      >
        <div className="space-y-md">
          <div className="flex items-start gap-2 rounded-sm border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-secondary dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-secondary">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
              cloud_upload
            </span>
            <div className="space-y-1.5">
              <p>
                Local Color Key never uploads your image — it runs entirely in this browser tab.
              </p>
              <p>
                AI Background Removal sends the working image as a PNG to the NYRVEN backend and to
                NYRVEN&apos;s configured inference provider to generate the transparent cutout. The
                backend stores the operation record and output so retries and your credit receipt
                stay accurate.
              </p>
              <p>
                Only submit images you are permitted to share with a third-party AI provider. A
                successful run reserves credits as shown on the response receipt; failed runs are
                refunded by the server.
              </p>
            </div>
          </div>

          <label
            htmlFor="ai-consent-toggle"
            className={`flex cursor-pointer items-start gap-sm rounded-md border px-3 py-2.5 transition-colors ${
              ai.consent
                ? 'border-accent-cyan/45 bg-accent-cyan/[0.06] dark:bg-accent-cyan/[0.08]'
                : 'border-light-border bg-light-background hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated'
            }`}
          >
            <input
              id="ai-consent-toggle"
              type="checkbox"
              checked={Boolean(ai.consent)}
              onChange={(event) => (event.target.checked ? ai.acceptConsent() : ai.withdrawConsent())}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#36D7E8]"
            />
            <span className="min-w-0 space-y-0.5">
              <span className="block font-body text-[12.5px] font-medium text-light-on-background dark:text-dark-primary">
                I understand and consent to cloud AI processing
              </span>
              <span className="block font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                {ai.consent
                  ? `Accepted ${new Date(ai.consent.acceptedAt).toLocaleString()}`
                  : 'Not accepted yet — AI requests stay blocked'}
              </span>
            </span>
          </label>

          {ai.consent ? (
            <button
              type="button"
              onClick={ai.withdrawConsent}
              className="font-label text-[11px] text-light-text-muted underline-offset-2 hover:text-accent-cyan hover:underline dark:text-dark-text-muted"
            >
              Withdraw consent
            </button>
          ) : null}
        </div>
      </ToolSection>

      {ai.cutout ? (
        <ToolSection
          title="Mask refinement"
          description="The AI result is editable — erase or restore pixels without a new charge."
          action={
            <button
              type="button"
              disabled={!ai.maskEdited}
              onClick={ai.resetMask}
              className="inline-flex h-7 items-center gap-1 rounded-sm border border-light-border bg-light-background px-2 font-label text-[10.5px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 hover:text-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-background dark:text-dark-text-secondary"
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                restart_alt
              </span>
              Reset edits
            </button>
          }
        >
          <div className="space-y-md">
            <div className="grid grid-cols-2 gap-xs" role="group" aria-label="Brush mode">
              {(['erase', 'restore'] as const).map((mode) => {
                const active = brushMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onBrushModeChange(mode)}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-sm border px-2 font-label text-[11.5px] capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                      active
                        ? 'border-accent-cyan/60 bg-accent-cyan/15 font-medium text-accent-cyan'
                        : 'border-light-border bg-light-surface text-light-text-secondary hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {mode === 'erase' ? 'ink_eraser' : 'brush'}
                    </span>
                    {mode}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ai-brush-size"
                  className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
                >
                  Brush size
                </label>
                <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                  {brushSize}px
                </span>
              </div>
              <ToolRangeSlider
                id="ai-brush-size"
                min={4}
                max={96}
                step={1}
                value={brushSize}
                unit="px"
                onChange={onBrushSizeChange}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ai-brush-hardness"
                  className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
                >
                  Brush hardness
                </label>
                <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                  {brushHardness}%
                </span>
              </div>
              <ToolRangeSlider
                id="ai-brush-hardness"
                min={0}
                max={100}
                step={1}
                value={brushHardness}
                unit="%"
                onChange={onBrushHardnessChange}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ai-feather"
                  className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
                >
                  Edge feather
                </label>
                <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                  {ai.feather}px
                </span>
              </div>
              <ToolRangeSlider
                id="ai-feather"
                min={0}
                max={10}
                step={1}
                value={ai.feather}
                unit="px"
                onChange={ai.setFeather}
              />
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
                      onClick={() => onBackdropChange(id)}
                      className={`inline-flex h-8 items-center justify-center rounded-sm border px-2 font-label text-[11.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                        active
                          ? 'border-accent-cyan/60 bg-accent-cyan/15 font-medium text-accent-cyan'
                          : 'border-light-border bg-light-surface text-light-text-secondary hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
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
      ) : null}

      <ToolSection title="Output options" description="Applied when you export the edited cutout.">
        <div className="space-y-md">
          <div className="space-y-1.5">
            <label
              htmlFor="ai-bg-mode"
              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
            >
              Background
            </label>
            <ToolSelect
              id="ai-bg-mode"
              value={ai.exportSettings.background}
              onChange={(value) =>
                ai.setExportSettings((prev) => ({
                  ...prev,
                  background: value as 'transparent' | 'solid' | 'white',
                }))
              }
              options={[
                { label: 'Transparent (PNG/WebP)', value: 'transparent' },
                { label: 'Solid Color', value: 'solid' },
                { label: 'Soft White Studio', value: 'white' },
              ]}
            />
          </div>

          {ai.exportSettings.background === 'solid' ? (
            <div className="flex items-center justify-between gap-sm">
              <label
                htmlFor="ai-solid-color"
                className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
              >
                Fill colour
              </label>
              <div className="flex items-center gap-xs">
                <input
                  id="ai-solid-color"
                  type="color"
                  value={ai.exportSettings.solidColor}
                  onChange={(event) =>
                    ai.setExportSettings((prev) => ({ ...prev, solidColor: event.target.value }))
                  }
                  className="h-8 w-10 cursor-pointer rounded-sm border border-light-border bg-transparent p-0.5 dark:border-dark-border"
                />
                <span className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  {ai.exportSettings.solidColor}
                </span>
              </div>
            </div>
          ) : null}

          <label className="flex h-10 items-center justify-between gap-sm rounded-md border border-light-border bg-light-background px-3 dark:border-dark-border dark:bg-dark-background-elevated">
            <span className="truncate font-body text-[12.5px] text-light-text-secondary dark:text-dark-text-secondary">
              Trim empty border to subject
            </span>
            <input
              type="checkbox"
              checked={ai.exportSettings.trim}
              onChange={(event) =>
                ai.setExportSettings((prev) => ({ ...prev, trim: event.target.checked }))
              }
              className="h-4 w-4 accent-[#36D7E8]"
            />
          </label>

          <div className="space-y-1.5">
            <label
              htmlFor="ai-format"
              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
            >
              Export format
            </label>
            <ToolSelect
              id="ai-format"
              value={ai.exportSettings.format}
              onChange={(value) =>
                ai.setExportSettings((prev) => ({ ...prev, format: value as 'png' | 'webp' }))
              }
              options={[
                { label: 'PNG (Lossless)', value: 'png' },
                { label: 'WebP (Smaller)', value: 'webp' },
              ]}
            />
          </div>

          {ai.exportSettings.format === 'webp' ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ai-quality"
                  className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
                >
                  WebP quality
                </label>
                <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                  {Math.round(ai.exportSettings.quality * 100)}%
                </span>
              </div>
              <ToolRangeSlider
                id="ai-quality"
                min={10}
                max={100}
                step={1}
                value={Math.round(ai.exportSettings.quality * 100)}
                unit="%"
                onChange={(value) =>
                  ai.setExportSettings((prev) => ({ ...prev, quality: value / 100 }))
                }
              />
            </div>
          ) : null}
        </div>
      </ToolSection>

      <ToolSection title="Run AI removal" description="Sends the working PNG once, then charges the returned credit cost.">
        <div className="space-y-md">
          {phase === 'error' && ai.failure ? (
            <div className="flex items-start gap-2 rounded-sm border border-error/35 bg-error/10 px-md py-2.5 text-[11.5px] leading-snug text-error">
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
                error
              </span>
              <div className="min-w-0 space-y-1">
                <p className="font-medium">{ai.failure.message}</p>
                <p className="font-mono text-[10px] opacity-80">
                  {ai.failure.code}
                  {ai.failure.requestId ? ` · req ${ai.failure.requestId}` : ''}
                </p>
              </div>
            </div>
          ) : null}

          {processing ? (
            <button
              type="button"
              onClick={ai.cancel}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-sm border border-error/40 bg-error/10 font-label text-[13px] font-medium text-error transition-colors hover:bg-error/15"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
              Cancel request
            </button>
          ) : (
            <button
              type="button"
              disabled={!canRun}
              onClick={() => void ai.submit()}
              className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-light-primary px-lg font-label text-[13.5px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {busy ? 'hourglass_top' : 'auto_awesome'}
              </span>
              <span>{runLabel}</span>
            </button>
          )}

          {processing ? (
            <p className="text-center font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
              Waiting for the inference provider. Cancelling keeps the same request key for a safe retry.
            </p>
          ) : phase === 'error' && ai.failure?.retryable && !ai.consent ? (
            <p className="text-center font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
              Accept the disclosure to retry.
            </p>
          ) : null}

          {ai.reusedKey && phase === 'success' ? (
            <p className="text-center font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
              Replayed an earlier request key — no duplicate charge.
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-sm font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
            <span>Wallet</span>
            <span>
              {ai.walletRefresh === 'refreshing'
                ? 'Refreshing…'
                : ai.walletRefresh === 'done'
                  ? 'Synced with server'
                  : ai.walletRefresh === 'error'
                    ? 'Refresh failed'
                    : '—'}
            </span>
          </div>
          {ai.walletRefresh === 'error' ? (
            <button
              type="button"
              onClick={() => void ai.refreshWallet()}
              className="text-[11px] text-accent-cyan hover:underline"
            >
              Retry wallet refresh
            </button>
          ) : null}
        </div>
      </ToolSection>

      <div className="flex items-start gap-2 rounded-md border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
        <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
          info
        </span>
        <span>
          AI runs only when the server reports it available with pricing and a provider
          configured. Switch back to Local Color Key for offline, credit-free keying.
        </span>
      </div>
    </ToolPanel>
  );
}
