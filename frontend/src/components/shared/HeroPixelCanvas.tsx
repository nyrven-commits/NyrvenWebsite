import { useEffect, useRef } from 'react';
import { useMotion } from '@/app/MotionProvider';

const PALETTE = ['#36D7E8', '#F05AD5', '#9B6BFF', '#45D483', '#F6D64A', '#FF4D6D', '#4F8CFF'];
const SHAPES = ['square', 'rect', 'cluster', 'outline', 'cross', 'glitch'] as const;
type ShapeKind = (typeof SHAPES)[number];

interface Particle {
  x: number;
  y: number;
  size: number;
  color: string;
  shape: ShapeKind;
  age: number;
  lifetime: number;
  driftX: number;
  driftY: number;
  peak: number;
}

/**
 * 1:1 port of the living rainbow pixel particle background Canvas 2D
 * from `refs/public/home/code.html` (`#hero-pixel-canvas`).
 */
export function HeroPixelCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { reduceMotion } = useMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let rafId: number | null = null;
    let lastTime = performance.now();
    let inView = true;

    const getTargetCount = () => {
      if (width < 640) return 18;
      if (width < 1024) return 28;
      return 42;
    };

    const pickSpawnPoint = () => {
      for (let attempt = 0; attempt < 12; attempt++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        const inHeroTextZone =
          width >= 768 &&
          x > width * 0.08 &&
          x < width * 0.56 &&
          y > height * 0.16 &&
          y < height * 0.84;
        if (!inHeroTextZone) return { x, y };
      }
      return { x: width * (0.62 + Math.random() * 0.34), y: Math.random() * height };
    };

    const createParticle = (prewarm: boolean): Particle => {
      const pt = pickSpawnPoint();
      const lifetime = 3.8 + Math.random() * 4.8;
      return {
        x: pt.x,
        y: pt.y,
        size: 3 + Math.floor(Math.random() * 3) * 2,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
        age: prewarm ? Math.random() * lifetime : 0,
        lifetime,
        driftX: (Math.random() - 0.5) * 8,
        driftY: (Math.random() - 0.5) * 8,
        peak: 0.45 + Math.random() * 0.55,
      };
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const target = getTargetCount();
      if (particles.length === 0) {
        particles = Array.from({ length: target }, () => createParticle(true));
      } else if (particles.length < target) {
        while (particles.length < target) particles.push(createParticle(true));
      } else if (particles.length > target) {
        particles = particles.slice(0, target);
      }
    };

    const drawParticle = (p: Particle, alpha: number) => {
      const s = p.size;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1;

      if (p.shape === 'square') {
        ctx.fillRect(x, y, s, s);
      } else if (p.shape === 'rect') {
        ctx.fillRect(x, y, s * 2, Math.max(2, s - 1));
      } else if (p.shape === 'cluster') {
        ctx.fillRect(x, y, s, s);
        ctx.fillRect(x + s + 1, y + s, s - 1, s - 1);
      } else if (p.shape === 'outline') {
        ctx.strokeRect(x + 0.5, y + 0.5, s + 2, s + 2);
      } else if (p.shape === 'cross') {
        const arm = Math.max(2, Math.floor(s * 0.6));
        ctx.fillRect(x + arm, y, 2, arm * 2 + 2);
        ctx.fillRect(x, y + arm, arm * 2 + 2, 2);
      } else {
        ctx.fillRect(x, y, s * 2.2, 2);
        ctx.fillRect(x + 3, y + 3, s, 2);
      }
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const prefersReduced =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      const isReduced = reduceMotion || prefersReduced;
      const isDark = document.documentElement.classList.contains('dark');
      const maxAlpha = isDark ? 0.55 : 0.42;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!isReduced) {
          p.age += dt;
          p.x += p.driftX * dt;
          p.y += p.driftY * dt;
          if (p.age >= p.lifetime || p.x < -20 || p.x > width + 20 || p.y < -20 || p.y > height + 20) {
            particles[i] = createParticle(false);
            continue;
          }
        }
        const progress = p.age / p.lifetime;
        const env =
          progress < 0.2 ? progress / 0.2 : progress > 0.78 ? (1 - progress) / 0.22 : 1;
        const alpha = Math.max(0, Math.min(1, env)) * maxAlpha * p.peak;
        if (alpha > 0.01) drawParticle(p, alpha);
      }
      ctx.globalAlpha = 1;

      if (!isReduced && inView && !document.hidden) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        rafId = null;
      }
    };

    const startLoop = () => {
      if (rafId !== null) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    resize();
    renderFrame(performance.now());

    const ro = new ResizeObserver(() => {
      resize();
      if (rafId === null) renderFrame(performance.now());
    });
    ro.observe(host);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries.some((e) => e.isIntersecting);
              if (inView) startLoop();
            },
            { threshold: 0.05 },
          )
        : null;
    io?.observe(host);

    const onVisibility = () => {
      if (!document.hidden && inView) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reduceMotion]);

  return (
    <canvas
      ref={canvasRef}
      id="hero-pixel-canvas"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  );
}
