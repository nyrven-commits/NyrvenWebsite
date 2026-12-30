import { beforeEach, describe, expect, it } from 'vitest';
import { PHASE1_TOOL_IDS, SERVER_TOOL_IDS, type Phase1ToolId } from '@nyrven/tools-contract';
import { PROCESSOR_TOKEN, createHarness, jsonRequest, type Harness } from './harness';
import { fixtureBytes, parseImageHeader, type FixtureFormat } from './fixtures';
import type { UserProfileDoc } from '../src/tools/types';

interface JobView {
  id: string;
  toolId: string;
  toolName: string;
  status: string;
  progress: number;
  stage: string;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  expiresAt: string;
  input: { name: string; size: number };
  output: { filename: string; ext: string; mime: string; size: number; width: number; height: number } | null;
  error: { code: string; message: string } | null;
  credits: { cost: number; charged: number; walletSource: string; state: string; refunded: boolean };
}

interface ClaimedJob {
  jobId: string;
  toolId: Phase1ToolId;
  handler: string;
  attempt: number;
  maxAttempts: number;
  leaseId: string;
  leaseExpiresAtMs: number;
  timeoutMs: number;
  input: { downloadUrl: string; size: number; mimeTypes: string[] };
  output: { uploadUrl: string; objectKey: string; mime: string; ext: string; maxBytes: number };
  settings: Record<string, unknown>;
}

interface ApiError {
  ok: false;
  error: { code: string; message: string };
  requestId: string;
}

interface TestUser {
  uid: string;
  token: string;
}

const MIME: Record<FixtureFormat, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  avif: 'image/avif',
  tiff: 'image/tiff',
};

const EXT: Record<FixtureFormat, string> = {
  png: 'png',
  jpg: 'jpg',
  avif: 'avif',
  tiff: 'tiff',
};

const TOOL_CASES: Array<{ toolId: Phase1ToolId; input: FixtureFormat; output: FixtureFormat; mime: string; ext: string }> = [
  { toolId: 'png-to-avif', input: 'png', output: 'avif', mime: 'image/avif', ext: 'avif' },
  { toolId: 'jpg-to-avif', input: 'jpg', output: 'avif', mime: 'image/avif', ext: 'avif' },
  { toolId: 'avif-to-png', input: 'avif', output: 'png', mime: 'image/png', ext: 'png' },
  { toolId: 'avif-to-jpg', input: 'avif', output: 'jpg', mime: 'image/jpeg', ext: 'jpg' },
  { toolId: 'tiff-to-png', input: 'tiff', output: 'png', mime: 'image/png', ext: 'png' },
  { toolId: 'tiff-to-jpg', input: 'tiff', output: 'jpg', mime: 'image/jpeg', ext: 'jpg' },
];

let h: Harness;
let userSeq = 0;
let idemSeq = 0;

beforeEach(async () => {
  h = await createHarness();
  userSeq = 0;
  idemSeq = 0;
});

function nextKey(prefix = 'idem'): string {
  idemSeq += 1;
  return `${prefix}-key-${String(idemSeq).padStart(4, '0')}`;
}

async function registerUser(overrides: Partial<UserProfileDoc> = {}): Promise<TestUser> {
  userSeq += 1;
  const uid = `user_${userSeq}`;
  await h.seedUser(uid, overrides);
  return { uid, token: await h.tokenFor(uid) };
}

async function errorBody(res: Response): Promise<ApiError> {
  const body = (await res.json()) as ApiError;
  expect(body.ok).toBe(false);
  expect(typeof body.requestId).toBe('string');
  return body;
}

async function readJson<T = any>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

async function createUploadSession(
  user: TestUser,
  toolId: string,
  format: FixtureFormat,
  name = 'sample'
): Promise<Response> {
  const bytes = fixtureBytes(format);
  return h.request(
    '/api/tools/uploads',
    jsonRequest({
      toolId,
      files: [{ name: `${name}.${EXT[format]}`, size: bytes.byteLength, mime: MIME[format] }],
    }),
    { token: user.token }
  );
}

async function createUpload(
  user: TestUser,
  toolId: string,
  format: FixtureFormat,
  options: { name?: string; upload?: boolean } = {}
): Promise<{ uploadId: string; putUrl: string; bytes: Uint8Array }> {
  const res = await createUploadSession(user, toolId, format, options.name ?? 'sample');
  expect(res.status).toBe(201);
  const body = await readJson(res);
  const session = body.uploads[0];
  const bytes = fixtureBytes(format);
  if (options.upload !== false) {
    const put = await h.request(
      session.url,
      { method: 'PUT', headers: session.headers, body: bytes },
      { origin: null }
    );
    expect(put.status).toBe(200);
  }
  return { uploadId: session.uploadId as string, putUrl: session.url as string, bytes };
}

async function postJob(
  user: TestUser,
  toolId: string,
  uploadId: string,
  settings: Record<string, unknown> = {},
  key: string | null = nextKey()
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (key !== null) headers['Idempotency-Key'] = key;
  return h.request(
    '/api/tools/jobs',
    jsonRequest({ toolId, uploads: [{ uploadId }], settings }, headers),
    { token: user.token }
  );
}

async function createJob(
  user: TestUser,
  toolId: Phase1ToolId,
  format: FixtureFormat,
  settings: Record<string, unknown> = {},
  key: string | null = nextKey()
): Promise<JobView> {
  const { uploadId } = await createUpload(user, toolId, format);
  const res = await postJob(user, toolId, uploadId, settings, key);
  expect(res.status).toBe(202);
  const body = await readJson(res);
  return body.job as JobView;
}

async function getJob(user: TestUser, jobId: string): Promise<{ res: Response; body: any }> {
  const res = await h.request(`/api/tools/jobs/${jobId}`, {}, { token: user.token });
  return { res, body: await readJson(res) };
}

async function claimJob(): Promise<ClaimedJob | null> {
  const res = await h.request(
    '/internal/tools/claim',
    jsonRequest({ processorId: 'test-processor-1' }, { Authorization: `Bearer ${PROCESSOR_TOKEN}` }),
    { origin: null }
  );
  expect(res.status).toBe(200);
  const body = await readJson(res);
  return (body.job as ClaimedJob | null) ?? null;
}

async function sendProgress(
  job: ClaimedJob,
  progress: number,
  stage = 'converting',
  lease: { attempt?: number; leaseId?: string } = {}
): Promise<Response> {
  return h.request(
    `/internal/tools/jobs/${job.jobId}/progress`,
    jsonRequest(
      {
        attempt: lease.attempt ?? job.attempt,
        leaseId: lease.leaseId ?? job.leaseId,
        progress,
        stage,
      },
      { Authorization: `Bearer ${PROCESSOR_TOKEN}` }
    ),
    { origin: null }
  );
}

async function sendComplete(job: ClaimedJob, output: Record<string, unknown>): Promise<Response> {
  return h.request(
    `/internal/tools/jobs/${job.jobId}/complete`,
    jsonRequest(
      { attempt: job.attempt, leaseId: job.leaseId, output },
      { Authorization: `Bearer ${PROCESSOR_TOKEN}` }
    ),
    { origin: null }
  );
}

async function sendFail(
  job: ClaimedJob,
  error: { code: string; message: string; retryable: boolean }
): Promise<Response> {
  return h.request(
    `/internal/tools/jobs/${job.jobId}/fail`,
    jsonRequest(
      { attempt: job.attempt, leaseId: job.leaseId, error },
      { Authorization: `Bearer ${PROCESSOR_TOKEN}` }
    ),
    { origin: null }
  );
}

async function putStoredOutput(job: ClaimedJob, bytes: Uint8Array): Promise<void> {
  const res = await h.request(
    job.output.uploadUrl,
    { method: 'PUT', headers: { 'Content-Type': job.output.mime }, body: bytes },
    { origin: null }
  );
  expect(res.status).toBe(200);
}

function completedOutputFor(job: ClaimedJob, bytes: Uint8Array) {
  const header = parseImageHeader(bytes);
  return {
    objectKey: job.output.objectKey,
    size: bytes.byteLength,
    mime: job.output.mime,
    ext: job.output.ext,
    width: header.width,
    height: header.height,
  };
}

async function completeWithFixtureOutput(job: ClaimedJob, outputFormat: FixtureFormat) {
  const bytes = fixtureBytes(outputFormat);
  await putStoredOutput(job, bytes);
  const res = await sendComplete(job, completedOutputFor(job, bytes));
  expect(res.status).toBe(200);
  return bytes;
}

