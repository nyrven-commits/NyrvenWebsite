import { useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useToast } from '@/app/ToastProvider';
import { buildDefaultSettingValues, type ToolWorkspaceProfile } from '@/data/toolPresets';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';
import { SettingsField, SettingsGrid } from './OutputPanel';
import { ToolSection, ToolWorkspaceLayout } from './ToolWorkspaceLayout';

interface ColorPickerWorkspaceProps {
  profile: ToolWorkspaceProfile;
}

interface HsvColor {
  h: number;
  s: number;
  v: number;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function hsvToRgb({ h, s, v }: HsvColor): RgbColor {
  const c = (v / 100) * (s / 100);
  const hh = ((h % 360) + 360) % 360 / 60;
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

function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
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
  return { h: Math.round(h), s: Math.round(s), v: Math.round(v) };
}

function rgbToHex({ r, g, b }: RgbColor, uppercase: boolean): string {
  const hex = `#${[r, g, b].map((n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')).join('')}`;
  return uppercase ? hex.toUpperCase() : hex.toLowerCase();
}

function parseHexToRgb(raw: string): RgbColor | null {
  const clean = raw.trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHsl({ r, g, b }: RgbColor): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function rgbToCmyk({ r, g, b }: RgbColor): { c: number; m: number; y: number; k: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: Math.round(((1 - rn - k) / (1 - k)) * 100),
    m: Math.round(((1 - gn - k) / (1 - k)) * 100),
    y: Math.round(((1 - bn - k) / (1 - k)) * 100),
    k: Math.round(k * 100),
  };
}

function relativeLuminance({ r, g, b }: RgbColor): number {
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(a: RgbColor, b: RgbColor): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function gradeContrast(ratio: number): string {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Low';
}

const PRESET_SWATCHES = [
  '#36D7E8',
  '#4F8CFF',
  '#9B6BFF',
  '#F05AD5',
  '#FF4D6D',
  '#FF9F43',
  '#F6D64A',
  '#45D483',
  '#15171B',
  '#F5F6F8',
];

const CHECKER_STYLE = {
  backgroundImage:
    'linear-gradient(45deg, rgba(126,134,146,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,0.22) 75%)',
  backgroundSize: '14px 14px',
  backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
};

export function ColorPickerWorkspace({ profile }: ColorPickerWorkspaceProps) {
  const { pushToast } = useToast();
  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState(defaults);
  const [hsv, setHsv] = useState<HsvColor>({ h: 186, s: 77, v: 91 }); // #36D7E8
  const [alpha, setAlpha] = useState(100);
  const [hexDraft, setHexDraft] = useState('#36D7E8');
  const [savedSwatches, setSavedSwatches] = useState<string[]>([
    '#36D7E8',
    '#4F8CFF',
    '#9B6BFF',
    '#45D483',
  ]);
  const [draggingSv, setDraggingSv] = useState(false);
  const [draggingHue, setDraggingHue] = useState(false);
  const [draggingAlpha, setDraggingAlpha] = useState(false);

  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);
  const alphaRef = useRef<HTMLDivElement | null>(null);

  const rgb = useMemo(() => hsvToRgb(hsv), [hsv]);
  const hsl = useMemo(() => rgbToHsl(rgb), [rgb]);
  const cmyk = useMemo(() => rgbToCmyk(rgb), [rgb]);
  const uppercase = Boolean(settings.uppercaseHex ?? true);
  const includeAlpha = Boolean(settings.includeAlpha ?? false);
  const hex = useMemo(() => rgbToHex(rgb, uppercase), [rgb, uppercase]);
  const hexWithAlpha = useMemo(() => {
    const aHex = Math.round((alpha / 100) * 255)
      .toString(16)
      .padStart(2, '0');
    return `${hex}${uppercase ? aHex.toUpperCase() : aHex.toLowerCase()}`;
  }, [hex, alpha, uppercase]);

  const alphaDecimal = (alpha / 100).toFixed(2).replace(/\.?0+$/, '') || '0';
  const formatStrings = useMemo(
    () => ({
      hex: includeAlpha && alpha < 100 ? hexWithAlpha : hex,
      rgb:
        includeAlpha && alpha < 100
          ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alphaDecimal})`
          : `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`,
      hsl:
        includeAlpha && alpha < 100
          ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${alphaDecimal})`
          : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
      hsv: `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`,
      cmyk: `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`,
      css: `${String(settings.cssVarPrefix || '--color-')}primary: ${includeAlpha && alpha < 100 ? hexWithAlpha : hex};`,
    }),
    [includeAlpha, alpha, hexWithAlpha, hex, rgb, hsl, hsv, cmyk, alphaDecimal, settings.cssVarPrefix],
  );

  const primaryFormatKey = String(settings.defaultFormat || 'hex') as keyof typeof formatStrings;
  const primaryValue = formatStrings[primaryFormatKey] ?? formatStrings.hex;

  const whiteContrast = useMemo(() => contrastRatio(rgb, { r: 255, g: 255, b: 255 }), [rgb]);
  const darkContrast = useMemo(() => contrastRatio(rgb, { r: 8, g: 9, b: 11 }), [rgb]);

  const harmonies = useMemo(() => {
    const mkHex = (offset: number) =>
      rgbToHex(hsvToRgb({ ...hsv, h: (hsv.h + offset + 360) % 360 }), uppercase);
    return {
      complementary: [hex, mkHex(180)],
      analogous: [mkHex(-30), hex, mkHex(30)],
      triadic: [hex, mkHex(120), mkHex(240)],
    };
  }, [hsv, hex, uppercase]);

  const shades = useMemo(() => {
    const steps = [15, 30, 45, 60, 75, 90, 100];
    return steps.map((v) => rgbToHex(hsvToRgb({ h: hsv.h, s: hsv.s, v }), uppercase));
  }, [hsv.h, hsv.s, uppercase]);

  const applyHex = (raw: string) => {
    const parsed = parseHexToRgb(raw);
    if (!parsed) return false;
    const nextHsv = rgbToHsv(parsed);
    setHsv(nextHsv);
    setHexDraft(rgbToHex(parsed, uppercase));
    return true;
  };

  const updateSvFromClient = (clientX: number, clientY: number) => {
    const el = svRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
    const v = clamp((1 - (clientY - rect.top) / rect.height) * 100, 0, 100);
    const next = { h: hsv.h, s: Math.round(s), v: Math.round(v) };
    setHsv(next);
    setHexDraft(rgbToHex(hsvToRgb(next), uppercase));
  };

  const updateHueFromClient = (clientX: number) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const h = clamp(((clientX - rect.left) / rect.width) * 360, 0, 360);
    const next = { ...hsv, h: Math.round(h) };
    setHsv(next);
    setHexDraft(rgbToHex(hsvToRgb(next), uppercase));
  };

  const updateAlphaFromClient = (clientX: number) => {
    const el = alphaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setAlpha(Math.round(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100)));
  };

  const nudgeHue = (delta: number) => {
    const next = { ...hsv, h: (hsv.h + delta + 360) % 360 };
    setHsv(next);
    setHexDraft(rgbToHex(hsvToRgb(next), uppercase));
  };

  const copyValue = (label: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    pushToast({ title: `Copied ${label}`, description: val, variant: 'success' });
  };

  const handleSaveSwatch = () => {
    setSavedSwatches((prev) => (prev.includes(hex) ? prev : [hex, ...prev].slice(0, 12)));
    pushToast({ title: `Saved ${hex} to tray`, variant: 'success' });
  };

  const handleEyedropper = () => {
    const w = window as Window & {
      EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
    };
    if (!w.EyeDropper) {
      pushToast({
        title: 'EyeDropper unavailable',
        description: 'Screen picking needs a Chromium-based browser. Use the HEX field instead.',
        variant: 'info',
      });
      return;
    }
    void new w.EyeDropper()
      .open()
      .then((res) => {
        applyHex(res.sRGBHex);
        pushToast({ title: `Picked ${res.sRGBHex}`, variant: 'success' });
      })
      .catch(() => {});
  };

  const exportCssVars = () => {
    const prefix = String(settings.cssVarPrefix || '--color-');
    const lines = [
      ':root {',
      `  ${prefix}selected: ${formatStrings.hex};`,
      `  ${prefix}rgb: ${rgb.r}, ${rgb.g}, ${rgb.b};`,
      ...harmonies.triadic.map((c, idx) => `  ${prefix}triadic-${idx + 1}: ${c};`),
      '}',
    ].join('\n');
    copyValue('CSS variables', lines);
  };

  const previewCssColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(alpha / 100).toFixed(2)})`;
  const bestInkDark = darkContrast >= whiteContrast;

  const readouts = [
    ['HEX', formatStrings.hex],
    ['RGB', formatStrings.rgb],
    ['HSL', formatStrings.hsl],
    ['HSV', formatStrings.hsv],
    ['CMYK', formatStrings.cmyk],
    ['CSS VAR', formatStrings.css],
  ] as const;

  const controls = (
    <div className="flex min-w-0 flex-col gap-lg">
      <ToolSection title="Color value" description="Type a hex code or copy the active value.">
        <SettingsGrid cols={1}>
          <SettingsField label="Hex">
            <div className="flex items-center gap-xs">
              <div
                aria-hidden="true"
                className="h-9 w-9 shrink-0 rounded-sm border border-light-border-strong dark:border-dark-border-strong"
                style={CHECKER_STYLE}
              >
                <div className="h-full w-full rounded-[5px]" style={{ backgroundColor: previewCssColor }} />
              </div>
              <input
                id="nyrven-picker-hex"
                type="text"
                spellCheck={false}
                autoComplete="off"
                aria-label="Hex color value"
                value={hexDraft}
                onChange={(e) => {
                  setHexDraft(e.target.value);
                  if (/^#?[0-9a-fA-F]{6}$/.test(e.target.value.trim())) {
                    applyHex(e.target.value);
                  }
                }}
                onBlur={() => setHexDraft(hex)}
                className="h-9 min-w-0 flex-1 rounded-sm border border-light-border bg-light-background px-2.5 font-mono text-[12.5px] uppercase tracking-wider text-light-on-surface transition-colors hover:border-light-border-strong focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/20 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface dark:hover:border-dark-border-strong"
              />
              <button
                type="button"
                onClick={() => copyValue('HEX', formatStrings.hex)}
                aria-label="Copy hex value"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-light-border bg-light-background text-light-text-secondary transition-colors hover:border-accent-cyan/60 hover:text-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  content_copy
                </span>
              </button>
            </div>
          </SettingsField>
        </SettingsGrid>

        <div className="grid grid-cols-2 gap-sm">
          <button
            type="button"
            onClick={() => copyValue(primaryFormatKey.toUpperCase(), primaryValue)}
            className="nyrven-primary-btn inline-flex h-10 items-center justify-center gap-1.5 rounded-sm bg-light-primary px-sm font-label text-[13px] font-medium text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              content_copy
            </span>
            <span className="truncate">Copy {primaryFormatKey.toUpperCase()}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveSwatch}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-sm border border-accent-cyan/45 bg-accent-cyan/10 px-sm font-label text-[13px] text-accent-cyan transition-colors hover:bg-accent-cyan/20"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              bookmark_add
            </span>
            <span className="truncate">Save</span>
          </button>
        </div>
      </ToolSection>

      <ToolSection title="Preset swatches" description="Tap a swatch to load it into the picker.">
        <div className="grid grid-cols-10 gap-1.5">
          {PRESET_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`Select ${swatch}`}
              aria-pressed={hex.toUpperCase() === swatch}
              onClick={() => applyHex(swatch)}
              className={`aspect-square w-full rounded-sm border transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-1 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface ${
                hex.toUpperCase() === swatch
                  ? 'border-accent-cyan ring-2 ring-accent-cyan/40'
                  : 'border-light-border-strong dark:border-white/20'
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
        </div>
      </ToolSection>

      <ToolSection
        title="Saved tray"
        action={
          <span className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
            {savedSwatches.length}
          </span>
        }
      >
        {savedSwatches.length === 0 ? (
          <p className="font-body text-[11.5px] text-light-text-muted dark:text-dark-text-muted">
            Nothing saved yet. Use Save to collect colors you want to keep.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {savedSwatches.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => applyHex(swatch)}
                className="inline-flex max-w-full items-center gap-1.5 rounded-sm border border-light-border bg-light-background px-1.5 py-1 font-mono text-[10.5px] text-light-on-background transition-colors hover:border-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-primary"
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                  style={{ backgroundColor: swatch }}
                />
                <span className="truncate">{swatch}</span>
              </button>
            ))}
          </div>
        )}
        {savedSwatches.length > 0 && (
          <button
            type="button"
            onClick={() => setSavedSwatches([])}
            className="inline-flex h-8 items-center gap-1 self-start rounded-sm border border-light-border bg-light-background px-2.5 font-label text-[11.5px] text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              delete_sweep
            </span>
            Clear tray
          </button>
        )}
      </ToolSection>

      <AdvancedSettingsPanel
        fields={profile.fields}
        values={settings}
        defaults={defaults}
        onChange={(k, v) => setSettings((prev) => ({ ...prev, [k]: v }))}
        onReset={() => setSettings(defaults)}
        defaultOpen={false}
        compact
        title="Picker options"
      />

      <button
        type="button"
        onClick={exportCssVars}
        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-sm border border-light-border bg-light-surface font-label text-[13px] text-light-text-secondary transition-colors hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:border-dark-border-strong"
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          css
        </span>
        Export CSS variables
      </button>

      <div className="flex items-start gap-2 rounded-md border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
        <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
          shield
        </span>
        <span>All color picking and palette math run locally in your browser with zero upload.</span>
      </div>
    </div>
  );

  const workspace = (
    <div className="flex min-w-0 flex-col gap-lg">
      {/* Interactive picker stage */}
      <section
        aria-label="Interactive color field"
        className="hero-grid-bg relative overflow-hidden rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-[#0D1016]"
      >
        <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 rounded-tl-sm border-l-2 border-t-2 border-accent-cyan/45" />
        <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 rounded-tr-sm border-r-2 border-t-2 border-accent-cyan/45" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 rounded-bl-sm border-b-2 border-l-2 border-accent-cyan/45" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 rounded-br-sm border-b-2 border-r-2 border-accent-cyan/45" />

        <div className="relative z-10 flex flex-col gap-md p-lg">
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <div className="flex items-center gap-sm">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  colorize
                </span>
              </span>
              <div>
                <h3 className="font-label text-label-lg font-semibold text-light-on-background dark:text-dark-primary">
                  Color field
                </h3>
                <p className="font-body text-[11.5px] text-light-text-muted dark:text-dark-text-muted">
                  Drag the spectrum, hue and opacity tracks
                </p>
              </div>
            </div>

            <div className="flex items-center gap-xs">
              <button
                type="button"
                onClick={handleEyedropper}
                className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-light-border-strong bg-light-background px-3 font-label text-[12px] text-light-on-background transition-colors hover:border-accent-cyan/60 hover:text-accent-cyan dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-primary"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  colorize
                </span>
                <span>Eyedropper</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const randH = Math.floor(Math.random() * 360);
                  const randS = 55 + Math.floor(Math.random() * 40);
                  const randV = 65 + Math.floor(Math.random() * 30);
                  const next = { h: randH, s: randS, v: randV };
                  setHsv(next);
                  setHexDraft(rgbToHex(hsvToRgb(next), uppercase));
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-light-border bg-light-background px-2.5 font-label text-[12px] text-light-text-secondary transition-colors hover:border-accent-cyan/60 hover:text-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  shuffle
                </span>
                <span>Random</span>
              </button>
            </div>
          </div>

          {/* Saturation / value plane */}
          <div
            ref={svRef}
            role="slider"
            aria-label="Saturation and brightness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={hsv.s}
            aria-valuetext={`Saturation ${hsv.s}%, brightness ${hsv.v}%`}
            tabIndex={0}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingSv(true);
              updateSvFromClient(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (draggingSv) updateSvFromClient(e.clientX, e.clientY);
            }}
            onPointerUp={() => setDraggingSv(false)}
            onPointerCancel={() => setDraggingSv(false)}
            onKeyDown={(e: ReactKeyboardEvent<HTMLDivElement>) => {
              const step = e.shiftKey ? 10 : 1;
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                const s = clamp(hsv.s + (e.key === 'ArrowRight' ? step : -step), 0, 100);
                const next = { ...hsv, s };
                setHsv(next);
                setHexDraft(rgbToHex(hsvToRgb(next), uppercase));
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                const v = clamp(hsv.v + (e.key === 'ArrowUp' ? step : -step), 0, 100);
                const next = { ...hsv, v };
                setHsv(next);
                setHexDraft(rgbToHex(hsvToRgb(next), uppercase));
              }
            }}
            className="relative h-56 w-full cursor-crosshair touch-none select-none overflow-hidden rounded-sm border border-light-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface sm:h-72 dark:border-dark-border-strong dark:focus-visible:ring-offset-[#0D1016]"
            style={{
              backgroundColor: `hsl(${hsv.h}, 100%, 50%)`,
              backgroundImage:
                'linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #ffffff, rgba(255,255,255,0))',
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(8,9,11,0.85),0_4px_12px_rgba(0,0,0,0.45)]"
              style={{
                left: `${hsv.s}%`,
                top: `${100 - hsv.v}%`,
                backgroundColor: hex,
              }}
            />
          </div>

          {/* Live swatch + hue + alpha */}
          <div className="flex flex-col gap-md sm:flex-row sm:items-center">
            <div
              className="h-14 w-full shrink-0 overflow-hidden rounded-sm border border-light-border-strong sm:w-20 dark:border-dark-border-strong"
              style={CHECKER_STYLE}
              aria-hidden="true"
            >
              <div className="h-full w-full" style={{ backgroundColor: previewCssColor }} />
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between font-label text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                  <span>Hue</span>
                  <span className="font-mono text-[11px] tabular-nums text-accent-cyan">{hsv.h}°</span>
                </div>
                <div
                  ref={hueRef}
                  role="slider"
                  aria-label="Hue"
                  aria-valuemin={0}
                  aria-valuemax={360}
                  aria-valuenow={hsv.h}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingHue(true);
                    updateHueFromClient(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (draggingHue) updateHueFromClient(e.clientX);
                  }}
                  onPointerUp={() => setDraggingHue(false)}
                  onPointerCancel={() => setDraggingHue(false)}
                  onKeyDown={(e: ReactKeyboardEvent<HTMLDivElement>) => {
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                      e.preventDefault();
                      nudgeHue((e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1));
                    }
                  }}
                  className="relative h-4 w-full cursor-pointer touch-none select-none rounded-full border border-light-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:border-dark-border-strong dark:focus-visible:ring-offset-[#0D1016]"
                  style={{
                    background:
                      'linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 h-5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-white bg-[#08090B]/40 shadow"
                    style={{ left: `${(hsv.h / 360) * 100}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between font-label text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                  <span>Opacity</span>
                  <span className="font-mono text-[11px] tabular-nums text-accent-cyan">{alpha}%</span>
                </div>
                <div
                  ref={alphaRef}
                  role="slider"
                  aria-label="Opacity"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={alpha}
                  aria-valuetext={`${alpha}% opacity`}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingAlpha(true);
                    updateAlphaFromClient(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (draggingAlpha) updateAlphaFromClient(e.clientX);
                  }}
                  onPointerUp={() => setDraggingAlpha(false)}
                  onPointerCancel={() => setDraggingAlpha(false)}
                  onKeyDown={(e: ReactKeyboardEvent<HTMLDivElement>) => {
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                      e.preventDefault();
                      const step = e.shiftKey ? 10 : 1;
                      setAlpha((prev) => clamp(prev + (e.key === 'ArrowRight' ? step : -step), 0, 100));
                    }
                  }}
                  className="relative h-4 w-full cursor-pointer touch-none select-none overflow-hidden rounded-full border border-light-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:border-dark-border-strong dark:focus-visible:ring-offset-[#0D1016]"
                  style={CHECKER_STYLE}
                >
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(to right, rgba(${rgb.r},${rgb.g},${rgb.b},0), rgba(${rgb.r},${rgb.g},${rgb.b},1))`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 h-5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-white bg-[#08090B]/40 shadow"
                    style={{ left: `${alpha}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Format readouts */}
      <section className="min-w-0 rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
        <div className="flex flex-wrap items-center justify-between gap-sm border-b border-light-border px-lg py-md dark:border-dark-border">
          <h3 className="font-label text-label-lg font-semibold text-light-on-background dark:text-dark-primary">
            Color formats
          </h3>
          <span className="font-body text-[11.5px] text-light-text-muted dark:text-dark-text-muted">
            Click any value to copy
          </span>
        </div>
        <div className="grid grid-cols-1 gap-sm p-lg sm:grid-cols-2 xl:grid-cols-3">
          {readouts.map(([label, val]) => (
            <button
              key={label}
              type="button"
              onClick={() => copyValue(label, val)}
              className="group flex min-w-0 items-center justify-between gap-sm rounded-sm border border-light-border bg-light-background px-md py-sm text-left transition-colors hover:border-accent-cyan/60 dark:border-dark-border dark:bg-dark-background-elevated"
            >
              <div className="min-w-0">
                <div className="font-label text-[10.5px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  {label}
                </div>
                <div className="truncate font-mono text-[12.5px] text-light-on-background dark:text-dark-primary">
                  {val}
                </div>
              </div>
              <span
                className="material-symbols-outlined shrink-0 text-[16px] text-light-text-muted transition-colors group-hover:text-accent-cyan dark:text-dark-text-muted"
                aria-hidden="true"
              >
                content_copy
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-lg md:grid-cols-2">
        {/* Harmonies */}
        <section className="flex min-w-0 flex-col gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <div>
            <h3 className="font-label text-label-lg font-semibold text-light-on-background dark:text-dark-primary">
              Harmonies &amp; tints
            </h3>
            <p className="mt-0.5 font-body text-[11.5px] text-light-text-muted dark:text-dark-text-muted">
              Generated from the current hue
            </p>
          </div>

          <div className="space-y-sm">
            {(
              [
                ['Complementary', harmonies.complementary],
                ['Analogous', harmonies.analogous],
                ['Triadic', harmonies.triadic],
              ] as const
            ).map(([title, list]) => (
              <div key={title} className="space-y-1">
                <div className="font-label text-[11.5px] text-light-text-secondary dark:text-dark-text-secondary">
                  {title}
                </div>
                <div className="flex h-8 overflow-hidden rounded-sm border border-light-border dark:border-dark-border">
                  {list.map((swatch, idx) => (
                    <button
                      key={`${title}-${idx}`}
                      type="button"
                      aria-label={`${title} ${swatch}`}
                      onClick={() => {
                        applyHex(swatch);
                        copyValue(title, swatch);
                      }}
                      className="flex-1 transition-opacity hover:opacity-90"
                      style={{ backgroundColor: swatch }}
                      title={swatch}
                    />
                  ))}
                </div>
              </div>
            ))}

            <div className="space-y-1 pt-1">
              <div className="font-label text-[11.5px] text-light-text-secondary dark:text-dark-text-secondary">
                Value scale
              </div>
              <div className="flex h-8 overflow-hidden rounded-sm border border-light-border dark:border-dark-border">
                {shades.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Apply ${swatch}`}
                    onClick={() => applyHex(swatch)}
                    className="flex-1 transition-opacity hover:opacity-90"
                    style={{ backgroundColor: swatch }}
                    title={swatch}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Contrast */}
        <section className="flex min-w-0 flex-col gap-md rounded-md border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <div>
            <h3 className="font-label text-label-lg font-semibold text-light-on-background dark:text-dark-primary">
              WCAG contrast
            </h3>
            <p className="mt-0.5 font-body text-[11.5px] text-light-text-muted dark:text-dark-text-muted">
              Best ink on this color: {bestInkDark ? '#08090B' : '#FFFFFF'}
            </p>
          </div>

          <div className="space-y-sm">
            <div
              className="flex items-center justify-between gap-sm rounded-sm border border-light-border px-md py-md dark:border-dark-border"
              style={{ backgroundColor: hex, color: '#FFFFFF' }}
            >
              <div className="min-w-0">
                <div className="font-label text-[13.5px] font-semibold">White label sample</div>
                <div className="font-mono text-[11px] tabular-nums opacity-90">
                  {whiteContrast.toFixed(2)}:1 ratio
                </div>
              </div>
              <span className="shrink-0 rounded-sm bg-black/35 px-2 py-0.5 font-mono text-[10px] font-medium">
                {gradeContrast(whiteContrast)}
              </span>
            </div>

            <div
              className="flex items-center justify-between gap-sm rounded-sm border border-light-border px-md py-md dark:border-dark-border"
              style={{ backgroundColor: hex, color: '#08090B' }}
            >
              <div className="min-w-0">
                <div className="font-label text-[13.5px] font-semibold">Dark label sample</div>
                <div className="font-mono text-[11px] tabular-nums opacity-85">
                  {darkContrast.toFixed(2)}:1 ratio
                </div>
              </div>
              <span className="shrink-0 rounded-sm bg-white/60 px-2 py-0.5 font-mono text-[10px] font-medium text-[#08090B]">
                {gradeContrast(darkContrast)}
              </span>
            </div>
          </div>

          <div className="mt-auto space-y-1.5 border-t border-light-border pt-md dark:border-dark-border">
            <div className="font-label text-[11.5px] text-light-text-secondary dark:text-dark-text-secondary">
              Primary output
            </div>
            <button
              type="button"
              onClick={() => copyValue(primaryFormatKey.toUpperCase(), primaryValue)}
              className="flex w-full items-center justify-between gap-sm rounded-sm border border-light-border bg-light-background px-md py-2 text-left font-mono text-[12px] text-light-on-background transition-colors hover:border-accent-cyan/60 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-primary"
            >
              <span className="truncate">{primaryValue}</span>
              <span className="material-symbols-outlined shrink-0 text-[15px] text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">
                content_copy
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );

  return <ToolWorkspaceLayout controls={controls} workspace={workspace} stickyControls />;
}
