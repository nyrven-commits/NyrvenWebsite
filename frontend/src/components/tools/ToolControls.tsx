import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import type { SettingOptionChoice } from '@/data/toolPresets';
import { NyrvenSelect } from '@/components/ui/NyrvenSelect';

/* ── 1. Custom NYRVEN Dropdown Select ─────────────────────────────────────── */

interface ToolSelectProps {
  id?: string;
  options: SettingOptionChoice[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

/** Workspace / Advanced Settings dropdown backed by the shared NYRVEN select. */
export function ToolSelect({
  id,
  options,
  value,
  onChange,
  placeholder = 'Select...',
  disabled = false,
}: ToolSelectProps) {
  return (
    <NyrvenSelect
      id={id}
      options={options}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
      ariaLabel={id ? undefined : 'Select option'}
      menuMaxHeight={272}
    />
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

/* ── 4. Custom NYRVEN Color Picker Popover ────────────────────────────────── */

interface ToolColorPickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
}

interface HsvValue {
  h: number;
  s: number;
  v: number;
}

interface RgbValue {
  r: number;
  g: number;
  b: number;
}

const COLOR_PICKER_WIDTH = 276;

const COLOR_PRESETS = [
  '#000000',
  '#FFFFFF',
  '#F4F5F7',
  '#7E8692',
  '#36D7E8',
  '#4F8CFF',
  '#9B6BFF',
  '#F05AD5',
  '#FF2F9D',
  '#FF4D6D',
  '#FF9F43',
  '#F6D64A',
  '#45D483',
  '#2DD4BF',
];

function clampNumber(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function parseHexColor(raw: string): RgbValue | null {
  const clean = raw.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: RgbValue): string {
  return `#${[r, g, b]
    .map((n) => clampNumber(Math.round(n), 0, 255).toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

function hsvToRgb({ h, s, v }: HsvValue): RgbValue {
  const c = (v / 100) * (s / 100);
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const m = v / 100 - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 1) [r, g, b] = [c, x, 0];
  else if (hh < 2) [r, g, b] = [x, c, 0];
  else if (hh < 3) [r, g, b] = [0, c, x];
  else if (hh < 4) [r, g, b] = [0, x, c];
  else if (hh < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function rgbToHsv({ r, g, b }: RgbValue): HsvValue {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

export function ToolColorPicker({ id, value, onChange }: ToolColorPickerProps) {
  const parsedValue = parseHexColor(value);
  const displayHex = parsedValue ? rgbToHex(parsedValue) : '#FFFFFF';
  const displayRgb = parsedValue ?? { r: 255, g: 255, b: 255 };

  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<HsvValue>(() => rgbToHsv(displayRgb));
  const [hexDraft, setHexDraft] = useState(displayHex);
  const [panelPos, setPanelPos] = useState<{
    left: number;
    top: number;
    width: number;
    placement: 'top' | 'bottom';
  } | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);
  const svDraggingRef = useRef(false);
  const hueDraggingRef = useRef(false);
  const dialogId = useId();

  useEffect(() => {
    const parsed = parseHexColor(value);
    if (!parsed) return;
    const incoming = rgbToHex(parsed);
    setHexDraft(incoming);
    setHsv((prev) => (rgbToHex(hsvToRgb(prev)) === incoming ? prev : rgbToHsv(parsed)));
  }, [value]);

  const updatePanelPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(COLOR_PICKER_WIDTH, vw - 24);
    const height = panelRef.current?.offsetHeight ?? 344;
    const left = clampNumber(rect.left, 12, Math.max(12, vw - width - 12));
    const below = rect.bottom + 8;
    const above = rect.top - height - 8;
    const fitsBelow = below + height <= vh - 12;
    const placement: 'top' | 'bottom' = fitsBelow || above < 12 ? 'bottom' : 'top';
    const top =
      placement === 'bottom'
        ? Math.min(below, Math.max(12, vh - height - 12))
        : above;
    setPanelPos({ left, top, width, placement });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePanelPosition();
  }, [open, updatePanelPosition]);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const observer = new ResizeObserver(() => updatePanelPosition());
    observer.observe(panel);
    return () => observer.disconnect();
  }, [open, updatePanelPosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onReposition = () => updatePanelPosition();
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, updatePanelPosition]);

  const applyHsv = (next: HsvValue) => {
    const clamped: HsvValue = {
      h: ((next.h % 360) + 360) % 360,
      s: clampNumber(next.s, 0, 100),
      v: clampNumber(next.v, 0, 100),
    };
    setHsv(clamped);
    const hex = rgbToHex(hsvToRgb(clamped));
    setHexDraft(hex);
    onChange(hex);
  };

  const commitHex = () => {
    const parsed = parseHexColor(hexDraft);
    if (!parsed) {
      setHexDraft(displayHex);
      return;
    }
    const hex = rgbToHex(parsed);
    setHsv(rgbToHsv(parsed));
    setHexDraft(hex);
    onChange(hex);
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const pad = svRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const s = clampNumber(((clientX - rect.left) / rect.width) * 100, 0, 100);
    const v = clampNumber((1 - (clientY - rect.top) / rect.height) * 100, 0, 100);
    applyHsv({ ...hsv, s, v });
  };

  const updateHueFromPointer = (clientX: number) => {
    const bar = hueRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const ratio = clampNumber((clientX - rect.left) / rect.width, 0, 1);
    applyHsv({ ...hsv, h: Math.min(359.9, ratio * 360) });
  };

  const handleSvPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    svDraggingRef.current = true;
    updateSvFromPointer(e.clientX, e.clientY);
  };

  const handleSvPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!svDraggingRef.current) return;
    updateSvFromPointer(e.clientX, e.clientY);
  };

  const endSvDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    svDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleHuePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    hueDraggingRef.current = true;
    updateHueFromPointer(e.clientX);
  };

  const handleHuePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!hueDraggingRef.current) return;
    updateHueFromPointer(e.clientX);
  };

  const endHueDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    hueDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleSvKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    let next: HsvValue | null = null;
    if (e.key === 'ArrowLeft') next = { ...hsv, s: clampNumber(hsv.s - step, 0, 100) };
    else if (e.key === 'ArrowRight') next = { ...hsv, s: clampNumber(hsv.s + step, 0, 100) };
    else if (e.key === 'ArrowUp') next = { ...hsv, v: clampNumber(hsv.v + step, 0, 100) };
    else if (e.key === 'ArrowDown') next = { ...hsv, v: clampNumber(hsv.v - step, 0, 100) };
    if (!next) return;
    e.preventDefault();
    applyHsv(next);
  };

  const handleHueKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      applyHsv({ ...hsv, h: clampNumber(hsv.h - step, 0, 359.9) });
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      applyHsv({ ...hsv, h: clampNumber(hsv.h + step, 0, 359.9) });
    }
  };

  const hueColor = `hsl(${Math.round(hsv.h)} 100% 50%)`;
  const hexIsValid = Boolean(parseHexColor(hexDraft));

  const popup = open
    ? createPortal(
        <div
          ref={panelRef}
          id={dialogId}
          role="dialog"
          aria-label="Color picker"
          data-open="true"
          style={{
            position: 'fixed',
            left: panelPos?.left ?? -9999,
            top: panelPos?.top ?? -9999,
            width: panelPos?.width ?? COLOR_PICKER_WIDTH,
            zIndex: 95,
            maxHeight: 'calc(100vh - 24px)',
            transformOrigin: panelPos?.placement === 'top' ? 'bottom left' : 'top left',
          }}
          className="nyrven-popover nyrven-popover-enter overflow-y-auto rounded-lg border border-light-border-strong bg-light-surface p-3 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6)] dark:border-dark-border-strong dark:bg-[#11151C]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-light-text-muted dark:text-dark-text-muted">
              Color Picker
            </span>
            <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-accent-cyan">
              {displayHex}
            </span>
          </div>

          <div
            ref={svRef}
            role="slider"
            aria-label="Saturation and brightness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hsv.v)}
            aria-valuetext={`Saturation ${Math.round(hsv.s)}%, brightness ${Math.round(hsv.v)}%`}
            tabIndex={0}
            onPointerDown={handleSvPointerDown}
            onPointerMove={handleSvPointerMove}
            onPointerUp={endSvDrag}
            onPointerCancel={endSvDrag}
            onKeyDown={handleSvKeyDown}
            className="relative mt-2.5 h-[136px] w-full cursor-crosshair touch-none select-none overflow-hidden rounded-md border border-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:border-white/15 dark:focus-visible:ring-offset-[#11151C]"
            style={{
              backgroundColor: hueColor,
              backgroundImage:
                'linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #FFFFFF, rgba(255,255,255,0))',
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.35)]"
              style={{
                left: `${hsv.s}%`,
                top: `${100 - hsv.v}%`,
                backgroundColor: displayHex,
              }}
            />
          </div>

          <div
            ref={hueRef}
            role="slider"
            aria-label="Hue"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(hsv.h)}
            tabIndex={0}
            onPointerDown={handleHuePointerDown}
            onPointerMove={handleHuePointerMove}
            onPointerUp={endHueDrag}
            onPointerCancel={endHueDrag}
            onKeyDown={handleHueKeyDown}
            className="relative mt-3 h-3 w-full cursor-pointer touch-none select-none rounded-full border border-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:border-white/15 dark:focus-visible:ring-offset-[#11151C]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.35)]"
              style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: hueColor }}
            />
          </div>

          <div className="mt-3 flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-8 w-8 shrink-0 rounded-md border border-black/15 shadow-inner dark:border-white/20"
              style={{ backgroundColor: displayHex }}
            />
            <div className="relative min-w-0 flex-1">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] font-medium tracking-wider text-light-text-muted dark:text-dark-text-muted">
                HEX
              </span>
              <input
                type="text"
                value={hexDraft}
                maxLength={7}
                spellCheck={false}
                aria-label="Hex color value"
                aria-invalid={!hexIsValid}
                onChange={(e) => setHexDraft(e.target.value)}
                onBlur={commitHex}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitHex();
                  }
                }}
                className={`h-8 w-full rounded-md border bg-light-background pl-10 pr-2 font-mono text-[12px] uppercase tracking-wider text-light-on-surface transition-colors focus:outline-none focus:ring-2 dark:bg-dark-background-elevated dark:text-dark-on-surface ${
                  hexIsValid
                    ? 'border-light-border hover:border-light-border-strong focus:border-accent-cyan/70 focus:ring-accent-cyan/20 dark:border-dark-border dark:hover:border-dark-border-strong'
                    : 'border-spectral-red/60 focus:border-spectral-red/70 focus:ring-spectral-red/20'
                }`}
              />
            </div>
          </div>

          <div className="mt-3 border-t border-light-border pt-2.5 dark:border-dark-border">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-light-text-muted dark:text-dark-text-muted">
                Quick Presets
              </span>
              <span className="font-mono text-[10px] tabular-nums text-light-text-muted dark:text-dark-text-muted">
                RGB {displayRgb.r}, {displayRgb.g}, {displayRgb.b}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {COLOR_PRESETS.map((preset) => {
                const active = preset === displayHex;
                return (
                  <button
                    key={preset}
                    type="button"
                    title={preset}
                    aria-label={`Use ${preset}`}
                    aria-pressed={active}
                    onClick={() => {
                      const parsed = parseHexColor(preset);
                      if (!parsed) return;
                      const nextHex = rgbToHex(parsed);
                      setHsv(rgbToHsv(parsed));
                      setHexDraft(nextHex);
                      onChange(nextHex);
                    }}
                    className={`h-6 w-full rounded border transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                      active
                        ? 'border-accent-cyan ring-2 ring-accent-cyan/50 ring-offset-1 ring-offset-light-surface dark:ring-offset-[#11151C]'
                        : 'border-black/15 dark:border-white/20'
                    }`}
                    style={{ backgroundColor: preset }}
                  />
                );
              })}
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <div ref={wrapRef} className={`relative ${open ? 'z-[80]' : 'z-10'}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => {
          if (!open) setHexDraft(displayHex);
          setPanelPos(null);
          setOpen((prev) => !prev);
        }}
        className={`group flex h-10 w-full items-center justify-between gap-sm rounded-md border px-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
          open
            ? 'border-accent-cyan/70 bg-light-surface-raised shadow-[0_0_0_3px_rgba(54,215,232,0.12)] dark:bg-dark-surface-raised'
            : 'border-light-border bg-light-background hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:hover:border-dark-border-strong'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="h-5 w-6 shrink-0 rounded border border-black/15 shadow-inner dark:border-white/20"
            style={{ backgroundColor: displayHex }}
          />
          <span className="truncate font-mono text-[12.5px] uppercase tracking-wider text-light-on-surface dark:text-dark-on-surface">
            {displayHex}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`material-symbols-outlined shrink-0 text-[18px] transition-transform duration-200 ${
            open
              ? 'rotate-180 text-accent-cyan'
              : 'text-light-text-muted group-hover:text-light-on-surface dark:text-dark-text-muted dark:group-hover:text-dark-on-surface'
          }`}
        >
          expand_more
        </span>
      </button>
      {popup}
    </div>
  );
}
