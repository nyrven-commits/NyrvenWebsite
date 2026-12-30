import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/shared/BrandLogo';

export interface AuthSplitShellProps {
  eyebrow?: string;
  headline: string;
  description: string;
  aside?: ReactNode;
  cardEyebrow?: string;
  cardMeta?: ReactNode;
  cardTitle?: string;
  cardDescription?: string;
  cardHeader?: ReactNode;
  children: ReactNode;
  maxWidthClass?: string;
}

export function AuthSplitShell({
  eyebrow = 'Independent Software Studio',
  headline,
  description,
  aside,
  cardEyebrow,
  cardMeta,
  cardTitle,
  cardDescription,
  cardHeader,
  children,
  maxWidthClass = 'max-w-[520px]',
}: AuthSplitShellProps) {
  return (
    <div className="mx-auto max-w-[1240px] px-lg sm:px-2xl">
      <div className="grid grid-cols-1 items-center gap-2xl lg:grid-cols-12 lg:gap-3xl">
        <aside className="flex flex-col gap-2xl hero-enter-1 lg:col-span-5">
          <div className="flex flex-col gap-md">
            <div className="flex items-center gap-sm">
              <BrandLogo className="h-7 w-auto object-contain dark:invert dark:brightness-200" />
              <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                {eyebrow}
              </span>
            </div>
            <h1 className="font-display text-display-lg text-light-on-background text-balance dark:text-dark-primary">
              {headline}
            </h1>
            <p className="max-w-prose font-body text-body-lg text-light-text-secondary text-pretty dark:text-dark-text-secondary">
              {description}
            </p>
          </div>

          {aside ? <div className="w-full">{aside}</div> : null}

          <div className="flex flex-col gap-xs border-t border-light-border pt-sm dark:border-dark-border">
            <span className="font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface">
              Production For Everything.
            </span>
            <span className="font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
              Software · Experiments · Useful Tools
            </span>
          </div>
        </aside>

        <div className="flex justify-center hero-enter-2 lg:col-span-7 lg:justify-end">
          <div
            className={`w-full ${maxWidthClass} flex flex-col gap-xl rounded-lg border border-light-border-strong bg-light-surface p-xl shadow-xl dark:border-dark-border-strong dark:bg-dark-surface sm:p-3xl`}
          >
            {cardHeader ? (
              cardHeader
            ) : cardTitle ? (
              <div className="flex flex-col gap-xs">
                {(cardEyebrow || cardMeta) && (
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    {cardEyebrow ? (
                      <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                        {cardEyebrow}
                      </span>
                    ) : (
                      <span />
                    )}
                    {cardMeta}
                  </div>
                )}
                <h2 className="font-display text-[26px] font-bold leading-[1.15] tracking-[-0.025em] text-light-on-surface dark:text-dark-primary sm:text-[30px]">
                  {cardTitle}
                </h2>
                {cardDescription ? (
                  <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    {cardDescription}
                  </p>
                ) : null}
              </div>
            ) : null}

            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
