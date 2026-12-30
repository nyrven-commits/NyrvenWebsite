import { describe, expect, it } from 'vitest';
import {
  ControlPlaneHttpError,
  HttpControlPlaneClient,
  isLeaseConflictError,
} from '../src/controlPlaneClient.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('HttpControlPlaneClient', () => {
  it('claims with service-token auth and parses a job', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const job = { jobId: 'job_12345678' };
    const client = new HttpControlPlaneClient({
      baseUrl: 'https://api.test/',
      token: 'service-secret',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), init: init ?? {} });
        return jsonResponse({ ok: true, job });
      }) as typeof fetch,
    });
    const claimed = await client.claim('proc-1');
    expect(claimed).toEqual(job);
    expect(calls[0].url).toBe('https://api.test/internal/tools/claim');
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get('Authorization')).toBe('Bearer service-secret');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ processorId: 'proc-1' });
  });

  it('sends progress, complete, and fail payloads to the expected internal routes', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const client = new HttpControlPlaneClient({
      baseUrl: 'https://api.test',
      token: 't',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')) });
        return jsonResponse({ ok: true });
      }) as typeof fetch,
    });
    const job = { jobId: 'job_12345678', attempt: 2, leaseId: 'lease_12345678' } as never;
    await client.progress(job, 40, 'converting');
    await client.complete(job, {
      objectKey: 'k',
      size: 10,
      mime: 'image/png',
      ext: 'png',
      width: 1,
      height: 1,
    });
    await client.fail(job, { code: 'INVALID_INPUT', message: 'bad', retryable: false });

    expect(calls.map((call) => call.url)).toEqual([
      'https://api.test/internal/tools/jobs/job_12345678/progress',
      'https://api.test/internal/tools/jobs/job_12345678/complete',
      'https://api.test/internal/tools/jobs/job_12345678/fail',
    ]);
    expect(calls[0].body).toEqual({ attempt: 2, leaseId: 'lease_12345678', progress: 40, stage: 'converting' });
    expect(calls[1].body).toMatchObject({ attempt: 2, leaseId: 'lease_12345678', output: { objectKey: 'k', size: 10 } });
    expect(calls[2].body).toEqual({
      attempt: 2,
      leaseId: 'lease_12345678',
      error: { code: 'INVALID_INPUT', message: 'bad', retryable: false },
    });
  });

  it('surfaces API error envelopes and network failures distinctly', async () => {
    const rejected = new HttpControlPlaneClient({
      baseUrl: 'https://api.test',
      token: 't',
      fetchImpl: (async () =>
        jsonResponse({ ok: false, error: { code: 'LEASE_EXPIRED', message: 'gone' } }, 409)) as typeof fetch,
    });
    await expect(rejected.progress({ jobId: 'job_12345678', attempt: 1, leaseId: 'lease_12345678' } as never, 1)).rejects.toMatchObject({
      status: 409,
      code: 'LEASE_EXPIRED',
    });
    try {
      await rejected.progress({ jobId: 'job_12345678', attempt: 1, leaseId: 'lease_12345678' } as never, 1);
    } catch (error) {
      expect(error).toBeInstanceOf(ControlPlaneHttpError);
      expect(isLeaseConflictError(error)).toBe(true);
    }

    const unreachable = new HttpControlPlaneClient({
      baseUrl: 'https://api.test',
      token: 't',
      fetchImpl: (async () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:8787');
      }) as typeof fetch,
    });
    await expect(unreachable.claim('p')).rejects.toMatchObject({ status: 0, code: 'PROCESSOR_UNAVAILABLE' });
  });
});
