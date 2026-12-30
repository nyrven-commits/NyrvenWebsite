import { useCallback, useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';

export interface PhotoEditorModalProps {
  open: boolean;
  initialPhotoUrl?: string;
  onClose: () => void;
  onSavePhoto: (dataUrl: string) => Promise<void>;
}

const CANVAS_SIZE = 360;
const CROP_SIZE = 260;
const OUTPUT_SIZE = 160;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function createSampleStudioPortraitDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 400;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#0D0F12';
  ctx.fillRect(0, 0, 400, 400);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(126, 134, 146, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 400; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 400);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(400, i);
    ctx.stroke();
  }

  // Geometric NYRVEN studio composition
  ctx.fillStyle = 'rgba(54, 215, 232, 0.88)';
  ctx.fillRect(88, 88, 92, 92);

  ctx.fillStyle = 'rgba(155, 107, 255, 0.84)';
  ctx.fillRect(200, 88, 112, 112);

  ctx.fillStyle = 'rgba(240, 90, 213, 0.82)';
  ctx.fillRect(88, 200, 112, 112);

  ctx.fillStyle = 'rgba(69, 212, 131, 0.88)';
  ctx.fillRect(220, 220, 92, 92);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.strokeRect(72, 72, 256, 256);

  return c.toDataURL('image/png');
}

