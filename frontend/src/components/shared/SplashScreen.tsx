import { useCallback, useEffect, useRef, useState } from 'react';
import { useMotion } from '@/app/MotionProvider';

/**
 * Controls initial splash playback when opening/reloading the web app:
 * - `'always'`  : plays first on every fresh app open/reload, then smoothly transitions to Home
 * - `'session'` : plays once per browser tab session
 * - `'off'`     : skips splash immediately
 */
export const SPLASH_MODE: 'session' | 'always' | 'off' = 'always';

const SPLASH_SESSION_KEY = 'nyrven-splash-seen';
const SPLASH_HOLD_MS = 1000;
const SPLASH_EXIT_MS = 540;

export type SplashPhase = 'active' | 'leaving' | 'done';

function shouldShowSplash(): boolean {
  if (SPLASH_MODE === 'off') return false;
  if (SPLASH_MODE === 'always') return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
  } catch {
    return false;
  }
}

export interface SplashScreenProps {
  onPhaseChange?: (phase: SplashPhase) => void;
}

/**
 * 1:1 port of `refs/system/splash_screen/code.html` referencing the extracted
 * logo asset at `/assets/refs/splash_screen/splash_logo_0.png`.
 * Appears first on app open, holds 1000ms, then smoothly transitions to Home.
 */
export function SplashScreen({ onPhaseChange }: SplashScreenProps) {
  const { reduceMotion } = useMotion();
  const [mounted, setMounted] = useState<boolean>(shouldShowSplash);
  const [stage, setStage] = useState<'enter' | 'ready' | 'leaving'>('enter');
  const exitTimerRef = useRef<number | null>(null);
  const hasFinishedRef = useRef(false);
  const onPhaseChangeRef = useRef(onPhaseChange);

  useEffect(() => {
    onPhaseChangeRef.current = onPhaseChange;
  }, [onPhaseChange]);

  const isReducedMotion = useCallback(
    () =>
      reduceMotion ||
      (typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)),
    [reduceMotion],
  );

  const finishSplash = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;

    const exitDuration = isReducedMotion() ? 180 : SPLASH_EXIT_MS;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors.
    }

    setStage('leaving');
    onPhaseChangeRef.current?.('leaving');

    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
    }
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setMounted(false);
      onPhaseChangeRef.current?.('done');
    }, exitDuration);
  }, [isReducedMotion]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mounted) {
      onPhaseChangeRef.current?.('done');
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    try {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    } catch {
      window.scrollTo(0, 0);
    }

    if (!hasFinishedRef.current) {
      onPhaseChangeRef.current?.('active');
    }
    const reduced = isReducedMotion();
    const holdMs = reduced ? 400 : SPLASH_HOLD_MS;

    const raf1 = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setStage((prev) => (prev === 'enter' ? 'ready' : prev));
      });
    });

    const holdTimer = window.setTimeout(() => {
      finishSplash();
    }, holdMs);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') {
        event.preventDefault();
        window.clearTimeout(holdTimer);
        finishSplash();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(holdTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mounted, isReducedMotion, finishSplash]);

  if (!mounted) return null;

  const isLeaving = stage === 'leaving';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Initializing NYRVEN workspace"
      onClick={finishSplash}
      className={`splash-hud-grid fixed inset-0 z-[99995] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-dark-background px-2xl py-3xl font-body text-dark-on-background antialiased transition-opacity duration-[540ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isLeaving ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle corner HUD registration marks */}
      <div
        className={`splash-hud-enter transition-opacity duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isLeaving ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="absolute left-2xl top-2xl flex items-center gap-md font-mono text-mono-sm text-dark-text-muted">
          <span className="inline-block h-2 w-2 bg-spectral-cyan" />
          <span>SYS.BOOT // NYRVEN.STUDIO</span>
        </div>
        <div className="absolute right-2xl top-2xl font-mono text-mono-sm tabular-nums text-dark-text-muted">
          <span>REV 2026.12</span>
        </div>
        <div className="absolute bottom-2xl left-2xl hidden font-mono text-mono-sm text-dark-text-muted sm:block">
          <span>ENV: PRODUCTION_FOR_EVERYTHING</span>
        </div>
        <div className="absolute bottom-2xl right-2xl hidden font-mono text-mono-sm text-dark-text-muted sm:block">
          <span>IDN · 07:00 WIB</span>
        </div>
      </div>

      {/* Sparse Rainbow Pixel Decorations */}
      <div
        aria-hidden="true"
        className={`splash-hud-enter pointer-events-none absolute inset-0 transition-opacity duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isLeaving ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="absolute left-1/4 top-24 h-2.5 w-2.5 bg-spectral-red" />
        <div className="absolute left-[calc(25%+12px)] top-28 h-2.5 w-2.5 bg-spectral-orange" />
        <div className="absolute right-1/4 top-40 h-3 w-3 bg-spectral-cyan" />
        <div className="absolute right-[calc(25%-14px)] top-44 h-2 w-2 bg-spectral-blue" />
        <div className="absolute bottom-36 left-1/3 h-2 w-2 bg-spectral-green" />
        <div className="absolute bottom-32 left-[calc(33%+10px)] h-2.5 w-2.5 bg-spectral-yellow" />
        <div className="absolute bottom-40 right-1/3 h-2.5 w-2.5 bg-spectral-purple" />
        <div className="absolute bottom-36 right-[calc(33%-12px)] h-2 w-2 bg-spectral-magenta" />
      </div>

      {/* Centered Brand Identity */}
      <div
        className={`splash-card-enter relative z-10 flex w-full max-w-md flex-col items-center gap-xl text-center transition-[opacity,transform] duration-[540ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isLeaving ? '-translate-y-3 scale-[1.02] opacity-0' : 'translate-y-0 scale-100 opacity-100'
        }`}
      >
        <div className="rounded-lg border border-dark-border bg-dark-surface/60 p-xl">
          <img
            src="/assets/refs/splash_screen/splash_logo_0.png"
            alt="NYRVEN official brand logo"
            draggable={false}
            className="mx-auto h-20 w-auto object-contain invert brightness-200"
          />
        </div>

        <div className="flex flex-col items-center gap-sm">
          <h1 className="font-headline text-headline-md tracking-tight text-dark-primary">
            Production For Everything.
          </h1>
          <p className="font-body text-body-sm text-dark-text-secondary">
            Personal software studio, experiments, and browser utilities.
          </p>
        </div>

        {/* Minimal Indeterminate Loading Indicator */}
        <div className="mt-sm flex w-64 flex-col items-center gap-md">
          <div className="relative h-1 w-full overflow-hidden rounded-full border border-dark-border bg-dark-surface-raised">
            <div className="splash-bar h-full w-24 rounded-full bg-gradient-to-r from-spectral-cyan via-spectral-purple to-spectral-magenta" />
          </div>
          <span className="font-mono text-mono-sm uppercase tracking-wider text-dark-text-muted">
            Initializing workspace
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          finishSplash();
        }}
        className={`splash-hud-enter absolute bottom-7 left-1/2 -translate-x-1/2 font-mono text-[11px] uppercase tracking-[0.14em] text-dark-text-muted/70 transition-opacity duration-300 hover:text-dark-primary ${
          isLeaving ? 'opacity-0' : 'opacity-100'
        }`}
      >
        Click anywhere to skip
      </button>
    </div>
  );
}
