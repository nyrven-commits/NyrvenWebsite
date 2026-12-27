import type { ReactNode } from 'react';

export interface AuthSplitShellProps {
  eyebrow?: string;
  headline: string;
  description: string;
  aside?: ReactNode;
  children: ReactNode;
}

/** Two-column editorial shell stub matching refs/user/auth/* desktop layout. */
export function AuthSplitShell({
  eyebrow = 'INDEPENDENT SOFTWARE STUDIO',
  headline,
  description,
  aside,
  children,
}: AuthSplitShellProps) {
  return (
    <div className="grid min-h-[420px] overflow-hidden rounded-lg border border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background lg:grid-cols-2">
      <div className="flex flex-col justify-between gap-xl border-b border-light-border p-2xl dark:border-dark-border lg:border-b-0 lg:border-r">
        <div className="space-y-md">
          <div className="flex items-center gap-sm">
            <img
              src="/assets/nyrven-logo.png"
              alt="NYRVEN"
              className="h-5 w-auto object-contain dark:invert dark:brightness-200"
            />
            <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
              {eyebrow}
            </span>
          </div>
          <h2 className="font-display text-headline-lg text-light-on-background dark:text-dark-on-background">
            {headline}
          </h2>
          <p className="max-w-md text-body-md text-light-text-secondary dark:text-dark-text-secondary">
            {description}
          </p>
        </div>

        {aside ? (
          <div>{aside}</div>
        ) : (
          <div className="border-t border-light-border pt-md dark:border-dark-border">
            <p className="font-headline text-body-sm font-semibold">Production For Everything.</p>
            <p className="text-body-sm text-light-text-muted dark:text-dark-text-muted">
              Software · Experiments · Useful Tools
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-center bg-light-surface p-2xl dark:bg-dark-surface">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
