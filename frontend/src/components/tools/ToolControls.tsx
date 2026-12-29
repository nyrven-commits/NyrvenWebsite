import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { SettingOptionChoice } from '@/data/toolPresets';

/* ── 1. Custom NYRVEN Dropdown Select ─────────────────────────────────────── */

interface ToolSelectProps {
  id?: string;
  options: SettingOptionChoice[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function ToolSelect({
  id,
  options,
  value,
  onChange,
  placeholder = 'Select...',
  disabled = false,
}: ToolSelectProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={`relative ${open ? 'z-[60]' : 'z-10'}`}>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`group flex h-10 w-full items-center justify-between gap-sm rounded-md border px-3 text-left font-body text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-50 ${
          open
            ? 'border-accent-cyan/70 bg-light-surface-raised shadow-[0_0_0_3px_rgba(54,215,232,0.12)] dark:bg-dark-surface-raised'
            : 'border-light-border bg-light-background hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:hover:border-dark-border-strong'
        }`}
      >
        <span
          className={`truncate ${
            selected
              ? 'text-light-on-surface dark:text-dark-on-surface'
              : 'text-light-text-muted dark:text-dark-text-muted'
          }`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <span
          className={`material-symbols-outlined shrink-0 text-[18px] transition-transform duration-200 ${
            open
              ? 'rotate-180 text-accent-cyan'
              : 'text-light-text-muted group-hover:text-light-on-surface dark:text-dark-text-muted dark:group-hover:text-dark-on-surface'
          }`}
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>

      <div
        id={listboxId}
        role="listbox"
        data-open={open ? 'true' : 'false'}
        className="nyrven-popover absolute left-0 right-0 top-[calc(100%+6px)] max-h-60 overflow-y-auto rounded-md border border-light-border-strong bg-light-surface p-1 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.45)] dark:border-dark-border-strong dark:bg-[#141820]"
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-sm rounded px-2.5 py-2 text-left font-body text-[13px] transition-colors ${
                active
                  ? 'bg-accent-cyan/[0.12] font-medium text-accent-cyan'
                  : 'text-light-on-surface hover:bg-light-surface-raised dark:text-dark-on-surface dark:hover:bg-white/[0.06]'
              }`}
            >
              <span className="truncate">{opt.label}</span>
              {active ? (
                <span className="material-symbols-outlined shrink-0 text-[16px]" aria-hidden="true">
                  check
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── 2. Custom NYRVEN Seekbar / Range Slider ──────────────────────────────── */

interface ToolRangeSliderProps {
  id?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  unit?: string;
  onChange: (value: number) => void;
}

export function ToolRangeSlider({
  id,
  min,
  max,
  step = 1,
  value,
  unit = '',
  onChange,
}: ToolRangeSliderProps) {
  const safeVal = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
  const pct = max > min ? ((safeVal - min) / (max - min)) * 100 : 0;

  return (
    <div className="flex h-10 flex-col justify-center gap-1 rounded-md border border-light-border bg-light-background px-3 dark:border-dark-border dark:bg-dark-background-elevated">
      <div className="flex items-center gap-2.5">
        <span className="font-mono text-[10px] tabular-nums text-light-text-muted dark:text-dark-text-muted">
          {min}
        </span>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={safeVal}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{ '--range-pct': `${pct.toFixed(2)}%` } as CSSProperties}
          className="nyrven-range flex-1"
        />
        <span className="font-mono text-[10px] tabular-nums text-light-text-muted dark:text-dark-text-muted">
          {max}
          {unit.trim() ? '' : ''}
        </span>
      </div>
    </div>
  );
}

/* ── 3. Custom NYRVEN Toggle Switch ───────────────────────────────────────── */

interface ToolToggleSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function ToolToggleSwitch({ label, checked, onChange }: ToolToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex h-10 w-full items-center justify-between gap-sm rounded-md border px-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
        checked
          ? 'border-accent-cyan/45 bg-accent-cyan/[0.06] dark:bg-accent-cyan/[0.08]'
          : 'border-light-border bg-light-background hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:hover:border-dark-border-strong'
      }`}
    >
      <span
        className={`truncate font-body text-[12.5px] ${
          checked
            ? 'font-medium text-light-on-background dark:text-dark-primary'
            : 'text-light-text-secondary dark:text-dark-text-secondary'
        }`}
      >
        {label}
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
          checked
            ? 'border-accent-cyan bg-accent-cyan'
            : 'border-light-border-strong bg-light-surface-raised dark:border-dark-border-strong dark:bg-dark-surface'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full shadow-sm transition-transform duration-200 ${
            checked
              ? 'translate-x-[18px] bg-[#08090B]'
              : 'translate-x-[2px] bg-light-text-muted dark:bg-dark-text-muted'
          }`}
        />
      </span>
    </button>
  );
}
