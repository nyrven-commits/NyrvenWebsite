import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ReactNode } from 'react';
import type { ThemeMode } from '@/types/ui';

const THEME_STORAGE_KEY = 'nyrven-theme';
const TRANSITION_DURATION_MS = 420;

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore storage access errors.
  }
  return 'dark';
}

function commitDomTheme(next: ThemeMode) {
  const root = document.documentElement;
  root.classList.toggle('dark', next === 'dark');
  root.style.colorScheme = next;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage access errors.
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);
  const themeRef = useRef<ThemeMode>(theme);
  themeRef.current = theme;
  const timerRef = useRef<number | null>(null);
  const activeVtRef = useRef<ViewTransition | null>(null);

  const applyTheme = useCallback((next: ThemeMode, animate: boolean) => {
    const root = document.documentElement;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!animate || root.classList.contains('reduce-motion') || prefersReduced) {
      flushSync(() => {
        setThemeState(next);
      });
      commitDomTheme(next);
      return;
    }

    if (activeVtRef.current) {
      try {
        activeVtRef.current.skipTransition();
      } catch {
        // Ignore already-finished ViewTransitions.
      }
      activeVtRef.current = null;
    }

    root.classList.add('theme-transitioning');
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
      root.classList.remove('theme-vt-fallback');
      timerRef.current = null;
    }, TRANSITION_DURATION_MS + 40);

    if (typeof document.startViewTransition === 'function') {
      try {
        const transition = document.startViewTransition(() => {
          flushSync(() => {
            setThemeState(next);
          });
          commitDomTheme(next);
        });
        activeVtRef.current = transition;
        transition.finished
          .catch(() => {})
          .finally(() => {
            if (activeVtRef.current === transition) {
              activeVtRef.current = null;
            }
          });
        transition.ready
          .then(() => {
            root.animate(
              { opacity: [0, 1] },
              {
                duration: TRANSITION_DURATION_MS,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              },
            );
          })
          .catch(() => {
            root.classList.add('theme-vt-fallback');
          });
        return;
      } catch {
        // Fall through cleanly to CSS transition fallback.
      }
    }

    root.classList.add('theme-vt-fallback');
    setThemeState(next);
    commitDomTheme(next);
  }, []);

  useEffect(() => {
    commitDomTheme(themeRef.current);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const setTheme = useCallback(
    (next: ThemeMode) => {
      if (next === themeRef.current) return;
      applyTheme(next, true);
    },
    [applyTheme],
  );

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = themeRef.current === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
  }, [applyTheme]);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider.');
  }
  return ctx;
}
