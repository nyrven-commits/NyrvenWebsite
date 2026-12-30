import { mkdtemp, open, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  OUTPUT_FORMATS,
  TOOL_ERROR_CODES,
  getToolDefinition,
  type ProcessorClaimJob,
  type ProcessorCompletePayload,
} from '@nyrven/tools-contract';
import {
  ControlPlaneHttpError,
  isLeaseConflictError,
  type ControlPlaneClientLike,
} from './controlPlaneClient.js';
import { ProcessorError, serializeProcessorError } from './errors.js';
import { detectImageFormat } from './fileSignature.js';
import { convertImage } from './imageHandler.js';
import type { Logger } from './logger.js';
import { downloadToFile, uploadFile } from './storage.js';

export type JobOutcome = 'completed' | 'failed' | 'abandoned';

export interface RunJobDeps {
  client: ControlPlaneClientLike;
  logger: Logger;
  fetchImpl?: typeof fetch;
  tmpDirRoot?: string;
  now?: () => number;
}

function describeError(error: unknown): Record<string, unknown> {
  if (error instanceof ControlPlaneHttpError) {
    return { name: error.name, status: error.status, code: error.code };
  }
  if (error instanceof ProcessorError) {
    return { name: error.name, code: error.code, retryable: error.retryable };
  }
  if (error instanceof Error) {
    return { name: error.name, message: error.message.replace(/https?:\/\/\S+/gi, '[url]').slice(0, 160) };
  }
  return { name: 'UnknownError' };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(onTimeout());
    }, timeoutMs);
    timer.unref?.();
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function readBytes(filePath: string, length: number): Promise<Uint8Array> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function reportProgress(
  job: ProcessorClaimJob,
  deps: RunJobDeps,
  progress: number,
  stage: string,
  log: Logger
): Promise<void> {
  try {
    await deps.client.progress(job, progress, stage);
  } catch (error) {
    if (isLeaseConflictError(error)) throw error;
    log.warn('progress_report_failed', { stage, error: describeError(error) });
  }
}

async function failJob(
  job: ProcessorClaimJob,
  deps: RunJobDeps,
  error: unknown,
  log: Logger
): Promise<JobOutcome> {
  const payload = serializeProcessorError(error);
  log.warn('job_failed', { errorCode: payload.code, retryable: payload.retryable });
  try {
    await deps.client.fail(job, payload);
    return 'failed';
  } catch (failError) {
    if (isLeaseConflictError(failError)) {
      log.warn('fail_rejected_lease_conflict', { error: describeError(failError) });
      return 'abandoned';
    }
    log.error('fail_report_failed', { error: describeError(failError) });
    return 'abandoned';
  }
}

/**
 * Executes one claimed job end-to-end: download → magic-byte validation →
 * Sharp conversion → output verification → direct upload → complete/fail.
 */
export async function runClaimedJob(job: ProcessorClaimJob, deps: RunJobDeps): Promise<JobOutcome> {
  const now = deps.now ?? (() => Date.now());
  const log = deps.logger.child({ jobId: job.jobId, toolId: job.toolId, attempt: job.attempt });

  const definition = getToolDefinition(job.toolId);
  if (!definition || definition.handler !== 'image.convert' || job.handler !== definition.handler) {
    return failJob(
      job,
      deps,
      new ProcessorError(TOOL_ERROR_CODES.TOOL_NOT_FOUND, 'Tool is not registered for this processor.', false),
      log
    );
  }

  const outputTarget = OUTPUT_FORMATS[definition.outputFormat];
  const abortController = new AbortController();
  const timeoutMs = Math.max(1000, Math.min(job.timeoutMs, job.leaseExpiresAtMs - now() - 250));
  let workDir: string | null = null;

  try {
    workDir = await mkdtemp(path.join(deps.tmpDirRoot ?? os.tmpdir(), 'nyrven-tool-'));
    const inputPath = path.join(workDir, 'input.bin');
    const outputPath = path.join(workDir, `output.${outputTarget.ext}`);
    const maxOutputBytes = Math.min(job.output.maxBytes, definition.output.maxBytes);

    const output = await withTimeout(
      (async (): Promise<ProcessorCompletePayload['output']> => {
        await reportProgress(job, deps, 10, 'downloading', log);
        const downloaded = await downloadToFile({
          url: job.input.downloadUrl,
          destPath: inputPath,
          maxBytes: definition.limits.maxBytesPerFile,
          fetchImpl: deps.fetchImpl,
          signal: abortController.signal,
        });
        if (job.input.size > 0 && downloaded !== job.input.size) {
          throw new ProcessorError(
            TOOL_ERROR_CODES.INVALID_INPUT,
            'Downloaded input size does not match the registered upload.',
            false
          );
        }

        await reportProgress(job, deps, 25, 'validating', log);
        const detected = detectImageFormat(await readBytes(inputPath, 64));
        if (detected !== definition.sourceFormat) {
          throw new ProcessorError(
            TOOL_ERROR_CODES.INVALID_FILE_TYPE,
            `File content is not a valid ${definition.sourceFormat.toUpperCase()} image.`,
            false
          );
        }

        await reportProgress(job, deps, 40, 'converting', log);
        const converted = await convertImage({
          inputPath,
          outputPath,
          toolId: job.toolId,
          settings: job.settings,
          signal: abortController.signal,
          limits: {
            maxInputPixels: job.limits.maxInputPixels,
            maxOutputPixels: job.limits.maxOutputPixels,
            maxOutputDimension: job.limits.maxOutputDimension,
            maxOutputBytes,
            maxInputBytes: definition.limits.maxBytesPerFile,
          },
        });

        await reportProgress(job, deps, 80, 'uploading', log);
        const uploadedSize = await uploadFile({
          url: job.output.uploadUrl,
          filePath: outputPath,
          contentType: outputTarget.mime,
          maxBytes: maxOutputBytes,
          fetchImpl: deps.fetchImpl,
          signal: abortController.signal,
        });
        if (uploadedSize !== converted.size) {
          throw new ProcessorError(
            TOOL_ERROR_CODES.OUTPUT_INVALID,
            'Output file size changed before upload.',
            false
          );
        }

        return {
          objectKey: job.output.objectKey,
          size: converted.size,
          mime: converted.mime,
          ext: converted.ext,
          width: converted.width,
          height: converted.height,
        };
      })(),
      timeoutMs,
      () => {
        abortController.abort();
        return new ProcessorError(TOOL_ERROR_CODES.TOOL_TIMEOUT, 'Image processing timed out.', true);
      }
    );

    try {
      await deps.client.complete(job, output);
    } catch (error) {
      if (isLeaseConflictError(error)) {
        log.warn('complete_rejected_lease_conflict', { error: describeError(error) });
        return 'abandoned';
      }
      log.error('complete_report_failed', { error: describeError(error) });
      // The lease will expire and the Worker will retry/finalize the job.
      return 'abandoned';
    }

    log.info('job_completed', {
      width: output.width,
      height: output.height,
      size: output.size,
      mime: output.mime,
    });
    return 'completed';
  } catch (error) {
    if (isLeaseConflictError(error)) {
      log.warn('job_abandoned_lease_conflict', { error: describeError(error) });
      return 'abandoned';
    }
    return failJob(job, deps, error, log);
  } finally {
    if (workDir) {
      await rm(workDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch((cleanupError) => {
        log.warn('temp_cleanup_failed', { error: describeError(cleanupError) });
      });
    }
  }
}
