import { forwardRef, useId } from 'react';
import type { TextareaHTMLAttributes } from 'react';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  showCount?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, showCount = false, maxLength, value, id, className = '', ...props },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const currentLen = typeof value === 'string' ? value.length : 0;

  return (
    <div className="flex flex-col gap-xs">
      <div className="flex items-center justify-between gap-sm">
        {label ? (
          <label
            htmlFor={textareaId}
            className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
          >
            {label}
          </label>
        ) : (
          <span />
        )}
        {showCount && typeof maxLength === 'number' ? (
          <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
            {currentLen}/{maxLength}
          </span>
        ) : null}
      </div>
      <textarea
        ref={ref}
        id={textareaId}
        maxLength={maxLength}
        value={value}
        className={`min-h-[104px] w-full rounded border bg-light-surface px-md py-sm text-body-sm text-light-on-surface placeholder:text-light-text-muted focus:border-accent-cyan focus:outline-none focus:ring-1 focus:ring-accent-cyan disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-background-elevated dark:text-dark-on-surface dark:placeholder:text-dark-text-muted ${
          error
            ? 'border-error focus:border-error focus:ring-error'
            : 'border-light-border dark:border-dark-border'
        } ${className}`}
        aria-invalid={error ? 'true' : undefined}
        {...props}
      />
      {error ? (
        <p className="text-body-sm text-error">{error}</p>
      ) : hint ? (
        <p className="text-body-sm text-light-text-muted dark:text-dark-text-muted">{hint}</p>
      ) : null}
    </div>
  );
});
