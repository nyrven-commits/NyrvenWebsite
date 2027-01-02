import { Link } from 'react-router-dom';
import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import {
  AI_ENHANCEMENT_MODELS,
  isEnhancementCombinationSupported,
  resolveEnhanceModelChoice,
  type AiEnhancementImageType,
  type AiEnhancementScale,
} from '@/services/ai';
import { formatFileSize } from '@/utils/backgroundCutoutClient';
import { ToolPanel, ToolSection } from '../ToolWorkspaceLayout';
import type { AiImageEnhancerController } from './useAiImageEnhancer';

interface AiImageEnhancerControlsProps {
  ai: AiImageEnhancerController;
  profile: ToolWorkspaceProfile;
  disabled: boolean;
}

const GATE_LABEL: Record<string, string> = {
  loading: 'Checking',
  available: 'Available',
  disabled: 'Disabled',
  pricing_not_configured: 'Pricing Not Configured',
  provider_not_configured: 'Provider Not Configured',
  provider_unavailable: 'Provider Unavailable',
  unsupported_input: 'Unsupported Input',
  model_unavailable: 'Model Unavailable',
  output_too_large: 'Output Too Large',
};

const IMAGE_TYPE_OPTIONS: Array<{
  id: AiEnhancementImageType;
  label: string;
  detail: string;
}> = [
  {
    id: 'photo',
    label: 'Photo / General Image',
    detail: 'Photographs, screenshots, and general imagery. Supports 2× and 4×.',
  },
  {
    id: 'illustration',
    label: 'Anime / Anime-style Illustration',
    detail: 'Anime and illustrated line art. Supports native 4× only.',
  },
];

const SCALE_OPTIONS: Array<{
  scale: AiEnhancementScale;
  title: string;
  description: string;
}> = [
  {
    scale: 2,
    title: '2× native',
    description: 'Doubles width and height. Approved for Photo / General Image only.',
  },
  {
    scale: 4,
    title: '4× native',
    description: 'Quadruples width and height with the photo or anime model for the selected type.',
  },
];

function modelFor(scale: AiEnhancementScale, imageType: AiEnhancementImageType): string {
  if (scale === 2) return AI_ENHANCEMENT_MODELS.scale2;
  return imageType === 'illustration'
    ? AI_ENHANCEMENT_MODELS.illustration4x
    : AI_ENHANCEMENT_MODELS.photo4x;
}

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

function failureHint(code: string): string | null {
  switch (code) {
    case 'AI_CONSENT_REQUIRED':
      return 'Accept the cloud processing disclosure to continue.';
    case 'AI_AUTH_REQUIRED':
      return 'Sign in to run AI image enhancement.';
    case 'AI_REQUEST_IN_PROGRESS':
      return 'A request with this key is still running. Retry reuses the same request key.';
    case 'AI_INVALID_BINARY':
      return 'The response failed output format or dimension checks. Retry reuses the same request key.';
    case 'AI_CLIENT_TIMEOUT':
    case 'AI_PROVIDER_TIMEOUT':
      return 'The request timed out. Failed runs are refunded by the server; retry is safe.';
    case 'AI_NETWORK_ERROR':
      return 'The network request failed. Retry reuses the same request key to avoid a duplicate charge.';
    case 'AI_PROVIDER_FAILED':
      return 'The inference provider failed. Failed runs are refunded by the server.';
    case 'AI_PROVIDER_OUTPUT_INVALID':
      return 'The provider returned invalid output. The run was refunded and no image is shown.';
    case 'INSUFFICIENT_CREDITS':
      return 'Credit reservation failed. The server did not start a job or charge credits.';
    case 'ENHANCEMENT_OUTPUT_TOO_LARGE':
      return 'The requested output exceeds the server limits. Choose a smaller image or scale.';
    case 'AI_INPUT_TOO_LARGE':
    case 'IMAGE_DIMENSIONS_TOO_LARGE':
      return 'Choose a smaller image that fits the AI input limits.';
    default:
      return null;
  }
}

