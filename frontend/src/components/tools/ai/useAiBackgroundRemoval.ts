import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/app/AuthProvider';
import {
  AiClientError,
  getAiCapabilities,
  getAiConsentStorage,
  grantAiConsent,
  planAiRequestKey,
  readAiConsent,
  requestBackgroundRemoval,
  resolveBackgroundRemovalGate,
  resolveDeclaredAiMime,
  revokeAiConsent,
  validateAiInput,
  type AiBackgroundRemovalCapability,
  type AiBinaryResponse,
  type AiCapabilityGate,
  type AiConsentRecord,
  type AiIdempotencyState,
  type AiRequestContext,
} from '@/services/ai';
import {
  applyAiCutoutBrush,
  buildAiCutoutPreview,
  composeAiCutout,
  createAiCutoutState,
  isAiCutoutEmpty,
  resetAiCutout,
  summarizeAiCutout,
  trimAiCutoutToSubject,
  type AiCutoutState,
  type CutoutBackgroundMode,
} from '@/utils/aiCutout';
import {
  hexToRgb,
  type AlphaStats,
  type Point,
  type RgbaImage,
} from '@/utils/backgroundCutout';
import {
  buildOutputName,
  downloadBlob,
  encodeRgbaImage,
  loadRgbaFromBlob,
  loadRgbaFromFile,
} from '@/utils/backgroundCutoutClient';

/**
 * Controller for the AI Background Removal mode.
 *
 * Every value shown by the UI comes from the real backend response: capability reasons,
 * binary output, `X-Nyrven-*` metadata, structured errors and the authoritative wallet
 * after the Worker has charged or refunded credits.
 */

export type AiPhase = 'idle' | 'decoding' | 'ready' | 'processing' | 'success' | 'error';

export type AiWalletRefresh = 'idle' | 'refreshing' | 'done' | 'error';

export interface AiSourceState {
  file: File;
  mime: string | null;
  image: RgbaImage;
  sourceWidth: number;
  sourceHeight: number;
  scaled: boolean;
}

export interface AiFailure {
  code: string;
  message: string;
  status: number;
  retryable: boolean;
  requestId: string | null;
}

export interface AiReceipt {
  metadata: AiBinaryResponse['metadata'];
  requestId: string | null;
  mime: string;
  bytes: number;
}

export interface AiExportResult {
  url: string;
  filename: string;
  size: number;
  width: number;
  height: number;
}

export type AiExportFormat = 'png' | 'webp';

export interface AiExportSettings {
  format: AiExportFormat;
  background: CutoutBackgroundMode;
  solidColor: string;
  trim: boolean;
  suffix: string;
  quality: number;
}

export interface AiMaskStrokeInput {
  mode: 'erase' | 'restore';
  from: Point;
  to: Point;
  radius: number;
  hardness: number;
  reference?: Uint8ClampedArray;
  weights?: Uint8Array;
}

const DEFAULT_EXPORT: AiExportSettings = {
  format: 'png',
  background: 'transparent',
  solidColor: '#FFFFFF',
  trim: false,
  suffix: '-nobg',
  quality: 0.95,
};

function toFailure(error: unknown): AiFailure {
  if (error instanceof AiClientError) {
    return {
      code: error.code,
      message: error.message,
      status: error.status,
      retryable: error.retryable,
      requestId: error.requestId ?? null,
    };
  }
  return {
    code: 'AI_CLIENT_FAILED',
    message: error instanceof Error ? error.message : 'The AI request failed.',
    status: 0,
    retryable: true,
    requestId: null,
  };
}

/** Unknown/aborted/network failures keep the key; settled server errors get a new one. */
function outcomeForFailure(failure: AiFailure): AiIdempotencyState['outcome'] {
  if (failure.code === 'AI_REQUEST_IN_PROGRESS') return 'in_progress';
  if (failure.status === 0) return 'unknown';
  return 'failed';
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to the cheap fingerprint below.
    }
  }
  let hash = 0x811c9dc5;
  for (let index = 0; index < bytes.length; index += 1) {
    hash ^= bytes[index];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `fnv-${hash.toString(16)}-${bytes.length}`;
}

