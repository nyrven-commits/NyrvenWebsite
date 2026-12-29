import { useEffect } from 'react';
import type { DependencyList, RefObject } from 'react';
import { useMotion } from '@/app/MotionProvider';

/**
 * Shared scroll-triggered reveal (.reveal-section / .reveal-stagger) and
 * interactive spotlight glow (--mouse-x / --mouse-y) hook matching HomePage.
 */
export function usePageMotion(
  containerRef: RefObject<HTMLElement | null>,
  deps: DependencyList = [],
) {
  const { reduceMotion } = useMotion();

  // Scroll-reveal IntersectionObserver
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const targets = Array.from(
      root.querySelectorAll<HTMLElement>('.reveal-section, .reveal-stagger'),
    );
    if (targets.length === 0) return;

    if (
      reduceMotion ||
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      targets.forEach((el) => el.classList.add('is-animating'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-animating');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' },
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.95) {
        el.classList.add('is-animating');
      } else {
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, reduceMotion, ...deps]);

  // Delegated radial spotlight tracking on .nyrven-interactive-card
  useEffect(() => {
    const root = containerRef.current;
    if (!root || reduceMotion) return;

    const onPointerMove = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLElement>('.nyrven-interactive-card');
      if (!card || !root.contains(card)) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mouse-x', `${event.clientX - rect.left}px`);
      card.style.setProperty('--mouse-y', `${event.clientY - rect.top}px`);
    };

    root.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => root.removeEventListener('pointermove', onPointerMove);
  }, [containerRef, reduceMotion]);
}
