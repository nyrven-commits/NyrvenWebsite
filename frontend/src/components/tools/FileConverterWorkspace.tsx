import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import { buildDefaultSettingValues, type ToolWorkspaceProfile } from '@/data/toolPresets';
import {
  buildEngineCommandPreview,
  formatBytes,
  processImageInBrowser,
  type SettingValues,
} from '@/utils/toolProcessors';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';

interface QueuedFile {
  id: string;
  file: File;
  previewUrl?: string;
  status: 'ready' | 'processing' | 'done' | 'queued' | 'error';
  error?: string;
  outputUrl?: string;
  outputExt?: string;
  outputSize?: number;
  outputDims?: string;
  palette?: string[];
}

interface FileConverterWorkspaceProps {
  slug: string;
  name: string;
  profile: ToolWorkspaceProfile;
  availability: string;
}

export function FileConverterWorkspace({
  slug,
  name,
  profile,
  availability,
}: FileConverterWorkspaceProps) {
  const { pushToast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState<SettingValues>(defaults);
  const [items, setItems] = useState<QueuedFile[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [showRailSpec, setShowRailSpec] = useState(false);

  useEffect(() => {
    setSettings(buildDefaultSettingValues(profile.fields));
    setItems((prev) => {
      prev.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.outputUrl) URL.revokeObjectURL(p.outputUrl);
      });
      return [];
    });
  }, [slug, profile.fields]);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    return () => {
      itemsRef.current.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.outputUrl) URL.revokeObjectURL(p.outputUrl);
      });
    };
  }, []);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const maxBytes = profile.maxSizeMb * 1024 * 1024;
    const incoming: QueuedFile[] = [];
    Array.from(fileList).forEach((file) => {
      if (file.size > maxBytes) {
        pushToast({
          title: `${file.name} exceeds ${profile.maxSizeMb} MB limit`,
          variant: 'warning',
        });
        return;
      }
      const isImg = file.type.startsWith('image/');
      incoming.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: isImg ? URL.createObjectURL(file) : undefined,
        status: 'ready',
      });
    });
    if (incoming.length === 0) return;
    setItems((prev) => (profile.multiple ? [...prev, ...incoming] : [...incoming.slice(0, 1)]));
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    setItems((prev) => {
      prev.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.outputUrl) URL.revokeObjectURL(p.outputUrl);
      });
      return [];
    });
  };

  const commandPreview = useMemo(
    () =>
      buildEngineCommandPreview(
        profile.family,
        profile.targetFormat,
        settings,
        items[0]?.file.name || `sample.${(profile.sourceFormat || 'file').toLowerCase()}`,
      ),
    [profile.family, profile.targetFormat, profile.sourceFormat, settings, items],
  );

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

  const totalInputBytes = useMemo(() => items.reduce((sum, i) => sum + i.file.size, 0), [items]);
  const totalOutputBytes = useMemo(
    () => items.reduce((sum, i) => sum + (i.status === 'done' ? i.outputSize ?? 0 : 0), 0),
    [items],
  );

  const handleRun = async () => {
    if (items.length === 0 || processing) return;
    setProcessing(true);

    try {
      for (const item of items) {
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, status: 'processing', error: undefined } : row)),
        );

        if (profile.family === 'image' && profile.mode === 'browser') {
          try {
            const out = await processImageInBrowser(
              item.file,
              profile.targetFormat,
              settings,
              profile.specialKind === 'palette',
              profile.specialKind === 'favicon',
            );
            setItems((prev) =>
              prev.map((row) => {
                if (row.id !== item.id) return row;
                if (row.outputUrl) URL.revokeObjectURL(row.outputUrl);
                return {
                  ...row,
                  status: 'done',
                  outputUrl: out.url,
                  outputExt: out.ext,
                  outputSize: out.blob.size,
                  outputDims: `${out.width}×${out.height}`,
                  palette: out.palette,
                };
              }),
            );
          } catch (err) {
            setItems((prev) =>
              prev.map((row) =>
                row.id === item.id
                  ? {
                      ...row,
                      status: 'error',
                      error: err instanceof Error ? err.message : 'Conversion failed.',
                    }
                  : row,
              ),
            );
          }
        } else {
          const specBlob = new Blob([commandPreview], { type: 'text/plain;charset=utf-8' });
          const specUrl = URL.createObjectURL(specBlob);
          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id
                ? {
                    ...row,
                    status: 'queued',
                    outputUrl: specUrl,
                    outputExt: profile.family === 'video' || profile.family === 'audio' ? 'ffmpeg.txt' : 'spec.json',
                    outputSize: specBlob.size,
                  }
                : row,
            ),
          );
        }
      }

      if (profile.family === 'image' && profile.mode === 'browser') {
        pushToast({ title: `${name} completed locally in your browser`, variant: 'success' });
      } else {
        pushToast({
          title: 'Conversion profile & settings prepared',
          description: `${profile.engineLabel} server runner executes in production.`,
          variant: 'info',
        });
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleDownloadItem = (item: QueuedFile) => {
    if (!item.outputUrl) return;
    const base = item.file.name.replace(/\.[^.]+$/, '') || 'output';
    const suffix = typeof settings.filenameSuffix === 'string' ? settings.filenameSuffix.trim() : '';
    const ext = item.outputExt || 'bin';
    const a = document.createElement('a');
    a.href = item.outputUrl;
    a.download = `${base}${suffix}.${ext}`;
    a.click();
  };

  const completedBrowserItems = items.filter((i) => i.status === 'done' && i.outputUrl);
  const doneCount = items.filter((i) => i.status === 'done' || i.status === 'queued').length;

  return (
    <div className="grid grid-cols-1 items-start gap-lg lg:grid-cols-12">
      {/* LEFT MAIN WORKBENCH (Upload + Queue + Advanced Settings) */}
      <div className="space-y-lg lg:col-span-8">
        <input
          ref={inputRef}
          type="file"
          accept={profile.accept}
          multiple={profile.multiple}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* DESIGNED UPLOAD STAGE */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (items.length === 0) inputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && items.length === 0) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            addFiles(e.dataTransfer.files);
          }}
          className={`hero-grid-bg relative overflow-hidden rounded-lg border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
            dragActive
              ? 'border-accent-cyan bg-accent-cyan/[0.06] shadow-[0_0_0_3px_rgba(54,215,232,0.14)]'
              : items.length === 0
                ? 'cursor-pointer border-dashed border-light-border-strong bg-light-surface hover:border-accent-cyan/60 dark:border-dark-border-strong dark:bg-[#0D1016] dark:hover:border-accent-cyan/50'
                : 'border-light-border bg-light-surface dark:border-dark-border dark:bg-[#0D1016]'
          }`}
        >
          {/* Corner registration reticle marks */}
          <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 rounded-tl-sm border-l-2 border-t-2 border-accent-cyan/45" />
          <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 rounded-tr-sm border-r-2 border-t-2 border-accent-cyan/45" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 rounded-bl-sm border-b-2 border-l-2 border-accent-cyan/45" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 rounded-br-sm border-b-2 border-r-2 border-accent-cyan/45" />

          {items.length === 0 ? (
            <div className="relative z-10 flex flex-col items-center justify-center gap-md px-xl py-2xl text-center sm:py-3xl">
              {/* Format Transfer Graphic */}
              <div className="flex items-center gap-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border-strong bg-light-background shadow-sm dark:border-dark-border-strong dark:bg-dark-surface">
                  <span className="material-symbols-outlined text-[24px] text-accent-cyan" aria-hidden="true">
                    {dragActive ? 'downloading' : 'cloud_upload'}
                  </span>
                </div>
                {profile.sourceFormat && profile.targetFormat ? (
                  <div className="flex items-center gap-1.5 rounded-md border border-light-border bg-light-background px-2.5 py-1.5 font-mono text-[11px] font-medium dark:border-dark-border dark:bg-dark-surface">
                    <span className="text-light-on-background dark:text-dark-primary">{profile.sourceFormat}</span>
                    <span className="material-symbols-outlined text-[14px] text-accent-cyan" aria-hidden="true">
                      east
                    </span>
                    <span className="text-accent-cyan">{profile.targetFormat}</span>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1">
                <p className="font-headline text-[17px] font-semibold text-light-on-background dark:text-dark-primary">
                  {dragActive ? 'Drop your files here' : `Drop ${profile.acceptLabel.toLowerCase()} here`}
                </p>
                <p className="font-body text-[13px] text-light-text-secondary dark:text-dark-text-secondary">
                  or click anywhere in this area to browse from your device
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                className="nyrven-primary-btn inline-flex h-10 items-center gap-2 rounded-md bg-light-primary px-xl font-label text-label-md text-light-on-primary shadow-sm dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  folder_open
                </span>
                <span>Browse Files</span>
              </button>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                    hard_drive
                  </span>
                  Max {profile.maxSizeMb} MB
                </span>
                {profile.multiple ? (
                  <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      layers
                    </span>
                    Batch Ready
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      profile.mode === 'browser' ? 'bg-spectral-green' : 'bg-accent-cyan'
                    }`}
                  />
                  {profile.mode === 'browser' ? 'Zero Upload' : 'Managed Engine'}
                </span>
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-md px-lg py-md">
              <div className="flex items-center gap-sm">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    inventory_2
                  </span>
                </span>
                <div>
                  <div className="font-headline text-[14px] font-semibold text-light-on-background dark:text-dark-primary">
                    {items.length} file{items.length === 1 ? '' : 's'} ready
                  </div>
                  <div className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                    {formatBytes(totalInputBytes)} total · Drop more to append
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded border border-light-border-strong bg-light-background px-3 font-label text-[12px] text-light-on-background transition-colors hover:border-accent-cyan/60 hover:text-accent-cyan dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-primary"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    add
                  </span>
                  <span>Add Files</span>
                </button>
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex h-8 items-center gap-1 rounded border border-light-border bg-light-background px-2.5 font-mono text-[11px] text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    delete_sweep
                  </span>
                  <span>Clear</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* QUEUED FILE ROWS */}
        {items.length > 0 ? (
          <div className="divide-y divide-light-border overflow-hidden rounded-lg border border-light-border bg-light-surface dark:divide-dark-border dark:border-dark-border dark:bg-dark-surface">
            {items.map((item) => {
              const savings =
                item.outputSize && item.file.size > 0 && item.status === 'done'
                  ? Math.round(((item.file.size - item.outputSize) / item.file.size) * 100)
                  : null;
              const extBadge = item.file.name.includes('.')
                ? item.file.name.split('.').pop()?.toUpperCase().slice(0, 5)
                : profile.sourceFormat || 'FILE';

              return (
                <div key={item.id} className="space-y-sm px-lg py-md transition-colors hover:bg-light-surface-raised/60 dark:hover:bg-white/[0.02]">
                  <div className="flex flex-wrap items-center justify-between gap-md">
                    <div className="flex min-w-0 flex-1 items-center gap-md">
                      {item.previewUrl ? (
                        <img
                          src={
                            item.outputUrl && item.outputExt !== 'pdf' && item.outputExt !== 'json'
                              ? item.outputUrl
                              : item.previewUrl
                          }
                          alt=""
                          className="h-11 w-11 shrink-0 rounded-md border border-light-border bg-light-background object-cover dark:border-dark-border dark:bg-dark-background"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-md border border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background-elevated">
                          <span className="font-mono text-[9px] font-semibold tracking-wider text-accent-cyan">
                            {extBadge}
                          </span>
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate font-label text-[13.5px] font-medium text-light-on-background dark:text-dark-primary">
                          {item.file.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                          <span className="tabular-nums">{formatBytes(item.file.size)}</span>
                          {item.outputSize !== undefined && item.status === 'done' ? (
                            <>
                              <span className="text-accent-cyan">→</span>
                              <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                                {formatBytes(item.outputSize)}
                              </span>
                              {item.outputDims ? <span>· {item.outputDims}</span> : null}
                              {savings !== null && savings !== 0 ? (
                                <span
                                  className={`rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${
                                    savings > 0
                                      ? 'bg-spectral-green/15 text-spectral-green'
                                      : 'bg-spectral-orange/15 text-spectral-orange'
                                  }`}
                                >
                                  {savings > 0 ? `-${savings}%` : `+${Math.abs(savings)}%`}
                                </span>
                              ) : null}
                            </>
                          ) : null}
                          {item.error ? <span className="text-spectral-red">{item.error}</span> : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                          item.status === 'done'
                            ? 'border-spectral-green/35 bg-spectral-green/10 text-spectral-green'
                            : item.status === 'queued'
                              ? 'border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan'
                              : item.status === 'error'
                                ? 'border-spectral-red/35 bg-spectral-red/10 text-spectral-red'
                                : item.status === 'processing'
                                  ? 'border-spectral-yellow/35 bg-spectral-yellow/10 text-spectral-yellow'
                                  : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.status === 'done'
                              ? 'bg-spectral-green'
                              : item.status === 'queued'
                                ? 'bg-accent-cyan'
                                : item.status === 'error'
                                  ? 'bg-spectral-red'
                                  : item.status === 'processing'
                                    ? 'animate-pulse bg-spectral-yellow'
                                    : 'bg-light-text-muted dark:bg-dark-text-muted'
                          }`}
                        />
                        {item.status === 'queued' ? 'Spec Ready' : item.status}
                      </span>

                      {item.outputUrl ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadItem(item)}
                          className="inline-flex h-8 items-center gap-1 rounded border border-accent-cyan/45 bg-accent-cyan/10 px-2.5 font-label text-[12px] text-accent-cyan transition-colors hover:bg-accent-cyan/20"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            download
                          </span>
                          <span>{item.status === 'queued' ? 'Spec' : 'Save'}</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-light-text-muted transition-colors hover:border-light-border hover:bg-light-background hover:text-light-on-background dark:text-dark-text-muted dark:hover:border-dark-border dark:hover:bg-dark-background dark:hover:text-dark-on-background"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </div>
                  </div>

                  {item.palette && item.palette.length > 0 ? (
                    <div className="flex flex-wrap gap-2 pt-xs">
                      {item.palette.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(hex).catch(() => {});
                            pushToast({ title: `Copied ${hex}`, variant: 'success' });
                          }}
                          className="flex items-center gap-1.5 rounded border border-light-border bg-light-background px-2 py-1 font-mono text-[11px] transition-colors hover:border-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated"
                        >
                          <span className="h-3.5 w-3.5 rounded-sm border border-white/20" style={{ backgroundColor: hex }} />
                          <span>{hex}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {/* DESIGNED ADVANCED SETTINGS PANEL */}
        <AdvancedSettingsPanel
          fields={profile.fields}
          values={settings}
          defaults={defaults}
          onChange={(k, v) => setSettings((prev) => ({ ...prev, [k]: v }))}
          onReset={() => setSettings(defaults)}
          commandPreview={commandPreview}
          defaultOpen
        />
      </div>

      {/* RIGHT STICKY SUMMARY & RUN RAIL */}
      <aside className="lg:sticky lg:top-[88px] lg:col-span-4">
        <div className="overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
          {/* Header */}
          <div className="flex items-center justify-between gap-sm border-b border-light-border px-lg py-md dark:border-dark-border">
            <span className="font-headline text-[15px] font-semibold text-light-on-background dark:text-dark-primary">
              Job Summary
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                profile.mode === 'browser'
                  ? 'border-spectral-green/35 bg-spectral-green/10 text-spectral-green'
                  : 'border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  profile.mode === 'browser' ? 'bg-spectral-green' : 'bg-accent-cyan'
                }`}
              />
              {profile.mode === 'browser' ? 'Live Local' : 'Engine Spec'}
            </span>
          </div>

          {/* Readout Specs */}
          <div className="divide-y divide-light-border px-lg font-mono text-[12px] dark:divide-dark-border">
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Conversion</span>
              <span className="font-medium text-light-on-background dark:text-dark-primary">
                {profile.sourceFormat && profile.targetFormat
                  ? `${profile.sourceFormat} → ${profile.targetFormat}`
                  : profile.targetFormat || name}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Files</span>
              <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                {items.length}
                {doneCount > 0 ? ` (${doneCount} done)` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Input Size</span>
              <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                {formatBytes(totalInputBytes)}
              </span>
            </div>
            {totalOutputBytes > 0 ? (
              <div className="flex items-center justify-between gap-sm py-3">
                <span className="text-light-text-muted dark:text-dark-text-muted">Output Size</span>
                <span className="tabular-nums text-spectral-green">
                  {formatBytes(totalOutputBytes)}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Overrides</span>
              <span className={`tabular-nums ${customCount > 0 ? 'text-accent-cyan' : 'text-light-text-secondary dark:text-dark-text-secondary'}`}>
                {customCount} custom
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-sm border-t border-light-border p-lg dark:border-dark-border">
            <button
              type="button"
              disabled={items.length === 0 || processing || availability === 'MAINTENANCE'}
              onClick={handleRun}
              className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-light-primary px-lg font-label text-[14px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {processing ? 'progress_activity' : profile.mode === 'browser' ? 'bolt' : 'play_arrow'}
              </span>
              <span>{processing ? 'Processing...' : profile.actionLabel}</span>
            </button>

            {completedBrowserItems.length > 1 ? (
              <button
                type="button"
                onClick={() => completedBrowserItems.forEach((item) => handleDownloadItem(item))}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-accent-cyan/45 bg-accent-cyan/10 px-lg font-label text-[13px] text-accent-cyan transition-colors hover:bg-accent-cyan/20"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  download_for_offline
                </span>
                <span>Download All ({completedBrowserItems.length})</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setShowRailSpec((p) => !p)}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-light-border bg-light-background font-mono text-[11px] text-light-text-secondary transition-colors hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary dark:hover:border-dark-border-strong"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                terminal
              </span>
              <span>{showRailSpec ? 'Hide Command Spec' : 'View Command Spec'}</span>
            </button>

            {showRailSpec ? (
              <div className="rounded-md border border-dark-border bg-[#0A0C10] p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-mono text-[9.5px] uppercase tracking-widest text-dark-text-muted">
                    {profile.family === 'video' || profile.family === 'audio' ? 'FFmpeg' : 'Spec JSON'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(commandPreview).catch(() => {});
                      pushToast({ title: 'Spec copied', variant: 'success' });
                    }}
                    className="font-mono text-[10px] text-accent-cyan hover:underline"
                  >
                    Copy
                  </button>
                </div>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[10.5px] leading-relaxed text-[#A7F3D0]">
                  {commandPreview}
                </pre>
              </div>
            ) : null}
          </div>

          {/* Footer Note */}
          <div className="flex items-start gap-2 border-t border-light-border bg-light-background/50 px-lg py-3 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
              {profile.mode === 'browser' ? 'shield' : 'cloud_sync'}
            </span>
            <span>
              {profile.mode === 'browser'
                ? 'Files stay strictly on your device. Conversion executes locally with zero upload.'
                : `Configured for ${profile.engineLabel}. Adjust all output params now and export the exact pipeline spec.`}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
