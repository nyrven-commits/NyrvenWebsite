import {
  TOOL_ERROR_CODES,
  defaultSettingsForTool,
  getToolDefinition,
  isServerToolId,
  normalizeImageSettings,
  type ServerToolId,
  type ProcessorClaimJob,
  type ToolDefinition,
} from '@nyrven/tools-contract';
import {
  listResolvedTools,
  requireAvailableTool,
  resolveToolCatalogEntry,
  type ResolvedTool,
} from './catalog';
import {
  assertUserCanProcess,
  computeCreditDeduction,
  computeCreditRefund,
} from './credits';
import { ToolsError } from './errors';
import type { ToolsRuntime } from './runtime';
import type { DocTransaction } from './store/types';
import type { SignedUploadTarget } from './storage/types';
import type {
  IdempotencyDoc,
  JobError,
  QueueDoc,
  ToolActivityDoc,
  ToolJobDoc,
  UploadDoc,
  UserProfileDoc,
  UserToolsStateDoc,
  PublicToolJobView,
  JobStatus,
} from './types';
import {
  MAX_ACTIVE_UPLOADS_PER_USER,
  buildOutputFilename,
  isPlainObject,
  randomHex,
  sanitizeErrorMessage,
  sha256Hex,
  stableStringify,
  validateIdempotencyKey,
  validateIdentifier,
  validateJobRequest,
  validateToolIdInput,
  validateUid,
  validateUploadRequest,
} from './validation';

export interface Caller {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
}

export interface ToolsListResponse {
  ok: true;
  tools: ReturnType<typeof serializeTool>[];
}

export function serializeTool(resolved: ResolvedTool) {
  const definition = resolved.definition;
  return {
    toolId: definition.toolId,
    name: resolved.name,
    module: definition.module,
    handler: definition.handler,
    enabled: resolved.available,
    availability: resolved.availability,
    processingMode: 'Server' as const,
    sourceFormat: definition.sourceFormat,
    outputFormat: definition.outputFormat,
    inputMimeTypes: [...definition.inputMimeTypes],
    output: { ...definition.output },
    limits: { ...definition.limits },
    creditCost: resolved.cost,
    xpReward: resolved.xpReward,
    settingsSchemaVersion: definition.settingsSchemaVersion,
    defaultSettings: defaultSettingsForTool(definition.toolId),
  };
}

function jobPath(jobId: string): string {
  return `tool_jobs/${jobId}`;
}

function uploadPath(uploadId: string): string {
  return `tool_uploads/${uploadId}`;
}

function queuePath(jobId: string): string {
  return `tool_queue/${jobId}`;
}

function userPath(uid: string): string {
  return `users/${uid}`;
}

function userStatePath(uid: string): string {
  return `tool_user_state/${uid}`;
}

function ledgerPath(uid: string, ledgerId: string): string {
  return `users/${uid}/credit_ledger/${ledgerId}`;
}

function activityPath(uid: string, activityId: string): string {
  return `users/${uid}/tool_activity/${activityId}`;
}

function idempotencyPath(hash: string): string {
  return `tool_idempotency/${hash}`;
}

export function serializeJob(job: ToolJobDoc): PublicToolJobView {
  return {
    id: job.id,
    toolId: job.toolId,
    toolName: job.toolName,
    status: job.status,
    progress: job.progress,
    stage: job.stage,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    createdAt: new Date(job.createdAtMs).toISOString(),
    updatedAt: new Date(job.updatedAtMs).toISOString(),
    expiresAt: new Date(job.expiresAtMs).toISOString(),
    createdAtMs: job.createdAtMs,
    updatedAtMs: job.updatedAtMs,
    expiresAtMs: job.expiresAtMs,
    input: {
      name: job.input.originalName,
      size: job.input.size,
    },
    output:
      job.status === 'succeeded' && job.output
        ? {
            filename: job.output.filename,
            ext: job.output.ext,
            mime: job.output.mime,
            size: job.output.size,
            width: job.output.width,
            height: job.output.height,
          }
        : null,
    error: job.error,
    credits: {
      cost: job.credit.cost,
      charged: job.credit.charged,
      walletSource: job.credit.walletSource,
      state: job.credit.state,
      refunded: job.refunded,
    },
  };
}

function validatedJobId(raw: unknown): string {
  return validateIdentifier(raw, 'jobId', 8, 80);
}

function parseLeaseFields(payload: unknown): { attempt: number; leaseId: string } {
  if (!isPlainObject(payload)) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'Request body must be a JSON object.');
  }
  const attempt = Number(payload.attempt);
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > 100) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'attempt must be a positive whole number.');
  }
  const leaseId = validateIdentifier(payload.leaseId, 'leaseId', 8, 80);
  return { attempt, leaseId };
}

function assertActiveLease(
  job: ToolJobDoc | null,
  attempt: number,
  leaseId: string,
  nowMs: number
): ToolJobDoc {
  if (!job) {
    throw new ToolsError(TOOL_ERROR_CODES.JOB_NOT_FOUND, 404, 'Job was not found.');
  }
  if (
    !job.leaseId ||
    job.attempts !== attempt ||
    job.leaseId !== leaseId ||
    (job.status !== 'claimed' && job.status !== 'processing')
  ) {
    throw new ToolsError(
      TOOL_ERROR_CODES.LEASE_MISMATCH,
      409,
      'The processing lease does not match this job.'
    );
  }
  if (!job.leaseExpiresAtMs || nowMs >= job.leaseExpiresAtMs) {
    throw new ToolsError(TOOL_ERROR_CODES.LEASE_EXPIRED, 409, 'The processing lease has expired.');
  }
  return job;
}

