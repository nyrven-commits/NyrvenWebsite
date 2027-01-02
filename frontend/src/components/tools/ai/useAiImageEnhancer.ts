import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/app/AuthProvider';
import {
  AiClientError,
  buildEnhanceOutputFilename,
  computeEnhanceRequestSignature,
  detectAiImage,
  getAiCapabilities,
  getAiConsentStorage,
  grantAiEnhanceConsent,
  isEnhancementCombinationSupported,
  planAiRequestKey,
  readAiEnhanceConsent,
  requestEnhance,
  resolveDeclaredAiMime,
  resolveEnhanceGate,
  resolveEnhanceOutputFormat,
  resolveEnhanceOutputFormats,
  revokeAiEnhanceConsent,
  type AiBinaryResponse,
  type AiCapabilityGate,
  type AiEnhanceCapability,
  type AiEnhanceConsentRecord,
  type AiEnhanceGate,
  type AiEnhancementImageType,
  type AiEnhancementOutputFormat,
  type AiEnhancementScale,
  type AiIdempotencyState,
  type AiImageFormat,
  type AiInputMimeType,
  type AiRequestContext,
} from '@/services/ai';
import { downloadBlob } from '@/utils/backgroundCutoutClient';

/**
 * Controller for the cloud AI Image Enhancer.
 *
 * Every value shown by the UI comes from the real backend response: capability reasons,
 * approved model matrix, verified binary output, `X-Nyrven-*` metadata, structured
 * errors and the authoritative wallet after the Worker has charged or refunded credits.
 * The original file bytes are uploaded as-is — there is no local canvas resize or filter.
 */

export type AiEnhancePhase = 'idle' | 'loading' | 'ready' | 'processing' | 'success' | 'error';

export type AiEnhanceWalletRefresh = 'idle' | 'refreshing' | 'done' | 'error';

export interface AiEnhanceSourceState {
  file: File;
  bytes: Uint8Array;
  mime: string | null;
  previewUrl: string;
  /** 0 when the file header could not be parsed as PNG/JPEG/WebP. */
  width: number;
  height: number;
  format: AiImageFormat | null;
  detectedMime: AiInputMimeType | null;
}

export interface AiEnhanceFailure {
  code: string;
  message: string;
  status: number;
  retryable: boolean;
  requestId: string | null;
  reuseIdempotencyKey: boolean;
}

export interface AiEnhanceReceipt {
  metadata: AiBinaryResponse['metadata'];
  requestId: string | null;
  mime: string;
  bytes: number;
}

export interface AiEnhanceResult {
  blob: Blob;
  url: string;
  filename: string;
  mime: string;
  format: AiEnhancementOutputFormat;
  bytes: number;
  width: number;
  height: number;
}

function toFailure(error: unknown): AiEnhanceFailure {
  if (error instanceof AiClientError) {
    return {
      code: error.code,
      message: error.message,
      status: error.status,
      retryable: error.retryable,
      requestId: error.requestId ?? null,
      reuseIdempotencyKey: error.reuseIdempotencyKey,
    };
  }
  return {
    code: 'AI_CLIENT_FAILED',
    message: error instanceof Error ? error.message : 'The AI request failed.',
    status: 0,
    retryable: true,
    requestId: null,
    reuseIdempotencyKey: false,
  };
}

/**
 * Unknown/aborted/network/invalid-binary failures keep the key because the Worker may
 * have completed the operation; settled server errors get a fresh key on retry.
 */
function outcomeForFailure(failure: AiEnhanceFailure): AiIdempotencyState['outcome'] {
  if (failure.code === 'AI_REQUEST_IN_PROGRESS') return 'in_progress';
  if (failure.status === 0 || failure.reuseIdempotencyKey) return 'unknown';
  return 'failed';
}

