import type { ReactNode } from 'react';

interface StateViewProps {
  icon?: string;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon = 'inbox',
  title,
  description,
  action,
  className = '',
}: StateViewProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-md border border-dashed border-light-border bg-light-surface px-xl py-3xl text-center dark:border-dark-border dark:bg-dark-surface ${className}`}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border bg-light-surface-raised text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted">
        <span className="material-symbols-outlined text-[24px]">{icon}</span>
      </span>
      <h3 className="mt-lg font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
        {title}
      </h3>
      <p className="mt-xs max-w-md text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
        {description}
      </p>
      {action ? <div className="mt-lg">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  icon = 'error',
  title,
  description,
  action,
  className = '',
}: StateViewProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-md border border-error/35 bg-error/5 px-xl py-3xl text-center ${className}`}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-md border border-error/40 bg-error/10 text-error">
        <span className="material-symbols-outlined text-[24px]">{icon}</span>
      </span>
      <h3 className="mt-lg font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
        {title}
      </h3>
      <p className="mt-xs max-w-md text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
        {description}
      </p>
      {action ? <div className="mt-lg">{action}</div> : null}
    </div>
  );
}

export function RestrictedState({
  icon = 'lock',
  title,
  description,
  action,
  className = '',
}: StateViewProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-md border border-warning/35 bg-warning/5 px-xl py-3xl text-center ${className}`}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-md border border-warning/40 bg-warning/10 text-[#8A6D00] dark:text-warning">
        <span className="material-symbols-outlined text-[24px]">{icon}</span>
      </span>
      <h3 className="mt-lg font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
        {title}
      </h3>
      <p className="mt-xs max-w-md text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
        {description}
      </p>
      {action ? <div className="mt-lg">{action}</div> : null}
    </div>
  );
}
