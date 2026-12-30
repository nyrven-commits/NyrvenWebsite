import os from 'node:os';

export type ProcessorLogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface ProcessorConfig {
  workerBaseUrl: string;
  processorToken: string;
  processorId: string;
  concurrency: number;
  pollIntervalMs: number;
  controlRequestTimeoutMs: number;
  healthHost: string;
  healthPort: number;
  shutdownGraceMs: number;
  logLevel: ProcessorLogLevel;
}

export class ProcessorConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProcessorConfigError';
  }
}

function readInt(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  min: number,
  max: number
): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < min || value > max) {
    throw new ProcessorConfigError(`${name} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function normalizeBaseUrl(raw: string | undefined): string {
  const trimmed = raw?.trim() || '';
  if (!trimmed) {
    throw new ProcessorConfigError('WORKER_BASE_URL is required.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ProcessorConfigError('WORKER_BASE_URL must be a valid http(s) URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ProcessorConfigError('WORKER_BASE_URL must use http or https.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

function defaultProcessorId(): string {
  const host = os.hostname().replace(/[^A-Za-z0-9._:-]/g, '-').slice(0, 40) || 'processor';
  return `${host}-${process.pid}`;
}

function normalizeProcessorId(raw: string | undefined): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^A-Za-z0-9._:-]/g, '-')
    .slice(0, 80);
  return cleaned || defaultProcessorId();
}

function readLogLevel(raw: string | undefined): ProcessorLogLevel {
  const value = (raw || 'info').trim().toLowerCase();
  if (value === 'debug' || value === 'info' || value === 'warn' || value === 'error') {
    return value;
  }
  return 'info';
}

export function loadProcessorConfig(env: NodeJS.ProcessEnv = process.env): ProcessorConfig {
  const workerBaseUrl = normalizeBaseUrl(env.WORKER_BASE_URL);
  const processorToken = env.TOOLS_PROCESSOR_SERVICE_TOKEN?.trim() || '';
  if (!processorToken) {
    throw new ProcessorConfigError('TOOLS_PROCESSOR_SERVICE_TOKEN is required.');
  }

  return {
    workerBaseUrl,
    processorToken,
    processorId: normalizeProcessorId(env.PROCESSOR_ID),
    concurrency: readInt(env, 'PROCESSOR_CONCURRENCY', 2, 1, 8),
    pollIntervalMs: readInt(env, 'PROCESSOR_POLL_INTERVAL_MS', 1000, 100, 60_000),
    controlRequestTimeoutMs: readInt(env, 'PROCESSOR_CONTROL_TIMEOUT_MS', 10_000, 1000, 60_000),
    healthHost: env.PROCESSOR_HEALTH_HOST?.trim() || '0.0.0.0',
    healthPort: readInt(env, 'PROCESSOR_HEALTH_PORT', 8080, 0, 65_535),
    shutdownGraceMs: readInt(env, 'PROCESSOR_SHUTDOWN_GRACE_MS', 15_000, 0, 120_000),
    logLevel: readLogLevel(env.PROCESSOR_LOG_LEVEL),
  };
}
