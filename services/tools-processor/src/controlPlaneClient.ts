import type {
  ProcessorClaimJob,
  ProcessorClaimResponse,
  ProcessorCompletePayload,
  ProcessorFailPayload,
  ProcessorProgressPayload,
} from '@nyrven/tools-contract';

export interface ControlPlaneClientLike {
  claim(processorId: string): Promise<ProcessorClaimJob | null>;
  progress(job: ProcessorClaimJob, progress: number, stage?: string): Promise<void>;
  complete(job: ProcessorClaimJob, output: ProcessorCompletePayload['output']): Promise<void>;
  fail(job: ProcessorClaimJob, error: ProcessorFailPayload['error']): Promise<void>;
}

export class ControlPlaneHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ControlPlaneHttpError';
    this.status = status;
    this.code = code;
  }
}

export function isLeaseConflictError(error: unknown): boolean {
  return (
    error instanceof ControlPlaneHttpError &&
    error.status === 409 &&
    (error.code === 'LEASE_MISMATCH' || error.code === 'LEASE_EXPIRED')
  );
}

export interface HttpControlPlaneClientOptions {
  baseUrl: string;
  token: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class HttpControlPlaneClient implements ControlPlaneClientLike {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: HttpControlPlaneClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.token = options.token;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async postJson<T>(path: string, body: unknown): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'network error';
      throw new ControlPlaneHttpError(0, 'PROCESSOR_UNAVAILABLE', `Control plane request failed: ${message}`);
    }

    let payload: unknown = null;
    const text = await response.text().catch(() => '');
    if (text.trim()) {
      try {
        payload = JSON.parse(text) as unknown;
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      const envelope = payload as { error?: { code?: unknown; message?: unknown } } | null;
      const code =
        typeof envelope?.error?.code === 'string' && envelope.error.code
          ? envelope.error.code
          : `HTTP_${response.status}`;
      const message =
        typeof envelope?.error?.message === 'string' && envelope.error.message
          ? envelope.error.message
          : `Control plane returned HTTP ${response.status}.`;
      throw new ControlPlaneHttpError(response.status, code, message);
    }
    return payload as T;
  }

  async claim(processorId: string): Promise<ProcessorClaimJob | null> {
    const data = await this.postJson<ProcessorClaimResponse>('/internal/tools/claim', { processorId });
    return data?.job ?? null;
  }

  async progress(job: ProcessorClaimJob, progress: number, stage?: string): Promise<void> {
    const payload: ProcessorProgressPayload = {
      attempt: job.attempt,
      leaseId: job.leaseId,
      progress,
      ...(stage ? { stage } : {}),
    };
    await this.postJson(`/internal/tools/jobs/${encodeURIComponent(job.jobId)}/progress`, payload);
  }

  async complete(job: ProcessorClaimJob, output: ProcessorCompletePayload['output']): Promise<void> {
    const payload: ProcessorCompletePayload = {
      attempt: job.attempt,
      leaseId: job.leaseId,
      output,
    };
    await this.postJson(`/internal/tools/jobs/${encodeURIComponent(job.jobId)}/complete`, payload);
  }

  async fail(job: ProcessorClaimJob, error: ProcessorFailPayload['error']): Promise<void> {
    const payload: ProcessorFailPayload = {
      attempt: job.attempt,
      leaseId: job.leaseId,
      error,
    };
    await this.postJson(`/internal/tools/jobs/${encodeURIComponent(job.jobId)}/fail`, payload);
  }
}
