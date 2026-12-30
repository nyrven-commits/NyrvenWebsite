import type { HTMLAttributes } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
}

export function Card({ elevated = false, className = '', ...props }: CardProps) {
  const surfaceClass = elevated
    ? 'bg-light-surface-raised dark:bg-dark-surface-raised'
    : 'bg-light-surface dark:bg-dark-surface';

  return (
    <div
      className={`rounded-md border border-light-border dark:border-dark-border ${surfaceClass} ${className}`}
      {...props}
    />
  );
}

export function CardHeader({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`p-xl pb-md ${className}`} {...props} />;
}

export function CardTitle({ className = '', ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={`font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface ${className}`}
      {...props}
    />
  );
}

export function CardDescription({ className = '', ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={`mt-xs text-body-sm text-light-text-secondary dark:text-dark-text-secondary ${className}`}
      {...props}
    />
  );
}

export function CardContent({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`p-xl pt-md ${className}`} {...props} />;
}

export function CardFooter({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex items-center gap-sm border-t border-light-border px-xl py-md dark:border-dark-border ${className}`}
      {...props}
    />
  );
}
