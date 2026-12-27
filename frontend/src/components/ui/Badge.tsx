import type { HTMLAttributes } from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'cyan'
  | 'magenta'
  | 'purple'
  | 'success'
  | 'warning'
  | 'error'
  | 'gold';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral:
    'bg-light-secondary text-light-text-secondary border-light-border dark:bg-dark-surface-raised dark:text-dark-text-secondary dark:border-dark-border',
  cyan: 'bg-accent-cyan/10 text-[#0B7F8C] border-accent-cyan/35 dark:text-accent-cyan',
  magenta: 'bg-accent-magenta/10 text-[#B01869] border-accent-magenta/35 dark:text-accent-magenta',
  purple: 'bg-accent-purple/10 text-[#5C39C7] border-accent-purple/35 dark:text-accent-purple',
  success: 'bg-success/10 text-[#1D7F47] border-success/35 dark:text-success',
  warning: 'bg-warning/15 text-[#8A6D00] border-warning/40 dark:text-warning',
  error: 'bg-error/10 text-[#C02642] border-error/35 dark:text-error',
  gold: 'bg-spectral-yellow/15 text-[#8A6D00] border-spectral-yellow/50 dark:text-spectral-yellow',
};

export function Badge({ variant = 'neutral', className = '', ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-xs rounded-full border px-sm py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide ${BADGE_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
