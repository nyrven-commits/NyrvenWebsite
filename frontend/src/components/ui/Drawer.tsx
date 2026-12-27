import { useEffect } from 'react';
import type { ReactNode } from 'react';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  side?: 'left' | 'right';
  children: ReactNode;
  footer?: ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  side = 'right',
  children,
  footer,
}: DrawerProps) {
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

  const sideClass = side === 'right' ? 'right-0 border-l' : 'left-0 border-r';

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`fixed top-0 bottom-0 z-10 flex w-full max-w-md flex-col border-light-border bg-light-surface shadow-2xl dark:border-dark-border dark:bg-dark-surface ${sideClass}`}
      >
        <div className="flex items-start justify-between gap-md border-b border-light-border p-xl dark:border-dark-border">
          <div>
            {subtitle ? (
              <p className="mb-xs font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
                {subtitle}
              </p>
            ) : null}
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-light-border text-light-text-secondary hover:bg-light-surface-raised hover:text-light-on-surface dark:border-dark-border dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised dark:hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-xl">{children}</div>
        {footer ? (
          <div className="flex items-center justify-end gap-sm border-t border-light-border bg-light-surface-raised px-xl py-md dark:border-dark-border dark:bg-dark-background-elevated">
            {footer}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
