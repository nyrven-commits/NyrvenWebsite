import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import { buildDefaultSettingValues, type ToolWorkspaceProfile } from '@/data/toolPresets';
import { type SettingValues } from '@/utils/toolProcessors';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';
import { ToolRangeSlider } from './ToolControls';
import {
  FileDropZone,
  FileInfo,
  ToolSection,
  ToolCard,
} from '@/components/tools';

interface ImageEnhancerWorkspaceProps {
  slug: string;
  name: string;
  profile: ToolWorkspaceProfile;
  availability: string;
}

const UPSCALE_OPTIONS = [
  { value: '1x', factor: 1, label: '1×', tag: 'Enhance', detail: 'Denoise & sharpen' },
  { value: '2x', factor: 2, label: '2×', tag: 'HD', detail: 'Double dimensions' },
  { value: '4x', factor: 4, label: '4×', tag: 'UHD', detail: 'Super-resolution' },
  { value: '6x', factor: 6, label: '6×', tag: 'High', detail: 'High-detail scale' },
  { value: '8x', factor: 8, label: '8×', tag: 'Ultra', detail: 'Print-ready output' },
  { value: '12x', factor: 12, label: '12×', tag: 'Extreme', detail: 'Poster scale' },
  { value: '16x', factor: 16, label: '16×', tag: 'Max', detail: 'Maximum upscale' },
] as const;

const PROFILE_LABELS: Record<string, string> = {
  auto: 'Auto Detect',
  photo: 'Photo / Realistic',
  art: 'Illustration / Anime',
  text: 'Text & Documents',
};

