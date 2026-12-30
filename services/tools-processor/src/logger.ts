import type { ProcessorLogLevel } from './config.js';

export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
  child(fields: Record<string, unknown>): Logger;
}

const LEVEL_WEIGHT: Record<ProcessorLogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export type LogSink = (line: string) => void;

export function createLogger(
  level: ProcessorLogLevel = 'info',
  sink: LogSink = (line) => process.stdout.write(`${line}\n`),
  baseFields: Record<string, unknown> = {}
): Logger {
  const threshold = LEVEL_WEIGHT[level];

  const emit = (entryLevel: ProcessorLogLevel, message: string, fields?: Record<string, unknown>) => {
    if (LEVEL_WEIGHT[entryLevel] < threshold) return;
    const record: Record<string, unknown> = {
      ts: new Date().toISOString(),
      level: entryLevel,
      msg: message,
      ...baseFields,
      ...(fields ?? {}),
    };
    let line: string;
    try {
      line = JSON.stringify(record);
    } catch {
      line = JSON.stringify({ ts: record.ts, level: entryLevel, msg: message, extra: '[unserializable]' });
    }
    sink(line);
  };

  return {
    debug: (message, fields) => emit('debug', message, fields),
    info: (message, fields) => emit('info', message, fields),
    warn: (message, fields) => emit('warn', message, fields),
    error: (message, fields) => emit('error', message, fields),
    child: (fields) => createLogger(level, sink, { ...baseFields, ...fields }),
  };
}

export function silentLogger(): Logger {
  return createLogger('error', () => undefined);
}
