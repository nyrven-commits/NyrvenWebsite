import {
  AI_BACKGROUND_REMOVAL_MODEL,
  AI_ENHANCEMENT_OUTPUT_FORMATS,
  AI_ENHANCEMENT_SCALES,
  AI_LIMITS,
  AI_OUTPUT_MIME_BY_FORMAT,
  TOOL_ERROR_CODES,
  isAiEnhancementImageType,
  isAiEnhancementOutputFormat,
  isEnhancementCombinationSupported,
  resolveEnhancementModel,
  type AiEnhancementImageType,
  type AiEnhancementOutputFormat,
  type AiEnhancementScale,
  type AiOperationId,
  type AiResponseMetadata,
  type ToolErrorCode,
} from '@nyrven/tools-contract';
import { aiCapabilityReason } from './capabilities';
import { parseAiInput, validateAiOutputImage, type ParsedAiInput } from './image';
import type {
  AiIdempotencyDoc,
  AiOperationDoc,
  AiOperationParams,
  AiRateLimitDoc,
} from './types';
import { assertUserCanProcess, computeCreditDeduction, computeCreditRefund } from '../credits';
import { ToolsError } from '../errors';
import type { ToolsRuntime } from '../runtime';
import type { DocTransaction } from '../store/types';
import type {
  CreditInfo,
  JobError,
  ToolActivityDoc,
  UserProfileDoc,
} from '../types';
import {
  sanitizeErrorMessage,
  sha256Hex,
  stableStringify,
  validateIdempotencyKey,
  validateUid,
} from '../validation';

export interface AiCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
}

export interface AiBinaryResult {
  status: number;
  bytes: Uint8Array;
  mime: string;
  filename: string;
  metadata: AiResponseMetadata;
}

interface PreparedOperation {
  uid: string;
  operation: AiOperationId;
  toolId: string;
  toolName: string;
  model: string;
  subtitle: string;
  keyHash: string;
  fingerprint: string;
  input: ParsedAiInput;
  inputSha256: string;
  params: AiOperationParams;
  outputWidth: number;
  outputHeight: number;
  outputFormat: AiEnhancementOutputFormat;
  creditCost: number;
  providerCostUsd: number | null;
  providerName: string;
  invoke(signal: AbortSignal): Promise<{ bytes: Uint8Array }>;
}

interface ClassifiedFailure {
  code: string;
  status: number;
  message: string;
  retryable: boolean;
}

const TOOL_NAME_BY_OPERATION: Record<AiOperationId, string> = {
  'background-removal': 'AI Background Removal',
  enhance: 'Image Enhancer',
};

const TOOL_ID_BY_OPERATION: Record<AiOperationId, string> = {
  'background-removal': 'background-remover',
  enhance: 'image-enhancer',
};

function operationPath(operationId: string): string {
  return `tool_ai_operations/${operationId}`;
}

function idempotencyPath(keyHash: string): string {
  return `tool_ai_idempotency/${keyHash}`;
}

function rateLimitPath(uid: string, operation: AiOperationId): string {
  return `tool_ai_rate_limits/${uid}_${operation}`;
}

function userPath(uid: string): string {
  return `users/${uid}`;
}

function activityPath(uid: string, activityId: string): string {
  return `users/${uid}/tool_activity/${activityId}`;
}

function ledgerPath(uid: string, ledgerId: string): string {
  return `users/${uid}/credit_ledger/${ledgerId}`;
}

async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function statusForErrorCode(code: string): number {
  switch (code) {
    case TOOL_ERROR_CODES.AI_PROVIDER_TIMEOUT:
      return 504;
    case TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID:
    case TOOL_ERROR_CODES.AI_PROVIDER_FAILED:
      return 502;
    default:
      return 500;
  }
}

function buildActivityDoc(params: {
  operation: AiOperationDoc;
  status: ToolActivityDoc['status'];
  summary: string;
  nowMs: number;
}): ToolActivityDoc {
  const { operation, status, summary, nowMs } = params;
  return {
    id: operation.id,
    uid: operation.uid,
    toolId: operation.toolId,
    toolName: operation.toolName.slice(0, 120),
    category: 'image',
    status,
    creditsUsed: operation.credit.charged,
    walletSource: operation.credit.walletSource,
    xpEarned: 0,
    summary: summary.slice(0, 240),
    createdAt: new Date(nowMs),
  };
}