export function PhotoEditorModal({
  open,
  initialPhotoUrl,
  onClose,
  onSavePhoto,
}: PhotoEditorModalProps) {
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const circlePreviewRef = useRef<HTMLCanvasElement | null>(null);
  const squarePreviewRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{ dragging: boolean; startX: number; startY: number; origX: number; origY: number }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const [sourceName, setSourceName] = useState<string>('studio-portrait.png');
  const [hasImage, setHasImage] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatusText, setUploadStatusText] = useState<string>('');

  const drawFrame = useCallback(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.fillStyle = '#0D0F12';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    const img = imageRef.current;
    if (img && hasImage && img.naturalWidth > 0) {
      const baseScale = Math.max(
        CROP_SIZE / img.naturalWidth,
        CROP_SIZE / img.naturalHeight
      );
      const effectiveScale = baseScale * (zoom / 100);

      ctx.save();
      ctx.translate(CANVAS_SIZE / 2 + offsetX, CANVAS_SIZE / 2 + offsetY);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      const drawW = img.naturalWidth * effectiveScale;
      const drawH = img.naturalHeight * effectiveScale;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    const cropStart = (CANVAS_SIZE - CROP_SIZE) / 2;

    const circleCanvas = circlePreviewRef.current;
    if (circleCanvas) {
      const cCtx = circleCanvas.getContext('2d');
      if (cCtx) {
        cCtx.clearRect(0, 0, 48, 48);
        cCtx.fillStyle = '#111419';
        cCtx.fillRect(0, 0, 48, 48);
        if (hasImage) {
          cCtx.drawImage(canvas, cropStart, cropStart, CROP_SIZE, CROP_SIZE, 0, 0, 48, 48);
        }
      }
    }

    const squareCanvas = squarePreviewRef.current;
    if (squareCanvas) {
      const sCtx = squareCanvas.getContext('2d');
      if (sCtx) {
        sCtx.clearRect(0, 0, 48, 48);
        sCtx.fillStyle = '#111419';
        sCtx.fillRect(0, 0, 48, 48);
        if (hasImage) {
          sCtx.drawImage(canvas, cropStart, cropStart, CROP_SIZE, CROP_SIZE, 0, 0, 48, 48);
        }
      }
    }
  }, [flipH, flipV, hasImage, offsetX, offsetY, rotation, zoom]);

  const loadImageUrl = useCallback(
    (url: string, label: string) => {
      setErrorMsg(null);
      const img = new Image();
      if (!url.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        imageRef.current = img;
        setHasImage(true);
        setSourceName(label);
        setZoom(100);
        setRotation(0);
        setFlipH(false);
        setFlipV(false);
        setOffsetX(0);
        setOffsetY(0);
      };
      img.onerror = () => {
        setErrorMsg('Unable to decode that image file. Please try another PNG, JPG, or WebP photo.');
        imageRef.current = null;
        setHasImage(false);
      };
      img.src = url;
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSaving(false);
    setUploadProgress(0);
    setUploadStatusText('');
    if (initialPhotoUrl && initialPhotoUrl.trim().length > 0) {
      loadImageUrl(initialPhotoUrl, 'current-avatar');
    } else {
      const sample = createSampleStudioPortraitDataUrl();
      loadImageUrl(sample, 'studio-portrait.png');
    }
  }, [initialPhotoUrl, loadImageUrl, open]);

  useEffect(() => {
    if (!open) return;
    drawFrame();
  }, [drawFrame, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open, saving]);

  if (!open) return null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setErrorMsg('Unsupported format. Please select a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('Image exceeds 5 MB limit. Please pick a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadImageUrl(reader.result, file.name);
      }
    };
    reader.onerror = () => {
      setErrorMsg('Could not read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleLoadSample = () => {
    const sample = createSampleStudioPortraitDataUrl();
    loadImageUrl(sample, 'studio-portrait.png');
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!hasImage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offsetX,
      origY: offsetY,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setOffsetX(Math.max(-240, Math.min(240, dragStateRef.current.origX + dx)));
    setOffsetY(Math.max(-240, Math.min(240, dragStateRef.current.origY + dy)));
  };

  const handlePointerUp = () => {
    dragStateRef.current.dragging = false;
  };

  const nudge = (dx: number, dy: number) => {
    setOffsetX((prev) => Math.max(-240, Math.min(240, prev + dx)));
    setOffsetY((prev) => Math.max(-240, Math.min(240, prev + dy)));
  };

  const resetAll = () => {
    setZoom(100);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setOffsetX(0);
    setOffsetY(0);
    setErrorMsg(null);
  };

  const handleSave = async () => {
    if (!hasImage || !mainCanvasRef.current) {
      setErrorMsg('Please upload or load an image before saving.');
      return;
    }

    setErrorMsg(null);
    setSaving(true);
    setUploadStatusText('Processing crop...');
    setUploadProgress(35);

    try {
      const out = document.createElement('canvas');
      out.width = OUTPUT_SIZE;
      out.height = OUTPUT_SIZE;
      const oCtx = out.getContext('2d');
      if (!oCtx) throw new Error('Canvas export unavailable in this browser.');

      const cropStart = (CANVAS_SIZE - CROP_SIZE) / 2;
      oCtx.fillStyle = '#0D0F12';
      oCtx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      oCtx.drawImage(
        mainCanvasRef.current,
        cropStart,
        cropStart,
        CROP_SIZE,
        CROP_SIZE,
        0,
        0,
        OUTPUT_SIZE,
        OUTPUT_SIZE
      );

      let dataUrl = out.toDataURL('image/jpeg', 0.86);
      if (dataUrl.length > 60000) {
        dataUrl = out.toDataURL('image/jpeg', 0.7);
      }
      if (dataUrl.length > 64000) {
        dataUrl = out.toDataURL('image/jpeg', 0.52);
      }

      setUploadStatusText('Saving to profile...');
      setUploadProgress(80);
      await onSavePhoto(dataUrl);
      setUploadProgress(100);
      setUploadStatusText('Saved');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save cropped profile photo. Please retry.'
      );
      setSaving(false);
      setUploadProgress(0);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-dark-background/85 backdrop-blur-md flex items-center justify-center p-md sm:p-2xl"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-editor-title"
        className="nyrven-modal-panel w-full max-w-4xl max-h-[90vh] rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-lg sm:px-2xl py-lg border-b border-light-border dark:border-dark-border flex items-center justify-between gap-md shrink-0">
          <div className="flex flex-col gap-0.5">
            <h3
              id="photo-editor-title"
              className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Profile Photo Editor
            </h3>
            <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Crop, zoom, rotate, and mirror your avatar before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close photo editor"
            className="nyrven-btn w-8 h-8 rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border flex items-center justify-center text-light-text-muted dark:text-dark-text-muted shrink-0 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-lg sm:p-2xl grid grid-cols-1 lg:grid-cols-12 gap-xl lg:gap-2xl overflow-y-auto flex-1 min-h-0">
          {/* LEFT: Interactive Canvas Workspace */}
          <div className="lg:col-span-7 flex flex-col gap-md">
            <div className="relative w-full max-w-[380px] mx-auto aspect-square rounded-md bg-dark-background-elevated border border-dark-border-strong overflow-hidden flex items-center justify-center select-none">
              <canvas
                ref={mainCanvasRef}
                width={CANVAS_SIZE}
                height={CANVAS_SIZE}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-full block cursor-grab active:cursor-grabbing touch-none"
              />

              {/* Circular & Square Crop Overlay Guide */}
              {hasImage && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-[72.2%] h-[72.2%] border border-white/35 relative">
                    <div className="w-full h-full rounded-full border-2 border-accent-cyan/80 shadow-[0_0_0_9999px_rgba(8,9,11,0.58)]" />
                  </div>
                </div>
              )}

              {!hasImage && (
                <div className="absolute inset-0 bg-dark-background-elevated flex flex-col items-center justify-center gap-sm p-2xl text-center">
                  <span
                    className="material-symbols-outlined text-display-lg text-dark-text-muted"
                    aria-hidden="true"
                  >
                    add_photo_alternate
                  </span>
                  <span className="font-title text-title-md text-dark-on-surface">
                    No image selected
                  </span>
                  <span className="font-body text-body-sm text-dark-text-secondary max-w-xs">
                    Upload a PNG, JPG, or WebP photo to begin adjusting your avatar.
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="nyrven-primary-btn mt-xs h-9 px-lg rounded bg-dark-primary text-dark-on-primary font-label text-label-md"
                  >
                    Upload Photo
                  </button>
                </div>
              )}
            </div>

            {/* Positioning Controls */}
            <div className="flex flex-wrap items-center justify-between gap-md">
              <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                Drag image to reposition
              </span>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => nudge(-10, 0)}
                  disabled={!hasImage}
                  aria-label="Move left"
                  className="nyrven-btn w-8 h-8 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_back
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => nudge(0, -10)}
                  disabled={!hasImage}
                  aria-label="Move up"
                  className="nyrven-btn w-8 h-8 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_upward
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => nudge(0, 10)}
                  disabled={!hasImage}
                  aria-label="Move down"
                  className="nyrven-btn w-8 h-8 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_downward
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => nudge(10, 0)}
                  disabled={!hasImage}
                  aria-label="Move right"
                  className="nyrven-btn w-8 h-8 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  disabled={!hasImage}
                  className="nyrven-btn h-8 px-sm rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border font-mono text-label-sm disabled:opacity-40"
                >
                  Center
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="p-md rounded bg-error/10 border border-error/40 flex items-center justify-between gap-md">
                <span className="font-body text-body-sm text-error">{errorMsg}</span>
              </div>
            )}
          </div>

          {/* RIGHT: Controls */}
          <div className="lg:col-span-5 flex flex-col gap-lg">
            {/* Source Image */}
            <div className="p-md rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex flex-col gap-sm">
              <div className="flex items-center justify-between gap-sm">
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                  Source Image
                </span>
                <span className="font-mono text-label-sm text-accent-cyan truncate max-w-[160px]">
                  {sourceName}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="nyrven-btn flex-1 h-9 px-md rounded bg-light-surface dark:bg-dark-surface border border-light-border-strong dark:border-dark-border-strong font-label text-label-md flex items-center justify-center gap-xs"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    upload
                  </span>
                  <span>Upload Photo</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="nyrven-btn h-9 px-sm rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-label-sm"
                >
                  Sample
                </button>
              </div>
            </div>

            {/* Zoom */}
            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Zoom
                </span>
                <div className="flex items-center gap-sm">
                  <span className="font-mono text-label-sm text-accent-cyan tabular-nums">
                    {zoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom(100)}
                    className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted hover:text-accent-cyan"
                  >
                    Reset
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-sm">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(50, z - 10))}
                  disabled={!hasImage}
                  aria-label="Zoom out"
                  className="nyrven-btn w-8 h-8 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center shrink-0 disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    remove
                  </span>
                </button>
                <input
                  type="range"
                  min={50}
                  max={300}
                  value={zoom}
                  disabled={!hasImage}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  aria-label="Zoom percentage"
                  className="flex-1 accent-accent-cyan cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(300, z + 10))}
                  disabled={!hasImage}
                  aria-label="Zoom in"
                  className="nyrven-btn w-8 h-8 rounded bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-center shrink-0 disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    add
                  </span>
                </button>
              </div>
            </div>

            {/* Rotation */}
            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Rotation
                </span>
                <div className="flex items-center gap-sm">
                  <span className="font-mono text-label-sm text-accent-cyan tabular-nums">
                    {rotation}°
                  </span>
                  <button
                    type="button"
                    onClick={() => setRotation(0)}
                    className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted hover:text-accent-cyan"
                  >
                    Reset
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={rotation}
                disabled={!hasImage}
                onChange={(e) => setRotation(Number(e.target.value))}
                aria-label="Rotation angle"
                className="w-full accent-accent-cyan cursor-pointer"
              />
            </div>

            {/* Flip / Mirror */}
            <div className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Flip / Mirror
              </span>
              <div className="grid grid-cols-2 gap-sm">
                <button
                  type="button"
                  aria-pressed={flipH}
                  disabled={!hasImage}
                  onClick={() => setFlipH((v) => !v)}
                  className={`nyrven-btn h-9 px-sm rounded border font-mono text-label-sm flex items-center justify-center gap-xs ${
                    flipH
                      ? 'bg-accent-cyan/15 border-accent-cyan/60 text-accent-cyan'
                      : 'bg-light-background-elevated dark:bg-dark-background-elevated border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    flip
                  </span>
                  <span>Horizontal</span>
                </button>
                <button
                  type="button"
                  aria-pressed={flipV}
                  disabled={!hasImage}
                  onClick={() => setFlipV((v) => !v)}
                  className={`nyrven-btn h-9 px-sm rounded border font-mono text-label-sm flex items-center justify-center gap-xs ${
                    flipV
                      ? 'bg-accent-cyan/15 border-accent-cyan/60 text-accent-cyan'
                      : 'bg-light-background-elevated dark:bg-dark-background-elevated border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-title-md rotate-90"
                    aria-hidden="true"
                  >
                    flip
                  </span>
                  <span>Vertical</span>
                </button>
              </div>
            </div>

            {/* Final Preview */}
            <div className="p-md rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-light-border dark:border-dark-border flex items-center justify-between gap-md">
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted uppercase tracking-wider">
                  Final Preview
                </span>
                <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  Circular &amp; square crop
                </span>
              </div>
              <div className="flex items-center gap-sm shrink-0">
                <canvas
                  ref={circlePreviewRef}
                  width={48}
                  height={48}
                  className="w-12 h-12 rounded-full border border-accent-cyan/60 bg-dark-surface"
                />
                <canvas
                  ref={squarePreviewRef}
                  width={48}
                  height={48}
                  className="w-12 h-12 rounded-md border border-light-border-strong dark:border-dark-border-strong bg-dark-surface"
                />
              </div>
            </div>

            {/* Progress Box */}
            {saving && (
              <div className="p-md rounded-md bg-accent-cyan/10 border border-accent-cyan/30 flex flex-col gap-xs">
                <div className="flex items-center justify-between font-mono text-label-sm text-accent-cyan">
                  <span>{uploadStatusText}</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-dark-surface overflow-hidden">
                  <div
                    className="h-full bg-accent-cyan transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-lg sm:px-2xl py-lg border-t border-light-border dark:border-dark-border bg-light-background-elevated dark:bg-dark-background-elevated flex flex-wrap items-center justify-between gap-md shrink-0">
          <button
            type="button"
            onClick={resetAll}
            disabled={saving}
            className="nyrven-btn h-10 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-label text-label-md"
          >
            Reset Adjustments
          </button>
          <div className="flex items-center gap-sm">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="nyrven-btn h-10 px-lg rounded bg-light-surface-raised dark:bg-dark-surface-raised border border-light-border dark:border-dark-border font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !hasImage}
              className="nyrven-primary-btn h-10 px-lg rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md flex items-center gap-xs disabled:opacity-50"
            >
              {saving && (
                <span
                  className="material-symbols-outlined text-title-md nyrven-spinner"
                  aria-hidden="true"
                >
                  progress_activity
                </span>
              )}
              <span>{saving ? 'Saving...' : 'Save Photo'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