function pruneActiveUploads(state: UserToolsStateDoc | null, nowMs: number): UserToolsStateDoc {
  if (!state) {
    return { uid: '', activeUploads: [], activeJobs: [], updatedAtMs: nowMs };
  }
  return {
    ...state,
    activeUploads: (state.activeUploads ?? []).filter((entry) => entry.expiresAtMs > nowMs),
    activeJobs: [...(state.activeJobs ?? [])],
  };
}

function buildActivityDoc(params: {
  job: ToolJobDoc;
  status: ToolActivityDoc['status'];
  xpEarned: number;
  summary: string;
  nowMs: number;
}): ToolActivityDoc {
  const { job, status, xpEarned, summary, nowMs } = params;
  return {
    id: job.id,
    uid: job.uid,
    toolId: job.toolId,
    toolName: job.toolName.slice(0, 120),
    category: 'image',
    status,
    creditsUsed: job.credit.charged,
    walletSource: job.credit.walletSource,
    xpEarned: Math.max(0, Math.floor(xpEarned)),
    summary: summary.slice(0, 240),
    createdAt: new Date(nowMs),
  };
}

interface TerminalFailureParams {
  job: ToolJobDoc;
  user: UserProfileDoc | null;
  state: UserToolsStateDoc | null;
  nextStatus: 'failed' | 'cancelled';
  error: JobError;
  refundReason: string;
  activitySummary: string;
  nowMs: number;
}

/**
 * Writes every document for a terminal, refunded failure/cancellation inside
 * the caller's transaction. Callers must have read job, user, and state first.
 */
function writeTerminalFailure(
  tx: DocTransaction,
  params: TerminalFailureParams
): { refunded: boolean; nextJob: ToolJobDoc } {
  const { job, user, state, nextStatus, error, refundReason, activitySummary, nowMs } = params;
  let refund: ReturnType<typeof computeCreditRefund> = null;
  if (job.credit.charged > 0) {
    if (!user) {
      throw new ToolsError(
        TOOL_ERROR_CODES.USER_PROFILE_NOT_FOUND,
        500,
        'Account profile was missing during refund.'
      );
    }
    refund = computeCreditRefund({ user, job, reason: refundReason, nowMs });
  }

  const nextJob: ToolJobDoc = {
    ...job,
    status: nextStatus,
    stage: nextStatus,
    claimedBy: null,
    leaseId: null,
    leaseExpiresAtMs: null,
    error,
    refunded: Boolean(refund),
    credit: {
      ...job.credit,
      state: refund ? 'refunded' : job.credit.state === 'reserved' ? 'none' : job.credit.state,
    },
    updatedAtMs: nowMs,
    completedAtMs: nowMs,
  };

  tx.update(jobPath(job.id), nextJob);
  tx.delete(queuePath(job.id));

  if (refund && user) {
    tx.update(
      userPath(job.uid),
      {
        dailyCredits: refund.nextDaily,
        purchasedCredits: refund.nextPurchased,
        updatedAt: new Date(nowMs),
      },
      ['dailyCredits', 'purchasedCredits', 'updatedAt']
    );
    tx.create(ledgerPath(job.uid, refund.ledgerEntry.id), refund.ledgerEntry);
  }

  if (state) {
    const nextState: UserToolsStateDoc = {
      ...state,
      activeJobs: (state.activeJobs ?? []).filter((id) => id !== job.id),
      updatedAtMs: nowMs,
    };
    tx.update(userStatePath(job.uid), nextState);
  }

  tx.create(
    activityPath(job.uid, job.id),
    buildActivityDoc({
      job: nextJob,
      status: refund ? 'refunded' : 'failed',
      xpEarned: 0,
      summary: activitySummary,
      nowMs,
    })
  );

  return { refunded: Boolean(refund), nextJob };
}

function validateCompleteOutput(
  rawOutput: unknown,
  job: ToolJobDoc,
  definition: ToolDefinition
): { objectKey: string; size: number; mime: string; ext: string; width: number; height: number } {
  if (!isPlainObject(rawOutput)) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'output must be an object.');
  }
  const objectKey = rawOutput.objectKey;
  if (typeof objectKey !== 'string' || !objectKey || objectKey.length > 320) {
    throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'output.objectKey is invalid.');
  }
  if (objectKey !== job.outputObjectKey) {
    throw new ToolsError(
      TOOL_ERROR_CODES.OUTPUT_INVALID,
      422,
      'Output object key does not match the job output location.'
    );
  }
  const size = Number(rawOutput.size);
  if (!Number.isInteger(size) || size <= 0) {
    throw new ToolsError(TOOL_ERROR_CODES.OUTPUT_INVALID, 422, 'Output size is invalid.');
  }
  if (size > definition.output.maxBytes) {
    throw new ToolsError(TOOL_ERROR_CODES.OUTPUT_TOO_LARGE, 413, 'Output file exceeds the size limit.');
  }
  const mime = typeof rawOutput.mime === 'string' ? rawOutput.mime.trim().toLowerCase() : '';
  const ext = typeof rawOutput.ext === 'string' ? rawOutput.ext.trim().toLowerCase().replace(/^\./, '') : '';
  if (mime !== definition.output.mime || ext !== definition.output.ext) {
    throw new ToolsError(
      TOOL_ERROR_CODES.OUTPUT_INVALID,
      422,
      'Output format does not match this tool.'
    );
  }
  const width = Number(rawOutput.width);
  const height = Number(rawOutput.height);
  const limits = definition.limits;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > limits.maxOutputDimension ||
    height > limits.maxOutputDimension ||
    width * height > limits.maxOutputPixels
  ) {
    throw new ToolsError(TOOL_ERROR_CODES.OUTPUT_INVALID, 422, 'Output dimensions exceed the limit.');
  }
  return { objectKey, size, mime, ext, width, height };
}

