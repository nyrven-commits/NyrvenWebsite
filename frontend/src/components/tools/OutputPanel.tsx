import type { ReactNode } from 'react';

interface OutputPanelProps {
  children: ReactNode;
  title?: string;
  className?: string;
}

/**
 * Standard right-hand output / preview panel. Wraps content in a consistent
 * surface with an optional header. Used for image preview, SVG output, editor
 * output and document results.
 */
export function OutputPanel({
  children,
  title,
  className = '',
}: OutputPanelProps) {
  return (
    <div
      className={`flex flex-col min-w-0 rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface ${className}`}
    >
      {title && (
        <div className="flex items-center gap-xs mb-xl">
          <h3 className="font-label text-label-md font-semibold text-light-on-background dark:text-dark-primary">
            {title}
          </h3>
        </div>
      )}
      <div className="flex-1 overflow-auto min-h-0">{children}</div>
    </div>
  );
}

interface SettingsGridProps {
  children: ReactNode;
  cols?: number;
  className?: string;
}

/**
 * Two-column settings grid on desktop, single column on mobile. Wraps a set of
 * form controls (Input, Select, ToolRangeSlider, ToolToggleSwitch, etc.).
 */
const SETTINGS_GRID_COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

export function SettingsGrid({
  children,
  cols = 2,
  className = '',
}: SettingsGridProps) {
  return (
    <div
      className={`grid min-w-0 gap-md ${SETTINGS_GRID_COLS[cols] ?? SETTINGS_GRID_COLS[2]} ${className}`}
    >
      {children}
    </div>
  );
}

interface SettingsFieldProps {
  label: string;
  description?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Standard label + control + description row for a single setting field.
 * Keeps labels from colliding with controls and placeholders from clipping.
 */
export function SettingsField({
  label,
  description,
  error,
  children,
  className = '',
}: SettingsFieldProps) {
  return (
    <div
      className={`flex flex-col gap-xs min-w-0 ${className}`}
    >
      <div className="flex items-center gap-xs">
        <span
          className="font-label text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface"
        >
          {label}
        </span>
        {error && (
          <span className="text-error font-mono text-[10px]">
            {error}
          </span>
        )}
      </div>
      <div className="min-w-0">{children}</div>
      {description && !error && (
        <p className="font-body text-body-xs text-light-text-muted dark:text-dark-text-muted">
          {description}
        </p>
      )}
      {error && description && (
        <p className="font-body text-body-xs text-error">
          {description}
        </p>
      )}
    </div>
  );
}

interface ProcessingStatusProps {
  stage: string;
  message: string;
  value: number; // 0-100
  title?: string;
  className?: string;
}

/**
 * Unified processing status: title, message and determinate progress bar.
 */
export function ProcessingStatus({
  stage,
  message,
  value,
  title = 'Processing',
  className = '',
}: ProcessingStatusProps) {
  return (
    <div
      className={`flex flex-col gap-sm min-w-0 ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className="font-label text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
          {title}
        </span>
        <span className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
          {Math.round(value)}%
        </span>
      </div>
      <div className="flex items-center gap-xs">
        <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted shrink-0">
          {stage}
        </span>
      </div>
      <div className="h-2 w-full rounded-full border border-light-border bg-light-background dark:border-dark-border dark:bg-dark-surface overflow-hidden">
        <div
          className="h-full bg-accent-cyan transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
      {message && (
        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
          {message}
        </p>
      )}
    </div>
  );
}

interface ResultSummaryProps {
  verdict: 'passed' | 'failed' | 'pending';
  summary: string;
  metrics?: Array<{ label: string; value: string | number }>;
  actions?: ReactNode;
  className?: string;
}

/**
 * Post-processing result summary: verdict, summary line, optional metric chips
 * and action buttons (download, etc.).
 */
export function ResultSummary({
  verdict,
  summary,
  metrics,
  actions,
  className = '',
}: ResultSummaryProps) {
  const passed = verdict === 'passed';
  const failed = verdict === 'failed';
  return (
    <div
      className={`rounded-lg border p-xl min-w-0 ${className} ${
        passed
          ? 'border-spectral-green/30 bg-spectral-green/10'
          : failed
          ? 'border-[#F2A93B]/30 bg-[#F2A93B]/10'
          : 'border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface'
      }`}
    >
      <div className="flex items-start gap-sm">
        <span
          className={`material-symbols-outlined text-[24px] shrink-0 mt-0.5 ${
            passed ? 'text-spectral-green' : failed ? 'text-[#F2A93B]' : 'text-light-text-muted'
          }`}
          aria-hidden="true"
        >
          {passed ? 'verified' : failed ? 'warning' : 'pending'}
        </span>
        <div>
          <div
            className={`font-medium ${
              passed ? 'text-spectral-green dark:text-spectral-green'
              : failed ? 'text-[#F2A93B] dark:text-[#F2A93B]'
              : 'text-light-on-surface dark:text-dark-on-surface'
            }`}
          >
            {summary}
          </div>
          <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-muted mt-xs">
            {passed
              ? 'All quality thresholds passed.'
              : failed ? 'Below target on one or more criteria.' : 'Waiting for output.'}
          </p>
        </div>
      </div>
      {metrics && metrics.length > 0 && (
        <div className="mt-lg grid gap-xs md:grid-cols-4">
          {metrics.map((m) => (
            <div
              key={m.label}
              className="rounded border border-light-border bg-light-surface p-sm dark:border-dark-border dark:bg-dark-surface"
            >
              <div className="text-[10px] text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                {m.label}
              </div>
              <div className="font-mono text-[11px] font-medium text-light-on-surface dark:text-dark-on-surface">
                {m.value}
              </div>
            </div>
          ))}
        </div>
      )}
      {actions && <div className="mt-lg flex flex-wrap gap-sm">{actions}</div>}
    </div>
  );
}

interface EmptyStateWithActionProps {
  icon?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Empty state shown before a file is uploaded or processed.
 */
export function EmptyStateWithAction({
  icon = 'inbox',
  title,
  description,
  action,
  className = '',
}: EmptyStateWithActionProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-lg border border-dashed border-light-border bg-light-surface px-xl py-3xl text-center dark:border-dark-border dark:bg-dark-surface ${className}`}
    >
      <span
        className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border bg-light-surface-raised text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted mb-md"
      >
        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
          {icon}
        </span>
      </span>
      <h3 className="font-headline text-title-md text-light-on-background dark:text-dark-primary">
        {title}
      </h3>
      {description && (
        <p className="mt-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-muted max-w-md">
          {description}
        </p>
      )}
      {action && <div className="mt-lg">{action}</div>}
    </div>
  );
}
