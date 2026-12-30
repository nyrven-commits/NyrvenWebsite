import type { ProcessorConfig } from './config.js';
import { ControlPlaneHttpError, type ControlPlaneClientLike } from './controlPlaneClient.js';
import type { Logger } from './logger.js';
import { runClaimedJob, type JobOutcome, type RunJobDeps } from './runner.js';

export interface ProcessorPoolOptions {
  client: ControlPlaneClientLike;
  config: Pick<ProcessorConfig, 'processorId' | 'concurrency' | 'pollIntervalMs' | 'shutdownGraceMs'>;
  logger: Logger;
  fetchImpl?: typeof fetch;
  tmpDirRoot?: string;
  /** Test seam: override job execution. */
  runJob?: (job: Parameters<typeof runClaimedJob>[0], deps: RunJobDeps) => Promise<JobOutcome>;
}

export interface ProcessorPoolStats {
  processorId: string;
  concurrency: number;
  active: number;
  completed: number;
  failed: number;
  abandoned: number;
  running: boolean;
  stopping: boolean;
}

/**
 * Pull-based worker pool. Each slot claims at most one job at a time; when the
 * queue is empty it sleeps for `pollIntervalMs` before polling again.
 */
export class ProcessorPool {
  private readonly client: ControlPlaneClientLike;
  private readonly processorId: string;
  private readonly concurrency: number;
  private readonly pollIntervalMs: number;
  private readonly shutdownGraceMs: number;
  private readonly logger: Logger;
  private readonly runJob: NonNullable<ProcessorPoolOptions['runJob']>;
  private readonly jobDepsBase: Omit<RunJobDeps, 'logger'>;

  private readonly loops: Promise<void>[] = [];
  private readonly wakeSleepers = new Set<() => void>();
  private running = false;
  private stopping = false;
  private active = 0;
  private completed = 0;
  private failed = 0;
  private abandoned = 0;

  constructor(options: ProcessorPoolOptions) {
    this.client = options.client;
    this.processorId = options.config.processorId;
    this.concurrency = options.config.concurrency;
    this.pollIntervalMs = options.config.pollIntervalMs;
    this.shutdownGraceMs = options.config.shutdownGraceMs;
    this.logger = options.logger;
    this.runJob = options.runJob ?? runClaimedJob;
    this.jobDepsBase = {
      client: options.client,
      fetchImpl: options.fetchImpl,
      tmpDirRoot: options.tmpDirRoot,
    };
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.stopping = false;
    for (let slot = 0; slot < this.concurrency; slot += 1) {
      this.loops.push(this.slotLoop(slot));
    }
    this.logger.info('processor_pool_started', {
      processorId: this.processorId,
      concurrency: this.concurrency,
      pollIntervalMs: this.pollIntervalMs,
    });
  }

  stats(): ProcessorPoolStats {
    return {
      processorId: this.processorId,
      concurrency: this.concurrency,
      active: this.active,
      completed: this.completed,
      failed: this.failed,
      abandoned: this.abandoned,
      running: this.running,
      stopping: this.stopping,
    };
  }

  /** Stops claiming new work, wakes idle slots, and waits up to the grace period. */
  async stop(graceMs: number = this.shutdownGraceMs): Promise<void> {
    if (!this.running) return;
    this.stopping = true;
    for (const wake of [...this.wakeSleepers]) wake();
    const allLoops = Promise.allSettled(this.loops);
    let timer: NodeJS.Timeout | null = null;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), graceMs);
      timer.unref?.();
    });
    const winner = await Promise.race([allLoops.then(() => 'done' as const), timeout]);
    if (timer) clearTimeout(timer);
    if (winner === 'timeout') {
      this.logger.warn('processor_pool_stop_timeout', { active: this.active, graceMs });
    }
    this.running = false;
    this.loops.length = 0;
    this.logger.info('processor_pool_stopped', { completed: this.completed, failed: this.failed, abandoned: this.abandoned });
  }

  private sleep(ms: number): Promise<void> {
    if (this.stopping) return Promise.resolve();
    return new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        this.wakeSleepers.delete(finish);
        resolve();
      };
      const timer = setTimeout(finish, ms);
      timer.unref?.();
      this.wakeSleepers.add(finish);
    });
  }

  private async slotLoop(slot: number): Promise<void> {
    const log = this.logger.child({ slot });
    while (!this.stopping) {
      let job: Awaited<ReturnType<ControlPlaneClientLike['claim']>> = null;
      try {
        job = await this.client.claim(this.processorId);
      } catch (error) {
        const status = error instanceof ControlPlaneHttpError ? error.status : 0;
        const code = error instanceof ControlPlaneHttpError ? error.code : 'CLAIM_FAILED';
        log.warn('claim_failed', { status, code });
        await this.sleep(this.pollIntervalMs);
        continue;
      }

      if (!job) {
        await this.sleep(this.pollIntervalMs);
        continue;
      }

      this.active += 1;
      try {
        const outcome = await this.runJob(job, { ...this.jobDepsBase, logger: this.logger });
        if (outcome === 'completed') this.completed += 1;
        else if (outcome === 'failed') this.failed += 1;
        else this.abandoned += 1;
      } catch (error) {
        this.abandoned += 1;
        log.error('job_runner_crashed', {
          jobId: job.jobId,
          error: error instanceof Error ? error.message.replace(/https?:\/\/\S+/gi, '[url]').slice(0, 160) : 'unknown',
        });
      } finally {
        this.active -= 1;
      }
    }
  }
}
