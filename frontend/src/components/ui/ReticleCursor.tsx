import { useEffect, useRef } from 'react';
import { useMotion } from '@/app/MotionProvider';

const IDLE_SIZE = 26;
const LOCK_PADDING = 6;
const INTERACTIVE_SELECTOR =
  'a, button, input, textarea, [role="button"], [role="combobox"], [data-cursor-lock]';

/**
 * Custom NYRVEN Camera Focus Reticle Cursor.
 * - Replaces the native OS cursor on fine pointers when Reduce Motion is off.
 * - Instant 1:1 pointer tracking (no lag or magnetic cursor pull).
 * - Outer 4-corner frame orbits 360deg around the center dot every 6000ms.
 * - Stops rotation, aligns to 0deg, and hides center dot when locked.
 * - Skips any subtree marked with [data-cursor-ignore].
 */
export function ReticleCursor() {
  const { reduceMotion } = useMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    const root = document.documentElement;
    if (!el || reduceMotion) {
      root.classList.remove('nyrven-custom-cursor');
      return;
    }

    const coarseQuery = window.matchMedia?.('(pointer: coarse)');
    if (coarseQuery?.matches) {
      root.classList.remove('nyrven-custom-cursor');
      return;
    }

    root.classList.add('nyrven-custom-cursor');
    let lockedTarget: HTMLElement | null = null;

    const updateLockedRect = (target: HTMLElement) => {
      const rect = target.getBoundingClientRect();
      const width = Math.max(20, rect.width + LOCK_PADDING * 2);
      const height = Math.max(20, rect.height + LOCK_PADDING * 2);
      const x = rect.left - LOCK_PADDING;
      const y = rect.top - LOCK_PADDING;

      el.style.width = `${width}px`;
      el.style.height = `${height}px`;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        el.classList.remove('is-visible');
        return;
      }

      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-cursor-ignore]')) {
        lockedTarget = null;
        el.classList.remove('is-locked');
        el.style.width = `${IDLE_SIZE}px`;
        el.style.height = `${IDLE_SIZE}px`;
        el.style.transform = `translate3d(${event.clientX - IDLE_SIZE / 2}px, ${event.clientY - IDLE_SIZE / 2}px, 0)`;
        el.classList.add('is-visible');
        return;
      }

      const lockCandidate = target?.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (lockCandidate && !lockCandidate.hasAttribute('disabled') && !lockCandidate.closest('[data-cursor-ignore]')) {
        lockedTarget = lockCandidate;
        el.classList.add('is-visible', 'is-locked');
        updateLockedRect(lockCandidate);
        return;
      }

      lockedTarget = null;
      el.classList.remove('is-locked');
      el.classList.add('is-visible');
      el.style.width = `${IDLE_SIZE}px`;
      el.style.height = `${IDLE_SIZE}px`;
      el.style.transform = `translate3d(${event.clientX - IDLE_SIZE / 2}px, ${event.clientY - IDLE_SIZE / 2}px, 0)`;
    };

    const onScroll = () => {
      if (lockedTarget && document.body.contains(lockedTarget)) {
        updateLockedRect(lockedTarget);
      } else if (lockedTarget) {
        lockedTarget = null;
        el.classList.remove('is-locked');
      }
    };

    const onPointerLeave = () => {
      lockedTarget = null;
      el.classList.remove('is-visible', 'is-locked');
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    document.addEventListener('pointerleave', onPointerLeave);

    return () => {
      root.classList.remove('nyrven-custom-cursor');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [reduceMotion]);

  if (reduceMotion) return null;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="nyrven-reticle-cursor flex items-center justify-center"
      style={{ width: `${IDLE_SIZE}px`, height: `${IDLE_SIZE}px` }}
    >
      <span className="reticle-dot h-1.5 w-1.5 rounded-full bg-light-on-surface shadow-[0_0_6px_rgba(0,0,0,0.45)] dark:bg-white dark:shadow-[0_0_6px_rgba(0,0,0,0.85)]" />
      <div className="nyrven-reticle-frame" aria-hidden="true">
        <span className="absolute left-0 top-0 h-2 w-2 border-l border-t border-light-on-surface/90 dark:border-white/90" />
        <span className="absolute right-0 top-0 h-2 w-2 border-r border-t border-light-on-surface/90 dark:border-white/90" />
        <span className="absolute bottom-0 left-0 h-2 w-2 border-b border-l border-light-on-surface/90 dark:border-white/90" />
        <span className="absolute bottom-0 right-0 h-2 w-2 border-b border-r border-light-on-surface/90 dark:border-white/90" />
      </div>
    </div>
  );
}