export class ToolsService {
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

  async listTools(): Promise<ToolsListResponse> {
    const tools = await listResolvedTools(this.store);
    return { ok: true, tools: tools.map(serializeTool) };
  }

  async getTool(rawToolId: string): Promise<{ ok: true; tool: ReturnType<typeof serializeTool> }> {
    const toolId = validateToolIdInput(rawToolId);
    if (!isServerToolId(toolId)) {
      throw new ToolsError(TOOL_ERROR_CODES.TOOL_NOT_FOUND, 404, 'Tool was not found.');
    }
    const resolved = await resolveToolCatalogEntry(this.store, toolId);
    return { ok: true, tool: serializeTool(resolved) };
  }

  async createUploads(caller: Caller, body: unknown, baseUrl: string) {
    const uid = validateUid(caller.uid);
    const parsedToolId = validateToolIdInput(isPlainObject(body) ? body.toolId : undefined);
    const preResolved = await requireAvailableTool(this.store, parsedToolId);
    const definition = preResolved.definition;
    const { files } = validateUploadRequest(body, definition);
    const toolId = definition.toolId;
    const nowMs = this.runtime.now();
    const expiresAtMs = nowMs + this.config.uploadTtlSec * 1000;

    const createdUploads: Array<{
      upload: UploadDoc;
      uploadUrl: SignedUploadTarget;
    }> = [];

    // Create upload records + update quota state per file in a transaction.
    const prepared = files.map((file, slot) => {
      const uploadId = randomHex(16);
      const objectKey = `tool-jobs/${uid}/${uploadId}/0-${randomHex(8)}`;
      const contentType = file.mime || definition.inputMimeTypes[0];
      const upload: UploadDoc = {
        id: uploadId,
        uid,
        toolId,
        slot,
        objectKey,
        originalName: file.name,
        declaredMime: file.mime,
        declaredSize: file.size,
        contentType,
        status: 'created',
        createdAtMs: nowMs,
        expiresAtMs,
        consumedAtMs: null,
        jobId: null,
      };
      return { upload, contentType };
    });

    await this.store.runTransaction(async (tx) => {
      const user = await tx.get<UserProfileDoc>(userPath(uid));
      assertUserCanProcess(user);
      const statePath = userStatePath(uid);
      const state = await tx.get<UserToolsStateDoc>(statePath);
      const pruned = pruneActiveUploads(state, nowMs);
      pruned.uid = uid;
      if (pruned.activeUploads.length + prepared.length > MAX_ACTIVE_UPLOADS_PER_USER) {
        throw new ToolsError(
          TOOL_ERROR_CODES.TOO_MANY_UPLOADS,
          429,
          'Too many uploads are waiting to be processed. Finish or remove an upload first.'
        );
      }
      const nextState: UserToolsStateDoc = {
        ...pruned,
        activeUploads: [
          ...pruned.activeUploads,
          ...prepared.map(({ upload }) => ({ uploadId: upload.id, expiresAtMs })),
        ],
        updatedAtMs: nowMs,
      };
      for (const { upload } of prepared) {
        tx.create(uploadPath(upload.id), upload);
      }
      if (state) {
        tx.update(statePath, nextState);
      } else {
        tx.create(statePath, nextState);
      }
      return null;
    });

    for (const { upload, contentType } of prepared) {
      const uploadUrl = await this.storage.createUploadUrl({
        key: upload.objectKey,
        contentType,
        expiresInSec: this.config.uploadTtlSec,
        baseUrl,
      });
      createdUploads.push({ upload, uploadUrl });
    }

    return {
      ok: true as const,
      toolId,
      uploads: createdUploads.map(({ upload, uploadUrl }) => ({
        uploadId: upload.id,
        slot: upload.slot,
        method: uploadUrl.method,
        url: uploadUrl.url,
        headers: uploadUrl.headers,
        expiresAt: new Date(uploadUrl.expiresAtMs).toISOString(),
        expiresAtMs: uploadUrl.expiresAtMs,
      })),
    };
  }

  async createJob(
    caller: Caller,
    body: unknown,
    rawIdempotencyKey: string | null,
    baseUrl: string
  ): Promise<{ job: PublicToolJobView; replay: boolean; created: boolean }> {
    void baseUrl;
    const uid = validateUid(caller.uid);
    const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey);
    const parsed = validateJobRequest(body);
    const { toolId, uploadIds, settings: rawSettings } = parsed;

