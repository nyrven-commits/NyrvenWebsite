import { useEffect, useId, useRef, useState } from 'react';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

export interface SelectProps {
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
  className?: string;
}

/** Custom accessible NYRVEN dropdown (avoids native browser select menus). */
export function Select({
  label,
  placeholder = 'Select an option',
  options,
  value,
  onChange,
  disabled = false,
  error,
  className = '',
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelId = useId();
  const listboxId = useId();

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative flex flex-col gap-xs ${className}`}>
      {label ? (
        <span
          id={labelId}
          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
        >
          {label}
        </span>
      ) : null}
      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-labelledby={label ? labelId : undefined}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-10 w-full items-center justify-between gap-sm rounded border bg-light-surface px-md text-left text-body-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-background-elevated ${
          error
            ? 'border-error'
            : open
              ? 'border-light-border-strong dark:border-dark-border-strong'
              : 'border-light-border dark:border-dark-border'
        }`}
      >
        <span
          className={
            selected
              ? 'truncate text-light-on-surface dark:text-dark-on-surface'
              : 'truncate text-light-text-muted dark:text-dark-text-muted'
          }
        >
          {selected ? selected.label : placeholder}
        </span>
        <span
          className={`material-symbols-outlined shrink-0 text-[18px] text-light-text-muted transition-transform duration-state-change dark:text-dark-text-muted ${
            open ? 'rotate-180' : ''
          }`}
        >
          expand_more
        </span>
      </button>

      <div
        id={listboxId}
        role="listbox"
        data-open={open ? 'true' : 'false'}
        className="nyrven-popover absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-64 overflow-y-auto rounded-md border border-light-border bg-light-surface p-xs shadow-2xl dark:border-dark-border dark:bg-dark-surface-raised"
      >
        {options.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`flex w-full items-start justify-between gap-sm rounded-sm px-md py-sm text-left text-body-sm transition-colors duration-state-change ${
                isSelected
                  ? 'bg-light-secondary text-light-on-background dark:bg-dark-background-elevated dark:text-accent-cyan'
                  : 'text-light-on-surface hover:bg-light-surface-raised dark:text-dark-on-surface dark:hover:bg-dark-background-elevated/70'
              }`}
            >
              <span className="min-w-0">
                <span className="block font-medium">{opt.label}</span>
                {opt.description ? (
                  <span className="block text-[12px] text-light-text-muted dark:text-dark-text-muted">
                    {opt.description}
                  </span>
                ) : null}
              </span>
              {isSelected ? (
                <span className="material-symbols-outlined shrink-0 text-[16px]">check</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {error ? <p className="text-body-sm text-error">{error}</p> : null}
    </div>
  );
}
