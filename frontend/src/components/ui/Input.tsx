import { forwardRef, useId } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightAdornment?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, leftIcon, rightAdornment, id, className = '', ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="flex flex-col gap-xs">
      {label ? (
        <label
          htmlFor={inputId}
          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
        >
          {label}
        </label>
      ) : null}
      <div className="relative flex items-center">
        {leftIcon ? (
          <span className="pointer-events-none absolute left-md text-light-text-muted dark:text-dark-text-muted">
            {leftIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          className={`h-10 w-full rounded border bg-light-surface text-body-sm text-light-on-surface placeholder:text-light-text-muted focus:border-accent-cyan focus:outline-none focus:ring-1 focus:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
            error
              ? 'border-error focus:border-error focus:ring-error'
              : 'border-light-border dark:border-dark-border'
          } ${leftIcon ? 'pl-10' : 'pl-md'} ${rightAdornment ? 'pr-12' : 'pr-md'} ${className}`}
          aria-invalid={error ? 'true' : undefined}
          {...props}
        />
        {rightAdornment ? (
          <div className="absolute right-sm flex items-center">{rightAdornment}</div>
        ) : null}
      </div>
      {error ? (
        <p className="text-body-sm text-error">{error}</p>
      ) : hint ? (
        <p className="text-body-sm text-light-text-muted dark:text-dark-text-muted">{hint}</p>
      ) : null}
    </div>
  );
});
