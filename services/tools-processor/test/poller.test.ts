import { describe, expect, it } from 'vitest';
import type { ProcessorClaimJob } from '@nyrven/tools-contract';
import type { ControlPlaneClientLike } from '../src/controlPlaneClient.js';
import { createLogger, silentLogger } from '../src/logger.js';
import { ProcessorPool } from '../src/poller.js';
import { loadProcessorConfig, ProcessorConfigError } from '../src/config.js';
import { ProcessorError, serializeProcessorError, toProcessorError } from '../src/errors.js';

const JOB = { jobId: 'job_12345678', toolId: 'png-to-avif', attempt: 1 } as ProcessorClaimJob;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('ProcessorPool', () => {
  it('pulls jobs with limited concurrency and records outcomes', async () => {
    let claimCount = 0;
    const claimedBy: string[] = [];
    const client: ControlPlaneClientLike = {
      async claim(processorId: string) {
        claimedBy.push(processorId);
        claimCount += 1;
        if (claimCount === 1) return { ...JOB, jobId: 'job_11111111' };
        if (claimCount === 2) return { ...JOB, jobId: 'job_22222222' };
        return null;
      },
      async progress() {},
      async complete() {},
      async fail() {},
    };
    const processed: string[] = [];
    let releaseFirst: (() => void) | null = null;
    const pool = new ProcessorPool({
      client,
      config: { processorId: 'test-processor', concurrency: 1, pollIntervalMs: 200, shutdownGraceMs: 1000 },
      logger: silentLogger(),
      runJob: async (job) => {
        processed.push(job.jobId);
        if (job.jobId === 'job_11111111') {
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
        }
        return 'completed';
      },
    });
    pool.start();
    await wait(40);
    // With concurrency 1 the second claim cannot happen while the first job is running.
    expect(processed).toEqual(['job_11111111']);
    expect(pool.stats().active).toBe(1);
    releaseFirst!();
    await wait(40);
    expect(processed).toEqual(['job_11111111', 'job_22222222']);
    expect(claimedBy.every((id) => id === 'test-processor')).toBe(true);
    await pool.stop(500);
    expect(pool.stats()).toMatchObject({ completed: 2, failed: 0, active: 0, running: false });
    expect(pool.stats().active).toBe(0);
  });

  it('survives claim failures and wakes idle slots promptly on stop', async () => {
    let attempts = 0;
    const client: ControlPlaneClientLike = {
      async claim() {
        attempts += 1;
        if (attempts === 1) throw new Error('worker unreachable');
        return null;
      },
      async progress() {},
      async complete() {},
      async fail() {},
    };
    const pool = new ProcessorPool({
      client,
      config: { processorId: 'p', concurrency: 2, pollIntervalMs: 5000, shutdownGraceMs: 1000 },
      logger: silentLogger(),
      runJob: async () => 'completed',
    });
    pool.start();
    await wait(60);
    expect(attempts).toBeGreaterThanOrEqual(2);
    const started = Date.now();
    await pool.stop(1000);
    expect(Date.now() - started).toBeLessThan(500);
  });
});

describe('processor config and error helpers', () => {
  it('validates required env vars and applies defaults', () => {
    expect(() => loadProcessorConfig({})).toThrow(ProcessorConfigError);
    expect(() => loadProcessorConfig({ WORKER_BASE_URL: 'http://127.0.0.1:8787' })).toThrow(ProcessorConfigError);
    expect(() =>
      loadProcessorConfig({
        WORKER_BASE_URL: 'not a url',
        TOOLS_PROCESSOR_SERVICE_TOKEN: 'tok',
      })
    ).toThrow(ProcessorConfigError);
    expect(() =>
      loadProcessorConfig({
        WORKER_BASE_URL: 'http://127.0.0.1:8787',
        TOOLS_PROCESSOR_SERVICE_TOKEN: 'tok',
        PROCESSOR_CONCURRENCY: '99',
      })
    ).toThrow(ProcessorConfigError);

    const config = loadProcessorConfig({
      WORKER_BASE_URL: 'http://127.0.0.1:8787/',
      TOOLS_PROCESSOR_SERVICE_TOKEN: 'secret-token',
    });
    expect(config).toMatchObject({
      workerBaseUrl: 'http://127.0.0.1:8787',
      processorToken: 'secret-token',
      concurrency: 2,
      pollIntervalMs: 1000,
      healthPort: 8080,
      shutdownGraceMs: 15000,
      logLevel: 'info',
    });
    expect(config.processorId.length).toBeGreaterThan(0);

    const custom = loadProcessorConfig({
      WORKER_BASE_URL: 'https://api.example.com',
      TOOLS_PROCESSOR_SERVICE_TOKEN: 't',
      PROCESSOR_ID: 'worker/../../bad id!',
      PROCESSOR_CONCURRENCY: '4',
      PROCESSOR_POLL_INTERVAL_MS: '250',
      PROCESSOR_HEALTH_PORT: '0',
      PROCESSOR_LOG_LEVEL: 'debug',
    });
    expect(custom.processorId).toBe('worker-..-..-bad-id-');
    expect(custom).toMatchObject({ concurrency: 4, pollIntervalMs: 250, healthPort: 0, logLevel: 'debug' });
  });

  it('redacts URLs from serialized processor errors', () => {
    const err = new ProcessorError('INVALID_INPUT', 'Failed at https://storage.test/in?sig=abc\nboom', false);
    const serialized = serializeProcessorError(err);
    expect(serialized).toEqual({
      code: 'INVALID_INPUT',
      message: 'Failed at [url] boom',
      retryable: false,
    });
    expect(toProcessorError(new DOMException('Aborted', 'AbortError'))).toMatchObject({
      code: 'TOOL_TIMEOUT',
      retryable: true,
    });
    expect(serializeProcessorError(new Error('unexpected'))).toMatchObject({
      code: 'INTERNAL_ERROR',
      retryable: true,
    });
  });

  it('writes structured JSON log lines and filters by level', () => {
    const lines: string[] = [];
    const logger = createLogger('warn', (line) => lines.push(line), { component: 'pool' });
    logger.info('hidden');
    logger.warn('shown', { jobId: 'j1' });
    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0]) as Record<string, unknown>;
    expect(parsed).toMatchObject({ level: 'warn', msg: 'shown', component: 'pool', jobId: 'j1' });
  });
});