    const preliminary = getToolDefinition(toolId);
    if (!preliminary || !isServerToolId(toolId)) {
      throw new ToolsError(
        TOOL_ERROR_CODES.TOOL_NOT_AVAILABLE,
        404,
        'This tool is not available on the server yet.'
      );
    }
    if (
      uploadIds.length < preliminary.limits.minFiles ||
      uploadIds.length > preliminary.limits.maxFiles
    ) {
      throw new ToolsError(
        TOOL_ERROR_CODES.INVALID_REQUEST,
        400,
        `This tool accepts exactly ${preliminary.limits.maxFiles} file.`
      );
    }

    const normalized = normalizeImageSettings(toolId, rawSettings);
    if (!normalized.ok) {
      const first = normalized.issues[0];
      throw new ToolsError(
        TOOL_ERROR_CODES.INVALID_SETTINGS,
        400,
        first ? `Invalid setting "${first.field}": ${first.message}` : 'Invalid settings.'
      );
    }
    const settings = normalized.settings;
    const fingerprint = await sha256Hex(
      stableStringify({ toolId, uploadIds, settings })
    );
    const keyHash = await sha256Hex(`${uid}\n${idempotencyKey}`);
    const idemPath = idempotencyPath(keyHash);
    const nowMs = this.runtime.now();

    const existingIdem = await this.store.getDoc<IdempotencyDoc>(idemPath);
    if (existingIdem) {
      return this.resolveIdempotentReplay(existingIdem.data, uid, fingerprint);
    }

    const resolved = await requireAvailableTool(this.store, toolId);
    const definition = resolved.definition;
    const limits = definition.limits;

    // Verify upload sessions and actual stored objects before entering the transaction.
    const verifiedUploads: Array<{ upload: UploadDoc; actualSize: number }> = [];
    let totalBytes = 0;
    for (const uploadId of uploadIds) {
      const stored = await this.store.getDoc<UploadDoc>(uploadPath(uploadId));
      const upload = stored?.data ?? null;
      if (!upload || upload.uid !== uid || upload.toolId !== toolId) {
        throw new ToolsError(
          TOOL_ERROR_CODES.INVALID_UPLOAD,
          404,
          'Upload session was not found for this account.'
        );
      }
      if (upload.status !== 'created') {
        throw new ToolsError(
          TOOL_ERROR_CODES.INVALID_UPLOAD,
          409,
          'This upload session has already been used.'
        );
      }
      if (nowMs >= upload.expiresAtMs) {
        throw new ToolsError(TOOL_ERROR_CODES.INVALID_UPLOAD, 410, 'This upload session has expired.');
      }
      const head = await this.storage.head(upload.objectKey);
      if (!head) {
        throw new ToolsError(
          TOOL_ERROR_CODES.INVALID_UPLOAD,
          409,
          'The uploaded file was not found in storage. Upload it again.'
        );
      }
      if (head.size <= 0) {
        throw new ToolsError(TOOL_ERROR_CODES.INVALID_INPUT, 400, 'The uploaded file is empty.');
      }
      if (head.size > limits.maxBytesPerFile) {
        throw new ToolsError(
          TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE,
          413,
          `File exceeds the ${Math.floor(limits.maxBytesPerFile / (1024 * 1024))} MB limit.`
        );
      }
      totalBytes += head.size;
      if (totalBytes > limits.maxTotalBytes) {
        throw new ToolsError(TOOL_ERROR_CODES.PAYLOAD_TOO_LARGE, 413, 'Total upload size exceeds the limit.');
      }
      verifiedUploads.push({ upload, actualSize: head.size });
    }

    const jobId = crypto.randomUUID();
    const primary = verifiedUploads[0];
    const outputFilename = buildOutputFilename({
      originalName: primary.upload.originalName,
      suffix: settings.filenameSuffix,
      ext: definition.output.ext,
    });
    const outputObjectKey = `tool-jobs/${uid}/outputs/${jobId}.${definition.output.ext}`;

