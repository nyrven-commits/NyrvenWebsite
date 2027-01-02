import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  buildAiCutoutPreview,
  composeAiCutout,
  extractAlpha,
  isAiCutoutEmpty,
  type AiCutoutState,
} from '@/utils/aiCutout';
import { hexToRgb, type Bounds, type Point, type RgbaImage } from '@/utils/backgroundCutout';
import { sharedImageData } from '@/utils/backgroundCutoutClient';
import type { AiMaskStrokeInput } from './useAiBackgroundRemoval';

export type AiBackdropMode = 'checker' | 'dark' | 'light';
export type AiBrushMode = 'erase' | 'restore';

export interface AiCutoutEditorProps {
  cutout: AiCutoutState;
  revision: number;
  feather: number;
  background: 'transparent' | 'solid' | 'white';
  solidColor: string;
  brushMode: AiBrushMode;
  brushSize: number;
  brushHardness: number;
  backdrop: AiBackdropMode;
  showSplit: boolean;
  splitPos: number;
  disabled: boolean;
  onStroke: (stroke: AiMaskStrokeInput) => { changed: number; bounds: Bounds | null } | null;
  onStrokeEnd: () => void;
}

function checkerStyle(alpha: number) {
  return {
    backgroundImage: `linear-gradient(45deg, rgba(126,134,146,${alpha}) 25%, transparent 25%), linear-gradient(-45deg, rgba(126,134,146,${alpha}) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(126,134,146,${alpha}) 75%), linear-gradient(-45deg, transparent 75%, rgba(126,134,146,${alpha}) 75%)`,
    backgroundSize: '18px 18px',
    backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
  };
}

