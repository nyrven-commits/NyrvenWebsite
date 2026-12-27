import { useEffect } from 'react';
import type { ReactNode } from 'react';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
}: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-lg"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 flex w-full flex-col overflow-hidden rounded-lg border border-light-border bg-light-surface shadow-2xl dark:border-dark-border dark:bg-dark-surface ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-md border-b border-light-border p-xl dark:border-dark-border">
          <div>
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h2>
            {description ? (
              <p className="mt-xs text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-light-border text-light-text-secondary hover:bg-light-surface-raised hover:text-light-on-surface dark:border-dark-border dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised dark:hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-xl">{children}</div>
        {footer ? (
          <div className="flex items-center justify-end gap-sm border-t border-light-border bg-light-surface-raised px-xl py-md dark:border-dark-border dark:bg-dark-background-elevated">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