    const txResult = await this.store.runTransaction<
      | { replay: true; job: ToolJobDoc }
      | { replay: false; job: ToolJobDoc }
    >(async (tx) => {
      const idem = await tx.get<IdempotencyDoc>(idemPath);
      if (idem) {
        if (idem.uid !== uid || idem.requestFingerprint !== fingerprint) {
          throw new ToolsError(
            TOOL_ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
            409,
            'This Idempotency-Key was already used for a different request.'
          );
        }
        const existingJob = await tx.get<ToolJobDoc>(jobPath(idem.jobId));
        if (!existingJob) {
          throw new ToolsError(TOOL_ERROR_CODES.INTERNAL_ERROR, 500, 'Idempotent job record is missing.');
        }
        return { replay: true, job: existingJob };
      }

      const txUploads: UploadDoc[] = [];
      for (const uploadId of uploadIds) {
        const upload = await tx.get<UploadDoc>(uploadPath(uploadId));
        if (
          !upload ||
          upload.uid !== uid ||
          upload.toolId !== toolId ||
          upload.status !== 'created' ||
          nowMs >= upload.expiresAtMs
        ) {
          throw new ToolsError(
            TOOL_ERROR_CODES.INVALID_UPLOAD,
            409,
            'Upload session is no longer valid for this job.'
          );
        }
        txUploads.push(upload);
      }

      const user = await tx.get<UserProfileDoc>(userPath(uid));
      const activeUser = assertUserCanProcess(user);
      const statePath = userStatePath(uid);
      const state = await tx.get<UserToolsStateDoc>(statePath);
      const activeJobs = state?.activeJobs ?? [];
      if (activeJobs.length >= limits.maxConcurrentPerUser) {
        throw new ToolsError(
          TOOL_ERROR_CODES.TOO_MANY_ACTIVE_JOBS,
          429,
          `You can run at most ${limits.maxConcurrentPerUser} conversions at the same time.`
        );
      }

      const deduction = computeCreditDeduction({
        uid,
        user: activeUser as UserProfileDoc,
        cost: resolved.cost,
        jobId,
        toolId,
        toolName: resolved.name,
        subtitle: `${definition.sourceFormat.toUpperCase()} to ${definition.outputFormat.toUpperCase()} image conversion`,
        nowMs,
      });

      const job: ToolJobDoc = {
        id: jobId,
        uid,
        toolId: toolId as ServerToolId,
        toolName: resolved.name,
        module: 'image',
        sourceFormat: definition.sourceFormat,
        outputFormat: definition.outputFormat,
        status: 'queued',
        progress: 0,
        stage: 'queued',
        attempts: 0,
        maxAttempts: limits.attempts,
        timeoutMs: limits.timeoutMs,
        settings,
        input: {
          uploadId: txUploads[0].id,
          objectKey: txUploads[0].objectKey,
          originalName: txUploads[0].originalName,
          size: primary.actualSize,
          mimeHint: txUploads[0].declaredMime || txUploads[0].contentType,
        },
        outputObjectKey,
        outputFilename,
        output: null,
        credit: {
          cost: deduction.cost,
          charged: deduction.charged,
          walletSource: deduction.walletSource,
          dailyUsed: deduction.dailyUsed,
          purchasedUsed: deduction.purchasedUsed,
          ledgerId: deduction.ledgerEntry?.id ?? null,
          state: deduction.charged > 0 ? 'reserved' : 'none',
        },
        xpReward: resolved.xpReward,
        claimedBy: null,
        leaseId: null,
        leaseExpiresAtMs: null,
        lastError: null,
        error: null,
        refunded: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        completedAtMs: null,
        expiresAtMs: nowMs + this.config.jobTtlMs,
      };

      const queue: QueueDoc = {
        jobId,
        toolId,
        uid,
        availableAtMs: nowMs,
        createdAtMs: nowMs,
      };
      const idempotency: IdempotencyDoc = {
        uid,
        keyHash,
        jobId,
        toolId,
        requestFingerprint: fingerprint,
        createdAtMs: nowMs,
      };

      tx.create(jobPath(jobId), job);
      for (const upload of txUploads) {
        tx.update(uploadPath(upload.id), {
          ...upload,
          status: 'consumed' as const,
          consumedAtMs: nowMs,
          jobId,
        });
      }
      tx.create(queuePath(jobId), queue);
      tx.create(idemPath, idempotency);

      if (deduction.charged > 0 && deduction.ledgerEntry) {
        tx.update(
          userPath(uid),
          {
            dailyCredits: deduction.nextDaily,
            purchasedCredits: deduction.nextPurchased,
            updatedAt: new Date(nowMs),
          },
          ['dailyCredits', 'purchasedCredits', 'updatedAt']
        );
        tx.create(ledgerPath(uid, deduction.ledgerEntry.id), deduction.ledgerEntry);
      }

      const pruned = pruneActiveUploads(state, nowMs);
      const nextState: UserToolsStateDoc = {
        ...pruned,
        uid,
        activeUploads: pruned.activeUploads.filter(
          (entry) => !uploadIds.includes(entry.uploadId)
        ),
        activeJobs: [...pruned.activeJobs, jobId],
        updatedAtMs: nowMs,
      };
      if (state) {
        tx.update(statePath, nextState);
      } else {
        tx.create(statePath, nextState);
      }

      return { replay: false, job };
    });

