import type { ReactNode } from 'react';

export interface DataTableShellProps {
  title: string;
  subtitle?: string;
  toolbar?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/**
 * Reusable shell for sortable/filterable/paginated data tables across Wallet & Admin modules.
 */
export function DataTableShell({
  title,
  subtitle,
  toolbar,
  children,
  footer,
  className = '',
}: DataTableShellProps) {
  return (
    <section
      className={`overflow-hidden rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface ${className}`}
    >
      <div className="flex flex-col gap-md border-b border-light-border p-xl dark:border-dark-border sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-xs text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              {subtitle}
            </p>
          ) : null}
        </div>
        {toolbar ? <div className="flex flex-wrap items-center gap-sm">{toolbar}</div> : null}
      </div>

      <div className="overflow-x-auto">{children}</div>

      {footer ? (
        <div className="flex flex-col gap-sm border-t border-light-border bg-light-surface-raised px-xl py-md text-body-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary sm:flex-row sm:items-center sm:justify-between">
          {footer}
        </div>
      ) : null}
    </section>
  );
}