export function AiImageEnhancerControls({
  ai,
  profile,
  disabled,
}: AiImageEnhancerControlsProps) {
  const { gate, capability, source, phase, receipt } = ai;
  const processing = phase === 'processing';
  const loadingFile = phase === 'loading';
  const busy = processing || loadingFile;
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
    ? 'Enhancing…'
    : loadingFile
      ? 'Reading image…'
      : phase === 'success'
        ? 'Enhance again (new charge)'
        : retrying
          ? 'Retry request'
          : profile.actionLabel || 'Enhance Image';

  let blockReason: string | null = null;
  if (disabled) blockReason = 'This tool is under maintenance.';
  else if (!source) blockReason = 'Add a PNG, JPEG, or WebP image to enable enhancement.';
  else if (gate.kind !== 'available') blockReason = gate.message;
  else if (!ai.signedIn) blockReason = 'Sign in to enable AI image enhancement.';
  else if (!ai.consent) blockReason = 'Accept the cloud processing disclosure to enable enhancement.';

  const sourceDims =
    gate.input
      ? `${gate.input.width} × ${gate.input.height} px`
      : source
        ? source.width > 0 && source.height > 0
          ? `${source.width} × ${source.height} px`
          : 'Unreadable dimensions'
        : 'No image';

  const predicted =
    gate.output && gate.output.width > 0
      ? `${gate.output.width} × ${gate.output.height} px`
      : '—';

  const limits = capability?.limits ?? null;
  const reportedInput = receipt
    ? `${receipt.metadata.inputWidth} × ${receipt.metadata.inputHeight} px`
    : null;
  const reportedOutput = receipt
    ? `${receipt.metadata.outputWidth} × ${receipt.metadata.outputHeight} px`
    : null;
  const inputChanged =
    Boolean(receipt && source) &&
    receipt !== null &&
    source !== null &&
    (receipt.metadata.inputWidth !== source.width ||
      receipt.metadata.inputHeight !== source.height);

  const failureText = ai.failure ? failureHint(ai.failure.code) : null;

  return (
    <ToolPanel>
      <ToolSection
        title="Image Enhancer"
        description="Cloud AI super-resolution with Real-ESRGAN at native 2× or 4×."
        action={
          <span className="inline-flex items-center gap-1 rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 font-label text-[10px] uppercase tracking-wider text-accent-cyan">
            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
              cloud
            </span>
            Cloud AI Processing
          </span>
        }
      >
        <div className="space-y-md">
          <div className="flex flex-wrap items-center gap-xs">
            <GateBadge kind={gate.kind} />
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
              Input up to {capability.limits.maxEdge}px edge /{' '}
              {(capability.limits.maxPixels / 1_000_000).toFixed(0)}MP ·{' '}
              {formatFileSize(capability.limits.maxInputBytes)} in ·{' '}
              {formatFileSize(capability.limits.maxOutputBytes)} out
            </p>
          ) : (
            <p className="font-mono text-[10px] leading-relaxed text-light-text-muted dark:text-dark-text-muted">
              Limits are loaded from the server capability.
            </p>
          )}

          <button
            type="button"
            onClick={ai.refreshCapabilities}
            disabled={ai.capabilityLoading}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-sm border border-light-border bg-light-surface px-md font-label text-[12px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 hover:text-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              refresh
            </span>
            {ai.capabilityLoading ? 'Checking availability…' : 'Refresh AI availability'}
          </button>

          {!ai.signedIn ? (
            <div className="flex items-start gap-2 rounded-sm border border-light-border bg-light-background/60 px-md py-2 text-[11.5px] leading-snug text-light-text-secondary dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-secondary">
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan"
                aria-hidden="true"
              >
                person
              </span>
              <span>
                AI requests need a signed-in account.{' '}
                <Link to="/login" className="font-medium text-accent-cyan hover:underline">
                  Sign in
                </Link>{' '}
                to continue.
              </span>
            </div>
          ) : null}
        </div>
      </ToolSection>

      <ToolSection
        title="Image type"
        description="Select the content type so the server picks the approved model."
      >
        <div className="space-y-md">
          <div className="grid grid-cols-1 gap-xs" role="group" aria-label="Image type">
            {IMAGE_TYPE_OPTIONS.map((option) => {
              const active = ai.imageType === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => ai.setImageType(option.id)}
                  className={`flex min-w-0 flex-col items-start gap-0.5 rounded-sm border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                    active
                      ? 'border-accent-cyan/60 bg-accent-cyan/15 text-accent-cyan'
                      : 'border-light-border bg-light-surface text-light-text-secondary hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
                  }`}
                >
                  <span className="font-label text-[12px] font-medium">{option.label}</span>
                  <span className="text-[10.5px] leading-snug opacity-80">{option.detail}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[10.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
            Anime / Anime-style Illustration has no approved 2× model. Selecting it switches the
            scale to 4× automatically.
          </p>
        </div>
      </ToolSection>

      <ToolSection
        title="Scale & model"
        description="Only the approved native scales and Real-ESRGAN models are offered."
      >
        <div className="grid grid-cols-1 gap-xs" role="group" aria-label="Scale and model">
          {SCALE_OPTIONS.map((option) => {
            const supported = isEnhancementCombinationSupported(option.scale, ai.imageType);
            const choice = resolveEnhanceModelChoice({
              scale: option.scale,
              imageType: ai.imageType,
              capability,
            });
            const active = ai.scale === option.scale;
            const model = modelFor(option.scale, ai.imageType);
            const availability = !supported
              ? 'Unavailable for Anime'
              : ai.capabilityLoading && !capability
                ? 'Checking server…'
                : choice.available
                  ? 'Available on server'
                  : 'Not advertised by server';
            return (
              <button
                key={option.scale}
                type="button"
                aria-pressed={active}
                disabled={!supported || disabled}
                onClick={() => ai.setScale(option.scale)}
                className={`flex min-w-0 flex-col items-start gap-1 rounded-sm border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-55 ${
                  active && supported
                    ? 'border-accent-cyan/60 bg-accent-cyan/15'
                    : 'border-light-border bg-light-surface hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface'
                }`}
              >
                <span className="flex w-full min-w-0 flex-wrap items-center justify-between gap-xs">
                  <span
                    className={`font-label text-[12px] font-medium ${
                      active && supported
                        ? 'text-accent-cyan'
                        : 'text-light-on-background dark:text-dark-primary'
                    }`}
                  >
                    {option.title}
                  </span>
                  <span
                    className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wide ${
                      !supported
                        ? 'border-spectral-orange/40 bg-spectral-orange/10 text-spectral-orange'
                        : choice.available
                          ? 'border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan'
                          : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background dark:text-dark-text-muted'
                    }`}
                  >
                    {availability}
                  </span>
                </span>
                <span className="break-all font-mono text-[10.5px] text-light-on-surface dark:text-dark-on-surface">
                  {model}
                </span>
                <span className="text-[10.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
                  {option.description}
                </span>
                {!supported ? (
                  <span className="text-[10.5px] leading-snug text-spectral-orange">
                    Choose 4× or switch to Photo / General Image.
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </ToolSection>

      <ToolSection
        title="Output format"
        description="Only formats reported by the server capability are shown."
      >
        {ai.supportedOutputFormats.length === 0 ? (
          <p className="text-[11.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
            {ai.capabilityLoading
              ? 'Loading output formats from the server capability…'
              : 'The server capability does not report a supported output format, so no format can be selected.'}
          </p>
        ) : (
          <div className="space-y-2">
            <div
              className="grid grid-cols-2 gap-xs"
              role="group"
              aria-label="Output format"
            >
              {ai.supportedOutputFormats.map((format) => {
                const active = ai.outputFormat === format;
                return (
                  <button
                    key={format}
                    type="button"
                    aria-pressed={active}
                    disabled={disabled}
                    onClick={() => ai.setOutputFormat(format)}
                    className={`inline-flex h-9 items-center justify-center rounded-sm border px-2 font-label text-[11.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 ${
                      active
                        ? 'border-accent-cyan/60 bg-accent-cyan/15 font-medium text-accent-cyan'
                        : 'border-light-border bg-light-surface text-light-text-secondary hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
                    }`}
                  >
                    {format === 'png' ? 'PNG (Lossless)' : 'WebP (Smaller)'}
                  </button>
                );
              })}
            </div>
            <p className="text-[10.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
              {ai.supportedOutputFormats.length === 1
                ? `Only ${ai.supportedOutputFormats[0].toUpperCase()} output is supported by the current server capability.`
                : 'PNG and WebP are supported by the current server capability.'}
            </p>
          </div>
        )}
      </ToolSection>

      <ToolSection
        title="Output preflight"
        description="Calculated from your image header and the server limits before any request is sent."
      >
        <div className="divide-y divide-light-border font-mono text-[11px] dark:divide-dark-border">
          {[
            ['Original', sourceDims],
            ['Requested scale', `${ai.scale}×`],
            ['Predicted output', predicted],
            [
              'Actual input',
              reportedInput ?? (source ? 'Uploaded as-is (no local resize)' : '—'),
            ],
            ['Actual output', reportedOutput ?? '—'],
            [
              'Server limits',
              limits
                ? `${limits.maxEdge}px edge · ${(limits.maxPixels / 1_000_000).toFixed(0)}MP · ${formatFileSize(limits.maxOutputBytes)} out`
                : 'Loaded from server capability',
            ],
          ].map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-md py-1.5">
              <span className="shrink-0 text-light-text-muted dark:text-dark-text-muted">
                {label}
              </span>
              <span className="min-w-0 break-words text-right text-light-on-surface dark:text-dark-on-surface">
                {value}
              </span>
            </div>
          ))}
        </div>
        {gate.output && !gate.output.withinLimits ? (
          <p className="mt-2 text-[11px] leading-snug text-spectral-orange">{gate.output.message}</p>
        ) : null}
        {inputChanged && receipt ? (
          <p className="mt-2 text-[10.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
            The backend reported processing dimensions of {receipt.metadata.inputWidth} ×{' '}
            {receipt.metadata.inputHeight} px, while the source header is {source?.width} ×{' '}
            {source?.height} px. No local canvas downscaling is applied by this page.
          </p>
        ) : null}
      </ToolSection>

      <ToolSection
        title="Cloud processing disclosure"
        description="Required once before your first AI enhancement on this browser."
      >
        <div className="space-y-md">
          <div className="flex items-start gap-2 rounded-sm border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-secondary dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-secondary">
            <span
              className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan"
              aria-hidden="true"
            >
              cloud_upload
            </span>
            <div className="space-y-1.5">
              <p>
                Pressing Enhance uploads your original image bytes to the NYRVEN backend and to
                NYRVEN&apos;s configured inference provider for super-resolution processing. Nothing
                is uploaded until you consent and press the button.
              </p>
              <p>
                The backend stores the operation record and enhanced output so retries and your
                credit receipt stay accurate. Credits are reserved per request as shown on the
                receipt; failed runs are refunded by the server.
              </p>
              <p>
                Only submit images you are permitted to share with a third-party AI provider. This
                consent is stored separately for Image Enhancer and is not shared with Background
                Remover or any other AI tool.
              </p>
            </div>
          </div>

          <label
            htmlFor="ai-enhance-consent-toggle"
            className={`flex cursor-pointer items-start gap-sm rounded-md border px-3 py-2.5 transition-colors ${
              ai.consent
                ? 'border-accent-cyan/45 bg-accent-cyan/[0.06] dark:bg-accent-cyan/[0.08]'
                : 'border-light-border bg-light-background hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated'
            }`}
          >
            <input
              id="ai-enhance-consent-toggle"
              type="checkbox"
              checked={Boolean(ai.consent)}
              onChange={(event) =>
                event.target.checked ? ai.acceptConsent() : ai.withdrawConsent()
              }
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

      <ToolSection
        title="What to expect"
        description="AI super-resolution estimates detail; it does not recover lost information."
      >
        <ul className="list-disc space-y-1.5 pl-4 text-[11.5px] leading-snug text-light-text-secondary dark:text-dark-text-secondary">
          <li>
            AI super-resolution estimates plausible detail that was not captured in the source; it
            does not restore missing information.
          </li>
          <li>
            Expect possible artificial texture, over-sharpened edges, altered small text or facial
            details, and amplified compression artifacts.
          </li>
          <li>
            Severely blurred or very low-resolution images often produce poor results.
          </li>
          <li>
            No automatic face reconstruction or identity alteration is performed.
          </li>
          <li>
            No local sharpening, Lanczos resampling, or canvas resizing is presented as AI output.
          </li>
        </ul>
      </ToolSection>

      <ToolSection
        title="Run AI enhancement"
        description="Sends the original image once and charges the credit cost returned by the server."
      >
        <div className="space-y-md">
          {phase === 'error' && ai.failure ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-sm border border-error/35 bg-error/10 px-md py-2.5 text-[11.5px] leading-snug text-error"
            >
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]"
                aria-hidden="true"
              >
                error
              </span>
              <div className="min-w-0 space-y-1">
                <p className="font-medium">{ai.failure.message}</p>
                {failureText ? <p>{failureText}</p> : null}
                <p className="font-mono text-[10px] opacity-80">
                  {ai.failure.code}
                  {ai.failure.requestId ? ` · req ${ai.failure.requestId}` : ''}
                  {ai.failure.retryable ? ' · retryable' : ''}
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

          {!canRun && !processing && blockReason ? (
            <p className="text-center font-mono text-[10.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
              {blockReason}
            </p>
          ) : null}

          {processing ? (
            <p className="text-center font-mono text-[10.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
              Waiting for the inference provider. Cancelling keeps the same request key for a safe
              retry.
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
        <span
          className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan"
          aria-hidden="true"
        >
          info
        </span>
        <span>
          Enhancement runs only when the server reports it available with pricing and a provider
          configured. Failed runs are refunded by the server and the wallet is re-read after every
          attempt.
        </span>
      </div>
    </ToolPanel>
  );
}
