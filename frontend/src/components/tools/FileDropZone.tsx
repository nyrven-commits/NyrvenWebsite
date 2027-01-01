import { useCallback, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface FileDropZoneProps {
  accept?: string;
  /** Optional; when a file is selected/dropped it is emitted here. */
  onFile?: (file: File) => void;
  /** Optional batch sink — receives every accepted file, in drop order. */
  onFiles?: (files: File[]) => void;
  /** Allow selecting/dropping more than one file. */
  multiple?: boolean;
  maxSizeMb?: number;
  disabled?: boolean;
  /** Shown when no file has been selected yet. */
  placeholder?: ReactNode;
  /** Custom label for the choose button. */
  buttonLabel?: string;
  /** Optional compact variant used inside dense control rails. */
  compact?: boolean;
  /** Emitted when the picked file exceeds maxSizeMb. */
  onReject?: (file: File, reason: 'too-large') => void;
  className?: string;
}

/**
 * Reusable drag-and-drop upload zone with a hidden file input fallback.
 * Emits a single File via onFile. Keeps NYRVEN cyan accent and theme tokens.
 */
export function FileDropZone({
  accept,
  onFile,
  onFiles,
  multiple = false,
  maxSizeMb,
  disabled = false,
  placeholder,
  buttonLabel = 'Choose file',
  compact = false,
  onReject,
  className = '',
}: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const inputId = useId();

  const handleFiles = useCallback(
    (list: FileList | null) => {
      if (!list || list.length === 0) return;
      const accepted: File[] = [];
      for (const file of Array.from(list)) {
        if (maxSizeMb && file.size > maxSizeMb * 1024 * 1024) {
          onReject?.(file, 'too-large');
          continue;
        }
        accepted.push(file);
      }
      if (accepted.length === 0) return;
      const batch = multiple ? accepted : accepted.slice(0, 1);
      onFiles?.(batch);
      onFile?.(batch[0]);
    },
    [maxSizeMb, multiple, onFile, onFiles, onReject],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragActive(false);
      if (disabled) return;
      handleFiles(e.dataTransfer.files);
    },
    [disabled, handleFiles],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragActive(!disabled);
    },
    [disabled],
  );

  const handleDragLeave = useCallback(() => {
    setDragActive(false);
  }, []);

  const openPicker = useCallback(() => {
    if (disabled) return;
    inputRef.current?.click();
  }, [disabled]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPicker();
      }
    },
    [openPicker],
  );

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-controls={inputId}
      onClick={openPicker}
      onKeyDown={handleKeyDown}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      className={[
        'group relative flex min-w-0 flex-col items-center justify-center gap-md overflow-hidden rounded-md border border-dashed text-center transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan/60 focus-visible:ring-offset-2 focus-visible:ring-offset-light-background dark:focus-visible:ring-offset-dark-background',
        compact ? 'min-h-[140px] px-md py-lg' : 'min-h-[210px] px-xl py-2xl',
        dragActive
          ? 'cursor-copy border-accent-cyan bg-accent-cyan/[0.06]'
          : 'border-light-border-strong bg-light-surface-raised hover:border-accent-cyan/60 dark:border-dark-border-strong dark:bg-dark-surface-raised dark:hover:border-accent-cyan/50',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
        className,
      ].join(' ')}
    >
      <input
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        ref={inputRef}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
        onClick={(e) => e.stopPropagation()}
        className="sr-only"
        disabled={disabled}
        tabIndex={-1}
      />
      {placeholder ?? (
        <>
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-md border transition-colors ${
              dragActive
                ? 'border-accent-cyan bg-accent-cyan/10 text-accent-cyan'
                : 'border-light-border bg-light-background text-accent-cyan dark:border-dark-border dark:bg-dark-background dark:text-accent-cyan'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              cloud_upload
            </span>
          </span>
          <div className="space-y-0.5">
            <p className="font-label text-label-lg font-medium text-light-on-background dark:text-dark-primary">
              {dragActive
                ? 'Drop to upload'
                : multiple
                  ? 'Drop files here'
                  : 'Drop a file here'}
            </p>
            <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              or click to browse
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openPicker();
            }}
            disabled={disabled}
            className="nyrven-primary-btn inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-lg font-label text-label-md text-light-on-primary disabled:cursor-not-allowed dark:bg-dark-primary dark:text-dark-on-primary"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              folder_open
            </span>
            {buttonLabel}
          </button>
          {maxSizeMb && (
            <span className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
              Max {maxSizeMb} MB
            </span>
          )}
        </>
      )}
    </div>
  );
}

interface FilePreviewProps {
  src?: string | null;
  alt?: string;
  className?: string;
}

/**
 * Theme-aware image preview with checkerboard transparency background.
 * Maintains aspect ratio; never stretches the source image.
 */
export function FilePreview({
  src,
  alt = 'Preview',
  className = '',
}: FilePreviewProps) {
  const checkerStyle = {
    backgroundImage:
      'linear-gradient(45deg, rgba(126,134,146,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,0.16) 75%)',
    backgroundSize: '20px 20px',
    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
  };

  return (
    <div
      style={checkerStyle}
      className={`relative flex flex-1 items-center justify-center overflow-hidden rounded-sm border border-light-border p-sm dark:border-dark-border ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          className="block min-w-0 max-w-full max-h-full object-contain select-none"
          draggable={false}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-1 text-light-text-muted dark:text-dark-text-muted">
          <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
            image_not_supported
          </span>
          <p className="font-mono text-[10.5px]">No preview</p>
        </div>
      )}
    </div>
  );
}

interface FileInfoProps {
  name: string;
  size?: number | null;
  dims?: { w: number; h: number } | null;
  onRemove?: () => void;
  onReplace?: () => void;
  className?: string;
}

/**
 * Compact file metadata row shown after a file is selected.
 */
export function FileInfo({
  name,
  size,
  dims,
  onRemove,
  onReplace,
  className = '',
}: FileInfoProps) {
  return (
    <div className={`flex min-w-0 flex-wrap items-center justify-between gap-sm ${className}`}>
      <div className="min-w-0 flex-1">
        <div className="truncate font-label text-label-md font-medium text-light-on-background dark:text-dark-primary">
          {name}
        </div>
        <div className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
          {size !== undefined && size !== null ? `${formatBytes(size)} · ` : ''}
          {dims ? `${dims.w} × ${dims.h} px` : ''}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-xs">
        {onReplace && (
          <button
            type="button"
            onClick={onReplace}
            className="rounded-sm border border-light-border-strong bg-light-background px-2.5 py-1 font-label text-[11px] text-light-on-background transition-colors hover:border-accent-cyan/60 hover:text-accent-cyan dark:border-dark-border-strong dark:bg-dark-background-elevated dark:text-dark-primary"
          >
            Replace
          </button>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${name}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-light-border bg-light-background text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              close
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}