export function AiCutoutEditor({
  cutout,
  revision,
  feather,
  background,
  solidColor,
  brushMode,
  brushSize,
  brushHardness,
  backdrop,
  showSplit,
  splitPos,
  disabled,
  onStroke,
  onStrokeEnd,
}: AiCutoutEditorProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ringRef = useRef<HTMLSpanElement | null>(null);
  const paintingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const strokeReferenceRef = useRef<Uint8ClampedArray | null>(null);
  const strokeWeightsRef = useRef<Uint8Array | null>(null);
  const [stageWidth, setStageWidth] = useState(0);

  const working = cutout.working;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver((entries) => {
      setStageWidth(entries[0]?.contentRect.width ?? 0);
    });
    observer.observe(stage);
    setStageWidth(stage.clientWidth);
    return () => observer.disconnect();
  }, []);

  const display = useMemo(() => {
    const available = Math.max(200, (stageWidth || 640) - 8);
    const scale = Math.min(available / working.width, 460 / working.height, 1);
    return {
      width: Math.max(24, Math.round(working.width * scale)),
      height: Math.max(24, Math.round(working.height * scale)),
    };
  }, [stageWidth, working.height, working.width]);

  /** Brush radius in image pixels so the on-screen size feels identical at any image size. */
  const brushRadius = useMemo(() => {
    if (display.width <= 0) return Math.max(0.5, brushSize / 2);
    return Math.max(0.5, (brushSize / 2) * (working.width / display.width));
  }, [brushSize, display.width, working.width]);

  /* ── Full repaint on new result, reset, stroke end or feather change ─────── */

  useEffect(() => {
    const canvas = afterCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== working.width || canvas.height !== working.height) {
      canvas.width = working.width;
      canvas.height = working.height;
    }
    let preview: RgbaImage = buildAiCutoutPreview(working, feather);
    if (background !== 'transparent') {
      preview = composeAiCutout(preview, background, hexToRgb(solidColor));
    }
    canvas.getContext('2d')?.putImageData(sharedImageData(preview), 0, 0);
  }, [background, feather, revision, solidColor, working]);

  useEffect(() => {
    const canvas = beforeCanvasRef.current;
    if (!canvas) return;
    canvas.width = cutout.source.width;
    canvas.height = cutout.source.height;
    canvas.getContext('2d')?.putImageData(sharedImageData(cutout.source), 0, 0);
  }, [cutout]);

  const toImagePoint = useCallback((event: ReactPointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = afterCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((event.clientX - rect.left) / rect.width) * cutout.working.width,
      y: ((event.clientY - rect.top) / rect.height) * cutout.working.height,
    };
  }, [cutout]);

  const paintPartial = useCallback(
    (bounds: Bounds) => {
      // With feather or a replacement background the displayed pixels are derived from a
      // full-image pass, so just refresh the stats live and repaint fully on stroke end.
      if (feather > 0 || background !== 'transparent') return;
      const canvas = afterCanvasRef.current;
      if (!canvas) return;
      const left = Math.max(0, bounds.left - 1);
      const top = Math.max(0, bounds.top - 1);
      const width = Math.min(working.width - left, bounds.width + 2);
      const height = Math.min(working.height - top, bounds.height + 2);
      if (width <= 0 || height <= 0) return;
      canvas
        .getContext('2d')
        ?.putImageData(sharedImageData(working), 0, 0, left, top, width, height);
    },
    [background, feather, working],
  );

  const paintSegment = useCallback(
    (from: Point, to: Point) => {
      const result = onStroke({
        mode: brushMode,
        from,
        to,
        radius: brushRadius,
        hardness: brushHardness,
        reference: strokeReferenceRef.current ?? undefined,
        weights: strokeWeightsRef.current ?? undefined,
      });
      if (result?.bounds) paintPartial(result.bounds);
    },
    [brushHardness, brushMode, brushRadius, onStroke, paintPartial],
  );

  const showRing = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => {
    const ring = ringRef.current;
    const canvas = afterCanvasRef.current;
    if (!ring || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    ring.style.transform = `translate(${event.clientX - rect.left}px, ${event.clientY - rect.top}px) translate(-50%, -50%)`;
    ring.style.opacity = '1';
  }, []);

  const hideRing = useCallback(() => {
    if (ringRef.current) ringRef.current.style.opacity = '0';
  }, []);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const point = toImagePoint(event);
      if (!point) return;
      event.preventDefault();
      showRing(event);
      // Snapshot the alpha at stroke start so dense pointer samples stay idempotent.
      strokeReferenceRef.current = extractAlpha(cutout.working);
      strokeWeightsRef.current = new Uint8Array(cutout.working.width * cutout.working.height);
      lastPointRef.current = point;
      paintingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      paintSegment(point, point);
    },
    [cutout, disabled, paintSegment, showRing, toImagePoint],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      showRing(event);
      if (!paintingRef.current) return;
      const point = toImagePoint(event);
      if (!point) return;
      const previous = lastPointRef.current ?? point;
      paintSegment(previous, point);
      lastPointRef.current = point;
    },
    [paintSegment, showRing, toImagePoint],
  );

  const endStroke = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      if (!paintingRef.current) return;
      paintingRef.current = false;
      lastPointRef.current = null;
      strokeReferenceRef.current = null;
      strokeWeightsRef.current = null;
      onStrokeEnd();
    },
    [onStrokeEnd],
  );

  const backdropStyle =
    backdrop === 'checker'
      ? checkerStyle(0.22)
      : backdrop === 'dark'
        ? { backgroundColor: '#0A0C10' }
        : { backgroundColor: '#F4F5F7' };

  const empty = isAiCutoutEmpty(cutout.working);

  return (
    <div className="space-y-sm">
      {empty ? (
        <div className="flex items-start gap-2 rounded-sm border border-spectral-orange/40 bg-spectral-orange/10 px-md py-2 text-[11.5px] leading-snug text-spectral-orange">
          <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
            warning
          </span>
          <span>
            The mask is completely transparent. Switch to Restore and brush the subject back in, or
            reset the AI edits.
          </span>
        </div>
      ) : null}

      <div
        style={backdropStyle}
        className="relative flex min-h-[340px] items-center justify-center overflow-hidden rounded-md border border-light-border-strong p-sm dark:border-dark-border-strong"
      >
        <div ref={stageRef} className="flex w-full justify-center">
          <div
            className="relative shrink-0"
            style={{ width: display.width, height: display.height }}
          >
            <canvas
              ref={afterCanvasRef}
              tabIndex={0}
              aria-label={`AI cutout mask editor in ${brushMode} mode. Drag to refine the mask.`}
              style={{ width: '100%', height: '100%' }}
              className={`block touch-none rounded shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                disabled ? 'cursor-default' : 'cursor-crosshair'
              }`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
              onPointerLeave={hideRing}
            />
            <canvas
              ref={beforeCanvasRef}
              style={{
                width: '100%',
                height: '100%',
                clipPath: showSplit ? `inset(0 ${100 - splitPos}% 0 0)` : 'inset(0 100% 0 0)',
              }}
              className="pointer-events-none absolute inset-0 block rounded"
            />
            {showSplit ? (
              <div
                aria-hidden="true"
                style={{ left: `${splitPos}%` }}
                className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-accent-cyan shadow-[0_0_8px_rgba(54,215,232,0.8)]"
              />
            ) : null}
            {!disabled ? (
              <span
                ref={ringRef}
                aria-hidden="true"
                style={{ width: brushSize, height: brushSize, opacity: 0 }}
                className={`pointer-events-none absolute left-0 top-0 z-20 rounded-full border shadow-[0_0_0_1px_rgba(0,0,0,0.55)] will-change-transform ${
                  brushMode === 'restore' ? 'border-accent-cyan/90' : 'border-white/90'
                }`}
              />
            ) : null}
          </div>
        </div>

        {showSplit ? (
          <>
            <span className="pointer-events-none absolute left-3 top-3 rounded-sm border border-light-border bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white/90">
              Original
            </span>
            <span className="pointer-events-none absolute right-3 top-3 rounded-sm border border-accent-cyan/40 bg-[#08090B]/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
              AI cutout
            </span>
          </>
        ) : null}

        <span className="pointer-events-none absolute bottom-2 left-2 z-20 rounded-sm border border-accent-cyan/40 bg-[#08090B]/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-cyan backdrop-blur-sm">
          {brushMode} · {brushSize}px · {brushHardness}% hardness
        </span>
      </div>
    </div>
  );
}
