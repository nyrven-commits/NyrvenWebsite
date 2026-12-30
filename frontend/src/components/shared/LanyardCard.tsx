import { useEffect, useRef, useState } from 'react';
import { useMotion } from '@/app/MotionProvider';
import { BrandLogo } from './BrandLogo';

const ROPE_NODES = 8;
const ANCHOR_X = 0;
const ANCHOR_Y = -20;
const REST_STRAP_LEN = 210;
const SEG_LEN = REST_STRAP_LEN / (ROPE_NODES - 1);
const GRAVITY = 2200;
const DAMPING = 0.982;
const CONSTRAINT_ITERS = 12;

interface RopeNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
}

const STRAP_MARKS = [
  { id: 'strap-mark-1', seg: 2, opacity: 0.85 },
  { id: 'strap-mark-2', seg: 4, opacity: 0.88 },
  { id: 'strap-mark-3', seg: 6, opacity: 0.9 },
];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function buildSmoothPath(pts: RopeNode[]): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const my = (pts[i].y + pts[i + 1].y) * 0.5;
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

/**
 * 1:1 port of the interactive 3D NYRVEN Lanyard & ID Card from `refs/public/home/code.html`.
 * Uses Verlet rope physics for the fabric neck strap, metallic D-ring & swivel lobster hook,
 * extracted dark/light back face artwork (`/assets/refs/home/home-b64-2.png` & `-3.png`),
 * and `/assets/refs/home/image_1.png` with an SVG white matrix filter for the strap logos.
 */