    return {
      job: serializeJob(txResult.job),
      replay: txResult.replay,
      created: !txResult.replay,
    };
  }

  private async resolveIdempotentReplay(
    idem: IdempotencyDoc,
    uid: string,
    fingerprint: string
  ): Promise<{ job: PublicToolJobView; replay: boolean; created: boolean }> {
    if (idem.uid !== uid || idem.requestFingerprint !== fingerprint) {
      throw new ToolsError(
        TOOL_ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
        409,
        'This Idempotency-Key was already used for a different request.'
      );
    }
    const stored = await this.store.getDoc<ToolJobDoc>(jobPath(idem.jobId));
    if (!stored) {
      throw new ToolsError(TOOL_ERROR_CODES.INTERNAL_ERROR, 500, 'Idempotent job record is missing.');
    }
    return { job: serializeJob(stored.data), replay: true, created: false };
  }

  private async loadOwnedJob(caller: Caller, rawJobId: string): Promise<ToolJobDoc> {
    const uid = validateUid(caller.uid);
    const jobId = validatedJobId(rawJobId);
    const stored = await this.store.getDoc<ToolJobDoc>(jobPath(jobId));
    if (!stored || stored.data.uid !== uid) {
      throw new ToolsError(TOOL_ERROR_CODES.JOB_NOT_FOUND, 404, 'Job was not found.');
    }
    return stored.data;
  }

  async getJob(caller: Caller, jobId: string): Promise<{ ok: true; job: PublicToolJobView }> {
    const job = await this.loadOwnedJob(caller, jobId);
    return { ok: true, job: serializeJob(job) };
  }

  async getDownload(caller: Caller, jobId: string, baseUrl: string) {
    const job = await this.loadOwnedJob(caller, jobId);
    if (job.status !== 'succeeded' || !job.output) {
      throw new ToolsError(TOOL_ERROR_CODES.JOB_NOT_READY, 409, 'Job output is not ready yet.');
    }
    const nowMs = this.runtime.now();
    if (nowMs >= job.expiresAtMs) {
      throw new ToolsError(TOOL_ERROR_CODES.JOB_OUTPUT_EXPIRED, 410, 'Job output has expired.');
    }
    const target = await this.storage.createDownloadUrl({
      key: job.output.objectKey,
      filename: job.output.filename,
      contentType: job.output.mime,
      expiresInSec: this.config.downloadTtlSec,
      baseUrl,
    });
    return {
      ok: true as const,
      url: target.url,
      filename: job.output.filename,
      mime: job.output.mime,
      size: job.output.size,
      expiresAt: new Date(target.expiresAtMs).toISOString(),
      expiresAtMs: target.expiresAtMs,
    };
  }

  async cancelJob(caller: Caller, rawJobId: string): Promise<{ ok: true; job: PublicToolJobView }> {
    const uid = validateUid(caller.uid);
    const jobId = validatedJobId(rawJobId);
    const nowMs = this.runtime.now();

    const job = await this.store.runTransaction<ToolJobDoc>(async (tx) => {
      const current = await tx.get<ToolJobDoc>(jobPath(jobId));
      if (!current || current.uid !== uid) {
        throw new ToolsError(TOOL_ERROR_CODES.JOB_NOT_FOUND, 404, 'Job was not found.');
      }
      if (current.status === 'cancelled') {
        return current;
      }
      if (current.status !== 'queued' || current.leaseId) {
        throw new ToolsError(
          TOOL_ERROR_CODES.JOB_NOT_CANCELLABLE,
          409,
          'Only jobs that have not started processing can be cancelled.'
        );
      }
      const state = await tx.get<UserToolsStateDoc>(userStatePath(uid));
      const user =
        current.credit.charged > 0
          ? await tx.get<UserProfileDoc>(userPath(uid))
          : null;
      const result = writeTerminalFailure(tx, {
        job: current,
        user,
        state,
        nextStatus: 'cancelled',
        error: { code: 'JOB_CANCELLED', message: 'Job was cancelled.' },
        refundReason: 'Job cancelled before processing.',
        activitySummary: 'Cancelled before processing.',
        nowMs,
      });
      return result.nextJob;
    });

    return { ok: true, job: serializeJob(job) };
  }

  async claim(payload: unknown, baseUrl: string): Promise<{ ok: true; job: ProcessorClaimJob | null }> {
    let processorId = 'processor';
    if (isPlainObject(payload) && typeof payload.processorId === 'string') {
      const cleaned = payload.processorId.trim().replace(/[^A-Za-z0-9._:-]/g, '-').slice(0, 80);
      if (cleaned) processorId = cleaned;
    }

    const nowMs = this.runtime.now();
    const due = await this.store.queryDueQueue(nowMs, 10);

    for (const candidate of due) {
      const claimedDoc = await this.tryClaimJob(candidate.id, processorId, nowMs);
      if (!claimedDoc) continue;

      const definition = getToolDefinition(claimedDoc.toolId);
      if (!definition) {
        // Should never happen because jobs are only created for registered tools.
        continue;
      }
      const input = await this.storage.createDownloadUrl({
        key: claimedDoc.input.objectKey,
        filename: claimedDoc.input.originalName,
        contentType: claimedDoc.input.mimeHint || definition.inputMimeTypes[0],
        expiresInSec: Math.max(
          this.config.downloadTtlSec,
          Math.ceil(claimedDoc.timeoutMs / 1000) + 60
        ),
        baseUrl,
      });
      const output = await this.storage.createUploadUrl({
        key: claimedDoc.outputObjectKey,
        contentType: definition.output.mime,
        expiresInSec: Math.max(
          this.config.uploadTtlSec,
          Math.ceil(claimedDoc.timeoutMs / 1000) + 60
        ),
        baseUrl,
      });

      const job: ProcessorClaimJob = {
        jobId: claimedDoc.id,
        toolId: claimedDoc.toolId,
        handler: 'image.convert',
        attempt: claimedDoc.attempts,
        maxAttempts: claimedDoc.maxAttempts,
        leaseId: claimedDoc.leaseId as string,
        leaseExpiresAtMs: claimedDoc.leaseExpiresAtMs as number,
        timeoutMs: claimedDoc.timeoutMs,
        input: {
          downloadUrl: input.url,
          size: claimedDoc.input.size,
          mimeTypes: [...definition.inputMimeTypes],
        },
        output: {
          uploadUrl: output.url,
          objectKey: claimedDoc.outputObjectKey,
          mime: definition.output.mime,
          ext: definition.output.ext,
          maxBytes: definition.output.maxBytes,
        },
        settings: claimedDoc.settings,
        limits: {
          maxInputPixels: definition.limits.maxInputPixels,
          maxOutputPixels: definition.limits.maxOutputPixels,
          maxOutputDimension: definition.limits.maxOutputDimension,
        },
      };
      return { ok: true, job };
    }

    return { ok: true, job: null };
  }

  private async tryClaimJob(
    jobId: string,
    processorId: string,
    nowMs: number
  ): Promise<ToolJobDoc | null> {
    return this.store.runTransaction<ToolJobDoc | null>(async (tx) => {
      const queue = await tx.get<QueueDoc>(queuePath(jobId));
      if (!queue || queue.availableAtMs > nowMs) return null;
      const job = await tx.get<ToolJobDoc>(jobPath(jobId));
      if (!job) {
        tx.delete(queuePath(jobId));
        return null;
      }
      if (job.status === 'succeeded' || job.status === 'failed' || job.status === 'cancelled' || job.status === 'expired') {
        tx.delete(queuePath(jobId));
        return null;
      }
      const leaseActive =
        (job.status === 'claimed' || job.status === 'processing') &&
        job.leaseExpiresAtMs !== null &&
        job.leaseExpiresAtMs > nowMs;
      if (leaseActive) {
        return null;
      }

      const attemptsExhausted = job.attempts >= job.maxAttempts;
      const jobExpired = nowMs >= job.expiresAtMs;
      if (attemptsExhausted || jobExpired) {
        const state = await tx.get<UserToolsStateDoc>(userStatePath(job.uid));
        const user = job.credit.charged > 0 ? await tx.get<UserProfileDoc>(userPath(job.uid)) : null;
        const error: JobError = jobExpired
          ? { code: TOOL_ERROR_CODES.JOB_TIMEOUT, message: 'The job expired before processing completed.', retryable: false }
          : { code: TOOL_ERROR_CODES.TOOL_TIMEOUT, message: 'Processing timed out after the maximum number of attempts.', retryable: false };
        writeTerminalFailure(tx, {
          job,
          user,
          state,
          nextStatus: 'failed',
          error,
          refundReason: error.message,
          activitySummary: error.message,
          nowMs,
        });
        return null;
      }

      const leaseId = crypto.randomUUID();
      const leaseExpiresAtMs = nowMs + this.config.leaseMs;
      const nextJob: ToolJobDoc = {
        ...job,
        status: 'claimed',
        stage: 'claimed',
        progress: 0,
        attempts: job.attempts + 1,
        claimedBy: processorId,
        leaseId,
        leaseExpiresAtMs,
        updatedAtMs: nowMs,
      };
      const nextQueue: QueueDoc = {
        ...queue,
        availableAtMs: leaseExpiresAtMs,
      };
      tx.update(jobPath(jobId), nextJob);
      tx.update(queuePath(jobId), nextQueue);
      return nextJob;
    });
  }

  async progress(
    rawJobId: string,
    payload: unknown
  ): Promise<{ ok: true; jobId: string; status: JobStatus; progress: number; stage: string }> {
    const jobId = validatedJobId(rawJobId);
    const { attempt, leaseId } = parseLeaseFields(payload);
    const raw = payload as Record<string, unknown>;
    const progressValue = Number(raw.progress);
    if (!Number.isFinite(progressValue)) {
      throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'progress must be a number.');
    }
    const progress = Math.min(100, Math.max(0, Math.round(progressValue)));
    let stage = 'processing';
    if (typeof raw.stage === 'string' && /^[A-Za-z0-9 _-]{1,40}$/.test(raw.stage.trim())) {
      stage = raw.stage.trim();
    }
    const nowMs = this.runtime.now();

    const job = await this.store.runTransaction<ToolJobDoc>(async (tx) => {
      const current = assertActiveLease(
        await tx.get<ToolJobDoc>(jobPath(jobId)),
        attempt,
        leaseId,
        nowMs
      );
      const nextJob: ToolJobDoc = {
        ...current,
        status: 'processing',
        stage,
        progress: Math.max(current.progress, progress),
        updatedAtMs: nowMs,
      };
      tx.update(jobPath(jobId), nextJob);
      return nextJob;
    });

    return { ok: true, jobId, status: job.status, progress: job.progress, stage: job.stage };
  }

  async complete(rawJobId: string, payload: unknown, baseUrl: string) {
    void baseUrl;
    const jobId = validatedJobId(rawJobId);
    const { attempt, leaseId } = parseLeaseFields(payload);
    const raw = payload as Record<string, unknown>;
    const nowMs = this.runtime.now();

    const preJobStored = await this.store.getDoc<ToolJobDoc>(jobPath(jobId));
    if (!preJobStored) {
      throw new ToolsError(TOOL_ERROR_CODES.JOB_NOT_FOUND, 404, 'Job was not found.');
    }
    const preJob = assertActiveLease(preJobStored.data, attempt, leaseId, nowMs);
    const definition = getToolDefinition(preJob.toolId);
    if (!definition) {
      throw new ToolsError(TOOL_ERROR_CODES.TOOL_NOT_FOUND, 404, 'Tool definition was not found.');
    }
    const output = validateCompleteOutput(raw.output, preJob, definition);

    const head = await this.storage.head(output.objectKey);
    if (!head) {
      throw new ToolsError(
        TOOL_ERROR_CODES.OUTPUT_INVALID,
        422,
        'The processor did not upload a valid output object.'
      );
    }
    if (head.size > definition.output.maxBytes) {
      throw new ToolsError(TOOL_ERROR_CODES.OUTPUT_TOO_LARGE, 413, 'Output file exceeds the size limit.');
    }
    if (head.size <= 0 || head.size !== output.size) {
      throw new ToolsError(
        TOOL_ERROR_CODES.OUTPUT_INVALID,
        422,
        'Reported output size does not match the stored object.'
      );
    }

    const completed = await this.store.runTransaction<ToolJobDoc>(async (tx) => {
      const current = assertActiveLease(
        await tx.get<ToolJobDoc>(jobPath(jobId)),
        attempt,
        leaseId,
        nowMs
      );
      const state = await tx.get<UserToolsStateDoc>(userStatePath(current.uid));

      const nextJob: ToolJobDoc = {
        ...current,
        status: 'succeeded',
        progress: 100,
        stage: 'done',
        output: {
          objectKey: output.objectKey,
          filename: current.outputFilename,
          ext: output.ext,
          mime: output.mime,
          size: head.size,
          width: output.width,
          height: output.height,
        },
        credit: {
          ...current.credit,
          state: current.credit.charged > 0 ? 'settled' : 'none',
        },
        error: null,
        leaseId: null,
        leaseExpiresAtMs: null,
        updatedAtMs: nowMs,
        completedAtMs: nowMs,
      };

      tx.update(jobPath(jobId), nextJob);
      tx.delete(queuePath(jobId));
      if (state) {
        const nextState: UserToolsStateDoc = {
          ...state,
          activeJobs: (state.activeJobs ?? []).filter((id) => id !== current.id),
          updatedAtMs: nowMs,
        };
        tx.update(userStatePath(current.uid), nextState);
      }
      tx.create(
        activityPath(current.uid, current.id),
        buildActivityDoc({
          job: nextJob,
          status: 'completed',
          xpEarned: current.xpReward,
          summary: `${current.sourceFormat.toUpperCase()} to ${current.outputFormat.toUpperCase()} - ${output.width}x${output.height}`,
          nowMs,
        })
      );
      return nextJob;
    });

    return {
      ok: true as const,
      jobId: completed.id,
      status: completed.status,
      output: completed.output
        ? {
            filename: completed.output.filename,
            ext: completed.output.ext,
            mime: completed.output.mime,
            size: completed.output.size,
            width: completed.output.width,
            height: completed.output.height,
          }
        : null,
    };
  }

  async fail(rawJobId: string, payload: unknown) {
    const jobId = validatedJobId(rawJobId);
    const { attempt, leaseId } = parseLeaseFields(payload);
    const raw = payload as Record<string, unknown>;
    if (!isPlainObject(raw.error)) {
      throw new ToolsError(TOOL_ERROR_CODES.INVALID_REQUEST, 400, 'error must be an object.');
    }
    const rawError = raw.error;
    const code =
      typeof rawError.code === 'string' && /^[A-Z][A-Z0-9_]{2,63}$/.test(rawError.code)
        ? rawError.code
        : 'PROCESSOR_ERROR';
    const message = sanitizeErrorMessage(rawError.message, 'The processing service reported a failure.', 200);
    const retryable = rawError.retryable === true;
    const nowMs = this.runtime.now();

    const result = await this.store.runTransaction<{
      status: 'queued' | 'failed';
      retryScheduled: boolean;
      refunded: boolean;
      attempts: number;
    }>(async (tx) => {
      const current = assertActiveLease(
        await tx.get<ToolJobDoc>(jobPath(jobId)),
        attempt,
        leaseId,
        nowMs
      );

      if (retryable && current.attempts < current.maxAttempts) {
        const queue = await tx.get<QueueDoc>(queuePath(jobId));
        const backoffMs = Math.min(5000, 1000 * current.attempts);
        const nextJob: ToolJobDoc = {
          ...current,
          status: 'queued',
          stage: 'requeued',
          progress: 0,
          claimedBy: null,
          leaseId: null,
          leaseExpiresAtMs: null,
          lastError: { code, message, retryable: true },
          updatedAtMs: nowMs,
        };
        tx.update(jobPath(jobId), nextJob);
        const nextQueue: QueueDoc = queue
          ? { ...queue, availableAtMs: nowMs + backoffMs }
          : { jobId, toolId: current.toolId, uid: current.uid, availableAtMs: nowMs + backoffMs, createdAtMs: nowMs };
        if (queue) tx.update(queuePath(jobId), nextQueue);
        else tx.create(queuePath(jobId), nextQueue);
        return { status: 'queued', retryScheduled: true, refunded: false, attempts: current.attempts };
      }

      const state = await tx.get<UserToolsStateDoc>(userStatePath(current.uid));
      const user = current.credit.charged > 0 ? await tx.get<UserProfileDoc>(userPath(current.uid)) : null;
      const error: JobError = { code, message, retryable: false };
      const failure = writeTerminalFailure(tx, {
        job: current,
        user,
        state,
        nextStatus: 'failed',
        error,
        refundReason: message,
        activitySummary: `Failed: ${message}`,
        nowMs,
      });
      return {
        status: 'failed',
        retryScheduled: false,
        refunded: failure.refunded,
        attempts: current.attempts,
      };
    });

    return { ok: true as const, jobId, ...result };
  }
}
