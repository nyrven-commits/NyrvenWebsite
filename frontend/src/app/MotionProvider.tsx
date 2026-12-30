import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

const MOTION_STORAGE_KEY = 'nyrven-reduce-motion';

interface MotionContextValue {
  reduceMotion: boolean;
  setReduceMotion: (reduced: boolean) => void;
  toggleMotion: () => void;
}

const MotionContext = createContext<MotionContextValue | null>(null);

function readInitialReduceMotion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.localStorage.getItem(MOTION_STORAGE_KEY);
    if (stored === 'true') return true;
    if (stored === 'false') return false;
  } catch {
    // Ignore storage access errors.
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const [reduceMotion, setReduceMotionState] = useState<boolean>(readInitialReduceMotion);

  const applyMotionClass = useCallback((reduced: boolean) => {
    document.documentElement.classList.toggle('reduce-motion', reduced);
  }, []);

  useEffect(() => {
    applyMotionClass(reduceMotion);
  }, [reduceMotion, applyMotionClass]);

  const setReduceMotion = useCallback((reduced: boolean) => {
    setReduceMotionState(reduced);
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, String(reduced));
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const toggleMotion = useCallback(() => {
    setReduceMotion(!reduceMotion);
  }, [reduceMotion, setReduceMotion]);

  const value = useMemo(
    () => ({ reduceMotion, setReduceMotion, toggleMotion }),
    [reduceMotion, setReduceMotion, toggleMotion],
  );

  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

export function useMotion(): MotionContextValue {
  const ctx = useContext(MotionContext);
  if (!ctx) {
    throw new Error('useMotion must be used within MotionProvider.');
  }
  return ctx;
}
