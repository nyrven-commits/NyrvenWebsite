import { useCallback, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface FileDropZoneProps {
  accept?: string;
  /** Optional; when a file is selected/dropped it is emitted here. */
  onFile?: (file: File) => void;
  maxSizeMb?: number;
  disabled?: boolean;
  /** Shown when no file has been selected yet. */
  placeholder?: ReactNode;
  /** Custom label for the choose button. */
  buttonLabel?: string;
  className?: string;
}

/**
 * Reusable drag-and-drop upload zone with a hidden file input fallback.
 * Emits a single File via onFile. Keeps NYRVEN cyan accent and theme tokens.
 */
export function FileDropZone({
  accept,
  onFile,
  maxSizeMb,
  disabled = false,
  placeholder,
  buttonLabel = 'Choose file',
  className = '',
}: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFiles = useCallback(
    (list: FileList | null) => {
      const file = list?.[0];
      if (!file) return;
      if (maxSizeMb && file.size > maxSizeMb * 1024 * 1024) {
        // eslint-disable-next-line no-console
        console.warn(`File exceeds ${maxSizeMb} MB limit`);
        return;
      }
      onFile?.(file);
    },
    [onFile, maxSizeMb],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragActive(false);
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles],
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
    inputRef.current?.click();
  }, []);

  return (
    <div
      ref={inputRef}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onClick={openPicker}
      className={`relative overflow-hidden rounded-lg border transition-colors duration-200 cursor-pointer min-h-[200px] flex flex-col items-center justify-center gap-md px-xl py-2xl text-center ${className}`}
    >
      <input
        type="file"
        accept={accept}
        ref={inputRef}
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
        disabled={disabled}
      />
      {placeholder ?? (
        <>
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-md border shadow-sm ${
              dragActive
                ? 'border-accent-cyan bg-accent-cyan/10 text-accent-cyan dark:border-accent-cyan dark:bg-accent-cyan/10 dark:text-accent-cyan'
                : 'border-light-border-strong bg-light-background text-light-text-muted dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-text-muted'
            }`}
          >
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              cloud_upload
            </span>
          </div>
          <div className="space-y-1">
            <p className="font-headline text-[17px] font-semibold text-light-on-background dark:text-dark-primary">
              Drop a file here
            </p>
            <p className="font-body text-[13px] text-light-text-secondary dark:text-dark-text-secondary">
              Or click to browse
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); openPicker(); }}
            disabled={disabled}
            className={`nyrven-primary-btn inline-flex h-10 items-center gap-2 rounded-md px-xl font-label text-label-md ${
              disabled
                ? 'bg-light-surface-raised text-light-text-secondary border border-light-border dark:bg-dark-surface-raised dark:text-dark-text-secondary'
                : 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
            }`}
          >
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
      className={`relative flex flex-1 items-center justify-center overflow-hidden rounded-md border border-light-border-strong p-sm ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          className="block min-w-0 max-w-full max-h-full object-contain select-none"
          draggable={false}
        />
      ) : (
        <div className="flex flex-col items-center justify-center text-light-text-muted dark:text-dark-text-muted">
          <span className="material-symbols-outlined text-[32px] text-light-text-muted/50" aria-hidden="true">
            image_not_supported
          </span>
          <p className="mt-xs font-mono text-[10.5px]">No preview</p>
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
    <div
      className={`flex flex-wrap items-center justify-between gap-sm min-w-0 ${className}`}
    >
      <div className="min-w-0">
        <div className="truncate font-label text-[13px] font-medium text-light-on-background dark:text-dark-primary">
          {name}
        </div>
        <div className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
          {size !== undefined ? `${formatBytes(size)} · ` : ''}
          {dims ? `${dims.w} × ${dims.h} px` : ''}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-xs">
        <button
          type="button"
          aria-label="Replace file"
          onClick={onReplace}
          className="rounded border border-light-border-strong bg-light-background px-2.5 py-1 font-mono text-[10.5px] text-light-on-background hover:border-accent-cyan/60 hover:text-accent-cyan dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-primary"
        >
          Replace
        </button>
        <button
          type="button"
          aria-label="Remove file"
          onClick={onRemove}
          className="inline-flex h-7 w-7 items-center justify-center rounded border border-light-border bg-light-background text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            close
          </span>
        </button>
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
