import { useEffect, useMemo, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import { buildDefaultSettingValues, type ToolWorkspaceProfile } from '@/data/toolPresets';
import { type SettingValues } from '@/utils/toolProcessors';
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

export function BackgroundEraserWorkspace({
  profile,
  availability,
}: BackgroundEraserWorkspaceProps) {
  const { pushToast } = useToast();
  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState<SettingValues>(defaults);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Workspace tool controls (UI stage — logic deferred)
  const [toolMode, setToolMode] = useState<EraserMode>('erase');
  const [brushSize, setBrushSize] = useState(32);
  const [hardness, setHardness] = useState(70);
  const [tolerance, setTolerance] = useState(28);
  const [zoom, setZoom] = useState('100');
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker');
  const [strokeCount, setStrokeCount] = useState(0);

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
    setStrokeCount(0);
  };

  const clearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setStrokeCount(0);
  };

  const backdropStyle =
    backdrop === 'checker'
      ? {
          backgroundImage:
            'linear-gradient(45deg, rgba(126,134,146,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,0.22) 75%)',
          backgroundSize: '18px 18px',
          backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
        }
      : backdrop === 'dark'
        ? { backgroundColor: '#0A0C10' }
        : backdrop === 'light'
          ? { backgroundColor: '#F4F5F7' }
          : { backgroundColor: '#FF2F9D' };

  const controls = (
    <ToolPanel>
      {/* Brush Mode Toolbar */}
      <ToolSection title="Brush mode" description="Choose the eraser interaction.">
        <div className="grid grid-cols-1 gap-xs" role="group" aria-label="Eraser mode">
          {MODE_OPTIONS.map(([id, icon, label]) => {
            const active = toolMode === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setToolMode(id)}
                className={`inline-flex h-9 w-full items-center gap-2 rounded-sm border px-3 font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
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
            disabled={strokeCount === 0}
            onClick={() => setStrokeCount((c) => Math.max(0, c - 1))}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-sm border border-light-border bg-light-surface px-2.5 font-label text-[11.5px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              undo
            </span>
            <span>Undo</span>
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

      {/* Brush & Magic Controls */}
      <ToolSection title="Brush & selection" description="Adjust brush geometry, tolerance and canvas backdrop.">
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
            <ToolRangeSlider id="eraser-size" min={4} max={180} step={2} value={brushSize} unit="px" onChange={setBrushSize} />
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
            <ToolRangeSlider id="eraser-hardness" min={0} max={100} step={5} value={hardness} unit="%" onChange={setHardness} />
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
            <ToolRangeSlider id="eraser-tolerance" min={1} max={100} step={1} value={tolerance} unit="%" onChange={setTolerance} />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="eraser-zoom"
              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
            >
              Preview zoom
            </label>
            <ToolSelect
              id="eraser-zoom"
              value={zoom}
              onChange={setZoom}
              options={[
                { label: '75%', value: '75' },
                { label: '100% (Fit)', value: '100' },
                { label: '150%', value: '150' },
                { label: '200%', value: '200' },
              ]}
            />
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
          </div>
        </div>
      </ToolSection>

      {/* Export Options */}
      <AdvancedSettingsPanel
        fields={profile.fields}
        values={settings}
        defaults={defaults}
        onChange={(k, v) => setSettings((prev) => ({ ...prev, [k]: v }))}
        onReset={() => setSettings(defaults)}
        defaultOpen={false}
        compact
        title="Export options"
      />

      {/* Run & mask summary */}
      <ToolSection
        title="Mask summary"
        action={
          <span className="inline-flex items-center gap-1.5 rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-label text-[10px] uppercase tracking-wider text-accent-cyan">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
            Workspace UI
          </span>
        }
      >
        <div className="divide-y divide-light-border font-mono text-[11px] dark:divide-dark-border">
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Mode</span>
            <span className="capitalize text-light-on-surface dark:text-dark-on-surface">{toolMode}</span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Brush size</span>
            <span className="tabular-nums text-accent-cyan">{brushSize} px</span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Hardness / Tol.</span>
            <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {hardness}% / {tolerance}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-sm py-2">
            <span className="text-light-text-muted dark:text-dark-text-muted">Export</span>
            <span className="uppercase text-light-on-surface dark:text-dark-on-surface">
              {String(settings.outputFormat || 'png')}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={!file || availability === 'MAINTENANCE'}
          onClick={() =>
            pushToast({
              title: 'Workspace ready',
              description: 'Interactive erasing and PNG cutout export will be wired in the logic step.',
              variant: 'info',
            })
          }
          className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-light-primary px-lg font-label text-[13.5px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            auto_awesome
          </span>
          <span>{profile.actionLabel || 'Process'}</span>
        </button>
      </ToolSection>

      <div className="flex items-start gap-2 rounded-md border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
        <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
          shield
        </span>
        <span>
          Files stay strictly on your device. The eraser canvas runs locally with zero upload.
        </span>
      </div>
    </ToolPanel>
  );

  const workspace = (
    <div className="flex min-w-0 flex-col gap-lg">
      <ToolSection title="Canvas preview" description="Manual brushing or magic color removal preview.">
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
                        ink_eraser
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-md border border-light-border bg-light-background px-2.5 py-1.5 font-mono text-[11px] font-medium dark:border-dark-border dark:bg-dark-surface">
                      <span className="text-light-on-background dark:text-dark-primary">IMAGE</span>
                      <span className="material-symbols-outlined text-[14px] text-accent-cyan" aria-hidden="true">
                        east
                      </span>
                      <span className="text-accent-cyan">PNG MASK</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="font-title-lg font-semibold text-light-on-background dark:text-dark-primary">
                      Drop an image to open the eraser canvas
                    </p>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Supports PNG, JPG, and WebP for manual brushing or magic color removal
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
                    Workspace stage
                  </span>
                </div>
              </>
            }
          />
        ) : (
          <>
            <FileInfo name={file.name} size={file.size} onRemove={clearFile} />

            <div
              className="relative flex min-h-[380px] items-center justify-center overflow-auto rounded-md border border-light-border-strong p-lg dark:border-dark-border-strong"
              style={backdropStyle}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={file.name}
                  style={{ transform: `scale(${Number(zoom) / 100})` }}
                  className="max-h-[360px] rounded shadow-lg transition-transform duration-150"
                />
              ) : null}
              <span className="pointer-events-none absolute bottom-3 left-3 rounded-sm border border-accent-cyan/40 bg-[#08090B]/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-accent-cyan backdrop-blur-sm">
                Canvas eraser engine plugs in next phase
              </span>
            </div>
          </>
        )}
      </ToolSection>
    </div>
  );

  return <ToolWorkspaceLayout controls={controls} workspace={workspace} stickyControls />;
}
