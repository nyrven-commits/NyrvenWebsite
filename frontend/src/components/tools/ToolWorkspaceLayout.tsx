import type { CSSProperties, ReactNode } from 'react';

/**
 * Consistent two-column workspace layout used by every NYRVEN tool workspace.
 *
 * Desktop (>= 1024px): left controls rail (~340-400px) + flexible preview/output.
 * Tablet/mobile: stacked, controls first, preview below.
 *
 * The page scrolls naturally; panels never own a nested scroll container unless a
 * workspace explicitly opts into it.
 */
interface ToolWorkspaceLayoutProps {
  /** Left-side tool controls, configuration and actions. */
  controls: ReactNode;
  /** Right-side preview, editor, output or results. */
  workspace: ReactNode;
  /** Optional workspace title rendered above both columns. */
  title?: ReactNode;
  /** Optional subtitle/description rendered below the title. */
  subtitle?: ReactNode;
  /** Max width of the left controls rail on desktop. Default 360px. */
  controlsWidth?: string;
  /** Pin the controls rail while the workspace scrolls. */
  stickyControls?: boolean;
  className?: string;
}

export function ToolWorkspaceLayout({
  controls,
  workspace,
  title,
  subtitle,
  controlsWidth = '360px',
  stickyControls = false,
  className = '',
}: ToolWorkspaceLayoutProps) {
  return (
    <div
      className={`grid min-w-0 grid-cols-1 items-start gap-lg lg:grid-cols-12 ${className}`}
      style={{ '--tool-controls-max': controlsWidth } as CSSProperties}
    >
      {(title || subtitle) && (
        <div className="min-w-0 space-y-xs lg:col-span-12">
          {title && (
            <h2 className="font-headline text-title-lg tracking-tight text-light-on-background dark:text-dark-primary">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              {subtitle}
            </p>
          )}
        </div>
      )}

      <div className="w-full min-w-0 lg:col-span-4 lg:max-w-[var(--tool-controls-max)]">
        <div className={`min-w-0 ${stickyControls ? 'lg:sticky lg:top-[84px]' : ''}`}>{controls}</div>
      </div>

      <div className="min-w-0 lg:col-span-8">{workspace}</div>
    </div>
  );
}

/** Vertical stack of control groups inside the left rail. */
export function ToolPanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`flex min-w-0 flex-col gap-lg ${className}`}>{children}</div>;
}

interface ToolSectionProps {
  children: ReactNode;
  title?: string;
  description?: string;
  /** Optional trailing content in the section header (badges, reset buttons). */
  action?: ReactNode;
  /** Render without the card surface (for stacking cards inside). */
  bare?: boolean;
  className?: string;
}

/** Card section used for grouped controls inside a workspace column. */
export function ToolSection({
  children,
  title,
  description,
  action,
  bare = false,
  className = '',
}: ToolSectionProps) {
  return (
    <section
      className={`min-w-0 ${
        bare
          ? ''
          : 'rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface'
      } ${className}`}
    >
      {(title || action) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-sm ${
            bare ? 'mb-md' : 'border-b border-light-border px-lg py-md dark:border-dark-border'
          }`}
        >
          <div className="min-w-0">
            {title && (
              <h3 className="font-label text-label-lg font-semibold text-light-on-background dark:text-dark-primary">
                {title}
              </h3>
            )}
            {description && (
              <p className="mt-0.5 font-body text-[11.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
                {description}
              </p>
            )}
          </div>
          {action && <div className="flex shrink-0 items-center gap-xs">{action}</div>}
        </div>
      )}
      <div className={`min-w-0 ${bare ? '' : 'space-y-md p-lg'}`}>{children}</div>
    </section>
  );
}

interface ToolCardProps {
  children: ReactNode;
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/** Standalone surface card (results, metrics, preview stages). */
export function ToolCard({
  children,
  title,
  description,
  action,
  className = '',
}: ToolCardProps) {
  return (
    <div
      className={`min-w-0 rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-sm border-b border-light-border px-lg py-md dark:border-dark-border">
          <div className="min-w-0">
            {title && (
              <h3 className="font-label text-label-lg font-semibold text-light-on-background dark:text-dark-primary">
                {title}
              </h3>
            )}
            {description && (
              <p className="mt-0.5 font-body text-[11.5px] leading-snug text-light-text-muted dark:text-dark-text-muted">
                {description}
              </p>
            )}
          </div>
          {action && <div className="flex shrink-0 items-center gap-xs">{action}</div>}
        </div>
      )}
      <div className="min-w-0 p-lg">{children}</div>
    </div>
  );
}