export function useAiImageEnhancer() {
  const { firebaseUser, reloadAccountData } = useAuth();

  const [capability, setCapability] = useState<AiEnhanceCapability | null>(null);
  const [capabilityLoading, setCapabilityLoading] = useState(true);
  const [capabilityError, setCapabilityError] = useState<string | null>(null);
  const [capabilityToken, setCapabilityToken] = useState(0);
  const [contractVersion, setContractVersion] = useState<number | null>(null);

  const [consent, setConsent] = useState<AiEnhanceConsentRecord | null>(() =>
    readAiEnhanceConsent(getAiConsentStorage()),
  );

  const [source, setSource] = useState<AiEnhanceSourceState | null>(null);
  const [imageType, setImageTypeState] = useState<AiEnhancementImageType>('photo');
  const [scale, setScaleState] = useState<AiEnhancementScale>(2);
  const [outputFormat, setOutputFormatState] = useState<AiEnhancementOutputFormat>('png');

  const [phase, setPhase] = useState<AiEnhancePhase>('idle');
  const [failure, setFailure] = useState<AiEnhanceFailure | null>(null);
  const [receipt, setReceipt] = useState<AiEnhanceReceipt | null>(null);
  const [result, setResult] = useState<AiEnhanceResult | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [walletRefresh, setWalletRefresh] = useState<AiEnhanceWalletRefresh>('idle');
  const [reusedKey, setReusedKey] = useState(false);

  const sourceRef = useRef<AiEnhanceSourceState | null>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const pendingRef = useRef<AiIdempotencyState | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const runTokenRef = useRef(0);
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
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  /* ── Capabilities ───────────────────────────────────────────────────────── */

  useEffect(() => {
    let cancelled = false;
    setCapabilityLoading(true);
    setCapabilityError(null);

    const context: AiRequestContext = {};
    getAiCapabilities(context)
      .then((response) => {
        if (cancelled) return;
        setCapability(response.operations.enhance);
        setContractVersion(response.contractVersion);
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
  }, [capabilityToken]);

  const refreshCapabilities = useCallback(() => {
    setCapabilityToken((value) => value + 1);
  }, []);

  /* ── Consent ────────────────────────────────────────────────────────────── */

  const acceptConsent = useCallback(() => {
    const record = grantAiEnhanceConsent(getAiConsentStorage());
    setConsent(record);
  }, []);

  const withdrawConsent = useCallback(() => {
    revokeAiEnhanceConsent(getAiConsentStorage());
    setConsent(null);
  }, []);

  /* ── Gate + output format normalization ─────────────────────────────────── */

  const gate: AiEnhanceGate = resolveEnhanceGate({
    capability,
    loading: capabilityLoading,
    error: capabilityError,
    input: source ? { mime: source.mime, bytes: source.bytes } : null,
    scale,
    imageType,
    outputFormat,
  });

  const supportedOutputFormats = useMemo(() => resolveEnhanceOutputFormats(capability), [capability]);

  useEffect(() => {
    if (!capability) return;
    const formats = resolveEnhanceOutputFormats(capability);
    if (formats.length === 0) return;
    if (!formats.includes(outputFormat)) {
      setOutputFormatState(resolveEnhanceOutputFormat(capability, outputFormat) ?? formats[0]);
    }
  }, [capability, outputFormat]);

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

  /* ── Result cleanup ─────────────────────────────────────────────────────── */

  const clearResultPreview = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
    setExportError(null);
  }, []);

  const clearOutputs = useCallback(() => {
    clearResultPreview();
    setReceipt(null);
    setFailure(null);
    setWalletRefresh('idle');
    setReusedKey(false);
  }, [clearResultPreview]);

  /* ── Settings ───────────────────────────────────────────────────────────── */

  const resetAfterSettingsChange = useCallback(() => {
    clearResultPreview();
    setReceipt(null);
    setFailure(null);
    setReusedKey(false);
    setPhase(sourceRef.current ? 'ready' : 'idle');
  }, [clearResultPreview]);

  const setImageType = useCallback(
    (next: AiEnhancementImageType) => {
      setImageTypeState(next);
      // Anime / illustration input only has an approved 4× model; never leave an
      // unsupported 2× combination selected.
      if (next === 'illustration') {
        setScaleState((current) => (current === 2 ? 4 : current));
      }
      resetAfterSettingsChange();
    },
    [resetAfterSettingsChange],
  );

  const setScale = useCallback(
    (next: AiEnhancementScale) => {
      setScaleState((current) => {
        if (!isEnhancementCombinationSupported(next, imageType)) return current;
        return next;
      });
      if (isEnhancementCombinationSupported(next, imageType)) resetAfterSettingsChange();
    },
    [imageType, resetAfterSettingsChange],
  );

  const setOutputFormat = useCallback(
    (next: AiEnhancementOutputFormat) => {
      if (capability && supportedOutputFormats.length > 0 && !supportedOutputFormats.includes(next)) {
        return;
      }
      setOutputFormatState(next);
      resetAfterSettingsChange();
    },
    [capability, resetAfterSettingsChange, supportedOutputFormats],
  );

  /* ── Source lifecycle ───────────────────────────────────────────────────── */

  const loadFile = useCallback(
    async (file: File) => {
      runTokenRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
      clearOutputs();
      if (sourceUrlRef.current) {
        URL.revokeObjectURL(sourceUrlRef.current);
        sourceUrlRef.current = null;
      }
      sourceRef.current = null;
      setSource(null);
      setPhase('loading');
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const detected = detectAiImage(bytes);
        const previewUrl = URL.createObjectURL(file);
        if (!mountedRef.current) {
          URL.revokeObjectURL(previewUrl);
          return;
        }
        sourceUrlRef.current = previewUrl;
        const next: AiEnhanceSourceState = {
          file,
          bytes,
          mime: resolveDeclaredAiMime(file.name, file.type),
          previewUrl,
          width: detected?.width ?? 0,
          height: detected?.height ?? 0,
          format: detected?.format ?? null,
          detectedMime: detected?.mime ?? null,
        };
        sourceRef.current = next;
        setSource(next);
        setPhase('ready');
      } catch (error) {
        if (!mountedRef.current) return;
        setPhase('error');
        setFailure({
          code: 'AI_INPUT_READ_FAILED',
          message:
            error instanceof Error ? error.message : 'The browser could not read this file.',
          status: 0,
          retryable: false,
          requestId: null,
          reuseIdempotencyKey: false,
        });
      }
    },
    [clearOutputs],
  );

  const rejectFile = useCallback(
    (file: File) => {
      runTokenRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
      clearOutputs();
      if (sourceUrlRef.current) {
        URL.revokeObjectURL(sourceUrlRef.current);
        sourceUrlRef.current = null;
      }
      sourceRef.current = null;
      setSource(null);
      setPhase('error');
      setFailure({
        code: 'AI_INPUT_TOO_LARGE',
        message: `${file.name} is larger than the 25 MB upload limit. Choose a smaller PNG, JPEG, or WebP file.`,
        status: 0,
        retryable: false,
        requestId: null,
        reuseIdempotencyKey: false,
      });
    },
    [clearOutputs],
  );

  const clearFile = useCallback(() => {
    runTokenRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    clearOutputs();
    if (sourceUrlRef.current) {
      URL.revokeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = null;
    }
    sourceRef.current = null;
    setSource(null);
    setPhase('idle');
    // The pending idempotency key is intentionally retained: if a prior request's
    // outcome is unknown, retrying the same bytes/settings must reuse it.
  }, [clearOutputs]);

  /* ── Submission ─────────────────────────────────────────────────────────── */

  const submit = useCallback(async () => {
    const current = sourceRef.current;
    if (!current || phase === 'processing' || phase === 'loading') return;

    const gateNow = resolveEnhanceGate({
      capability,
      loading: capabilityLoading,
      error: capabilityError,
      input: { mime: current.mime, bytes: current.bytes },
      scale,
      imageType,
      outputFormat,
    });

    if (gateNow.kind !== 'available' || !gateNow.input || !gateNow.model) {
      setPhase('error');
      setFailure({
        code: 'AI_NOT_AVAILABLE',
        message: gateNow.message,
        status: 0,
        retryable: false,
        requestId: null,
        reuseIdempotencyKey: false,
      });
      return;
    }
    if (!consent) {
      setPhase('error');
      setFailure({
        code: 'AI_CONSENT_REQUIRED',
        message:
          'Accept the cloud AI processing disclosure before sending an image to the inference provider.',
        status: 0,
        retryable: false,
        requestId: null,
        reuseIdempotencyKey: false,
      });
      return;
    }
    const user = userRef.current;
    if (!user) {
      setPhase('error');
      setFailure({
        code: 'AI_AUTH_REQUIRED',
        message: 'Sign in to run AI image enhancement.',
        status: 401,
        retryable: false,
        requestId: null,
        reuseIdempotencyKey: false,
      });
      return;
    }

    const tokenIndex = runTokenRef.current + 1;
    runTokenRef.current = tokenIndex;
    const isCurrent = () => mountedRef.current && runTokenRef.current === tokenIndex;

    const validated = gateNow.input;
    const model = gateNow.model;
    const requestScale = scale;
    const requestImageType = imageType;
    const requestFormat = outputFormat;

    setFailure(null);
    setReceipt(null);
    clearResultPreview();
    setReusedKey(false);
    setPhase('processing');

    try {
      const signature = await computeEnhanceRequestSignature({
        bytes: current.bytes,
        scale: requestScale,
        imageType: requestImageType,
        outputFormat: requestFormat,
        model,
      });
      if (!isCurrent()) return;
      const plan = planAiRequestKey({ previous: pendingRef.current, signature });
      pendingRef.current = { ...plan.state, outcome: 'in_progress' };
      setReusedKey(plan.reuse);

      const bearerToken = await user.getIdToken();
      if (!isCurrent()) return;

      const controller = new AbortController();
      controllerRef.current = controller;
      const body = new Blob([current.bytes as unknown as BlobPart], { type: validated.mime });
      const response = await requestEnhance({
        body,
        bearerToken,
        idempotencyKey: plan.key,
        scale: requestScale,
        imageType: requestImageType,
        outputFormat: requestFormat,
        inputWidth: validated.width,
        inputHeight: validated.height,
        signal: controller.signal,
      });
      if (!isCurrent()) return;

      const maxOutputBytes = capability?.limits.maxOutputBytes;
      if (maxOutputBytes !== undefined && response.bytes.byteLength > maxOutputBytes) {
        throw new AiClientError({
          status: 200,
          code: 'AI_INVALID_BINARY',
          message: 'The AI response is larger than the configured output byte limit.',
          retryable: true,
          reuseIdempotencyKey: true,
        });
      }
      if (
        response.metadata.outputWidth !== validated.width * requestScale ||
        response.metadata.outputHeight !== validated.height * requestScale
      ) {
        throw new AiClientError({
          status: 200,
          code: 'AI_INVALID_BINARY',
          message: 'The AI output dimensions do not match the requested scale.',
          retryable: true,
          reuseIdempotencyKey: true,
        });
      }

      pendingRef.current = { ...plan.state, outcome: 'settled' };
      const filename = buildEnhanceOutputFilename(
        current.file.name,
        requestScale,
        response.metadata.outputFormat,
      );
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      const url = URL.createObjectURL(response.blob);
      resultUrlRef.current = url;
      setResult({
        blob: response.blob,
        url,
        filename,
        mime: response.mime,
        format: response.metadata.outputFormat,
        bytes: response.bytes.byteLength,
        width: response.metadata.outputWidth,
        height: response.metadata.outputHeight,
      });
      setReceipt({
        metadata: response.metadata,
        requestId: response.requestId,
        mime: response.mime,
        bytes: response.bytes.byteLength,
      });
      setPhase('success');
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
    clearResultPreview,
    consent,
    imageType,
    outputFormat,
    phase,
    refreshWallet,
    scale,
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
      reuseIdempotencyKey: true,
    });
    setPhase('error');
    void refreshWallet();
  }, [refreshWallet]);

  /* ── Download ───────────────────────────────────────────────────────────── */

  const downloadResult = useCallback(async () => {
    if (!result || exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      downloadBlob(result.blob, result.filename);
    } catch (error) {
      if (mountedRef.current) {
        setExportError(
          error instanceof Error
            ? error.message
            : 'The browser could not save the enhanced image.',
        );
      }
    } finally {
      if (mountedRef.current) setExporting(false);
    }
  }, [exporting, result]);

  return {
    /* capabilities */
    capability,
    gate,
    contractVersion,
    refreshCapabilities,
    capabilityLoading,
    /* consent */
    consent,
    acceptConsent,
    withdrawConsent,
    /* settings */
    imageType,
    setImageType,
    scale,
    setScale,
    outputFormat,
    setOutputFormat,
    supportedOutputFormats,
    /* source + lifecycle */
    source,
    phase,
    failure,
    receipt,
    result,
    reusedKey,
    loadFile,
    rejectFile,
    clearFile,
    submit,
    cancel,
    /* download */
    exporting,
    exportError,
    downloadResult,
    /* wallet */
    walletRefresh,
    refreshWallet,
    /* auth */
    signedIn: Boolean(firebaseUser),
  };
}

export type AiImageEnhancerController = ReturnType<typeof useAiImageEnhancer>;

export type { AiCapabilityGate };