export function useAiBackgroundRemoval(options: { enabled: boolean }) {
  const { enabled } = options;
  const { firebaseUser, reloadAccountData } = useAuth();

  const [capability, setCapability] = useState<AiBackgroundRemovalCapability | null>(null);
  const [capabilityLoading, setCapabilityLoading] = useState(false);
  const [capabilityError, setCapabilityError] = useState<string | null>(null);
  const [capabilityToken, setCapabilityToken] = useState(0);
  const [contractVersion, setContractVersion] = useState<number | null>(null);
  const [contractLimits, setContractLimits] = useState<AiBackgroundRemovalCapability['limits'] | null>(
    null,
  );

  const [consent, setConsent] = useState<AiConsentRecord | null>(() =>
    readAiConsent(getAiConsentStorage()),
  );

  const [source, setSource] = useState<AiSourceState | null>(null);
  const [phase, setPhase] = useState<AiPhase>('idle');
  const [failure, setFailure] = useState<AiFailure | null>(null);
  const [receipt, setReceipt] = useState<AiReceipt | null>(null);
  const [cutout, setCutout] = useState<AiCutoutState | null>(null);
  const [maskStats, setMaskStats] = useState<AlphaStats | null>(null);
  const [maskEdited, setMaskEdited] = useState(false);
  const [revision, setRevision] = useState(0);
  const [feather, setFeatherState] = useState(0);
  const [exportSettings, setExportSettings] = useState<AiExportSettings>(DEFAULT_EXPORT);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<AiExportResult | null>(null);
  const [walletRefresh, setWalletRefresh] = useState<AiWalletRefresh>('idle');
  const [reusedKey, setReusedKey] = useState(false);

  const cutoutRef = useRef<AiCutoutState | null>(null);
  const sourceRef = useRef<AiSourceState | null>(null);
  const pendingRef = useRef<AiIdempotencyState | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const runTokenRef = useRef(0);
  const exportUrlRef = useRef<string | null>(null);
  const maskEditedRef = useRef(false);
  const mountedRef = useRef(true);
  const reloadRef = useRef(reloadAccountData);
  reloadRef.current = reloadAccountData;
  const userRef = useRef(firebaseUser);
  userRef.current = firebaseUser;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
    };
  }, []);

  /* ── Capabilities ───────────────────────────────────────────────────────── */

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setCapabilityLoading(true);
    setCapabilityError(null);

    const context: AiRequestContext = {};
    getAiCapabilities(context)
      .then((response) => {
        if (cancelled) return;
        setCapability(response.operations.backgroundRemoval);
        setContractVersion(response.contractVersion);
        setContractLimits(response.limits);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const details = toFailure(error);
        setCapability(null);
        setCapabilityError(details.message);
      })
      .finally(() => {
        if (!cancelled) setCapabilityLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, capabilityToken]);

  const refreshCapabilities = useCallback(() => {
    setCapabilityToken((value) => value + 1);
  }, []);

  /* ── Consent ────────────────────────────────────────────────────────────── */

  const acceptConsent = useCallback(() => {
    const record = grantAiConsent(getAiConsentStorage());
    setConsent(record);
  }, []);

  const withdrawConsent = useCallback(() => {
    revokeAiConsent(getAiConsentStorage());
    setConsent(null);
  }, []);

  /* ── Gate ───────────────────────────────────────────────────────────────── */

  const gate: AiCapabilityGate = resolveBackgroundRemovalGate({
    capability,
    loading: capabilityLoading,
    error: capabilityError,
    input: source
      ? {
          mime: source.mime,
          byteLength: null,
          width: source.image.width,
          height: source.image.height,
        }
      : null,
  });

  /* ── Wallet ─────────────────────────────────────────────────────────────── */

  const refreshWallet = useCallback(async () => {
    if (!userRef.current) return;
    setWalletRefresh('refreshing');
    try {
      await reloadRef.current();
      if (mountedRef.current) setWalletRefresh('done');
    } catch {
      if (mountedRef.current) setWalletRefresh('error');
    }
  }, []);

  /* ── Mask state helpers ─────────────────────────────────────────────────── */

  const syncMaskState = useCallback((next: AiCutoutState | null) => {
    cutoutRef.current = next;
    setCutout(next);
    setMaskStats(next ? summarizeAiCutout(next.working) : null);
    setRevision((value) => value + 1);
  }, []);

  const clearOutputs = useCallback(() => {
    if (exportUrlRef.current) {
      URL.revokeObjectURL(exportUrlRef.current);
      exportUrlRef.current = null;
    }
    pendingRef.current = null;
    sourceRef.current = null;
    maskEditedRef.current = false;
    setSource(null);
    setReceipt(null);
    setFailure(null);
    setPhase('idle');
    setMaskEdited(false);
    setFeatherState(0);
    setExportResult(null);
    setExportError(null);
    setWalletRefresh('idle');
    setReusedKey(false);
    syncMaskState(null);
  }, [syncMaskState]);

  const loadFile = useCallback(
    async (file: File) => {
      clearOutputs();
      setPhase('decoding');
      try {
        const loaded = await loadRgbaFromFile(file);
        const next: AiSourceState = {
          file,
          mime: resolveDeclaredAiMime(file.name, file.type),
          image: loaded.image,
          sourceWidth: loaded.sourceWidth,
          sourceHeight: loaded.sourceHeight,
          scaled: loaded.scaled,
        };
        sourceRef.current = next;
        setSource(next);
        setPhase('ready');
      } catch (error) {
        setPhase('error');
        setFailure({
          code: 'AI_INPUT_DECODE_FAILED',
          message:
            error instanceof Error ? error.message : 'The browser could not decode this image.',
          status: 0,
          retryable: false,
          requestId: null,
        });
      }
    },
    [clearOutputs],
  );

  const clearFile = useCallback(() => {
    runTokenRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    clearOutputs();
  }, [clearOutputs]);

  const withdrawResult = useCallback(() => {
    maskEditedRef.current = false;
    setReceipt(null);
    syncMaskState(null);
    setPhase(sourceRef.current ? 'ready' : 'idle');
    setMaskEdited(false);
  }, [syncMaskState]);

  /* ── Submission ─────────────────────────────────────────────────────────── */

  const clearExportResult = useCallback(() => {
    if (exportUrlRef.current) {
      URL.revokeObjectURL(exportUrlRef.current);
      exportUrlRef.current = null;
    }
    setExportResult(null);
  }, []);

  const submit = useCallback(async () => {
    const current = sourceRef.current;
    if (!current || phase === 'processing') return;

    const gateNow = resolveBackgroundRemovalGate({
      capability,
      loading: capabilityLoading,
      error: capabilityError,
      input: {
        mime: current.mime,
        byteLength: null,
        width: current.image.width,
        height: current.image.height,
      },
    });

    if (gateNow.kind !== 'available') {
      setPhase('error');
      setFailure({
        code: 'AI_NOT_AVAILABLE',
        message: gateNow.message,
        status: 0,
        retryable: false,
        requestId: null,
      });
      return;
    }
    if (!consent) {
      setPhase('error');
      setFailure({
        code: 'AI_CONSENT_REQUIRED',
        message:
          'Accept the AI processing disclosure before sending an image to the inference provider.',
        status: 0,
        retryable: false,
        requestId: null,
      });
      return;
    }
    const user = userRef.current;
    if (!user) {
      setPhase('error');
      setFailure({
        code: 'AI_AUTH_REQUIRED',
        message: 'Sign in to run AI background removal. Local Color Key works without an account.',
        status: 401,
        retryable: false,
        requestId: null,
      });
      return;
    }

    const tokenIndex = runTokenRef.current + 1;
    runTokenRef.current = tokenIndex;
    const isCurrent = () => mountedRef.current && runTokenRef.current === tokenIndex;

    setFailure(null);
    setReceipt(null);
    setExportError(null);
    clearExportResult();
    setPhase('processing');

    try {
      const body = await encodeRgbaImage(current.image, 'image/png');
      const bytes = new Uint8Array(await body.arrayBuffer());
      const validation = validateAiInput({
        mime: 'image/png',
        byteLength: bytes.byteLength,
        width: current.image.width,
        height: current.image.height,
        capability,
      });
      if (!validation.ok) {
        if (!isCurrent()) return;
        setPhase('error');
        setFailure({
          code: 'AI_INPUT_INVALID',
          message: validation.message,
          status: 400,
          retryable: false,
          requestId: null,
        });
        return;
      }

      const signature = `${current.image.width}x${current.image.height}:${await sha256Hex(bytes)}`;
      const plan = planAiRequestKey({ previous: pendingRef.current, signature });
      pendingRef.current = { ...plan.state, outcome: 'in_progress' };
      if (!isCurrent()) return;
      setReusedKey(plan.reuse);

      const bearerToken = await user.getIdToken();
      if (!isCurrent()) return;

      const controller = new AbortController();
      controllerRef.current = controller;
      const response = await requestBackgroundRemoval({
        body,
        bearerToken,
        idempotencyKey: plan.key,
        inputWidth: current.image.width,
        inputHeight: current.image.height,
        signal: controller.signal,
      });
      if (!isCurrent()) return;

      // The provider result is decoded without resampling so the alpha mask lines up
      // with the dimensions reported in the response metadata.
      const aiImage = await loadRgbaFromBlob(response.blob);
      if (!isCurrent()) return;
      if (
        aiImage.width !== response.metadata.outputWidth ||
        aiImage.height !== response.metadata.outputHeight
      ) {
        throw new AiClientError({
          status: 200,
          code: 'AI_INVALID_BINARY',
          message: 'The decoded AI image does not match the response metadata.',
          retryable: true,
          reuseIdempotencyKey: true,
        });
      }

      pendingRef.current = { ...plan.state, outcome: 'settled' };
      const nextState = createAiCutoutState(current.image, aiImage);
      maskEditedRef.current = false;
      syncMaskState(nextState);
      setReceipt({
        metadata: response.metadata,
        requestId: response.requestId,
        mime: response.mime,
        bytes: response.bytes.byteLength,
      });
      setPhase('success');
      setMaskEdited(false);
      setReusedKey(response.metadata.replayed);
      void refreshWallet();
    } catch (error) {
      if (!isCurrent()) return;
      const details = toFailure(error);
      const outcome = outcomeForFailure(details);
      const previous = pendingRef.current;
      if (previous) pendingRef.current = { ...previous, outcome };
      setFailure(details);
      setPhase('error');
      if (details.status > 0) void refreshWallet();
    } finally {
      if (runTokenRef.current === tokenIndex) controllerRef.current = null;
    }
  }, [
    capability,
    capabilityError,
    capabilityLoading,
    clearExportResult,
    consent,
    phase,
    refreshWallet,
    syncMaskState,
  ]);

  const cancel = useCallback(() => {
    if (!controllerRef.current) return;
    runTokenRef.current += 1;
    controllerRef.current.abort();
    controllerRef.current = null;
    // The request may already have reached the Worker; keep the idempotency key so a
    // retry resolves the same operation instead of reserving credits twice.
    const previous = pendingRef.current;
    if (previous) pendingRef.current = { ...previous, outcome: 'unknown' };
    setFailure({
      code: 'AI_CLIENT_ABORTED',
      message:
        'Cancelled before the provider answered. If the request had already reached the server, credits may still be reserved until it settles.',
      status: 0,
      retryable: true,
      requestId: null,
    });
    setPhase('error');
    void refreshWallet();
  }, [refreshWallet]);

  /* ── Mask editing ───────────────────────────────────────────────────────── */

  const applyMaskStroke = useCallback((stroke: AiMaskStrokeInput) => {
    const state = cutoutRef.current;
    if (!state) return null;
    const result = applyAiCutoutBrush(state, stroke);
    if (result.changed > 0 && !maskEditedRef.current) {
      maskEditedRef.current = true;
      setMaskEdited(true);
    }
    return result;
  }, []);

  const finishMaskStroke = useCallback(() => {
    const state = cutoutRef.current;
    if (!state) return;
    setMaskStats(summarizeAiCutout(state.working));
    setRevision((value) => value + 1);
  }, []);

  const resetMask = useCallback(() => {
    const state = cutoutRef.current;
    if (!state) return;
    state.working = resetAiCutout(state);
    maskEditedRef.current = false;
    setMaskEdited(false);
    setMaskStats(summarizeAiCutout(state.working));
    setRevision((value) => value + 1);
    setExportError(null);
  }, []);

  const setFeather = useCallback((value: number) => {
    setFeatherState(Math.max(0, Math.min(10, Math.round(value))));
    setRevision((current) => current + 1);
  }, []);

  /* ── Export ─────────────────────────────────────────────────────────────── */

  const exportCutout = useCallback(async () => {
    const state = cutoutRef.current;
    const current = sourceRef.current;
    if (!state || !current || exporting) return;

    setExporting(true);
    setExportError(null);
    try {
      if (isAiCutoutEmpty(state.working)) {
        throw new Error('The mask is empty. Restore a few pixels or reset the AI edits first.');
      }
      let output = buildAiCutoutPreview(state.working, feather);
      if (exportSettings.trim) {
        const trimmed = trimAiCutoutToSubject(output);
        if (!trimmed) {
          throw new Error('There is no visible subject left to trim.');
        }
        output = trimmed;
      }
      output = composeAiCutout(output, exportSettings.background, hexToRgb(exportSettings.solidColor));

      const mime = exportSettings.format === 'webp' ? 'image/webp' : 'image/png';
      const blob = await encodeRgbaImage(output, mime, exportSettings.quality);
      const filename = buildOutputName(
        current.file.name,
        exportSettings.suffix || '-nobg',
        exportSettings.format,
      );
      downloadBlob(blob, filename);

      if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
      exportUrlRef.current = URL.createObjectURL(blob);
      if (!mountedRef.current) return;
      setExportResult({
        url: exportUrlRef.current,
        filename,
        size: blob.size,
        width: output.width,
        height: output.height,
      });
    } catch (error) {
      if (!mountedRef.current) return;
      setExportError(
        error instanceof Error
          ? error.message
          : 'The browser could not encode the edited cutout.',
      );
    } finally {
      if (mountedRef.current) setExporting(false);
    }
  }, [exportSettings, exporting, feather]);

  /* ── Export result helper with stable identity ──────────────────────────── */

  return {
    /* capabilities */
    capability,
    gate,
    contractVersion,
    contractLimits,
    refreshCapabilities,
    capabilityLoading,
    /* consent */
    consent,
    acceptConsent,
    withdrawConsent,
    /* source + lifecycle */
    source,
    phase,
    failure,
    receipt,
    reusedKey,
    loadFile,
    clearFile,
    submit,
    cancel,
    withdrawResult,
    /* mask */
    cutout,
    cutoutRef,
    revision,
    maskStats,
    maskEdited,
    feather,
    setFeather,
    applyMaskStroke,
    finishMaskStroke,
    resetMask,
    /* export */
    exportSettings,
    setExportSettings,
    exporting,
    exportError,
    exportResult,
    exportCutout,
    /* wallet */
    walletRefresh,
    refreshWallet,
    /* auth */
    signedIn: Boolean(firebaseUser),
  };
}

export type AiBackgroundRemovalController = ReturnType<typeof useAiBackgroundRemoval>;
