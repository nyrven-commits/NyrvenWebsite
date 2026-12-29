import { useEffect, useState } from 'react';
import { useMotion } from '@/app/MotionProvider';

/**
 * Locked Hero Rotating Word Transition (Master Brief §5.1):
 * - Words: Everything, Imagination, Innovation, Creation, Possibilities
 * - 3000ms total per word: 500ms enter / 2000ms stable solid ink / 500ms exit
 * - Rainbow gradient + restrained ~115-120ms glitch ONLY during enter/exit
 * - Reserves width/height for "Possibilities" to guarantee zero layout shift
 * - Disabled/minimized under Reduce Motion
 */
const HERO_WORDS = ['Everything', 'Imagination', 'Innovation', 'Creation', 'Possibilities'] as const;

type WordPhase = 'enter' | 'stable' | 'exit';

export function HeroRotatingWord() {
  const { reduceMotion } = useMotion();
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<WordPhase>('stable');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isReduced = reduceMotion || prefersReduced;

    let timer: number | null = null;

    if (isReduced) {
      setPhase('stable');
      timer = window.setInterval(() => {
        if (!document.hidden) {
          setIndex((prev) => (prev + 1) % HERO_WORDS.length);
        }
      }, 3000);
      return () => {
        if (timer !== null) window.clearInterval(timer);
      };
    }

    const schedule = (ms: number, fn: () => void) => {
      timer = window.setTimeout(fn, ms);
    };

    if (phase === 'stable') {
      const waitWhileHidden = () => {
        if (document.hidden) {
          schedule(500, waitWhileHidden);
          return;
        }
        setPhase('exit');
      };
      schedule(2000, waitWhileHidden);
    } else if (phase === 'exit') {
      schedule(500, () => {
        setIndex((prev) => (prev + 1) % HERO_WORDS.length);
        setPhase('enter');
      });
    } else {
      schedule(500, () => setPhase('stable'));
    }

    return () => {
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [phase, reduceMotion, index]);

  const currentWord = HERO_WORDS[index];

  return (
    <span className="nyrven-word-slot" aria-live="polite" aria-atomic="true">
      <span className="nyrven-word-sizer" aria-hidden="true">
        Possibilities
      </span>
      <span
        key={`${currentWord}-${reduceMotion ? 'reduced' : 'full'}`}
        data-word={currentWord}
        data-phase={reduceMotion ? 'stable' : phase}
        className="nyrven-word-text"
      >
        {currentWord}
      </span>
    </span>
  );
}
