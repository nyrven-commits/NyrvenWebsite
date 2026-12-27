import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ToastItem, ToastVariant } from '@/types/ui';

interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastContextValue {
  pushToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_META: Record<ToastVariant, { icon: string; accent: string; border: string }> = {
  success: {
    icon: 'check_circle',
    accent: 'text-success',
    border: 'border-success/35',
  },
  error: {
    icon: 'error',
    accent: 'text-error',
    border: 'border-error/35',
  },
  warning: {
    icon: 'warning',
    accent: 'text-warning',
    border: 'border-warning/35',
  },
  info: {
    icon: 'info',
    accent: 'text-accent-cyan',
    border: 'border-accent-cyan/35',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (input: ToastInput) => {
      const id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const durationMs = input.durationMs ?? 4500;
      const toast: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        variant: input.variant ?? 'info',
        durationMs,
      };

      setToasts((prev) => [toast, ...prev].slice(0, 5));

      if (durationMs > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast],
  );

  const value = useMemo(() => ({ pushToast, dismissToast }), [pushToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-xl right-xl z-50 flex w-[calc(100vw-32px)] max-w-sm flex-col gap-sm"
      >
        {toasts.map((toast) => {
          const meta = VARIANT_META[toast.variant];
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-md rounded-md border bg-light-surface p-md text-light-on-surface shadow-xl dark:bg-dark-surface-raised dark:text-dark-on-surface ${meta.border}`}
            >
              <span className={`material-symbols-outlined mt-0.5 text-[20px] ${meta.accent}`}>
                {meta.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  {toast.title}
                </p>
                {toast.description ? (
                  <p className="mt-xs text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    {toast.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-sm p-xs text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider.');
  }
  return ctx;
}