export class AiService {
  private readonly runtime: ToolsRuntime;

  constructor(runtime: ToolsRuntime) {
    this.runtime = runtime;
  }

  private get store() {
    return this.runtime.store;
  }

  private get storage() {
    return this.runtime.storage;
  }

  private get config() {
    return this.runtime.config;
  }

  private get logger() {
    return this.runtime.logger;
  }

  private assertOperationAvailable(operation: AiOperationId): {
    creditCost: number;
    providerCostUsd: number | null;
  } {
    const operationConfig =
      operation === 'background-removal'
        ? this.config.ai.backgroundRemoval
        : this.config.ai.enhance;
    const reason = aiCapabilityReason(operationConfig);
    if (reason === 'disabled') {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_DISABLED,
        503,
        'This AI feature is currently disabled.'
      );
    }
    if (reason === 'pricing_not_configured') {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PRICING_NOT_CONFIGURED,
        503,
        'AI credit pricing is not configured yet.'
      );
    }
    if (reason === 'provider_not_configured') {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_NOT_CONFIGURED,
        503,
        'The AI provider is not configured yet.'
      );
    }
    const provider =
      operation === 'background-removal'
        ? this.runtime.aiProviders.backgroundRemoval
        : this.runtime.aiProviders.enhance;
    if (!provider || operationConfig.creditCost === null) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_NOT_CONFIGURED,
        503,
        'The AI provider is not configured yet.'
      );
    }
    return {
      creditCost: operationConfig.creditCost,
      providerCostUsd: operationConfig.providerCostUsd,
    };
  }

  async backgroundRemoval(
    caller: AiCaller,
    input: { bytes: Uint8Array; declaredMime: string | null; idempotencyKey: string | null }
  ): Promise<AiBinaryResult> {
    const uid = validateUid(caller.uid);
    const idempotencyKey = validateIdempotencyKey(input.idempotencyKey);
    const availability = this.assertOperationAvailable('background-removal');
    const provider = this.runtime.aiProviders.backgroundRemoval;
    if (!provider) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_NOT_CONFIGURED,
        503,
        'The AI provider is not configured yet.'
      );
    }
    const parsed = parseAiInput(input.bytes, input.declaredMime);
    const inputSha256 = await sha256HexBytes(parsed.bytes);
    const params: AiOperationParams = {
      outputFormat: 'png',
      scale: null,
      imageType: null,
      tiled: false,
    };
    const model = AI_BACKGROUND_REMOVAL_MODEL;
    const fingerprint = await sha256Hex(
      stableStringify({
        operation: 'background-removal',
        model,
        outputFormat: 'png',
        imageSha256: inputSha256,
      })
    );
    const keyHash = await sha256Hex(`${uid}\n${idempotencyKey}`);

    const prepared: PreparedOperation = {
      uid,
      operation: 'background-removal',
      toolId: TOOL_ID_BY_OPERATION['background-removal'],
      toolName: TOOL_NAME_BY_OPERATION['background-removal'],
      model,
      subtitle: 'AI background removal (Bria RMBG 3.0)',
      keyHash,
      fingerprint,
      input: parsed,
      inputSha256,
      params,
      outputWidth: parsed.width,
      outputHeight: parsed.height,
      outputFormat: 'png',
      creditCost: availability.creditCost,
      providerCostUsd: availability.providerCostUsd,
      providerName: provider.name,
      invoke: (signal) =>
        provider.removeBackground({
          bytes: parsed.bytes,
          mime: parsed.mime,
          width: parsed.width,
          height: parsed.height,
          signal,
        }),
    };
    return this.execute(prepared);
  }

  async enhance(
    caller: AiCaller,
    input: {
      bytes: Uint8Array;
      declaredMime: string | null;
      idempotencyKey: string | null;
      scale: string | null;
      imageType: string | null;
      outputFormat: string | null;
    }
  ): Promise<AiBinaryResult> {
    const uid = validateUid(caller.uid);
    const idempotencyKey = validateIdempotencyKey(input.idempotencyKey);

    const scaleRaw = input.scale === null ? '' : input.scale.trim();
    const scaleValue = Number(scaleRaw);
    if (
      !scaleRaw ||
      !(AI_ENHANCEMENT_SCALES as readonly number[]).includes(scaleValue) ||
      !Number.isInteger(scaleValue)
    ) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INVALID_REQUEST,
        400,
        'scale must be 2 or 4.'
      );
    }
    const scale = scaleValue as AiEnhancementScale;
    if (!isAiEnhancementImageType(input.imageType)) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INVALID_REQUEST,
        400,
        'imageType must be photo or illustration.'
      );
    }
    const imageType: AiEnhancementImageType = input.imageType;
    if (!isAiEnhancementOutputFormat(input.outputFormat)) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INVALID_REQUEST,
        400,
        `outputFormat must be one of: ${AI_ENHANCEMENT_OUTPUT_FORMATS.join(', ')}.`
      );
    }
    const outputFormat: AiEnhancementOutputFormat = input.outputFormat;
    if (!isEnhancementCombinationSupported(scale, imageType)) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INVALID_REQUEST,
        400,
        'Anime / illustration images are only supported at 4x. Choose 4x or switch the image type to photo.'
      );
    }

    const availability = this.assertOperationAvailable('enhance');
    const provider = this.runtime.aiProviders.enhance;
    if (!provider) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_PROVIDER_NOT_CONFIGURED,
        503,
        'The AI provider is not configured yet.'
      );
    }
    const parsed = parseAiInput(input.bytes, input.declaredMime);
    const outputWidth = parsed.width * scale;
    const outputHeight = parsed.height * scale;
    if (
      outputWidth > AI_LIMITS.maxEdge ||
      outputHeight > AI_LIMITS.maxEdge ||
      outputWidth * outputHeight > AI_LIMITS.maxPixels
    ) {
      throw new ToolsError(
        TOOL_ERROR_CODES.ENHANCEMENT_OUTPUT_TOO_LARGE,
        413,
        `A ${scale}x output would be ${outputWidth}x${outputHeight}px, which exceeds the 4096px / 16MP limit.`
      );
    }

    const model = resolveEnhancementModel(scale, imageType);
    if (!model) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INVALID_REQUEST,
        400,
        'The selected scale and image type are not supported.'
      );
    }
    const inputSha256 = await sha256HexBytes(parsed.bytes);
    const params: AiOperationParams = {
      outputFormat,
      scale,
      imageType,
      tiled: true,
    };
    const fingerprint = await sha256Hex(
      stableStringify({
        operation: 'enhance',
        model,
        scale,
        imageType,
        outputFormat,
        imageSha256: inputSha256,
      })
    );
    const keyHash = await sha256Hex(`${uid}\n${idempotencyKey}`);

    const prepared: PreparedOperation = {
      uid,
      operation: 'enhance',
      toolId: TOOL_ID_BY_OPERATION.enhance,
      toolName: TOOL_NAME_BY_OPERATION.enhance,
      model,
      subtitle: `Real-ESRGAN ${scale}x upscale (${imageType})`,
      keyHash,
      fingerprint,
      input: parsed,
      inputSha256,
      params,
      outputWidth,
      outputHeight,
      outputFormat,
      creditCost: availability.creditCost,
      providerCostUsd: availability.providerCostUsd,
      providerName: provider.name,
      invoke: (signal) =>
        provider.enhance({
          bytes: parsed.bytes,
          mime: parsed.mime,
          width: parsed.width,
          height: parsed.height,
          scale,
          imageType,
          outputFormat,
          model,
          tileSize: this.config.ai.enhanceTileSize,
          tileOverlap: this.config.ai.enhanceTileOverlap,
          signal,
        }),
    };
    return this.execute(prepared);
  }

  private buildMetadata(operation: AiOperationDoc, replayed: boolean): AiResponseMetadata {
    if (!operation.output) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INTERNAL_ERROR,
        500,
        'AI output metadata is missing.'
      );
    }
    return {
      operation: operation.operation,
      model: operation.model,
      inputWidth: operation.input.width,
      inputHeight: operation.input.height,
      outputWidth: operation.output.width,
      outputHeight: operation.output.height,
      outputFormat: operation.output.format,
      creditCost: operation.credit.cost,
      creditsCharged: operation.credit.charged,
      walletSource: operation.credit.walletSource,
      creditState: operation.credit.state,
      operationId: operation.id,
      replayed,
      tiled: operation.params.tiled,
    };
  }

  private errorFromOperation(operation: AiOperationDoc): ToolsError {
    const stored: JobError | null = operation.error;
    const code = stored?.code || TOOL_ERROR_CODES.AI_PROVIDER_FAILED;
    const message =
      stored?.message || 'The AI request failed. No credits were charged.';
    return new ToolsError(code, statusForErrorCode(code), message, stored?.retryable === true);
  }

  private async buildReplay(operation: AiOperationDoc): Promise<AiBinaryResult> {
    if (operation.status !== 'completed' || !operation.output) {
      throw this.errorFromOperation(operation);
    }
    const stored = await this.storage.getObject(operation.output.objectKey);
    if (!stored || stored.bytes.byteLength <= 0) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INTERNAL_ERROR,
        500,
        'The AI output is no longer available.'
      );
    }
    return {
      status: 200,
      bytes: stored.bytes,
      mime: operation.output.mime,
      filename: operation.output.filename,
      metadata: this.buildMetadata(operation, true),
    };
  }

  private async resolveExistingOperation(
    operationId: string,
    uid: string,
    fingerprint: string,
    prepared: PreparedOperation
  ): Promise<AiBinaryResult> {
    const stored = await this.store.getDoc<AiOperationDoc>(operationPath(operationId));
    if (!stored) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INTERNAL_ERROR,
        500,
        'Idempotent AI operation record is missing.'
      );
    }
    const operation = stored.data;
    if (operation.uid !== uid) {
      throw new ToolsError(
        TOOL_ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
        409,
        'This Idempotency-Key was already used for a different request.'
      );
    }
    if (operation.requestFingerprint !== fingerprint) {
      throw new ToolsError(
        TOOL_ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
        409,
        'This Idempotency-Key was already used for a different request.'
      );
    }
    if (operation.status === 'completed') {
      return this.buildReplay(operation);
    }
    if (operation.status === 'failed') {
      throw this.errorFromOperation(operation);
    }
    const nowMs = this.runtime.now();
    if (nowMs < operation.processingExpiresAtMs) {
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_REQUEST_IN_PROGRESS,
        409,
        'This AI request is still processing. Retry once it finishes.',
        true
      );
    }
    // Stale in-flight record (e.g. the Worker died mid-request): refund and fail.
    const failure: ClassifiedFailure = {
      code: TOOL_ERROR_CODES.AI_PROVIDER_TIMEOUT,
      status: 504,
      message: 'The AI provider timed out. No credits were charged.',
      retryable: true,
    };
    const failedOperation = await this.finalizeFailure(operation.id, failure);
    this.logger.warn({
      event: 'ai_operation',
      operation: prepared.operation,
      operationId: operation.id,
      toolId: prepared.toolId,
      model: prepared.model,
      state: failedOperation.refunded ? 'refunded' : 'failed',
      code: failure.code,
      inputWidth: operation.input.width,
      inputHeight: operation.input.height,
      inputBytes: operation.input.bytes,
      creditCost: operation.credit.cost,
      creditsCharged: operation.credit.charged,
      walletSource: operation.credit.walletSource,
      provider: operation.provider.name,
      durationMs: 0,
      replayed: true,
    });
    throw new ToolsError(failure.code, failure.status, failure.message, failure.retryable);
  }

  private async execute(prepared: PreparedOperation): Promise<AiBinaryResult> {
    const idemKeyPath = idempotencyPath(prepared.keyHash);
    const existingIdem = await this.store.getDoc<AiIdempotencyDoc>(idemKeyPath);
    if (existingIdem) {
      if (
        existingIdem.data.uid !== prepared.uid ||
        existingIdem.data.requestFingerprint !== prepared.fingerprint
      ) {
        throw new ToolsError(
          TOOL_ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
          409,
          'This Idempotency-Key was already used for a different request.'
        );
      }
      return this.resolveExistingOperation(
        existingIdem.data.operationId,
        prepared.uid,
        prepared.fingerprint,
        prepared
      );
    }

    const operationId = crypto.randomUUID();
    const nowMs = this.runtime.now();
    const operationToolId = prepared.toolId;
    const operationToolName = prepared.toolName;

    const reservation = await this.store.runTransaction<{
      created: boolean;
      operationId: string;
    }>(async (tx) => {
      const idem = await tx.get<AiIdempotencyDoc>(idemKeyPath);
      if (idem) {
        if (
          idem.uid !== prepared.uid ||
          idem.requestFingerprint !== prepared.fingerprint
        ) {
          throw new ToolsError(
            TOOL_ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
            409,
            'This Idempotency-Key was already used for a different request.'
          );
        }
        return { created: false, operationId: idem.operationId };
      }

      const userStored = await tx.get<UserProfileDoc>(userPath(prepared.uid));
      const user = assertUserCanProcess(userStored);
      const ratePath = rateLimitPath(prepared.uid, prepared.operation);
      const rateDoc = await tx.get<AiRateLimitDoc>(ratePath);
      const nextRate = this.computeNextRateLimit(rateDoc, prepared, nowMs);

      const deduction = computeCreditDeduction({
        uid: prepared.uid,
        user,
        cost: prepared.creditCost,
        jobId: operationId,
        toolId: operationToolId,
        toolName: operationToolName,
        subtitle: prepared.subtitle,
        nowMs,
      });
      const credit: CreditInfo = {
        cost: deduction.cost,
        charged: deduction.charged,
        walletSource: deduction.walletSource,
        dailyUsed: deduction.dailyUsed,
        purchasedUsed: deduction.purchasedUsed,
        ledgerId: deduction.ledgerEntry?.id ?? null,
        state: deduction.charged > 0 ? 'reserved' : 'none',
      };
      const operation: AiOperationDoc = {
        id: operationId,
        uid: prepared.uid,
        operation: prepared.operation,
        toolId: operationToolId,
        toolName: operationToolName,
        model: prepared.model,
        requestFingerprint: prepared.fingerprint,
        status: 'processing',
        params: prepared.params,
        input: {
          mime: prepared.input.mime,
          width: prepared.input.width,
          height: prepared.input.height,
          bytes: prepared.input.bytes.byteLength,
          sha256: prepared.inputSha256,
        },
        output: null,
        credit,
        provider: {
          name: prepared.providerName,
          model: prepared.model,
          operations: 0,
          costUsd: null,
        },
        error: null,
        refunded: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        completedAtMs: null,
        processingExpiresAtMs: nowMs + this.config.ai.providerTimeoutMs + 15_000,
      };
      const idempotency: AiIdempotencyDoc = {
        uid: prepared.uid,
        keyHash: prepared.keyHash,
        operationId,
        operation: prepared.operation,
        requestFingerprint: prepared.fingerprint,
        createdAtMs: nowMs,
      };

      tx.create(operationPath(operationId), operation);
      tx.create(idemKeyPath, idempotency);
      if (rateDoc) tx.update(ratePath, nextRate);
      else tx.create(ratePath, nextRate);

      if (deduction.charged > 0 && deduction.ledgerEntry) {
        tx.update(
          userPath(prepared.uid),
          {
            dailyCredits: deduction.nextDaily,
            purchasedCredits: deduction.nextPurchased,
            updatedAt: new Date(nowMs),
          },
          ['dailyCredits', 'purchasedCredits', 'updatedAt']
        );
        tx.create(ledgerPath(prepared.uid, deduction.ledgerEntry.id), deduction.ledgerEntry);
      }

      return { created: true, operationId };
    });

    if (!reservation.created) {
      return this.resolveExistingOperation(
        reservation.operationId,
        prepared.uid,
        prepared.fingerprint,
        prepared
      );
    }

    return this.invokeProviderAndFinalize(reservation.operationId, prepared);
  }

  private computeNextRateLimit(
    current: AiRateLimitDoc | null,
    prepared: PreparedOperation,
    nowMs: number
  ): AiRateLimitDoc {
    const windowMs = this.config.ai.rateLimitWindowMs;
    const maxRequests = this.config.ai.rateLimitMax;
    if (!current || nowMs < current.windowStartMs || nowMs >= current.windowStartMs + windowMs) {
      return {
        uid: prepared.uid,
        operation: prepared.operation,
        windowStartMs: nowMs,
        count: 1,
        updatedAtMs: nowMs,
      };
    }
    if (current.count >= maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((current.windowStartMs + windowMs - nowMs) / 1000)
      );
      throw new ToolsError(
        TOOL_ERROR_CODES.AI_RATE_LIMITED,
        429,
        `Too many AI requests. Try again in ${retryAfterSec} seconds.`,
        true
      );
    }
    return {
      ...current,
      count: current.count + 1,
      updatedAtMs: nowMs,
    };
  }

  private classifyFailure(error: unknown): ClassifiedFailure {
    if (error instanceof ToolsError) {
      switch (error.code) {
        case TOOL_ERROR_CODES.AI_PROVIDER_TIMEOUT:
          return {
            code: TOOL_ERROR_CODES.AI_PROVIDER_TIMEOUT,
            status: 504,
            message: 'The AI provider timed out. No credits were charged.',
            retryable: true,
          };
        case TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID:
          return {
            code: TOOL_ERROR_CODES.AI_PROVIDER_OUTPUT_INVALID,
            status: 502,
            message: 'The AI provider returned an invalid image. No credits were charged.',
            retryable: false,
          };
        case TOOL_ERROR_CODES.AI_PROVIDER_FAILED:
          return {
            code: TOOL_ERROR_CODES.AI_PROVIDER_FAILED,
            status: 502,
            message: 'The AI provider could not complete this request. No credits were charged.',
            retryable: true,
          };
        case TOOL_ERROR_CODES.INTERNAL_ERROR:
          return {
            code: TOOL_ERROR_CODES.INTERNAL_ERROR,
            status: 500,
            message: 'The AI request could not be completed. No credits were charged.',
            retryable: true,
          };
        default:
          break;
      }
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      (error as { name?: unknown }).name === 'AbortError'
    ) {
      return {
        code: TOOL_ERROR_CODES.AI_PROVIDER_TIMEOUT,
        status: 504,
        message: 'The AI provider timed out. No credits were charged.',
        retryable: true,
      };
    }
    return {
      code: TOOL_ERROR_CODES.AI_PROVIDER_FAILED,
      status: 502,
      message: 'The AI provider could not complete this request. No credits were charged.',
      retryable: true,
    };
  }

  private async finalizeFailure(
    operationId: string,
    failure: ClassifiedFailure
  ): Promise<AiOperationDoc> {
    const nowMs = this.runtime.now();
    return this.store.runTransaction<AiOperationDoc>(async (tx: DocTransaction) => {
      const operation = await tx.get<AiOperationDoc>(operationPath(operationId));
      if (!operation) {
        throw new ToolsError(
          TOOL_ERROR_CODES.INTERNAL_ERROR,
          500,
          'AI operation record is missing.'
        );
      }
      if (operation.status !== 'processing') {
        return operation;
      }
      const needsRefund = operation.credit.charged > 0;
      const user = needsRefund
        ? await tx.get<UserProfileDoc>(userPath(operation.uid))
        : null;
      let refund: ReturnType<typeof computeCreditRefund> = null;
      if (needsRefund) {
        if (!user) {
          throw new ToolsError(
            TOOL_ERROR_CODES.USER_PROFILE_NOT_FOUND,
            500,
            'Account profile was missing during refund.'
          );
        }
        refund = computeCreditRefund({
          user,
          job: operation,
          reason: failure.message,
          nowMs,
        });
      }
      const next: AiOperationDoc = {
        ...operation,
        status: 'failed',
        output: null,
        error: {
          code: failure.code,
          message: sanitizeErrorMessage(failure.message, 'The AI request failed.', 200),
          retryable: failure.retryable,
        },
        refunded: Boolean(refund),
        credit: {
          ...operation.credit,
          state: refund
            ? 'refunded'
            : operation.credit.state === 'reserved'
              ? 'none'
              : operation.credit.state,
        },
        provider: {
          ...operation.provider,
          operations: 1,
        },
        updatedAtMs: nowMs,
        completedAtMs: nowMs,
      };

      tx.update(operationPath(operation.id), next);
      if (refund && user) {
        tx.update(
          userPath(operation.uid),
          {
            dailyCredits: refund.nextDaily,
            purchasedCredits: refund.nextPurchased,
            updatedAt: new Date(nowMs),
          },
          ['dailyCredits', 'purchasedCredits', 'updatedAt']
        );
        tx.create(ledgerPath(operation.uid, refund.ledgerEntry.id), refund.ledgerEntry);
      }
      tx.create(
        activityPath(operation.uid, operation.id),
        buildActivityDoc({
          operation: next,
          status: refund ? 'refunded' : 'failed',
          summary: `Failed: ${failure.message}`,
          nowMs,
        })
      );
      return next;
    });
  }

  private async invokeProviderAndFinalize(
    operationId: string,
    prepared: PreparedOperation
  ): Promise<AiBinaryResult> {
    const startedAtMs = this.runtime.now();
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(
            new ToolsError(
              TOOL_ERROR_CODES.AI_PROVIDER_TIMEOUT,
              504,
              'The AI provider timed out. No credits were charged.',
              true
            )
          );
        }, this.config.ai.providerTimeoutMs);
      });

      const providerResult = await Promise.race([
        prepared.invoke(controller.signal),
        timeoutPromise,
      ]);
      if (timer !== null) clearTimeout(timer);
      timer = null;

      validateAiOutputImage({
        bytes: providerResult.bytes,
        expectedFormat: prepared.outputFormat,
        expectedWidth: prepared.outputWidth,
        expectedHeight: prepared.outputHeight,
      });

      const outputSpec = AI_OUTPUT_MIME_BY_FORMAT[prepared.outputFormat];
      const pendingOperation = await this.store.getDoc<AiOperationDoc>(operationPath(operationId));
      if (!pendingOperation) {
        throw new ToolsError(
          TOOL_ERROR_CODES.INTERNAL_ERROR,
          500,
          'AI operation record is missing.'
        );
      }
      const outputObjectKey = `tool-ai/${pendingOperation.data.uid}/${operationId}.${outputSpec.ext}`;
      try {
        await this.storage.putObject(
          outputObjectKey,
          providerResult.bytes,
          outputSpec.mime
        );
      } catch {
        throw new ToolsError(
          TOOL_ERROR_CODES.INTERNAL_ERROR,
          500,
          'The AI result could not be saved. No credits were charged.',
          true
        );
      }

      const completedAtMs = this.runtime.now();
      const completedOperation = await this.store.runTransaction<AiOperationDoc>(
        async (tx) => {
          const operation = await tx.get<AiOperationDoc>(operationPath(operationId));
          if (!operation) {
            throw new ToolsError(
              TOOL_ERROR_CODES.INTERNAL_ERROR,
              500,
              'AI operation record is missing.'
            );
          }
          if (operation.status === 'completed') return operation;
          if (operation.status === 'failed') return operation;
          const outputFilename = `nyrven-${operation.operation}-${operation.id.slice(0, 8)}.${outputSpec.ext}`;
          const next: AiOperationDoc = {
            ...operation,
            status: 'completed',
            output: {
              objectKey: outputObjectKey,
              filename: outputFilename,
              mime: outputSpec.mime,
              ext: outputSpec.ext,
              format: prepared.outputFormat,
              size: providerResult.bytes.byteLength,
              width: prepared.outputWidth,
              height: prepared.outputHeight,
            },
            credit: {
              ...operation.credit,
              state: operation.credit.charged > 0 ? 'settled' : 'none',
            },
            provider: {
              ...operation.provider,
              operations: 1,
              costUsd: prepared.providerCostUsd,
            },
            error: null,
            updatedAtMs: completedAtMs,
            completedAtMs,
          };
          tx.update(operationPath(operation.id), next);
          tx.create(
            activityPath(operation.uid, operation.id),
            buildActivityDoc({
              operation: next,
              status: 'completed',
              summary: `${prepared.operation === 'background-removal' ? 'AI background removal' : `${prepared.params.scale}x Real-ESRGAN enhancement`} - ${prepared.outputWidth}x${prepared.outputHeight}`,
              nowMs: completedAtMs,
            })
          );
          return next;
        }
      );

      if (completedOperation.status !== 'completed' || !completedOperation.output) {
        throw this.errorFromOperation(completedOperation);
      }

      this.logger.info({
        event: 'ai_operation',
        operation: prepared.operation,
        operationId,
        toolId: prepared.toolId,
        model: prepared.model,
        state: 'completed',
        code: null,
        inputWidth: prepared.input.width,
        inputHeight: prepared.input.height,
        outputWidth: prepared.outputWidth,
        outputHeight: prepared.outputHeight,
        inputBytes: prepared.input.bytes.byteLength,
        outputBytes: providerResult.bytes.byteLength,
        creditCost: prepared.creditCost,
        creditsCharged: completedOperation.credit.charged,
        walletSource: completedOperation.credit.walletSource,
        providerOperations: completedOperation.provider.operations,
        providerCostUsd: completedOperation.provider.costUsd,
        durationMs: completedAtMs - startedAtMs,
        replayed: false,
      });

      return {
        status: 200,
        bytes: providerResult.bytes,
        mime: outputSpec.mime,
        filename: completedOperation.output.filename,
        metadata: this.buildMetadata(completedOperation, false),
      };
    } catch (error) {
      if (timer !== null) clearTimeout(timer);
      const failure = this.classifyFailure(error);
      let failedOperation: AiOperationDoc | null = null;
      try {
        failedOperation = await this.finalizeFailure(operationId, failure);
      } catch {
        this.logger.warn({
          event: 'ai_refund_failed',
          operation: prepared.operation,
          operationId,
          toolId: prepared.toolId,
          model: prepared.model,
          code: failure.code,
        });
      }
      this.logger.warn({
        event: 'ai_operation',
        operation: prepared.operation,
        operationId,
        toolId: prepared.toolId,
        model: prepared.model,
        state: failedOperation?.refunded ? 'refunded' : 'failed',
        code: failure.code,
        inputWidth: prepared.input.width,
        inputHeight: prepared.input.height,
        inputBytes: prepared.input.bytes.byteLength,
        creditCost: prepared.creditCost,
        creditsCharged: failedOperation?.credit.charged ?? null,
        walletSource: failedOperation?.credit.walletSource ?? null,
        providerOperations: 1,
        providerCostUsd: failedOperation?.provider.costUsd ?? null,
        durationMs: this.runtime.now() - startedAtMs,
        replayed: false,
      });
      throw new ToolsError(failure.code, failure.status, failure.message, failure.retryable);
    }
  }
}

export function buildAiResponseHeaders(metadata: AiResponseMetadata): Record<string, string> {
  return {
    'X-Nyrven-Operation': metadata.operation,
    'X-Nyrven-Model': metadata.model,
    'X-Nyrven-Input-Width': String(metadata.inputWidth),
    'X-Nyrven-Input-Height': String(metadata.inputHeight),
    'X-Nyrven-Output-Width': String(metadata.outputWidth),
    'X-Nyrven-Output-Height': String(metadata.outputHeight),
    'X-Nyrven-Output-Format': metadata.outputFormat,
    'X-Nyrven-Credit-Cost': String(metadata.creditCost),
    'X-Nyrven-Credits-Charged': String(metadata.creditsCharged),
    'X-Nyrven-Wallet-Source': metadata.walletSource,
    'X-Nyrven-Credit-State': metadata.creditState,
    'X-Nyrven-Operation-Id': metadata.operationId,
    'X-Nyrven-Replayed': metadata.replayed ? 'true' : 'false',
    'X-Nyrven-Tiled': metadata.tiled ? 'true' : 'false',
  };
}

// Keep the ToolErrorCode import meaningful for consumers that type-check error codes.
export type { ToolErrorCode };
