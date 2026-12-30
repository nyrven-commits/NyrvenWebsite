import { pathToFileURL } from 'node:url';
import { loadProcessorConfig, type ProcessorConfig } from './config.js';
import { HttpControlPlaneClient, type ControlPlaneClientLike } from './controlPlaneClient.js';
import { startHealthServer, type HealthServer } from './health.js';
import { createLogger, type Logger } from './logger.js';
import { ProcessorPool } from './poller.js';

export interface RunningProcessor {
  config: ProcessorConfig;
  logger: Logger;
  pool: ProcessorPool;
  health: HealthServer | null;
  stop(): Promise<void>;
}

export interface StartProcessorOverrides {
  logger?: Logger;
  client?: ControlPlaneClientLike;
  fetchImpl?: typeof fetch;
  tmpDirRoot?: string;
}

export async function startProcessor(
  env: NodeJS.ProcessEnv = process.env,
  overrides: StartProcessorOverrides = {}
): Promise<RunningProcessor> {
  const config = loadProcessorConfig(env);
  const logger = overrides.logger ?? createLogger(config.logLevel);
  const client =
    overrides.client ??
    new HttpControlPlaneClient({
      baseUrl: config.workerBaseUrl,
      token: config.processorToken,
      timeoutMs: config.controlRequestTimeoutMs,
      fetchImpl: overrides.fetchImpl,
    });
  const pool = new ProcessorPool({
    client,
    config,
    logger,
    fetchImpl: overrides.fetchImpl,
    tmpDirRoot: overrides.tmpDirRoot,
  });

  let health: HealthServer | null = null;
  if (config.healthPort > 0) {
    health = await startHealthServer({
      host: config.healthHost,
      port: config.healthPort,
      logger,
      getStatus: () => pool.stats(),
    });
  }

  pool.start();
  logger.info('processor_started', {
    processorId: config.processorId,
    workerBaseUrl: config.workerBaseUrl,
    concurrency: config.concurrency,
    pollIntervalMs: config.pollIntervalMs,
    healthPort: health?.port ?? 0,
  });

  let stopping: Promise<void> | null = null;
  return {
    config,
    logger,
    pool,
    health,
    stop: () => {
      if (!stopping) {
        stopping = (async () => {
          await pool.stop(config.shutdownGraceMs);
          if (health) await health.close();
          logger.info('processor_stopped', {});
        })();
      }
      return stopping;
    },
  };
}

async function main(): Promise<void> {
  const running = await startProcessor(process.env);
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    running.logger.info('shutdown_signal_received', { signal });
    void running
      .stop()
      .then(() => process.exit(0))
      .catch((error) => {
        running.logger.error('shutdown_failed', {
          error: error instanceof Error ? error.message.slice(0, 200) : 'unknown',
        });
        process.exit(1);
      });
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

const entryPath = process.argv[1];
const isMainEntry = Boolean(entryPath && import.meta.url === pathToFileURL(entryPath).href);

if (isMainEntry) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'processor_fatal', error: message })}\n`);
    process.exit(1);
  });
}
