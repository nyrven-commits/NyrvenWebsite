import { forwardRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-md text-label-md rounded-sm gap-xs',
  md: 'h-10 px-lg text-label-lg rounded gap-sm',
  lg: 'h-12 px-xl text-label-lg rounded gap-sm',
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'nyrven-primary-btn bg-light-primary text-light-on-primary border border-transparent dark:bg-dark-primary dark:text-dark-on-primary',
  secondary:
    'nyrven-btn bg-light-surface text-light-on-surface border border-light-border dark:bg-dark-surface dark:text-dark-on-surface dark:border-dark-border',
  ghost:
    'bg-transparent text-light-text-secondary border border-transparent hover:bg-light-secondary hover:text-light-on-background dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised dark:hover:text-dark-on-surface',
  danger:
    'bg-error/15 text-error border border-error/40 hover:bg-error hover:text-on-error transition-colors duration-state-change',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    leftIcon,
    rightIcon,
    disabled,
    className = '',
    children,
    type = 'button',
    ...props
  },
  ref,
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center whitespace-nowrap font-label focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-50 ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!loading ? rightIcon : null}
    </button>
  );
});
