import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface PopoverProps {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (props: { close: () => void }) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

export function Popover({ trigger, children, align = 'right', className = '' }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block">
      {trigger({ open, toggle: () => setOpen((prev) => !prev) })}
      <div
        data-open={open ? 'true' : 'false'}
        className={`nyrven-popover absolute top-[calc(100%+8px)] z-40 min-w-[260px] rounded-md border border-light-border bg-light-surface p-md shadow-2xl dark:border-dark-border dark:bg-dark-surface-raised ${
          align === 'right' ? 'right-0' : 'left-0'
        } ${className}`}
      >
        {children({ close: () => setOpen(false) })}
      </div>
    </div>
  );
}