describe('routing, CORS, and capability catalog', () => {
  it('lists the six Phase 1 tools and two HEIC tools as available server tools without requiring auth', async () => {
    const res = await h.request('/api/tools', {}, { token: null });
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(res.headers.get('Cache-Control')).not.toBeNull();
    const body = await readJson(res);
    expect(body.ok).toBe(true);
    expect(PHASE1_TOOL_IDS).toHaveLength(6);
    expect(body.tools.map((tool: any) => tool.toolId)).toEqual([...SERVER_TOOL_IDS]);
    for (const tool of body.tools) {
      expect(tool).toMatchObject({
        enabled: true,
        availability: 'AVAILABLE',
        processingMode: 'Server',
        module: 'image',
        handler: 'image.convert',
        creditCost: 10,
        xpReward: 5,
        settingsSchemaVersion: 1,
      });
      expect(Object.keys(tool.defaultSettings)).toHaveLength(16);
      expect(tool.output.maxBytes).toBeGreaterThan(0);
    }
  });

  it('serves a single tool definition and 404s unknown or non-Phase 1 tools', async () => {
    const ok = await h.request('/api/tools/avif-to-jpg', {}, { token: null });
    expect(ok.status).toBe(200);
    const body = await readJson(ok);
    expect(body.tool).toMatchObject({
      toolId: 'avif-to-jpg',
      sourceFormat: 'avif',
      outputFormat: 'jpg',
      output: { ext: 'jpg', mime: 'image/jpeg' },
      inputMimeTypes: ['image/avif'],
    });
    expect(body.tool.defaultSettings.progressive).toBe(true);

    const heic = await h.request('/api/tools/heic-to-jpg', {}, { token: null });
    expect(heic.status).toBe(200);
    expect((await readJson(heic)).tool).toMatchObject({
      toolId: 'heic-to-jpg',
      sourceFormat: 'heic',
      outputFormat: 'jpg',
      output: { ext: 'jpg', mime: 'image/jpeg' },
      inputMimeTypes: ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'],
      creditCost: 10,
      xpReward: 5,
    });

    for (const missing of ['pdf-to-word', 'png-to-avif-not-real']) {
      const res = await h.request(`/api/tools/${missing}`, {}, { token: null });
      expect(res.status).toBe(404);
      expect((await errorBody(res)).error.code).toBe('TOOL_NOT_FOUND');
    }

    const badId = await h.request('/api/tools/Bad%20Id', {}, { token: null });
    expect(badId.status).toBe(400);
    expect((await errorBody(badId)).error.code).toBe('INVALID_REQUEST');
  });

  it('reflects catalog availability and overrides in the public API', async () => {
    await h.store.setDoc('app_config/tools_catalog', {
      tools: [
        { slug: 'tiff-to-png', availability: 'MAINTENANCE' },
        { slug: 'tiff-to-jpg', availability: 'COMING_SOON' },
        { slug: 'png-to-avif', availability: 'AVAILABLE', creditCost: 3, xpReward: 2, name: 'PNG to AVIF (promo)' },
      ],
    });
    const list = await readJson(await h.request('/api/tools', {}, { token: null }));
    const byId = new Map(list.tools.map((tool: any) => [tool.toolId, tool]));
    expect(byId.get('tiff-to-png')).toMatchObject({ enabled: false, availability: 'MAINTENANCE' });
    expect(byId.get('tiff-to-jpg')).toMatchObject({ enabled: false, availability: 'COMING_SOON' });
    expect(byId.get('png-to-avif')).toMatchObject({
      enabled: true,
      availability: 'AVAILABLE',
      creditCost: 3,
      xpReward: 2,
      name: 'PNG to AVIF (promo)',
    });
    expect(byId.get('jpg-to-avif')).toMatchObject({ enabled: true, availability: 'AVAILABLE', creditCost: 10 });

    // Unavailable tools can never start upload sessions or jobs.
    const user = await registerUser();
    const maintenance = await createUploadSession(user, 'tiff-to-png', 'tiff');
    expect(maintenance.status).toBe(503);
    expect((await errorBody(maintenance)).error.code).toBe('TOOL_NOT_AVAILABLE');

    const comingSoon = await createUploadSession(user, 'tiff-to-jpg', 'tiff');
    expect(comingSoon.status).toBe(404);
    expect((await errorBody(comingSoon)).error.code).toBe('TOOL_NOT_AVAILABLE');

    // Catalog cost overrides drive the real deduction.
    const job = await createJob(user, 'png-to-avif', 'png');
    expect(job.credits).toMatchObject({ cost: 3, charged: 3, walletSource: 'daily', state: 'reserved' });
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(97);
    const activityXpSource = await h.store.getDoc<any>(`tool_jobs/${job.id}`);
    expect(activityXpSource?.data.xpReward).toBe(2);
  });

  it('answers CORS preflight for allowlisted origins only and advertises Idempotency-Key', async () => {
    const allowed = await h.request(
      '/api/tools/jobs',
      {
        method: 'OPTIONS',
        headers: {
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'authorization,content-type,idempotency-key',
        },
      },
      { origin: 'http://localhost:5173' }
    );
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(allowed.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(allowed.headers.get('Access-Control-Allow-Headers')).toContain('Idempotency-Key');
    expect(allowed.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    expect(allowed.headers.get('Vary')).toContain('Origin');

    const denied = await h.request(
      '/api/tools/jobs',
      { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'POST' } },
      { origin: 'https://nyrven.vercel.app' }
    );
    expect(denied.status).toBe(403);
    expect(denied.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect((await errorBody(denied)).error.code).toBe('CORS_ORIGIN_DENIED');

    const allowedList = await createHarness({
      env: { ALLOWED_ORIGINS: 'https://nyrven.web.id, http://localhost:5173' },
    });
    const canonical = await allowedList.request('/api/tools', { method: 'OPTIONS' }, { origin: 'https://nyrven.web.id' });
    expect(canonical.status).toBe(204);
    expect(canonical.headers.get('Access-Control-Allow-Origin')).toBe('https://nyrven.web.id');
    const legacyPages = await allowedList.request('/api/tools', { method: 'OPTIONS' }, { origin: 'https://nyrven-web.pages.dev' });
    expect(legacyPages.status).toBe(403);
    const defaultVercel = await allowedList.request('/api/tools', { method: 'OPTIONS' }, { origin: 'https://nyrven.vercel.app' });
    expect(defaultVercel.status).toBe(403);

    // A disallowed Origin on a normal request still runs, but without CORS headers.
    const plain = await h.request('/api/tools', {}, { origin: 'https://evil.test' });
    expect(plain.status).toBe(200);
    expect(plain.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('returns the shared error envelope with request ids and proper method handling', async () => {
    const res = await h.request('/api/tools/uploads', {}, { token: null });
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('POST, OPTIONS');
    expect(res.headers.get('X-Request-Id')).toBeTruthy();
    const body = await errorBody(res);
    expect(body.error.code).toBe('METHOD_NOT_ALLOWED');
    expect(body.requestId).toBe(res.headers.get('X-Request-Id'));

    const unknown = await h.request('/api/tools/jobs/job_12345678/unknown', {}, { token: null });
    expect(unknown.status).toBe(404);
    expect((await errorBody(unknown)).error.code).toBe('NOT_FOUND');

    const malformed = await h.request(
      '/api/tools/uploads',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{nope' },
      { token: null }
    );
    expect(malformed.status).toBe(401);
    expect((await errorBody(malformed)).error.code).toBe('SIGN_IN_REQUIRED');

    const user = await registerUser();
    const badJson = await h.request(
      '/api/tools/uploads',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{nope' },
      { token: user.token }
    );
    expect(badJson.status).toBe(400);
    expect((await errorBody(badJson)).error.code).toBe('INVALID_JSON');

    const huge = await h.request(
      '/api/tools/uploads',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pad: 'x'.repeat(70 * 1024) }) },
      { token: user.token }
    );
    expect(huge.status).toBe(413);
    expect((await errorBody(huge)).error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('authentication and account guards', () => {
  it('requires a Firebase ID token for every user-facing tools endpoint', async () => {
    const endpoints: Array<[string, RequestInit]> = [
      ['/api/tools/uploads', jsonRequest({ toolId: 'png-to-avif', files: [] })],
      ['/api/tools/jobs', jsonRequest({ toolId: 'png-to-avif', uploads: [], settings: {} })],
      ['/api/tools/jobs/job_12345678', {}],
      ['/api/tools/jobs/job_12345678/download', {}],
      ['/api/tools/jobs/job_12345678/cancel', { method: 'POST' }],
    ];
    for (const [path, init] of endpoints) {
      const missing = await h.request(path, init, { token: null });
      expect(missing.status, path).toBe(401);
      expect((await errorBody(missing)).error.code).toBe('SIGN_IN_REQUIRED');

      const malformed = await h.request(path, init, { token: 'this-is-not-a-jwt' });
      expect(malformed.status, path).toBe(401);
      expect((await errorBody(malformed)).error.code).toBe('INVALID_TOKEN');
    }
  });

  it('rejects tampered, expired, and wrong-audience tokens', async () => {
    const user = await registerUser();
    const [header, payload] = user.token.split('.');

    const tampered = `${header}.${payload}.AAAA${user.token.split('.')[2].slice(4)}`;
    const tamperedRes = await h.request('/api/tools/jobs', jsonRequest({}), { token: tampered });
    expect(tamperedRes.status).toBe(401);
    expect((await errorBody(tamperedRes)).error.code).toBe('INVALID_TOKEN');

    const expired = await h.tokenFor(user.uid, { expiresInSec: -30 });
    const expiredRes = await h.request('/api/tools/jobs', jsonRequest({}), { token: expired });
    expect(expiredRes.status).toBe(401);
    expect((await errorBody(expiredRes)).error.code).toBe('INVALID_TOKEN');

    const wrongProject = await createHarness({ env: { FIREBASE_PROJECT_ID: 'other-project' } });
    await wrongProject.seedUser(user.uid);
    const wrongAudRes = await wrongProject.request('/api/tools/jobs', jsonRequest({}), { token: user.token });
    expect(wrongAudRes.status).toBe(401);
    expect((await errorBody(wrongAudRes)).error.code).toBe('INVALID_TOKEN');
  });

  it('rejects accounts without a profile or with a restricted status', async () => {
    const oracle = await h.tokenFor('ghost_user');
    const missingProfile = await h.request(
      '/api/tools/uploads',
      jsonRequest({ toolId: 'png-to-avif', files: [{ name: 'a.png', size: 10, mime: 'image/png' }] }),
      { token: oracle }
    );
    expect(missingProfile.status).toBe(404);
    expect((await errorBody(missingProfile)).error.code).toBe('USER_PROFILE_NOT_FOUND');

    const restricted = await registerUser({ status: 'suspended' });
    const blocked = await h.request(
      '/api/tools/uploads',
      jsonRequest({ toolId: 'png-to-avif', files: [{ name: 'a.png', size: 10, mime: 'image/png' }] }),
      { token: restricted.token }
    );
    expect(blocked.status).toBe(403);
    expect((await errorBody(blocked)).error.code).toBe('ACCOUNT_RESTRICTED');
  });

  it('guards internal processor endpoints with the shared service token', async () => {
    const missing = await h.request('/internal/tools/claim', jsonRequest({ processorId: 'p' }), { token: null, origin: null });
    expect(missing.status).toBe(401);
    expect((await errorBody(missing)).error.code).toBe('UNAUTHORIZED_PROCESSOR');

    const wrong = await h.request(
      '/internal/tools/claim',
      jsonRequest({ processorId: 'p' }, { Authorization: 'Bearer not-the-token' }),
      { origin: null }
    );
    expect(wrong.status).toBe(401);
    expect((await errorBody(wrong)).error.code).toBe('UNAUTHORIZED_PROCESSOR');

    const wrongComplete = await h.request(
      '/internal/tools/jobs/job_12345678/complete',
      jsonRequest({ attempt: 1, leaseId: 'lease_12345678', output: {} }, { Authorization: 'Bearer nope' }),
      { origin: null }
    );
    expect(wrongComplete.status).toBe(401);

    // A user Firebase token is not a processor token.
    const user = await registerUser();
    const userToken = await h.request('/internal/tools/claim', jsonRequest({ processorId: 'p' }), {
      token: user.token,
      origin: null,
    });
    expect(userToken.status).toBe(401);

    const unconfigured = await createHarness({ env: { TOOLS_PROCESSOR_SERVICE_TOKEN: '' } });
    const res = await unconfigured.request(
      '/internal/tools/claim',
      jsonRequest({ processorId: 'p' }, { Authorization: `Bearer ${PROCESSOR_TOKEN}` }),
      { origin: null }
    );
    expect(res.status).toBe(503);
    expect((await errorBody(res)).error.code).toBe('PROCESSOR_AUTH_NOT_CONFIGURED');
  });
});

describe('upload sessions and signed local storage', () => {
  it('rejects invalid upload requests before creating sessions', async () => {
    const user = await registerUser();

    const wrongMime = await h.request(
      '/api/tools/uploads',
      jsonRequest({ toolId: 'png-to-avif', files: [{ name: 'a.jpg', size: 100, mime: 'image/jpeg' }] }),
      { token: user.token }
    );
    expect(wrongMime.status).toBe(415);
    expect((await errorBody(wrongMime)).error.code).toBe('INVALID_FILE_TYPE');

    const twoFiles = await createUploadSession(user, 'png-to-avif', 'png');
    expect(twoFiles.status).toBe(201);
    const twoFilesRes = await h.request(
      '/api/tools/uploads',
      jsonRequest({
        toolId: 'png-to-avif',
        files: [
          { name: 'a.png', size: 10, mime: 'image/png' },
          { name: 'b.png', size: 10, mime: 'image/png' },
        ],
      }),
      { token: user.token }
    );
    expect(twoFilesRes.status).toBe(400);

    const zeroSize = await h.request(
      '/api/tools/uploads',
      jsonRequest({ toolId: 'png-to-avif', files: [{ name: 'a.png', size: 0, mime: 'image/png' }] }),
      { token: user.token }
    );
    expect(zeroSize.status).toBe(400);

    const oversize = await h.request(
      '/api/tools/uploads',
      jsonRequest({ toolId: 'png-to-avif', files: [{ name: 'a.png', size: 51 * 1024 * 1024, mime: 'image/png' }] }),
      { token: user.token }
    );
    expect(oversize.status).toBe(413);
    expect((await errorBody(oversize)).error.code).toBe('PAYLOAD_TOO_LARGE');

    const unknownTool = await h.request(
      '/api/tools/uploads',
      jsonRequest({ toolId: 'pdf-to-word', files: [{ name: 'a.pdf', size: 10, mime: 'application/pdf' }] }),
      { token: user.token }
    );
    expect(unknownTool.status).toBe(404);
    expect((await errorBody(unknownTool)).error.code).toBe('TOOL_NOT_AVAILABLE');
  });

  it('issues one PUT target per upload with a signed, expiring local URL', async () => {
    const user = await registerUser();
    const res = await createUploadSession(user, 'png-to-avif', 'png', 'My Photo (1)');
    expect(res.status).toBe(201);
    const body = await readJson(res);
    expect(body.ok).toBe(true);
    expect(body.toolId).toBe('png-to-avif');
    expect(body.uploads).toHaveLength(1);
    const session = body.uploads[0];
    expect(session).toMatchObject({ slot: 0, method: 'PUT', headers: { 'Content-Type': 'image/png' } });
    expect(session.url).toContain('/api/tools/local-storage/');
    expect(session.expiresAtMs).toBe(h.now() + 600_000);

    const stored = await h.store.getDoc<any>(`tool_uploads/${session.uploadId}`);
    expect(stored?.data).toMatchObject({
      uid: user.uid,
      toolId: 'png-to-avif',
      originalName: 'My Photo (1).png',
      declaredSize: 1138,
      status: 'created',
      jobId: null,
    });
    expect(stored?.data.objectKey.startsWith(`tool-jobs/${user.uid}/`)).toBe(true);
    // The signed URL never exposes the raw bucket key to other users' namespaces.
    expect(session.url).not.toContain('sig=&');
  });

  it('serves signed PUT/GET storage URLs and blocks tampering, expiry, and wrong methods', async () => {
    const user = await registerUser();
    const res = await createUploadSession(user, 'png-to-avif', 'png');
    const session = (await readJson(res)).uploads[0];
    const url = new URL(session.url);
    const bytes = fixtureBytes('png');

    // Missing signature / malformed path.
    const unsigned = await h.request(`${url.pathname}?op=put`, {}, { origin: null });
    expect(unsigned.status).toBe(403);
    expect((await errorBody(unsigned)).error.code).toBe('INVALID_STORAGE_URL');
    const noSig = await h.request(`${url.pathname}?op=get`, {}, { origin: null });
    expect(noSig.status).toBe(403);
    expect((await errorBody(noSig)).error.code).toBe('INVALID_STORAGE_URL');
    const equivalentPut = new URL(session.url);
    equivalentPut.searchParams.set('sig', 'not-a-real-signature');
    const badSig = await h.request(equivalentPut.toString(), { method: 'PUT', body: bytes }, { origin: null });
    expect(badSig.status).toBe(403);
    const traversal = await h.request('/api/tools/local-storage/..%2Fsecret?op=get&exp=9999999999&sig=abc', {}, { origin: null });
    expect(traversal.status).toBe(400);
    expect((await errorBody(traversal)).error.code).toBe('INVALID_STORAGE_URL');
    const singleSegment = await h.request('/api/tools/local-storage/file?op=get&exp=9999999999&sig=abc', {}, { origin: null });
    expect(singleSegment.status).toBe(400);

    // Tampered signature.
    const tamperedUrl = new URL(session.url);
    const originalSig = tamperedUrl.searchParams.get('sig')!;
    tamperedUrl.searchParams.set('sig', `${originalSig.slice(0, -4)}AAAA`);
    const tampered = await h.request(tamperedUrl.toString(), { method: 'PUT', body: bytes }, { origin: null });
    expect(tampered.status).toBe(403);
    expect((await errorBody(tampered)).error.code).toBe('INVALID_STORAGE_URL');

    // Tampered expiry invalidates the HMAC.
    const reExpired = new URL(session.url);
    reExpired.searchParams.set('exp', String(Number(reExpired.searchParams.get('exp')) + 3600));
    const reExpiredRes = await h.request(reExpired.toString(), { method: 'PUT', body: bytes }, { origin: null });
    expect(reExpiredRes.status).toBe(403);

    // Wrong method for the signed operation.
    const wrongMethod = await h.request(session.url, { method: 'GET' }, { origin: null });
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers.get('Allow')).toBe('PUT, OPTIONS');

    // Expired signature.
    h.advance(601_000);
    const expired = await h.request(session.url, { method: 'PUT', body: bytes }, { origin: null });
    expect(expired.status).toBe(403);
    expect((await errorBody(expired)).error.code).toBe('INVALID_STORAGE_URL');

    // Fresh session works for PUT, rejects empty bodies, and is readable only through a signed GET.
    const fresh = (await readJson(await createUploadSession(user, 'png-to-avif', 'png'))).uploads[0];
    const emptyPut = await h.request(fresh.url, { method: 'PUT', body: new Uint8Array(0) }, { origin: null });
    expect(emptyPut.status).toBe(400);
    const put = await h.request(fresh.url, { method: 'PUT', headers: fresh.headers, body: bytes }, { origin: null });
    expect(put.status).toBe(200);
    const direct = await h.request(new URL(fresh.url).pathname, {}, { origin: null });
    expect(direct.status).toBe(403);
    expect((await errorBody(direct)).error.code).toBe('INVALID_STORAGE_URL');

    // The put URL cannot be read back even with the correct method for its operation.
    const readPut = await new URL(fresh.url);
    readPut.searchParams.set('op', 'get');
    const readBack = await h.request(readPut.toString(), {}, { origin: null });
    expect(readBack.status).toBe(403);
  });

  it('limits active upload sessions per user and prunes expired ones', async () => {
    const user = await registerUser();
    for (let i = 0; i < 10; i += 1) {
      const res = await createUploadSession(user, 'png-to-avif', 'png', `img-${i}`);
      expect(res.status).toBe(201);
    }
    const eleventh = await createUploadSession(user, 'png-to-avif', 'png', 'img-10');
    expect(eleventh.status).toBe(429);
    expect((await errorBody(eleventh)).error.code).toBe('TOO_MANY_UPLOADS');

    // Another user is unaffected.
    const other = await registerUser();
    expect((await createUploadSession(other, 'png-to-avif', 'png')).status).toBe(201);

    // After the upload TTL expires the stale sessions no longer count.
    h.advance(601_000);
    expect((await createUploadSession(user, 'png-to-avif', 'png', 'after-expiry')).status).toBe(201);
  });
});

describe('job creation, credits, idempotency, and quotas', () => {
  it('validates the Idempotency-Key header, body shape, and settings', async () => {
    const user = await registerUser();
    const { uploadId } = await createUpload(user, 'png-to-avif', 'png');

    const noKey = await postJob(user, 'png-to-avif', uploadId, {}, null);
    expect(noKey.status).toBe(400);
    expect((await errorBody(noKey)).error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');

    const shortKey = await postJob(user, 'png-to-avif', uploadId, {}, 'short');
    expect(shortKey.status).toBe(400);
    expect((await errorBody(shortKey)).error.code).toBe('INVALID_REQUEST');

    const badSettings = await postJob(user, 'png-to-avif', uploadId, { bogus: true });
    expect(badSettings.status).toBe(400);
    const badSettingsBody = await errorBody(badSettings);
    expect(badSettingsBody.error.code).toBe('INVALID_SETTINGS');
    expect(badSettingsBody.error.message).toContain('bogus');

    const settingsOutOfRange = await postJob(user, 'png-to-avif', uploadId, { quality: 500 });
    expect(settingsOutOfRange.status).toBe(400);
    expect((await errorBody(settingsOutOfRange)).error.code).toBe('INVALID_SETTINGS');

    const unknownTool = await postJob(user, 'pdf-to-word', uploadId);
    expect(unknownTool.status).toBe(404);
    expect((await errorBody(unknownTool)).error.code).toBe('TOOL_NOT_AVAILABLE');

    const twoUploads = await h.request(
      '/api/tools/jobs',
      jsonRequest(
        { toolId: 'png-to-avif', uploads: [{ uploadId }, { uploadId: 'upload_87654321' }], settings: {} },
        { 'Idempotency-Key': nextKey() }
      ),
      { token: user.token }
    );
    expect(twoUploads.status).toBe(400);
    expect((await errorBody(twoUploads)).error.code).toBe('INVALID_REQUEST');

    // None of the rejected attempts reserved credits or created jobs.
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(100);
    expect((await h.store.getDoc<any>(`tool_uploads/${uploadId}`))?.data.status).toBe('created');
  });

  it('rejects upload sessions that are missing, unuploaded, for another tool, or expired', async () => {
    const user = await registerUser();

    const missing = await postJob(user, 'png-to-avif', 'upload_00000000');
    expect(missing.status).toBe(404);
    expect((await errorBody(missing)).error.code).toBe('INVALID_UPLOAD');

    const notUploaded = await createUpload(user, 'png-to-avif', 'png', { upload: false });
    const pending = await postJob(user, 'png-to-avif', notUploaded.uploadId);
    expect(pending.status).toBe(409);
    const pendingBody = await errorBody(pending);
    expect(pendingBody.error.code).toBe('INVALID_UPLOAD');
    expect(pendingBody.error.message).toContain('not found in storage');

    const forOtherTool = await createUpload(user, 'jpg-to-avif', 'jpg');
    const wrongTool = await postJob(user, 'png-to-avif', forOtherTool.uploadId);
    expect(wrongTool.status).toBe(404);
    expect((await errorBody(wrongTool)).error.code).toBe('INVALID_UPLOAD');

    const otherUser = await registerUser();
    const stolen = await createUpload(otherUser, 'png-to-avif', 'png');
    const crossUser = await postJob(user, 'png-to-avif', stolen.uploadId);
    expect(crossUser.status).toBe(404);
    expect((await errorBody(crossUser)).error.code).toBe('INVALID_UPLOAD');

    // Session expiry (600 s) is enforced at job creation.
    const expiring = await createUpload(user, 'png-to-avif', 'png');
    h.advance(601_000);
    const expired = await postJob(user, 'png-to-avif', expiring.uploadId);
    expect(expired.status).toBe(410);
    expect((await errorBody(expired)).error.code).toBe('INVALID_UPLOAD');
  });

  it('reserves credits transactionally, writes the ledger, and consumes the upload', async () => {
    const user = await registerUser({ dailyCredits: 100, purchasedCredits: 0 });
    const { uploadId, bytes } = await createUpload(user, 'png-to-avif', 'png', { name: 'Holiday Photo' });

    const res = await postJob(user, 'png-to-avif', uploadId, { filenameSuffix: '-web' });
    expect(res.status).toBe(202);
    const body = await readJson(res);
    expect(body.replayed).toBe(false);
    const job = body.job as JobView;
    expect(job).toMatchObject({
      toolId: 'png-to-avif',
      toolName: 'PNG to AVIF',
      status: 'queued',
      progress: 0,
      stage: 'queued',
      attempts: 0,
      maxAttempts: 2,
      input: { name: 'Holiday Photo.png', size: bytes.byteLength },
      output: null,
      error: null,
      credits: { cost: 10, charged: 10, walletSource: 'daily', state: 'reserved', refunded: false },
    });

    const stored = await h.store.getDoc<any>(`tool_jobs/${job.id}`);
    expect(stored?.data).toMatchObject({
      uid: user.uid,
      outputFilename: 'Holiday-Photo-web.avif',
      outputObjectKey: `tool-jobs/${user.uid}/outputs/${job.id}.avif`,
      xpReward: 5,
      refunded: false,
      leaseId: null,
    });
    expect(stored?.data.settings.filenameSuffix).toBe('-web');
    expect(stored?.data.credit).toMatchObject({ dailyUsed: 10, purchasedUsed: 0, ledgerId: `spend_${job.id}` });

    // Wallet decremented, ledger written as a Date timestamp.
    const wallet = await h.store.getDoc<any>(`users/${user.uid}`);
    expect(wallet?.data.dailyCredits).toBe(90);
    expect(wallet?.data.purchasedCredits).toBe(0);
    expect(wallet?.data.updatedAt).toBeInstanceOf(Date);
    const ledger = await h.store.getDoc<any>(`users/${user.uid}/credit_ledger/spend_${job.id}`);
    expect(ledger?.data).toMatchObject({
      type: 'spend',
      walletSource: 'daily',
      toolId: 'png-to-avif',
      amountDelta: -10,
      dailyDelta: -10,
      purchasedDelta: 0,
      balanceAfterDaily: 90,
      balanceAfterPurchased: 0,
      referenceId: job.id,
    });
    expect(ledger?.data.createdAt).toBeInstanceOf(Date);
    expect(ledger?.data.title).toContain('PNG to AVIF');

    // Upload consumed, queue + user state updated, no activity yet.
    expect((await h.store.getDoc<any>(`tool_uploads/${uploadId}`))?.data).toMatchObject({
      status: 'consumed',
      jobId: job.id,
    });
    expect((await h.store.getDoc<any>(`tool_queue/${job.id}`))?.data).toMatchObject({
      jobId: job.id,
      uid: user.uid,
      availableAtMs: h.now(),
    });
    const state = await h.store.getDoc<any>(`tool_user_state/${user.uid}`);
    expect(state?.data.activeJobs).toEqual([job.id]);
    expect(state?.data.activeUploads).toEqual([]);
    expect(await h.store.getDoc(`users/${user.uid}/tool_activity/${job.id}`)).toBeNull();

    // The same upload cannot be consumed twice.
    const reuse = await postJob(user, 'png-to-avif', uploadId);
    expect(reuse.status).toBe(409);
    expect((await errorBody(reuse)).error.code).toBe('INVALID_UPLOAD');
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(90);
  });

  it('splits charges across daily and purchased credits and rejects insufficient balances', async () => {
    const mixed = await registerUser({ dailyCredits: 4, purchasedCredits: 20 });
    const job = await createJob(mixed, 'tiff-to-png', 'tiff');
    expect(job.credits).toMatchObject({ cost: 10, charged: 10, walletSource: 'mixed', state: 'reserved' });
    const rawJob = await h.store.getDoc<any>(`tool_jobs/${job.id}`);
    expect(rawJob?.data.credit).toMatchObject({ dailyUsed: 4, purchasedUsed: 6 });
    const wallet = await h.store.getDoc<any>(`users/${mixed.uid}`);
    expect(wallet?.data).toMatchObject({ dailyCredits: 0, purchasedCredits: 14 });
    const ledger = await h.store.getDoc<any>(`users/${mixed.uid}/credit_ledger/spend_${job.id}`);
    expect(ledger?.data).toMatchObject({ walletSource: 'mixed', dailyDelta: -4, purchasedDelta: -6 });

    const broke = await registerUser({ dailyCredits: 3, purchasedCredits: 4 });
    const { uploadId } = await createUpload(broke, 'png-to-avif', 'png');
    const res = await postJob(broke, 'png-to-avif', uploadId);
    expect(res.status).toBe(402);
    const body = await errorBody(res);
    expect(body.error.code).toBe('INSUFFICIENT_CREDITS');
    expect(body.error.message).toContain('needs 10 credits');
    expect((await h.store.getDoc<any>(`users/${broke.uid}`))?.data).toMatchObject({ dailyCredits: 3, purchasedCredits: 4 });
    expect((await h.store.getDoc<any>(`tool_uploads/${uploadId}`))?.data.status).toBe('created');
    expect(Object.keys((await h.store.getDoc<any>(`tool_user_state/${broke.uid}`))?.data ?? {}).length).toBeGreaterThan(0);
  });

  it('runs unlimited accounts at zero charge without ledger entries', async () => {
    for (const overrides of [
      { role: 'admin', dailyCredits: 0, purchasedCredits: 0 },
      { role: 'moderator', dailyCredits: 0, purchasedCredits: 0 },
      { tier: 10, dailyCredits: 0, purchasedCredits: 0 },
    ] as Array<Partial<UserProfileDoc>>) {
      const user = await registerUser(overrides);
      const job = await createJob(user, 'png-to-avif', 'png');
      expect(job.credits).toEqual({ cost: 10, charged: 0, walletSource: 'unlimited', state: 'none', refunded: false });
      expect(await h.store.getDoc(`users/${user.uid}/credit_ledger/spend_${job.id}`)).toBeNull();
      expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(0);
    }
  });

  it('replays identical idempotent requests and conflicts on key reuse', async () => {
    const user = await registerUser();
    const { uploadId } = await createUpload(user, 'png-to-avif', 'png');
    const key = 'idem-replay-0001';

    const first = await postJob(user, 'png-to-avif', uploadId, { quality: 80 }, key);
    expect(first.status).toBe(202);
    const firstBody = await readJson(first);
    expect(firstBody.replayed).toBe(false);
    const jobId = firstBody.job.id as string;

    // Replaying after the upload was consumed must still return the original job.
    const replay = await postJob(user, 'png-to-avif', uploadId, { quality: 80 }, key);
    expect(replay.status).toBe(200);
    const replayBody = await readJson(replay);
    expect(replayBody.replayed).toBe(true);
    expect(replayBody.job.id).toBe(jobId);

    // Same key, different settings -> 409.
    const changed = await postJob(user, 'png-to-avif', uploadId, { quality: 81 }, key);
    expect(changed.status).toBe(409);
    expect((await errorBody(changed)).error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // Idempotency keys are scoped per user: another account may use the same key
    // string independently, and its replays target its own job.
    const other = await registerUser();
    const { uploadId: otherUpload } = await createUpload(other, 'png-to-avif', 'png');
    const otherFirst = await postJob(other, 'png-to-avif', otherUpload, { quality: 80 }, key);
    expect(otherFirst.status).toBe(202);
    const otherJobId = (await readJson(otherFirst)).job.id as string;
    expect(otherJobId).not.toBe(jobId);
    const otherState = await h.store.getDoc<any>(`tool_user_state/${other.uid}`);
    expect(otherState?.data.activeJobs).toEqual([otherJobId]);
    const otherReplay = await postJob(other, 'png-to-avif', otherUpload, { quality: 80 }, key);
    expect(otherReplay.status).toBe(200);
    expect((await readJson(otherReplay)).job.id).toBe(otherJobId);

    // Only one job and one spend entry exist for the original request.
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(90);
    expect((await h.store.getDoc<any>(`tool_user_state/${user.uid}`))?.data.activeJobs).toEqual([jobId]);
    expect(await h.store.getDoc(`users/${user.uid}/credit_ledger/spend_${jobId}`)).not.toBeNull();
    const idemKeyHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`${user.uid}\n${key}`)
    );
    const idemDocId = Array.from(new Uint8Array(idemKeyHash))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    expect((await h.store.getDoc<any>(`tool_idempotency/${idemDocId}`))?.data).toMatchObject({
      uid: user.uid,
      jobId,
    });
  });

  it('enforces the per-user concurrent job limit and releases slots on completion', async () => {
    const user = await registerUser({ dailyCredits: 1000 });
    const jobs: JobView[] = [];
    for (let i = 0; i < 3; i += 1) {
      jobs.push(await createJob(user, 'png-to-avif', 'png'));
    }
    const { uploadId } = await createUpload(user, 'png-to-avif', 'png');
    const fourth = await postJob(user, 'png-to-avif', uploadId);
    expect(fourth.status).toBe(429);
    expect((await errorBody(fourth)).error.code).toBe('TOO_MANY_ACTIVE_JOBS');
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(970);
    expect((await h.store.getDoc<any>(`tool_uploads/${uploadId}`))?.data.status).toBe('created');

    // Completing (or failing) one job frees the slot.
    const claimed = await claimJob();
    expect(jobs.map((job) => job.id)).toContain(claimed?.jobId);
    await completeWithFixtureOutput(claimed!, 'avif');
    const retry = await postJob(user, 'png-to-avif', uploadId);
    expect(retry.status).toBe(202);
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(960);
  });
});

describe('processor claim, lease, and progress', () => {
  it('claims the oldest queued job once, with signed direct URLs and normalized settings', async () => {
    const user = await registerUser();
    const job = await createJob(user, 'jpg-to-avif', 'jpg', { quality: 77, width: 12 });
    const upload = await h.store.getDoc<any>(`tool_jobs/${job.id}`);

    const claimed = await claimJob();
    expect(claimed).not.toBeNull();
    expect(claimed!).toMatchObject({
      jobId: job.id,
      toolId: 'jpg-to-avif',
      handler: 'image.convert',
      attempt: 1,
      maxAttempts: 2,
      leaseExpiresAtMs: h.now() + 90_000,
      timeoutMs: 45_000,
      input: { size: upload?.data.input.size },
      output: {
        objectKey: upload?.data.outputObjectKey,
        mime: 'image/avif',
        ext: 'avif',
        maxBytes: 100 * 1024 * 1024,
      },
      limits: {
        maxInputPixels: 50_000_000,
        maxOutputPixels: 50_000_000,
        maxOutputDimension: 10_000,
      },
    });
    expect(claimed!.leaseId).toMatch(/^[0-9a-f-]{36}$/);
    expect(claimed!.settings).toMatchObject({ quality: 77, width: 12, height: null, fit: 'max', autoOrient: true, stripMetadata: true });
    expect(claimed!.input.downloadUrl).toContain('/api/tools/local-storage/');
    expect(claimed!.output.uploadUrl).toContain('/api/tools/local-storage/');

    // Signed input URL actually serves the uploaded bytes.
    const download = await h.request(claimed!.input.downloadUrl, {}, { origin: null });
    expect(download.status).toBe(200);
    expect(Array.from(new Uint8Array(await download.arrayBuffer()))).toEqual(Array.from(fixtureBytes('jpg')));

    // The job is leased: a second claim returns nothing while the lease is active.
    expect(await claimJob()).toBeNull();
    const stored = await h.store.getDoc<any>(`tool_jobs/${job.id}`);
    expect(stored?.data).toMatchObject({
      status: 'claimed',
      stage: 'claimed',
      attempts: 1,
      claimedBy: 'test-processor-1',
      leaseId: claimed!.leaseId,
      leaseExpiresAtMs: h.now() + 90_000,
    });
    expect((await h.store.getDoc<any>(`tool_queue/${job.id}`))?.data.availableAtMs).toBe(h.now() + 90_000);

    const view = (await getJob(user, job.id)).body.job as JobView;
    expect(view).toMatchObject({ status: 'claimed', attempts: 1, progress: 0 });

    // Leased jobs cannot be cancelled by the user.
    const cancel = await h.request(`/api/tools/jobs/${job.id}/cancel`, { method: 'POST' }, { token: user.token });
    expect(cancel.status).toBe(409);
    expect((await errorBody(cancel)).error.code).toBe('JOB_NOT_CANCELLABLE');
  });

  it('tracks clamped, monotonic progress and rejects stale or mismatched leases', async () => {
    const user = await registerUser();
    const job = await createJob(user, 'png-to-avif', 'png');
    const claimed = (await claimJob())!;

    const first = await sendProgress(claimed, 40, 'converting');
    expect(first.status).toBe(200);
    expect(await readJson(first)).toMatchObject({ ok: true, jobId: job.id, status: 'processing', progress: 40, stage: 'converting' });

    // Progress never moves backwards and clamps at 100.
    expect((await readJson(await sendProgress(claimed, 10, 'downloading'))).progress).toBe(40);
    expect((await readJson(await sendProgress(claimed, 999, 'converting'))).progress).toBe(100);

    // Invalid stage labels fall back to a safe default.
    const defaultStage = await readJson(await sendProgress(claimed, 50, 'not a valid stage!!'));
    expect(defaultStage.stage).toBe('processing');
    expect(defaultStage.progress).toBe(100);

    // Wrong lease id / attempt.
    const wrongLease = await sendProgress(claimed, 60, 'converting', { leaseId: 'lease_wrong_1234' });
    expect(wrongLease.status).toBe(409);
    expect((await errorBody(wrongLease)).error.code).toBe('LEASE_MISMATCH');
    const wrongAttempt = await sendProgress(claimed, 60, 'converting', { attempt: 2 });
    expect(wrongAttempt.status).toBe(409);
    expect((await errorBody(wrongAttempt)).error.code).toBe('LEASE_MISMATCH');

    // Malformed payloads.
    const badProgress = await h.request(
      `/internal/tools/jobs/${job.id}/progress`,
      jsonRequest({ attempt: 1, leaseId: claimed.leaseId, progress: 'fast' }, { Authorization: `Bearer ${PROCESSOR_TOKEN}` }),
      { origin: null }
    );
    expect(badProgress.status).toBe(400);

    const unknownJob = await h.request(
      '/internal/tools/jobs/job_does_not_exist/progress',
      jsonRequest({ attempt: 1, leaseId: claimed.leaseId, progress: 10 }, { Authorization: `Bearer ${PROCESSOR_TOKEN}` }),
      { origin: null }
    );
    expect(unknownJob.status).toBe(404);
    expect((await errorBody(unknownJob)).error.code).toBe('JOB_NOT_FOUND');

    // At lease expiry a still-honest lease holder is rejected with LEASE_EXPIRED.
    h.advance(90_001);
    const expired = await sendProgress(claimed, 70, 'converting');
    expect(expired.status).toBe(409);
    expect((await errorBody(expired)).error.code).toBe('LEASE_EXPIRED');
  });

  it('reclaims a job after its lease expires and continues with the next attempt', async () => {
    const user = await registerUser();
    const job = await createJob(user, 'tiff-to-png', 'tiff');
    const first = (await claimJob())!;
    expect(first.attempt).toBe(1);

    h.advance(90_001);
    const second = (await claimJob())!;
    expect(second).not.toBeNull();
    expect(second.jobId).toBe(job.id);
    expect(second.attempt).toBe(2);
    expect(second.leaseId).not.toBe(first.leaseId);
    expect(second.output.objectKey).toBe(first.output.objectKey);

    // The old lease holder can no longer report progress, complete, or fail.
    expect((await sendProgress(first, 80, 'uploading')).status).toBe(409);
    const staleComplete = await sendComplete(first, {
      objectKey: first.output.objectKey,
      size: 1,
      mime: 'image/png',
      ext: 'png',
      width: 1,
      height: 1,
    });
    expect(staleComplete.status).toBe(409);
    expect((await errorBody(staleComplete)).error.code).toBe('LEASE_MISMATCH');
    const staleFail = await sendFail(first, { code: 'INTERNAL_ERROR', message: 'late', retryable: false });
    expect(staleFail.status).toBe(409);

    // The new attempt can finish normally.
    await completeWithFixtureOutput(second, 'png');
    const view = (await getJob(user, job.id)).body.job as JobView;
    expect(view).toMatchObject({ status: 'succeeded', attempts: 2, progress: 100, credits: { state: 'settled' } });
  });
});

describe('completion, download, verification, and the six Phase 1 tools', () => {
  it('completes all six Phase 1 tools end-to-end and serves verified outputs', async () => {
    const results: Array<Record<string, unknown>> = [];

    for (const testCase of TOOL_CASES) {
      const user = await registerUser();
      const job = await createJob(user, testCase.toolId, testCase.input, { filenameSuffix: '-out' });
      const claimed = (await claimJob())!;
      expect(claimed.jobId).toBe(job.id);
      expect(claimed.toolId).toBe(testCase.toolId);

      // Progress and upload the output to the signed direct upload URL.
      expect((await sendProgress(claimed, 40, 'converting')).status).toBe(200);
      const outputBytes = fixtureBytes(testCase.output);
      expect(outputBytes.byteLength).toBeGreaterThan(0);
      await putStoredOutput(claimed, outputBytes);

      const complete = await sendComplete(claimed, completedOutputFor(claimed, outputBytes));
      expect(complete.status).toBe(200);
      const completeBody = await readJson(complete);
      expect(completeBody).toMatchObject({
        ok: true,
        jobId: job.id,
        status: 'succeeded',
        output: {
          filename: `sample-out.${testCase.ext}`,
          ext: testCase.ext,
          mime: testCase.mime,
          size: outputBytes.byteLength,
          width: 24,
          height: 16,
        },
      });

      // Job view: succeeded, credit settled, XP activity written, queue cleaned up.
      const view = (await getJob(user, job.id)).body.job as JobView;
      expect(view).toMatchObject({
        status: 'succeeded',
        progress: 100,
        stage: 'done',
        output: {
          filename: `sample-out.${testCase.ext}`,
          mime: testCase.mime,
          size: outputBytes.byteLength,
          width: 24,
          height: 16,
        },
        credits: { cost: 10, charged: 10, state: 'settled', refunded: false },
      });
      const activity = await h.store.getDoc<any>(`users/${user.uid}/tool_activity/${job.id}`);
      expect(activity?.data).toMatchObject({
        id: job.id,
        uid: user.uid,
        toolId: testCase.toolId,
        category: 'image',
        status: 'completed',
        creditsUsed: 10,
        walletSource: 'daily',
        xpEarned: 5,
      });
      expect(activity?.data.createdAt).toBeInstanceOf(Date);
      expect(await h.store.getDoc(`tool_queue/${job.id}`)).toBeNull();
      expect((await h.store.getDoc<any>(`tool_user_state/${user.uid}`))?.data.activeJobs).toEqual([]);
      expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(90);

      // Download endpoint returns a signed URL that streams the exact stored bytes.
      const downloadRes = await h.request(`/api/tools/jobs/${job.id}/download`, {}, { token: user.token });
      expect(downloadRes.status).toBe(200);
      const download = await readJson(downloadRes);
      expect(download).toMatchObject({
        ok: true,
        filename: `sample-out.${testCase.ext}`,
        mime: testCase.mime,
        size: outputBytes.byteLength,
        expiresAtMs: h.now() + 300_000,
      });

      const fileRes = await h.request(download.url, {}, { origin: null });
      expect(fileRes.status).toBe(200);
      expect(fileRes.headers.get('Content-Type')).toBe(testCase.mime);
      expect(fileRes.headers.get('Content-Disposition')).toBe(`attachment; filename="sample-out.${testCase.ext}"`);
      expect(fileRes.headers.get('Cache-Control')).toBe('no-store');
      const downloadedBytes = new Uint8Array(await fileRes.arrayBuffer());
      expect(Array.from(downloadedBytes)).toEqual(Array.from(outputBytes));

      const header = parseImageHeader(downloadedBytes);
      expect(header).toEqual({ format: testCase.output, width: 24, height: 16 });

      // HEAD on the signed URL reports the same size without a body.
      const headRes = await h.request(download.url, { method: 'HEAD' }, { origin: null });
      expect(headRes.status).toBe(200);
      expect(headRes.headers.get('Content-Length')).toBe(String(outputBytes.byteLength));

      // A completed job cannot be completed again or cancelled.
      const again = await sendComplete(claimed, completedOutputFor(claimed, outputBytes));
      expect(again.status).toBe(409);
      const cancel = await h.request(`/api/tools/jobs/${job.id}/cancel`, { method: 'POST' }, { token: user.token });
      expect(cancel.status).toBe(409);

      results.push({
        toolId: testCase.toolId,
        outputFormat: header.format,
        width: header.width,
        height: header.height,
        bytes: downloadedBytes.byteLength,
        filename: download.filename,
      });
    }

    expect(results).toHaveLength(6);
    expect(results.map((row) => row.toolId)).toEqual([...PHASE1_TOOL_IDS]);
  });

  it('refuses incomplete downloads and expired download links', async () => {
    const user = await registerUser();
    const job = await createJob(user, 'png-to-avif', 'png');

    const notReady = await h.request(`/api/tools/jobs/${job.id}/download`, {}, { token: user.token });
    expect(notReady.status).toBe(409);
    expect((await errorBody(notReady)).error.code).toBe('JOB_NOT_READY');

    const claimed = (await claimJob())!;
    await completeWithFixtureOutput(claimed, 'avif');

    const ok = await h.request(`/api/tools/jobs/${job.id}/download`, {}, { token: user.token });
    expect(ok.status).toBe(200);
    const link = await readJson(ok);

    // Download signatures expire after the download TTL (300 s).
    h.advance(301_000);
    const expiredLink = await h.request(link.url, {}, { origin: null });
    expect(expiredLink.status).toBe(403);
    expect((await errorBody(expiredLink)).error.code).toBe('INVALID_STORAGE_URL');

    // Fresh links work until the job output TTL (24 h) elapses.
    const refreshed = await h.request(`/api/tools/jobs/${job.id}/download`, {}, { token: user.token });
    expect(refreshed.status).toBe(200);
    expect((await h.request((await readJson(refreshed)).url, {}, { origin: null })).status).toBe(200);

    h.setNow(h.now() + 24 * 60 * 60 * 1000);
    const expired = await h.request(`/api/tools/jobs/${job.id}/download`, {}, { token: user.token });
    expect(expired.status).toBe(410);
    expect((await errorBody(expired)).error.code).toBe('JOB_OUTPUT_EXPIRED');
  });

  it('rejects invalid completion reports without settling credits', async () => {
    const user = await registerUser();
    const job = await createJob(user, 'png-to-avif', 'png');
    const claimed = (await claimJob())!;
    const outputBytes = fixtureBytes('avif');
    const validOutput = completedOutputFor(claimed, outputBytes);

    // No stored object yet.
    const missingObject = await sendComplete(claimed, validOutput);
    expect(missingObject.status).toBe(422);
    expect((await errorBody(missingObject)).error.code).toBe('OUTPUT_INVALID');

    const attempts: Array<[string, Record<string, unknown>, number, string]> = [
      ['wrong object key', { ...validOutput, objectKey: 'tool-jobs/attacker/outputs/other.avif' }, 422, 'OUTPUT_INVALID'],
      ['wrong mime', { ...validOutput, mime: 'image/png' }, 422, 'OUTPUT_INVALID'],
      ['wrong ext', { ...validOutput, ext: 'png' }, 422, 'OUTPUT_INVALID'],
      ['zero width', { ...validOutput, width: 0 }, 422, 'OUTPUT_INVALID'],
      ['width above limit', { ...validOutput, width: 20_000 }, 422, 'OUTPUT_INVALID'],
      ['pixel count above limit', { ...validOutput, width: 10_000, height: 10_000 }, 422, 'OUTPUT_INVALID'],
      ['non-integer height', { ...validOutput, height: 16.5 }, 422, 'OUTPUT_INVALID'],
      ['oversized report', { ...validOutput, size: 101 * 1024 * 1024 }, 413, 'OUTPUT_TOO_LARGE'],
    ];
    for (const [label, output, status, code] of attempts) {
      const res = await sendComplete(claimed, output);
      expect(res.status, label).toBe(status);
      expect((await errorBody(res)).error.code, label).toBe(code);
    }

    await putStoredOutput(claimed, outputBytes);
    const sizeMismatch = await sendComplete(claimed, { ...validOutput, size: outputBytes.byteLength + 7 });
    expect(sizeMismatch.status).toBe(422);
    expect((await errorBody(sizeMismatch)).error.code).toBe('OUTPUT_INVALID');

    const zeroSize = await sendComplete(claimed, { ...validOutput, size: 0 });
    expect(zeroSize.status).toBe(422);

    const malformed = await sendComplete(claimed, { nope: true });
    expect(malformed.status).toBe(400);

    // Still leased, still reserved: no credit settlement or activity happened.
    const view = (await getJob(user, job.id)).body.job as JobView;
    expect(view).toMatchObject({ status: 'claimed', credits: { state: 'reserved', charged: 10 } });
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(90);
    expect(await h.store.getDoc(`users/${user.uid}/tool_activity/${job.id}`)).toBeNull();

    // After all those rejections the real completion still succeeds.
    const ok = await sendComplete(claimed, validOutput);
    expect(ok.status).toBe(200);
    const succeeded = (await getJob(user, job.id)).body.job as JobView;
    expect(succeeded).toMatchObject({ status: 'succeeded', credits: { state: 'settled' } });
  });

  it('completes zero-charge unlimited jobs without touching the wallet', async () => {
    const admin = await registerUser({ role: 'admin', dailyCredits: 5, purchasedCredits: 0 });
    const job = await createJob(admin, 'avif-to-png', 'avif');
    expect(job.credits).toEqual({ cost: 10, charged: 0, walletSource: 'unlimited', state: 'none', refunded: false });
    const claimed = (await claimJob())!;
    await completeWithFixtureOutput(claimed, 'png');

    const view = (await getJob(admin, job.id)).body.job as JobView;
    expect(view.credits).toEqual({ cost: 10, charged: 0, walletSource: 'unlimited', state: 'none', refunded: false });
    const activity = await h.store.getDoc<any>(`users/${admin.uid}/tool_activity/${job.id}`);
    expect(activity?.data).toMatchObject({ status: 'completed', creditsUsed: 0, walletSource: 'unlimited', xpEarned: 5 });
    expect((await h.store.getDoc<any>(`users/${admin.uid}`))?.data).toMatchObject({ dailyCredits: 5, purchasedCredits: 0 });
  });
});

describe('failure, retry, refund, cancel, and expiry', () => {
  it('requeues retryable failures with backoff, then refunds once attempts are exhausted', async () => {
    const user = await registerUser({ dailyCredits: 100 });
    const job = await createJob(user, 'tiff-to-jpg', 'tiff');

    // First attempt fails with a retryable processor error.
    const first = (await claimJob())!;
    const failRes = await sendFail(first, { code: 'PROCESSOR_UNAVAILABLE', message: 'input storage 503', retryable: true });
    expect(failRes.status).toBe(200);
    expect(await readJson(failRes)).toMatchObject({
      ok: true,
      jobId: job.id,
      status: 'queued',
      retryScheduled: true,
      refunded: false,
      attempts: 1,
    });

    let view = (await getJob(user, job.id)).body.job as JobView;
    expect(view).toMatchObject({ status: 'queued', stage: 'requeued', attempts: 1, credits: { state: 'reserved', charged: 10 } });
    const storedAfterRetry = await h.store.getDoc<any>(`tool_jobs/${job.id}`);
    expect(storedAfterRetry?.data.lastError).toMatchObject({ code: 'PROCESSOR_UNAVAILABLE', retryable: true });
    expect(storedAfterRetry?.data.leaseId).toBeNull();
    expect((await h.store.getDoc<any>(`tool_queue/${job.id}`))?.data.availableAtMs).toBe(h.now() + 1000);

    // Backoff: not claimable until 1 s passes.
    expect(await claimJob()).toBeNull();
    h.advance(999);
    expect(await claimJob()).toBeNull();
    h.advance(1);
    const second = (await claimJob())!;
    expect(second.attempt).toBe(2);
    expect(second.maxAttempts).toBe(2);

    // Second retryable failure exhausts attempts -> terminal failure + full refund.
    const finalFail = await sendFail(second, { code: 'TOOL_TIMEOUT', message: 'timed out', retryable: true });
    expect(finalFail.status).toBe(200);
    expect(await readJson(finalFail)).toMatchObject({
      ok: true,
      jobId: job.id,
      status: 'failed',
      retryScheduled: false,
      refunded: true,
      attempts: 2,
    });

    view = (await getJob(user, job.id)).body.job as JobView;
    expect(view).toMatchObject({
      status: 'failed',
      stage: 'failed',
      error: { code: 'TOOL_TIMEOUT', message: 'timed out' },
      credits: { cost: 10, charged: 10, walletSource: 'daily', state: 'refunded', refunded: true },
    });
    expect(await h.store.getDoc(`tool_queue/${job.id}`)).toBeNull();
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data).toMatchObject({ dailyCredits: 100, purchasedCredits: 0 });
    const refundLedger = await h.store.getDoc<any>(`users/${user.uid}/credit_ledger/refund_${job.id}`);
    expect(refundLedger?.data).toMatchObject({
      type: 'refund',
      walletSource: 'daily',
      amountDelta: 10,
      dailyDelta: 10,
      purchasedDelta: 0,
      balanceAfterDaily: 100,
      referenceId: job.id,
    });
    expect(refundLedger?.data.note).toContain('timed out');
    const activity = await h.store.getDoc<any>(`users/${user.uid}/tool_activity/${job.id}`);
    expect(activity?.data).toMatchObject({ status: 'refunded', creditsUsed: 10, xpEarned: 0 });
    expect((await h.store.getDoc<any>(`tool_user_state/${user.uid}`))?.data.activeJobs).toEqual([]);

    // Terminal jobs are gone from the queue and can never be re-claimed.
    expect(await claimJob()).toBeNull();
  });

  it('fails fast without retry for non-retryable errors and refunds immediately', async () => {
    const user = await registerUser({ dailyCredits: 100 });
    const job = await createJob(user, 'jpg-to-avif', 'jpg');
    const claimed = (await claimJob())!;

    const res = await sendFail(claimed, { code: 'INVALID_FILE_TYPE', message: 'File content is not a valid JPG image.', retryable: false });
    expect(res.status).toBe(200);
    expect(await readJson(res)).toMatchObject({ status: 'failed', retryScheduled: false, refunded: true, attempts: 1 });

    const view = (await getJob(user, job.id)).body.job as JobView;
    expect(view).toMatchObject({
      status: 'failed',
      error: { code: 'INVALID_FILE_TYPE' },
      credits: { state: 'refunded', refunded: true },
    });
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(100);
    expect(await h.store.getDoc(`users/${user.uid}/credit_ledger/refund_${job.id}`)).not.toBeNull();
    expect((await h.store.getDoc<any>(`tool_user_state/${user.uid}`))?.data.activeJobs).toEqual([]);

    // No second attempt is possible.
    expect(await claimJob()).toBeNull();
  });

  it('sanitizes error codes/messages reported by the processor', async () => {
    const user = await registerUser();
    const job = await createJob(user, 'png-to-avif', 'png');
    const claimed = (await claimJob())!;
    const res = await sendFail(claimed, {
      code: 'bad code with spaces',
      message: 'boom\u0000\nhttps://storage.test/x?sig=secret ' + 'x'.repeat(400),
      retryable: false,
    });
    expect(res.status).toBe(200);
    const stored = await h.store.getDoc<any>(`tool_jobs/${job.id}`);
    expect(stored?.data.error.code).toBe('PROCESSOR_ERROR');
    expect(stored?.data.error.message.length).toBeLessThanOrEqual(200);
    expect(stored?.data.error.message).not.toContain('\u0000');

    const badShape = await h.request(
      `/internal/tools/jobs/${job.id}/fail`,
      jsonRequest({ attempt: 1, leaseId: 'lease_12345678', error: 'oops' }, { Authorization: `Bearer ${PROCESSOR_TOKEN}` }),
      { origin: null }
    );
    expect(badShape.status).toBe(400);
  });

  it('refunds purchased/mixed charges to purchased credits and daily charges with cap overflow', async () => {
    // Mixed charge: 4 daily + 6 purchased. After the charge the user buys/tops up daily credits near the cap.
    const mixed = await registerUser({ dailyCredits: 4, purchasedCredits: 20, dailyCap: 100 });
    const mixedJob = await createJob(mixed, 'png-to-avif', 'png');
    await h.store.setDoc(`users/${mixed.uid}`, {
      ...(await h.store.getDoc<any>(`users/${mixed.uid}`))!.data,
      dailyCredits: 98,
      purchasedCredits: 14,
      dailyCap: 100,
    });
    const mixedClaimed = (await claimJob())!;
    expect((await sendFail(mixedClaimed, { code: 'INVALID_INPUT', message: 'corrupt', retryable: false })).status).toBe(200);
    const mixedWallet = await h.store.getDoc<any>(`users/${mixed.uid}`);
    expect(mixedWallet?.data).toMatchObject({ dailyCredits: 98, purchasedCredits: 24 });
    const mixedRefund = await h.store.getDoc<any>(`users/${mixed.uid}/credit_ledger/refund_${mixedJob.id}`);
    expect(mixedRefund?.data).toMatchObject({ walletSource: 'purchased', dailyDelta: 0, purchasedDelta: 10 });

    // Daily charge with the wallet at the cap: daily refund overflows into purchased credits.
    const capped = await registerUser({ dailyCredits: 100, purchasedCredits: 0, dailyCap: 100 });
    const cappedJob = await createJob(capped, 'png-to-avif', 'png');
    expect((await h.store.getDoc<any>(`users/${capped.uid}`))?.data.dailyCredits).toBe(90);
    // Simulate a daily reset/refill to the cap while the job was queued.
    await h.store.setDoc(
      `users/${capped.uid}`,
      { ...(await h.store.getDoc<any>(`users/${capped.uid}`))!.data, dailyCredits: 97 }
    );
    const cappedClaimed = (await claimJob())!;
    expect((await sendFail(cappedClaimed, { code: 'INTERNAL_ERROR', message: 'crash', retryable: false })).status).toBe(200);
    const cappedWallet = await h.store.getDoc<any>(`users/${capped.uid}`);
    expect(cappedWallet?.data).toMatchObject({ dailyCredits: 100, purchasedCredits: 7 });
    const cappedRefund = await h.store.getDoc<any>(`users/${capped.uid}/credit_ledger/refund_${cappedJob.id}`);
    expect(cappedRefund?.data).toMatchObject({ walletSource: 'mixed', dailyDelta: 3, purchasedDelta: 7 });
  });

  it('cancels queued jobs with a full refund and is idempotent', async () => {
    const user = await registerUser({ dailyCredits: 100, purchasedCredits: 10 });
    const job = await createJob(user, 'avif-to-jpg', 'avif');
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(90);

    const cancel = await h.request(`/api/tools/jobs/${job.id}/cancel`, { method: 'POST' }, { token: user.token });
    expect(cancel.status).toBe(200);
    const body = await readJson(cancel);
    expect(body.job).toMatchObject({
      status: 'cancelled',
      stage: 'cancelled',
      error: { code: 'JOB_CANCELLED' },
      credits: { cost: 10, charged: 10, walletSource: 'daily', state: 'refunded', refunded: true },
    });

    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data).toMatchObject({ dailyCredits: 100, purchasedCredits: 10 });
    const refund = await h.store.getDoc<any>(`users/${user.uid}/credit_ledger/refund_${job.id}`);
    expect(refund?.data).toMatchObject({ type: 'refund', amountDelta: 10, referenceId: job.id });
    const activity = await h.store.getDoc<any>(`users/${user.uid}/tool_activity/${job.id}`);
    expect(activity?.data).toMatchObject({ status: 'refunded', creditsUsed: 10 });
    expect(await h.store.getDoc(`tool_queue/${job.id}`)).toBeNull();
    expect((await h.store.getDoc<any>(`tool_user_state/${user.uid}`))?.data.activeJobs).toEqual([]);

    // Cancelling again is a no-op (no second refund).
    const repeat = await h.request(`/api/tools/jobs/${job.id}/cancel`, { method: 'POST' }, { token: user.token });
    expect(repeat.status).toBe(200);
    expect((await readJson(repeat)).job.status).toBe('cancelled');
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(100);

    // Cancelled jobs are not claimable and cannot be downloaded.
    expect(await claimJob()).toBeNull();
    const download = await h.request(`/api/tools/jobs/${job.id}/download`, {}, { token: user.token });
    expect(download.status).toBe(409);
    expect((await errorBody(download)).error.code).toBe('JOB_NOT_READY');
  });

  it('cancels zero-charge jobs without writing a refund ledger entry', async () => {
    const admin = await registerUser({ role: 'moderator', dailyCredits: 0 });
    const job = await createJob(admin, 'tiff-to-jpg', 'tiff');
    const res = await h.request(`/api/tools/jobs/${job.id}/cancel`, { method: 'POST' }, { token: admin.token });
    expect(res.status).toBe(200);
    expect((await readJson(res)).job).toMatchObject({
      status: 'cancelled',
      credits: { charged: 0, walletSource: 'unlimited', state: 'none', refunded: false },
    });
    expect(await h.store.getDoc(`users/${admin.uid}/credit_ledger/refund_${job.id}`)).toBeNull();
    const activity = await h.store.getDoc<any>(`users/${admin.uid}/tool_activity/${job.id}`);
    expect(activity?.data).toMatchObject({ status: 'failed', creditsUsed: 0 });
  });

  it('finalizes and refunds jobs whose lease holder disappears and the job TTL expires', async () => {
    const user = await registerUser({ dailyCredits: 100 });
    const job = await createJob(user, 'png-to-avif', 'png');
    const claimed = (await claimJob())!;
    expect(claimed.attempt).toBe(1);

    // Processor dies without reporting; after lease expiry the retry is claimable, then expires the job TTL.
    h.advance(24 * 60 * 60 * 1000 + 1);
    expect(await claimJob()).toBeNull();

    const view = (await getJob(user, job.id)).body.job as JobView;
    expect(view).toMatchObject({
      status: 'failed',
      error: { code: 'JOB_TIMEOUT' },
      credits: { state: 'refunded', refunded: true },
    });
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(100);
    expect(await h.store.getDoc(`users/${user.uid}/credit_ledger/refund_${job.id}`)).not.toBeNull();
    expect((await h.store.getDoc<any>(`users/${user.uid}/tool_activity/${job.id}`))?.data.status).toBe('refunded');
    expect(await h.store.getDoc(`tool_queue/${job.id}`)).toBeNull();
    expect((await h.store.getDoc<any>(`tool_user_state/${user.uid}`))?.data.activeJobs).toEqual([]);
  });

  it('finalizes exhausted jobs at claim time when the last attempt also vanished', async () => {
    const user = await registerUser({ dailyCredits: 100 });
    const job = await createJob(user, 'png-to-avif', 'png');
    const first = (await claimJob())!;
    await sendFail(first, { code: 'PROCESSOR_UNAVAILABLE', message: 'transient', retryable: true });
    h.advance(1000);
    const second = (await claimJob())!;
    expect(second.attempt).toBe(2);

    // Second processor also disappears; lease expires and claim finalizes the exhausted job.
    h.advance(90_001);
    expect(await claimJob()).toBeNull();

    const view = (await getJob(user, job.id)).body.job as JobView;
    expect(view).toMatchObject({
      status: 'failed',
      attempts: 2,
      error: { code: 'TOOL_TIMEOUT' },
      credits: { state: 'refunded', refunded: true },
    });
    expect((await h.store.getDoc<any>(`users/${user.uid}`))?.data.dailyCredits).toBe(100);
    expect(await h.store.getDoc(`tool_queue/${job.id}`)).toBeNull();
  });

  it('does not claim jobs whose retry backoff has not elapsed yet', async () => {
    const user = await registerUser();
    await createJob(user, 'png-to-avif', 'png');
    const claimed = (await claimJob())!;
    await sendFail(claimed, { code: 'PROCESSOR_UNAVAILABLE', message: 'transient', retryable: true });
    expect(await claimJob()).toBeNull();
    h.advance(1000);
    expect((await claimJob())?.jobId).toBe(claimed.jobId);
  });
});

describe('ownership isolation', () => {
  it('hides jobs, downloads, and cancellation from other authenticated users', async () => {
    const owner = await registerUser({ dailyCredits: 100 });
    const intruder = await registerUser({ dailyCredits: 100 });

    const job = await createJob(owner, 'png-to-avif', 'png');

    const read = await h.request(`/api/tools/jobs/${job.id}`, {}, { token: intruder.token });
    expect(read.status).toBe(404);
    expect((await errorBody(read)).error.code).toBe('JOB_NOT_FOUND');

    const cancel = await h.request(`/api/tools/jobs/${job.id}/cancel`, { method: 'POST' }, { token: intruder.token });
    expect(cancel.status).toBe(404);
    expect((await errorBody(cancel)).error.code).toBe('JOB_NOT_FOUND');
    // The owner's job is untouched.
    expect((await getJob(owner, job.id)).body.job.status).toBe('queued');

    const claimed = (await claimJob())!;
    await completeWithFixtureOutput(claimed, 'avif');

    const download = await h.request(`/api/tools/jobs/${job.id}/download`, {}, { token: intruder.token });
    expect(download.status).toBe(404);
    expect((await errorBody(download)).error.code).toBe('JOB_NOT_FOUND');

    // Malformed job ids do not leak whether a job exists.
    const invalidId = await h.request('/api/tools/jobs/..%2Fetc', {}, { token: intruder.token });
    expect([400, 404]).toContain(invalidId.status);

    // The owner is unaffected.
    expect((await h.request(`/api/tools/jobs/${job.id}`, {}, { token: owner.token })).status).toBe(200);
    expect((await h.request(`/api/tools/jobs/${job.id}/download`, {}, { token: owner.token })).status).toBe(200);
  });
});

describe('configuration guards', () => {
  it('refuses to boot the tools platform in production without R2 and Firestore', async () => {
    const production = await createHarness({
      env: { APP_ENV: 'production', TOOLS_STORAGE_MODE: 'local', TOOLS_LOCAL_STORAGE_SECRET: 'x' },
    });
    const res = await production.request('/api/tools', {}, { origin: null });
    expect(res.status).toBe(503);
    expect((await errorBody(res)).error.code).toBe('TOOLS_MISCONFIGURED');

    const missingR2 = await createHarness({
      env: { APP_ENV: 'production', TOOLS_STORAGE_MODE: 'r2', TOOLS_STORE_MODE: 'memory' },
    });
    const res2 = await missingR2.request('/api/tools', {}, { origin: null });
    expect(res2.status).toBe(503);
    expect((await errorBody(res2)).error.code).toBe('TOOLS_MISCONFIGURED');
  });

  it('serves signed URLs from TOOLS_PUBLIC_BASE_URL when configured behind a proxy', async () => {
    const proxied = await createHarness({ env: { TOOLS_PUBLIC_BASE_URL: 'https://api.nyrven.example/' } });
    const uid = 'user_proxy';
    await proxied.seedUser(uid);
    const token = await proxied.tokenFor(uid);
    const bytes = fixtureBytes('png');
    const created = await proxied.request(
      '/api/tools/uploads',
      jsonRequest({ toolId: 'png-to-avif', files: [{ name: 'a.png', size: bytes.byteLength, mime: 'image/png' }] }),
      { token }
    );
    const session = (await readJson(created)).uploads[0];
    expect(session.url.startsWith('https://api.nyrven.example/api/tools/local-storage/')).toBe(true);
  });
});