export function ImageEnhancerWorkspace({
  slug,
  name,
  profile,
  availability,
}: ImageEnhancerWorkspaceProps) {
  const { pushToast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState<SettingValues>(defaults);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [compare, setCompare] = useState(50);

  useEffect(() => {
    setSettings(buildDefaultSettingValues(profile.fields));
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setDims(null);
    setCompare(50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, profile.fields]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = (list: FileList | null) => {
    const incoming = list?.[0];
    if (!incoming) return;
    if (incoming.size > profile.maxSizeMb * 1024 * 1024) {
      pushToast({ title: `${incoming.name} exceeds ${profile.maxSizeMb} MB limit`, variant: 'warning' });
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(incoming);
    setPreviewUrl(URL.createObjectURL(incoming));
    setDims(null);
    setCompare(50);
  };

  const clearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setDims(null);
    setCompare(50);
  };

  const activeScale =
    UPSCALE_OPTIONS.find((o) => o.value === String(settings.upscaleFactor)) ?? UPSCALE_OPTIONS[1];

  const customCount = useMemo(() => {
    let count = 0;
    for (const f of profile.fields) {
      const cur = settings[f.key];
      const def = defaults[f.key];
      if (Array.isArray(cur) && Array.isArray(def)) {
        if (cur.length !== def.length || cur.some((v, i) => v !== def[i])) count += 1;
      } else if (cur !== def) {
        count += 1;
      }
    }
    return count;
  }, [profile.fields, settings, defaults]);

  const outputDims = dims
    ? { w: dims.w * activeScale.factor, h: dims.h * activeScale.factor }
    : null;
  const outputMegapixels = outputDims ? (outputDims.w * outputDims.h) / 1_000_000 : null;

  const sharpenValue = Number(settings.sharpenStrength) || 0;
  const afterFilter = `contrast(${(1 + sharpenValue / 400).toFixed(3)}) saturate(${
    settings.colorEnhance ? '1.14' : '1'
  }) brightness(${settings.colorEnhance ? '1.03' : '1'})`;

  const checkerStyle = {
    backgroundImage:
      'linear-gradient(45deg, rgba(126,134,146,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,0.16) 75%)',
    backgroundSize: '20px 20px',
    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
  };

  return (
    <div className="grid grid-cols-1 items-start gap-lg lg:grid-cols-12">
      {/* LEFT MAIN WORKBENCH */}
      <div className="space-y-lg lg:col-span-8 min-w-0">
        <input
          ref={inputRef}
          type="file"
          accept={profile.accept}
          onChange={(e) => {
            handleFile(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* Preview stage */}
        <ToolSection>
          {!file ? (
            <FileDropZone
              accept={profile.accept}
              maxSizeMb={profile.maxSizeMb}
              disabled={false}
              buttonLabel="Choose image"
              onFile={(f) => {
                const dt = new DataTransfer();
                dt.items.add(f);
                handleFile(dt.files);
              }}
              placeholder={
                <>
                  <div className="flex flex-col items-center justify-center gap-sm">
                    <div className="flex items-center gap-sm">
                      <div className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border-strong bg-light-background shadow-sm dark:border-dark-border-strong dark:bg-dark-surface">
                        <span className="material-symbols-outlined text-[24px] text-accent-cyan" aria-hidden="true">
                          auto_awesome
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-md border border-light-border bg-light-background px-2.5 py-1.5 font-mono text-[11px] font-medium dark:border-dark-border dark:bg-dark-surface">
                        <span className="text-light-on-background dark:text-dark-primary">1×</span>
                        <span className="material-symbols-outlined text-[14px] text-accent-cyan" aria-hidden="true">
                          east
                        </span>
                        <span className="text-accent-cyan">16×</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="font-title-lg font-semibold text-light-on-background dark:text-dark-primary">
                        Drop an image to enhance & upscale
                      </p>
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        Denoise, restore detail, and upscale up to 16× — from 1× enhancement to poster-scale 16×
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
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                        photo_size_select_large
                      </span>
                      1× – 16× Upscale
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" />
                      Browser workspace
                    </span>
                  </div>
                </>
              }
            />
          ) : (
            <>
              <FileInfo name={file.name} size={file.size} dims={dims} onRemove={clearFile} />

              {/* Before / After Compare Stage */}
              <div
                className="relative min-h-[320px] items-center justify-center overflow-hidden rounded-md border border-light-border-strong p-lg dark:border-dark-border-strong"
                style={checkerStyle}
              >
                {previewUrl ? (
                  <div className="relative max-h-[380px] overflow-hidden rounded-md shadow-[0_18px_40px_-16px_rgba(0,0,0,0.6)]">
                    <img
                      src={previewUrl}
                      alt="Original preview"
                      onLoad={(e) =>
                        setDims({
                          w: e.currentTarget.naturalWidth,
                          h: e.currentTarget.naturalHeight,
                        })
                      }
                      className="block max-h-[380px] w-auto max-w-full object-contain"
                    />
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 0 0 ${compare}%)` }}
                    >
                      <img
                        src={previewUrl}
                        alt="Enhanced preview"
                        style={{ filter: afterFilter }}
                        className="h-full w-full object-contain"
                      />
                    </div>

                    {/* Divider Handle */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-[2px] bg-accent-cyan/90 shadow-[0_0_12px_rgba(54,215,232,0.65)]"
                      style={{ left: `${compare}%` }}
                    >
                      <span className="absolute left-1/2 top-1/2 inline-flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-accent-cyan bg-[#0B0E13]/95 text-accent-cyan shadow-lg">
                        <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
                      </span>
                    </div>

                    <span className="pointer-events-none absolute left-3 top-3 rounded-sm border border-white/15 bg-[#08090B]/75 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white/85 backdrop-blur-sm">
                      Before · 1×
                    </span>
                    <span className="pointer-events-none absolute right-3 top-3 rounded-sm border border-accent-cyan/40 bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-accent-cyan backdrop-blur-sm">
                      After · {activeScale.label}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Compare Split Control */}
              <div className="grid grid-cols-1 items-center gap-md sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="enhancer-compare"
                      className="font-label text-label-md font-medium text-light-text-secondary dark:text-dark-text-secondary"
                    >
                      Comparison Split
                    </label>
                    <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-accent-cyan">
                      {compare}% before
                    </span>
                  </div>
                  <ToolRangeSlider
                    id="enhancer-compare"
                    min={0}
                    max={100}
                    step={1}
                    value={compare}
                    unit="%"
                    onChange={setCompare}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:col-span-5">
                  <ToolCard title="Output Size">
                    {outputDims ? `${outputDims.w} × ${outputDims.h}` : 'Awaiting image'}
                  </ToolCard>
                  <ToolCard title="Upscale">
                    {activeScale.label}
                    {outputMegapixels !== null ? ` · ${outputMegapixels.toFixed(1)} MP` : ''}
                  </ToolCard>
                </div>
              </div>
            </>
          )}
        </ToolSection>

        {/* Upscale factor selector */}
        <ToolSection title="Upscale factor" description="Select the output resolution scale.">
          <div
            role="group"
            aria-label="Upscale factor"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7"
          >
            {UPSCALE_OPTIONS.map((opt) => {
              const active = opt.value === activeScale.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      upscaleFactor: opt.value,
                    }))
                  }
                  className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                    active
                      ? 'border-accent-cyan bg-accent-cyan/10 text-accent-cyan shadow-sm'
                      : 'border-light-border bg-light-surface hover:border-accent-cyan/40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-surface dark:hover:border-accent-cyan/40'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`font-title-md font-semibold leading-none tabular-nums ${
                        active ? 'text-accent-cyan' : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span
                      className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                        active
                          ? 'border-accent-cyan/45 bg-accent-cyan/15 text-accent-cyan'
                          : 'border-light-border text-light-text-muted dark:border-dark-border dark:text-dark-text-muted'
                      }`}
                    >
                      {opt.tag}
                    </span>
                  </div>
                  <span className="font-body text-body-xs text-light-text-muted dark:text-dark-text-muted leading-tight">
                    {opt.detail}
                  </span>
                </button>
              );
            })}
          </div>
        </ToolSection>

        {/* Enhancement settings */}
        <AdvancedSettingsPanel
          fields={profile.fields}
          values={settings}
          defaults={defaults}
          onChange={(k, v) => setSettings((prev) => ({ ...prev, [k]: v }))}
          onReset={() => setSettings(defaults)}
          defaultOpen={false}
          title="Enhancement Settings"
          previewLabel="Pipeline Spec"
          previewHideLabel="Hide Spec"
          previewTitle="Output Pipeline Spec"
        />

        <div className="space-y-sm border-t border-light-border p-xl dark:border-dark-border">
          <button
            type="button"
            disabled={!file || availability === 'MAINTENANCE'}
            onClick={() =>
              pushToast({
                title: `${name} workspace ready`,
                description: `${activeScale.label} upscale profile staged. Super-resolution logic will be connected in the next step.`,
                variant: 'info',
              })
            }
            className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-light-primary px-xl font-label text-label-lg text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              auto_awesome
            </span>
            <span>{profile.actionLabel}</span>
          </button>

          <div className="flex items-center justify-center gap-2 pt-1 font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
            <span>1×</span>
            <span className="h-px w-4 bg-light-border-strong dark:bg-dark-border-strong" aria-hidden="true" />
            <span>2×</span>
            <span className="h-px w-4 bg-light-border-strong dark:bg-dark-border-strong" aria-hidden="true" />
            <span>4×</span>
            <span className="h-px w-4 bg-light-border-strong dark:bg-dark-border-strong" aria-hidden="true" />
            <span>6×</span>
            <span className="h-px w-4 bg-light-border-strong dark:bg-dark-border-strong" aria-hidden="true" />
            <span>8×</span>
            <span className="h-px w-4 bg-light-border-strong dark:bg-dark-border-strong" aria-hidden="true" />
            <span>12×</span>
            <span className="h-px w-4 bg-light-border-strong dark:bg-dark-border-strong" aria-hidden="true" />
            <span className="text-accent-cyan">16×</span>
          </div>
        </div>

        <div className="flex items-start gap-2 border-t border-light-border bg-light-background/50 p-xl text-body-xs leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
          <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
            auto_awesome
          </span>
          <span>
            UI workspace stage. The preview simulates sharpening & color; the 1×–16× super-resolution
            pipeline configured for {profile.engineLabel} connects next.
          </span>
        </div>
      </div>

      {/* RIGHT STICKY SUMMARY RAIL */}
      <aside className="lg:sticky lg:top-[78px] lg:col-span-4 min-w-0">
        <div className="overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
          <div className="flex items-center justify-between gap-sm border-b border-light-border px-xl py-md dark:border-dark-border">
            <span className="font-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
              Enhancement Summary
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" />
              Browser workspace
            </span>
          </div>

          <div className="divide-y divide-light-border px-xl font-mono text-[11px] dark:divide-dark-border">
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Upscale</span>
              <span className="tabular-nums text-accent-cyan">{activeScale.label}</span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Source</span>
              <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {dims ? `${dims.w} × ${dims.h} px` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Output</span>
              <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {outputDims ? `${outputDims.w} × ${outputDims.h} px` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Profile</span>
              <span className="text-light-on-surface dark:text-dark-on-surface">
                {PROFILE_LABELS[String(settings.enhanceProfile)] ?? 'Auto Detect'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Denoise / Sharpen</span>
              <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {String(settings.denoiseStrength)}% / {String(settings.sharpenStrength)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Output Format</span>
              <span className="uppercase text-light-on-surface dark:text-dark-on-surface">
                {String(settings.outputFormat || 'png')}
                {settings.outputFormat !== 'png' ? ` · ${String(settings.quality)}%` : ' · lossless'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Overrides</span>
              <span
                className={`tabular-nums ${
                  customCount > 0
                    ? 'text-accent-cyan'
                    : 'text-light-text-secondary dark:text-dark-text-secondary'
                }`}
              >
                {customCount} custom
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2 border-t border-light-border bg-light-background/50 p-xl text-body-xs leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
              shield
            </span>
            <span>
              Files stay strictly on your device. Conversion executes locally with zero upload.
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
