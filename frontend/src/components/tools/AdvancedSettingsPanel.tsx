import { useMemo, useState } from 'react';
import type { ToolSettingField } from '@/data/toolPresets';
import type { SettingValues } from '@/utils/toolProcessors';
import { ToolRangeSlider, ToolSelect, ToolToggleSwitch } from './ToolControls';

interface AdvancedSettingsPanelProps {
  fields: ToolSettingField[];
  values: SettingValues;
  defaults: SettingValues;
  onChange: (key: string, value: string | number | boolean | string[]) => void;
  onReset: () => void;
  commandPreview?: string;
  defaultOpen?: boolean;
  title?: string;
}

export function AdvancedSettingsPanel({
  fields,
  values,
  defaults,
  onChange,
  onReset,
  commandPreview,
  defaultOpen = true,
  title = 'Output Options',
}: AdvancedSettingsPanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [showPreview, setShowPreview] = useState(false);

  const visibleFields = useMemo(
    () =>
      fields.filter((f) => {
        if (!f.when) return true;
        return values[f.when.key] === f.when.equals;
      }),
    [fields, values],
  );

  const groups = useMemo(() => {
    const map = new Map<string, ToolSettingField[]>();
    for (const f of visibleFields) {
      const list = map.get(f.group) ?? [];
      list.push(f);
      map.set(f.group, list);
    }
    return Array.from(map.entries());
  }, [visibleFields]);

  const modifiedCount = useMemo(() => {
    let count = 0;
    for (const f of fields) {
      const cur = values[f.key];
      const def = defaults[f.key];
      if (Array.isArray(cur) && Array.isArray(def)) {
        if (cur.length !== def.length || cur.some((v, i) => v !== def[i])) count += 1;
      } else if (cur !== def) {
        count += 1;
      }
    }
    return count;
  }, [fields, values, defaults]);

  if (fields.length === 0) return null;

  return (
    <div className="rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-sm px-lg py-md">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="group flex items-center gap-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded border border-light-border bg-light-background text-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              tune
            </span>
          </span>
          <span className="font-headline text-[15px] font-semibold text-light-on-background dark:text-dark-primary">
            {title}
          </span>
          {modifiedCount > 0 ? (
            <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] font-medium text-accent-cyan">
              {modifiedCount} custom
            </span>
          ) : (
            <span className="rounded-sm border border-light-border bg-light-background px-2 py-0.5 font-mono text-[10px] text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted">
              {fields.length} params
            </span>
          )}
          <span
            className={`material-symbols-outlined text-[18px] text-light-text-muted transition-transform duration-200 dark:text-dark-text-muted ${
              open ? 'rotate-180 text-accent-cyan' : ''
            }`}
            aria-hidden="true"
          >
            expand_more
          </span>
        </button>

        <div className="flex items-center gap-xs">
          {commandPreview ? (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className={`inline-flex h-7 items-center gap-1 rounded border px-2.5 font-mono text-[10.5px] transition-colors ${
                showPreview
                  ? 'border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                  : 'border-light-border bg-light-background text-light-text-secondary hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary dark:hover:border-dark-border-strong'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                terminal
              </span>
              <span>{showPreview ? 'Hide Spec' : 'Pipeline Spec'}</span>
            </button>
          ) : null}
          {modifiedCount > 0 ? (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-7 items-center gap-1 rounded border border-light-border bg-light-background px-2.5 font-mono text-[10.5px] text-light-text-muted transition-colors hover:border-light-border-strong hover:text-light-on-background dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted dark:hover:border-dark-border-strong dark:hover:text-dark-on-background"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                restart_alt
              </span>
              <span>Reset</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Grouped Controls Grid */}
      {open ? (
        <div className="divide-y divide-light-border border-t border-light-border dark:divide-dark-border dark:border-dark-border">
          {groups.map(([groupName, groupFields]) => (
            <div key={groupName} className="space-y-3 px-lg py-lg">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan/80" aria-hidden="true" />
                <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-light-text-muted dark:text-dark-text-muted">
                  {groupName}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-x-md gap-y-4 sm:grid-cols-2">
                {groupFields.map((field) => {
                  const val = values[field.key];
                  return (
                    <div
                      key={field.key}
                      className={`flex flex-col gap-1.5 ${
                        field.type === 'multiselect' ? 'sm:col-span-2' : ''
                      }`}
                    >
                      {field.type === 'toggle' ? (
                        <div className="flex h-full flex-col justify-end">
                          <ToolToggleSwitch
                            label={field.label}
                            checked={Boolean(val)}
                            onChange={(next) => onChange(field.key, next)}
                          />
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor={`opt-${field.key}`}
                              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
                            >
                              {field.label}
                            </label>
                            {field.type === 'range' ? (
                              <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-accent-cyan">
                                {String(val)}
                                {field.unit || ''}
                              </span>
                            ) : null}
                          </div>

                          {field.type === 'select' ? (
                            <ToolSelect
                              id={`opt-${field.key}`}
                              options={field.options || []}
                              value={String(val ?? '')}
                              onChange={(next) => onChange(field.key, next)}
                            />
                          ) : field.type === 'range' ? (
                            <ToolRangeSlider
                              id={`opt-${field.key}`}
                              min={field.min ?? 0}
                              max={field.max ?? 100}
                              step={field.step ?? 1}
                              value={Number(val ?? field.defaultValue)}
                              unit={field.unit}
                              onChange={(next) => onChange(field.key, next)}
                            />
                          ) : field.type === 'number' ? (
                            <div className="relative flex items-center">
                              <input
                                id={`opt-${field.key}`}
                                type="number"
                                min={field.min}
                                max={field.max}
                                placeholder={field.placeholder}
                                value={val === '' ? '' : String(val ?? '')}
                                onChange={(e) =>
                                  onChange(field.key, e.target.value === '' ? '' : Number(e.target.value))
                                }
                                className={`h-10 w-full rounded-md border border-light-border bg-light-background px-3 font-mono text-[13px] tabular-nums text-light-on-surface placeholder:text-light-text-muted transition-colors hover:border-light-border-strong focus:border-accent-cyan/70 focus:outline-none focus:ring-2 focus:ring-accent-cyan/20 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface dark:hover:border-dark-border-strong ${
                                  field.unit ? 'pr-12' : ''
                                }`}
                              />
                              {field.unit ? (
                                <span className="pointer-events-none absolute right-2 rounded-sm bg-light-surface px-1.5 py-0.5 font-mono text-[10px] text-light-text-muted dark:bg-dark-surface dark:text-dark-text-muted">
                                  {field.unit}
                                </span>
                              ) : null}
                            </div>
                          ) : field.type === 'color' ? (
                            <div className="flex h-10 items-center gap-2 rounded-md border border-light-border bg-light-background px-2.5 transition-colors hover:border-light-border-strong focus-within:border-accent-cyan/70 focus-within:ring-2 focus-within:ring-accent-cyan/20 dark:border-dark-border dark:bg-dark-background-elevated dark:hover:border-dark-border-strong">
                              <label className="relative h-6 w-8 shrink-0 cursor-pointer overflow-hidden rounded border border-white/20">
                                <span
                                  className="block h-full w-full"
                                  style={{ backgroundColor: String(val || '#FFFFFF') }}
                                />
                                <input
                                  id={`opt-${field.key}`}
                                  type="color"
                                  value={String(val || '#FFFFFF')}
                                  onChange={(e) => onChange(field.key, e.target.value)}
                                  className="absolute inset-0 cursor-pointer opacity-0"
                                />
                              </label>
                              <input
                                type="text"
                                value={String(val || '#FFFFFF')}
                                onChange={(e) => onChange(field.key, e.target.value)}
                                className="w-full bg-transparent font-mono text-[12.5px] uppercase tracking-wider text-light-on-surface focus:outline-none dark:text-dark-on-surface"
                              />
                            </div>
                          ) : field.type === 'multiselect' ? (
                            <div className="flex flex-wrap gap-1.5 rounded-md border border-light-border bg-light-background p-2 dark:border-dark-border dark:bg-dark-background-elevated">
                              {field.options?.map((opt) => {
                                const selectedList = Array.isArray(val) ? val : [];
                                const active = selectedList.includes(opt.value);
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                      const next = active
                                        ? selectedList.filter((x) => x !== opt.value)
                                        : [...selectedList, opt.value];
                                      onChange(field.key, next);
                                    }}
                                    className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-mono text-[11px] transition-colors ${
                                      active
                                        ? 'border border-accent-cyan/60 bg-accent-cyan/15 font-medium text-accent-cyan'
                                        : 'border border-light-border bg-light-surface text-light-text-secondary hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
                                    }`}
                                  >
                                    {active ? (
                                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                        check
                                      </span>
                                    ) : null}
                                    <span>{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <input
                              id={`opt-${field.key}`}
                              type="text"
                              placeholder={field.placeholder}
                              value={String(val ?? '')}
                              onChange={(e) => onChange(field.key, e.target.value)}
                              className="h-10 rounded-md border border-light-border bg-light-background px-3 font-mono text-[13px] text-light-on-surface placeholder:text-light-text-muted transition-colors hover:border-light-border-strong focus:border-accent-cyan/70 focus:outline-none focus:ring-2 focus:ring-accent-cyan/20 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface dark:hover:border-dark-border-strong"
                            />
                          )}

                          {field.description ? (
                            <span className="font-body text-[11px] leading-snug text-light-text-muted dark:text-dark-text-muted">
                              {field.description}
                            </span>
                          ) : null}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {showPreview && commandPreview ? (
        <div className="rounded-b-lg border-t border-light-border bg-[#0A0C10] px-lg py-md dark:border-dark-border">
          <div className="mb-1.5 flex items-center justify-between gap-sm">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-dark-text-muted">
              Output Pipeline Spec
            </span>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(commandPreview).catch(() => {})}
              className="inline-flex items-center gap-1 font-mono text-[10px] text-accent-cyan hover:underline"
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                content_copy
              </span>
              <span>Copy</span>
            </button>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11.5px] leading-relaxed text-[#A7F3D0]">
            {commandPreview}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