export function LanyardCard() {
  const { reduceMotion } = useMotion();
  const [flipped, setFlipped] = useState(false);
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const hardwareRef = useRef<HTMLDivElement | null>(null);
  const cardSheenRef = useRef<HTMLDivElement | null>(null);
  const cardBackSheenRef = useRef<HTMLDivElement | null>(null);
  const strapBaseRef = useRef<SVGPathElement | null>(null);
  const strapShadowRef = useRef<SVGPathElement | null>(null);
  const strapSeamRef = useRef<SVGPathElement | null>(null);
  const strapMarkRefs = useRef<Array<SVGGElement | null>>([]);
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  useEffect(() => {
    const card = cardRef.current;
    const stage = stageRef.current;
    if (!card || !stage) return;

    const nodes: RopeNode[] = Array.from({ length: ROPE_NODES }, (_, i) => {
      const y = ANCHOR_Y + i * SEG_LEN;
      return { x: ANCHOR_X, y, oldX: ANCHOR_X, oldY: y };
    });

    let isDragging = false;
    let isHovering = false;
    let dragStarted = false;
    let startClientX = 0;
    let startClientY = 0;
    let startTipX = 0;
    let startTipY = 0;
    let pointerTargetX = 0;
    let pointerTargetY = ANCHOR_Y + REST_STRAP_LEN;
    let totalDragDist = 0;

    let rotX = 0;
    let rotY = 0;
    let rotZ = 0;
    let hoverRotX = 0;
    let hoverRotY = 0;
    let lastFrameTime = performance.now();
    let rafId: number | null = null;
    let inView = true;

    const applyVisuals = () => {
      const d = buildSmoothPath(nodes);
      strapBaseRef.current?.setAttribute('d', d);
      strapShadowRef.current?.setAttribute('d', d);
      strapSeamRef.current?.setAttribute('d', d);

      STRAP_MARKS.forEach((m, idx) => {
        const el = strapMarkRefs.current[idx];
        if (!el) return;
        const a = nodes[m.seg - 1];
        const b = nodes[m.seg];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI - 180;
        el.setAttribute('transform', `translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${angle.toFixed(1)})`);
      });

      const tip = nodes[ROPE_NODES - 1];
      const prev = nodes[ROPE_NODES - 2];
      const strapTangentDeg = (Math.atan2(tip.y - prev.y, tip.x - prev.x) * 180) / Math.PI - 90;
      const stretchDist = Math.hypot(tip.x - ANCHOR_X, tip.y - (ANCHOR_Y + REST_STRAP_LEN));
      const zLift = isDragging ? 38 + Math.min(28, stretchDist * 0.12) : isHovering ? 16 : 0;

      if (hardwareRef.current) {
        hardwareRef.current.style.transform = `translate3d(calc(-50% + ${tip.x.toFixed(1)}px), ${(tip.y - 16).toFixed(1)}px, ${(20 + zLift * 0.6).toFixed(1)}px) rotate(${strapTangentDeg.toFixed(2)}deg)`;
      }

      card.style.transform = `translate3d(calc(-50% + ${tip.x.toFixed(1)}px), ${(tip.y + 42).toFixed(1)}px, ${zLift.toFixed(1)}px) rotateZ(${rotZ.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;

      const sheenX = clamp(50 + rotY * 1.5 + tip.x * 0.08, 12, 88);
      const sheenY = clamp(28 - rotX * 1.5 + (tip.y - 190) * 0.06, 10, 88);
      const sheenBg = `radial-gradient(circle at ${sheenX.toFixed(1)}% ${sheenY.toFixed(1)}%, rgba(255,255,255,0.20), rgba(255,255,255,0.03) 35%, rgba(0,0,0,0.22) 85%)`;
      if (cardSheenRef.current) cardSheenRef.current.style.background = sheenBg;
      if (cardBackSheenRef.current) cardBackSheenRef.current.style.background = sheenBg;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.028, Math.max(0.004, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const prefersReduced =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      const reduced = reduceMotionRef.current || prefersReduced;
      const tip = nodes[ROPE_NODES - 1];

      // 1. Verlet integration
      for (let i = 1; i < ROPE_NODES; i++) {
        const n = nodes[i];
        const vx = (n.x - n.oldX) * (reduced ? 0.82 : DAMPING);
        const vy = (n.y - n.oldY) * (reduced ? 0.82 : DAMPING);
        n.oldX = n.x;
        n.oldY = n.y;
        n.x += vx;
        n.y += vy + GRAVITY * dt * dt * (i === ROPE_NODES - 1 ? 1.35 : 0.85);
      }

      // 2. Drag pull
      if (isDragging && !reduced) {
        const dx = pointerTargetX - tip.x;
        const dy = pointerTargetY - tip.y;
        tip.x += dx * 0.56;
        tip.y += dy * 0.56;
      }

      // 3. Distance constraints
      const maxSegLen = isDragging ? SEG_LEN * 1.48 : SEG_LEN * 1.06;
      for (let iter = 0; iter < CONSTRAINT_ITERS; iter++) {
        nodes[0].x = ANCHOR_X;
        nodes[0].y = ANCHOR_Y;
        for (let i = 0; i < ROPE_NODES - 1; i++) {
          const a = nodes[i];
          const b = nodes[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.0001;
          const targetDist = dist > maxSegLen ? maxSegLen : Math.max(SEG_LEN * 0.88, dist * 0.992);
          const diff = (dist - targetDist) / dist;
          const ox = dx * diff;
          const oy = dy * diff;
          if (i === 0) {
            b.x -= ox;
            b.y -= oy;
          } else {
            const elasticity = isDragging && i === ROPE_NODES - 2 ? 0.35 : 0.5;
            a.x += ox * (1 - elasticity);
            a.y += oy * (1 - elasticity);
            b.x -= ox * elasticity;
            b.y -= oy * elasticity;
          }
        }
      }

      // 4. Rotational dynamics
      const tipVx = (tip.x - tip.oldX) / dt;
      const tipVy = (tip.y - tip.oldY) / dt;
      const prev = nodes[ROPE_NODES - 2];
      const strapAngle = (Math.atan2(tip.y - prev.y, tip.x - prev.x) * 180) / Math.PI - 90;

      const desiredRotZ = reduced ? 0 : clamp(-strapAngle * 0.72 + tipVx * 0.014, -42, 42);
      const desiredRotY = reduced
        ? 0
        : isDragging
          ? clamp(tipVx * 0.042 + tip.x * 0.14, -36, 36)
          : isHovering
            ? hoverRotY
            : clamp(tipVx * 0.025, -20, 20);
      const desiredRotX = reduced
        ? 0
        : isDragging
          ? clamp(-tipVy * 0.035 - (tip.y - (ANCHOR_Y + REST_STRAP_LEN)) * 0.1, -28, 28)
          : isHovering
            ? hoverRotX
            : clamp(-tipVy * 0.02, -16, 16);

      rotZ += (desiredRotZ - rotZ) * (reduced ? 0.25 : 0.18);
      rotY += (desiredRotY - rotY) * 0.16;
      rotX += (desiredRotX - rotX) * 0.16;

      applyVisuals();

      if (inView && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const startLoop = () => {
      if (rafId !== null) return;
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    // Subtle initial sway
    nodes[ROPE_NODES - 1].x += 18;
    nodes[ROPE_NODES - 1].oldX += 10;
    applyVisuals();
    startLoop();

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      isDragging = true;
      dragStarted = false;
      totalDragDist = 0;
      startClientX = e.clientX;
      startClientY = e.clientY;
      const tip = nodes[ROPE_NODES - 1];
      startTipX = tip.x;
      startTipY = tip.y;
      pointerTargetX = tip.x;
      pointerTargetY = tip.y;
      setDragging(true);
      try {
        card.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events.
      }
      startLoop();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - startClientX;
        const dy = e.clientY - startClientY;
        totalDragDist = Math.hypot(dx, dy);
        if (totalDragDist > 5) dragStarted = true;
        pointerTargetX = clamp(startTipX + dx, -320, 320);
        pointerTargetY = clamp(startTipY + dy, -30, 420);
      } else {
        const rect = card.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        hoverRotY = clamp(nx * 14, -14, 14);
        hoverRotX = clamp(-ny * 10, -10, 10);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      const wasClick = !dragStarted && totalDragDist < 6;
      isDragging = false;
      setDragging(false);
      try {
        card.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release failures.
      }
      if (wasClick) {
        setFlipped((prev) => !prev);
        nodes[ROPE_NODES - 1].oldX -= 4;
      }
    };

    const onPointerEnter = () => {
      isHovering = true;
      startLoop();
    };
    const onPointerLeave = () => {
      isHovering = false;
      hoverRotX = 0;
      hoverRotY = 0;
    };

    card.addEventListener('pointerdown', onPointerDown);
    card.addEventListener('pointermove', onPointerMove);
    card.addEventListener('pointerup', onPointerUp);
    card.addEventListener('pointercancel', onPointerUp);
    card.addEventListener('pointerenter', onPointerEnter);
    card.addEventListener('pointerleave', onPointerLeave);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries.some((entry) => entry.isIntersecting);
              if (inView) startLoop();
            },
            { threshold: 0.05 },
          )
        : null;
    io?.observe(stage);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      io?.disconnect();
      card.removeEventListener('pointerdown', onPointerDown);
      card.removeEventListener('pointermove', onPointerMove);
      card.removeEventListener('pointerup', onPointerUp);
      card.removeEventListener('pointercancel', onPointerUp);
      card.removeEventListener('pointerenter', onPointerEnter);
      card.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <div
      ref={stageRef}
      id="lanyard-stage"
      data-cursor-ignore="true"
      className="lanyard-stage relative -mt-20 flex h-[520px] w-full max-w-[380px] select-none justify-center lg:-mt-28"
    >
      {/* Dynamic Verlet-Simulated Fabric Neck Strap (SVG) */}
      <svg
        id="lanyard-strap-svg"
        width="600"
        height="600"
        viewBox="-300 0 600 600"
        className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="strap-fabric-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1E222B" />
            <stop offset="22%" stopColor="#0B0C0F" />
            <stop offset="50%" stopColor="#07080A" />
            <stop offset="78%" stopColor="#0B0C0F" />
            <stop offset="100%" stopColor="#1E222B" />
          </linearGradient>
          <filter id="strap-logo-white" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"
            />
          </filter>
        </defs>
        <path
          ref={strapShadowRef}
          id="strap-shadow-path"
          d="M 0 -20 L 0 190"
          fill="none"
          stroke="rgba(0,0,0,0.48)"
          strokeWidth="44"
          strokeLinecap="butt"
        />
        <path
          ref={strapBaseRef}
          id="strap-base-path"
          d="M 0 -20 L 0 190"
          fill="none"
          stroke="url(#strap-fabric-grad)"
          strokeWidth="40"
          strokeLinecap="butt"
        />
        <path
          ref={strapSeamRef}
          id="strap-seam-path"
          d="M 0 -20 L 0 190"
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="38"
          strokeDasharray="1 3"
        />
        {STRAP_MARKS.map((mark, idx) => (
          <g
            key={mark.id}
            ref={(el) => {
              strapMarkRefs.current[idx] = el;
            }}
            id={mark.id}
            transform={`translate(0, ${idx === 0 ? 38 : idx === 1 ? 102 : 162}) rotate(-90)`}
          >
            <image
              href="/assets/refs/home/image_1.png"
              x="-16"
              y="-9"
              width="32"
              height="18"
              preserveAspectRatio="xMidYMid meet"
              opacity={mark.opacity}
              filter="url(#strap-logo-white)"
            />
          </g>
        ))}
      </svg>

      {/* Connected Strap Loop + Metallic D-Ring Buckle & Swivel Hook */}
      <div
        ref={hardwareRef}
        id="lanyard-hardware"
        className="lanyard-hardware-3d absolute left-1/2 top-0 z-30"
        style={{ transform: 'translate3d(-50%, 174px, 20px)' }}
      >
        <div className="flex flex-col items-center">
          <div className="flex h-4 w-11 items-center justify-center rounded-b-sm border border-white/15 bg-dark-surface-raised shadow-md">
            <div className="h-px w-7 border-t border-dashed border-white/30" />
          </div>
          <div className="-mt-1.5 drop-shadow-[0_6px_12px_rgba(0,0,0,0.7)]">
            <svg width="64" height="70" viewBox="0 0 64 70" fill="none" aria-hidden="true">
              <defs>
                <linearGradient
                  id="nyrven-metal"
                  x1="0"
                  y1="0"
                  x2="64"
                  y2="70"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#454D5B" />
                  <stop offset="45%" stopColor="#1A1E25" />
                  <stop offset="100%" stopColor="#2E3540" />
                </linearGradient>
              </defs>
              <rect x="15" y="4" width="34" height="19" rx="9.5" stroke="url(#nyrven-metal)" strokeWidth="4" />
              <rect x="26" y="23" width="12" height="11" rx="3" fill="#232832" stroke="#3F4756" strokeWidth="1" />
              <circle cx="32" cy="35" r="4" fill="#181C23" stroke="#3F4756" strokeWidth="1" />
              <path
                d="M32 37 C23 37 21 47 21 55 C21 63 26 67 32 67 C38 67 43 62 43 55 C43 49 39 45 36 45"
                stroke="url(#nyrven-metal)"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path
                d="M32 37 C23 37 21 47 21 55 C21 63 26 67 32 67"
                stroke="rgba(255,255,255,0.26)"
                strokeWidth="1"
                strokeLinecap="round"
              />
              <path d="M40 43 L45 40" stroke="#2D333E" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </div>

      {/* Interactive 3D Physical Vertical NYRVEN ID Card (Front + Back Flipper) */}
      <div
        ref={cardRef}
        id="lanyard-card"
        role="button"
        tabIndex={0}
        aria-label="Interactive 3D NYRVEN Identity Card — drag freely in 3D or click to flip"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFlipped((prev) => !prev);
          }
        }}
        className={`lanyard-card-3d absolute left-1/2 top-0 z-20 ${dragging ? 'is-dragging' : ''}`}
        style={{ transform: 'translate3d(-50%, 232px, 0px) rotateX(0deg) rotateY(0deg)' }}
      >
        <div
          id="lanyard-card-flipper"
          className={`lanyard-card-flipper w-[272px] sm:w-[288px] ${flipped ? 'is-flipped' : ''}`}
        >
          {/* FRONT FACE */}
          <div
            id="card-face-front"
            className="card-face id-card-physical relative w-full overflow-hidden rounded-lg border border-black/15 bg-light-surface dark:border-white/15 dark:bg-dark-background"
          >
            <div
              ref={cardSheenRef}
              id="card-sheen"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/50 via-transparent to-black/10 transition-opacity duration-200 dark:from-white/[0.08] dark:via-transparent dark:to-black/45"
            />
            <span aria-hidden="true" className="card-reticle-corner pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 rounded-tl-sm border-l-2 border-t-2 border-accent-cyan/70" />
            <span aria-hidden="true" className="card-reticle-corner pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 rounded-tr-sm border-r-2 border-t-2 border-accent-cyan/70" />
            <span aria-hidden="true" className="card-reticle-corner pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 rounded-bl-sm border-b-2 border-l-2 border-accent-cyan/70" />
            <span aria-hidden="true" className="card-reticle-corner pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 rounded-br-sm border-b-2 border-r-2 border-accent-cyan/70" />

            <div className="relative z-10 flex justify-center pb-1 pt-4">
              <div className="h-2.5 w-11 rounded-full border border-black/25 bg-light-background shadow-inner dark:border-white/15 dark:bg-dark-background" />
            </div>

            <div className="relative z-10 flex flex-col">
              <div className="px-6 pt-4">
                <BrandLogo className="pointer-events-none h-9 w-auto object-contain" />
              </div>
              <div className="px-6 pb-3 pt-4">
                <p className="font-headline text-[19px] font-semibold tracking-tight text-light-primary dark:text-dark-on-surface">
                  Production For Everything
                </p>
              </div>
              <div className="w-full py-1">
                <svg
                  viewBox="0 0 292 176"
                  className="h-auto w-full text-light-primary/20 dark:text-white/20"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M132 0 L146 14 L160 0" stroke="currentColor" strokeWidth="1" />
                  <path d="M108 0 L146 38 L184 0" stroke="currentColor" strokeWidth="1" />
                  <path d="M84 0 L146 62 L208 0" stroke="currentColor" strokeWidth="1" />
                  <path d="M60 0 L146 86 L232 0" stroke="currentColor" strokeWidth="1" />
                  <path d="M36 0 L146 110 L256 0" stroke="currentColor" strokeWidth="1" />
                  <path d="M12 0 L146 134 L280 0" stroke="currentColor" strokeWidth="1" />
                  <path d="M132 176 L146 162 L160 176" stroke="currentColor" strokeWidth="1" />
                  <path d="M108 176 L146 138 L184 176" stroke="currentColor" strokeWidth="1" />
                  <path d="M84 176 L146 114 L208 176" stroke="currentColor" strokeWidth="1" />
                  <path d="M60 176 L146 90 L232 176" stroke="currentColor" strokeWidth="1" />
                  <path d="M36 176 L146 66 L256 176" stroke="currentColor" strokeWidth="1" />
                  <path d="M12 176 L146 42 L280 176" stroke="currentColor" strokeWidth="1" />
                  <path d="M0 74 L14 88 L0 102" stroke="currentColor" strokeWidth="1" />
                  <path d="M0 50 L38 88 L0 126" stroke="currentColor" strokeWidth="1" />
                  <path d="M0 26 L62 88 L0 150" stroke="currentColor" strokeWidth="1" />
                  <path d="M0 2 L86 88 L0 174" stroke="currentColor" strokeWidth="1" />
                  <path d="M292 74 L278 88 L292 102" stroke="currentColor" strokeWidth="1" />
                  <path d="M292 50 L254 88 L292 126" stroke="currentColor" strokeWidth="1" />
                  <path d="M292 26 L230 88 L292 150" stroke="currentColor" strokeWidth="1" />
                  <path d="M292 2 L206 88 L292 174" stroke="currentColor" strokeWidth="1" />
                </svg>
              </div>
              <div className="flex items-center justify-between px-6 pb-5 pt-3">
                <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                  CLICK TO FLIP
                </span>
                <span className="font-mono text-mono-sm tracking-widest text-light-text-secondary dark:text-dark-text-secondary">
                  M S RADITYA
                </span>
              </div>
            </div>
          </div>

          {/* BACK FACE (Extracted original QR + Powered by Vercel artwork) */}
          <div
            id="card-face-back"
            className="card-face-back id-card-physical flex h-full w-full flex-col overflow-hidden rounded-lg border border-black/15 bg-light-surface dark:border-white/15 dark:bg-dark-background"
          >
            <div
              ref={cardBackSheenRef}
              id="card-back-sheen"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-br from-white/50 via-transparent to-black/10 dark:from-white/[0.08] dark:via-transparent dark:to-black/45"
            />
            <div className="relative z-10 flex justify-center pb-1 pt-4">
              <div className="h-2.5 w-11 rounded-full border border-black/25 bg-light-background shadow-inner dark:border-white/15 dark:bg-dark-background" />
            </div>
            <div className="relative mx-4 mb-4 mt-2 flex-1 overflow-hidden rounded-md border border-black/10 dark:border-white/10">
              <img
                src="/assets/refs/home/home-b64-2.png"
                alt="NYRVEN ID Card Back — QR Code and Powered by Vercel"
                draggable={false}
                className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[200%] max-w-none object-cover object-right dark:block"
              />
              <img
                src="/assets/refs/home/home-b64-3.png"
                alt="NYRVEN ID Card Back — QR Code and Powered by Vercel"
                draggable={false}
                className="pointer-events-none absolute inset-y-0 right-0 block h-full w-[200%] max-w-none object-cover object-right dark:hidden"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
