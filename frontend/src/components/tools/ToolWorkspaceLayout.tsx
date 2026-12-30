import type { ReactNode } from 'react';

/**
 * Consistent two-column workspace layout used by every NYRVEN tool page.
 *
 * Desktop: left control panel (~360px) + right flexible preview/output workspace.
 * Mobile (< 768px): stacked columns, control panel above preview.
 *
 * The main page scrolls naturally; panels do not introduce nested scrolling unless
 * a workspace explicitly opts into it.
 */
interface ToolWorkspaceLayoutProps {
  /** Left-side tool controls, configuration and actions. */
  controls: ReactNode;
  /** Right-side preview, editor, output or results. */
  workspace: ReactNode;
  /** Optional header title rendered above the controls column. */
  title?: ReactNode;
  /** Optional subtitle/description rendered below the title. */
  subtitle?: ReactNode;
  /** Width of the left controls column on desktop. Default 360px. */
  controlsWidth?: string;
  className?: string;
}

export function ToolWorkspaceLayout({
  controls,
  workspace,
  title,
  subtitle,
  controlsWidth = '360px',
  className = '',
}: ToolWorkspaceLayoutProps) {
  return (
    <div
      className={`grid grid-cols-1 lg:grid-cols-12 gap-xl ${className}`}
    >
      {title && (
        <div className="lg:col-span-12 space-y-xs">
          <h2 className="font-headline text-title-lg text-light-on-background dark:text-dark-primary tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              {subtitle}
            </p>
          )}
        </div>
      )}
      {/* LEFT CONTROLS */}
      <div
        className={`lg:col-span-4 w-full min-w-0 ${controlsWidth ? `max-w-[${controlsWidth}]` : ''}`}
      >
        <div className="sticky top-[78px] z-10">{controls}</div>
      </div>
      {/* RIGHT WORKSPACE */}
      <div className="lg:col-span-8 min-w-0">{workspace}</div>
    </div>
  );
}

export function ToolPanel(props: { children: ReactNode; className?: string }) {
  const { children, className = '' } = props;
  return (
    <div
      className={`flex flex-col gap-lg min-w-0 ${className}`}
    >
      {children}
    </div>
  );
}

export function ToolSection({
  children,
  title,
  description,
  className = '',
}: {
  children: ReactNode;
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <section
      className={`rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface ${className}`}
    >
      {title && (
        <div className="flex flex-wrap items-center gap-xs mb-xl">
          <h3 className="font-label text-label-md font-semibold text-light-on-background dark:text-dark-primary">
            {title}
          </h3>
        </div>
      )}
      {description && (
        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-muted mb-xl">
          {description}
        </p>
      )}
      <div className="space-y-lg">{children}</div>
    </section>
  );
}

export function ToolCard({
  children,
  title,
  description,
  className = '',
}: {
  children: ReactNode;
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <div
      className={`rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface ${className}`}
    >
      {title && (
        <h3 className="font-label text-label-md font-semibold text-light-on-background dark:text-dark-primary mb-xs">
          {title}
        </h3>
      )}
      {description && (
        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-muted mb-lg">
          {description}
        </p>
      )}
      {children}
    </div>
  );
}
