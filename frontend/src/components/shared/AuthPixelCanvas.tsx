import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

export function AuthPixelCanvas({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const palette = ['#36D7E8', '#F05AD5', '#9B6BFF', '#45D483', '#F6D64A', '#FF4D6D', '#4F8CFF'];
    const shapes = ['square', 'rect', 'cluster', 'outline', 'cross', 'glitch'];
    let particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      rot: number;
      rotSpeed: number;
      size: number;
      color: string;
      shape: string;
      lifetime: number;
      age: number;
    }> = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let animationFrameId: number;

    const getTargetCount = () => {
      if (width < 640) return 12;
      if (width < 1024) return 20;
      return 32;
    };

    const createParticle = (staggered: boolean) => {
      const lifetime = 3.8 + Math.random() * 4.8;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: -4 - Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.45,
        size: Math.random() < 0.55 ? 4 : 5,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape: shapes[Math.floor(Math.random() * shapes.length)],
        lifetime,
        age: staggered ? Math.random() * lifetime : 0,
      };
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = rect.width;
      height = Math.max(800, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = getTargetCount();
      if (particles.length === 0) {
        for (let i = 0; i < count; i++) particles.push(createParticle(true));
      } else if (particles.length > count) {
        particles.length = count;
      } else {
        while (particles.length < count) particles.push(createParticle(true));
      }
    };

    resize();
    const resizeObserver = new ResizeObserver(() => resize());
    if (canvas.parentElement) resizeObserver.observe(canvas.parentElement);

    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!document.hidden) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        ctx.clearRect(0, 0, width, height);
        const isDark = document.documentElement.classList.contains('dark');
        const maxAlpha = isDark ? 0.55 : 0.42;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (!reduced) {
            p.age += dt;
            if (p.age >= p.lifetime) {
              particles[i] = createParticle(false);
              continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.rot += p.rotSpeed * dt;
            if (p.x < -20) p.x = width + 20;
            if (p.x > width + 20) p.x = -20;
            if (p.y < -20) p.y = height + 20;
          }

          const progress = p.age / p.lifetime;
          const alpha = Math.sin(progress * Math.PI) * maxAlpha;

          ctx.save();
          ctx.translate(Math.round(p.x), Math.round(p.y));
          ctx.rotate(p.rot);
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = p.color;
          const s = p.size;
          if (p.shape === 'square') {
            ctx.fillRect(-s / 2, -s / 2, s, s);
          } else if (p.shape === 'rect') {
            ctx.fillRect(-s, -s / 2, s * 2, s);
          } else if (p.shape === 'cluster') {
            ctx.fillRect(0, -s, s, s);
            ctx.fillRect(-s, 0, s, s);
            ctx.fillRect(0, 0, s, s);
            ctx.fillRect(s, s, s, s);
          } else if (p.shape === 'outline') {
            ctx.fillRect(-s, -s, s * 3, s * 0.8);
            ctx.fillRect(-s, s, s * 3, s * 0.8);
            ctx.fillRect(-s, -s, s * 0.8, s * 2.8);
            ctx.fillRect(s * 1.2, -s, s * 0.8, s * 2.8);
          } else if (p.shape === 'cross') {
            ctx.fillRect(-s / 2, -s * 1.5, s, s * 3);
            ctx.fillRect(-s * 1.5, -s / 2, s * 3, s);
          } else {
            ctx.fillRect(-s * 1.5, -s * 0.5, s * 2.5, s * 0.8);
            ctx.fillRect(0, s * 0.6, s * 1.5, s * 0.8);
          }
          ctx.restore();
        }
      }
      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
    };
  }, []);

  return (
    <div id="top" className="relative flex min-h-[calc(100vh-72px)] flex-col justify-center overflow-x-clip bg-light-background dark:bg-dark-background">
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 h-full w-full" />
      <div className="relative z-10 py-4xl">{children}</div>
    </div>
  );
}
