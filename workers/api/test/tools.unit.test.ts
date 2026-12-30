import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TOOL_DEFINITIONS,
  getToolDefinition,
  normalizeImageSettings,
} from '@nyrven/tools-contract';
import {
  assertUserCanProcess,
  computeCreditDeduction,
  computeCreditRefund,
  isUnlimitedUser,
} from '../src/tools/credits';
import { ToolsError } from '../src/tools/errors';
import {
  listResolvedTools,
  requireAvailableTool,
  resolveToolCatalogEntry,
} from '../src/tools/catalog';
import { loadToolsConfig } from '../src/tools/config';
import { MemoryDocStore } from '../src/tools/store/memory';
import { StorePreconditionError } from '../src/tools/store/types';
import {
  FirestoreRestStore,
  decodeFirestoreFields,
  decodeFirestoreValue,
  encodeFirestoreFields,
  encodeFirestoreValue,
} from '../src/tools/store/firestoreRest';
import {
  LocalObjectStorage,
  decodeObjectKeyPath,
  encodeObjectKeyPath,
  isValidObjectKey,
  signLocalStorageRequest,
  verifyLocalStorageRequest,
} from '../src/tools/storage/local';
import { R2ObjectStorage } from '../src/tools/storage/r2';
import { parseAllowedOrigins, resolveCorsOrigin } from '../src/middleware/cors';
import {
  validateIdempotencyKey,
  validateJobRequest,
  validateUploadRequest,
  sanitizeInputName,
  buildOutputFilename,
  stableStringify,
} from '../src/tools/validation';
import type { ToolJobDoc, UserProfileDoc } from '../src/tools/types';
import type { Env } from '../src/types/env';

function expectToolsError(fn: () => unknown, code: string, status?: number): ToolsError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ToolsError);
    const toolsError = error as ToolsError;
    expect(toolsError.code).toBe(code);
    if (status !== undefined) expect(toolsError.status).toBe(status);
    return toolsError;
  }
  throw new Error(`Expected ToolsError ${code} but nothing was thrown.`);
}

function baseUser(overrides: Partial<UserProfileDoc> = {}): UserProfileDoc {
  return {
    uid: 'user-credit',
    role: 'user',
    status: 'active',
    tier: 1,
    dailyCredits: 100,
    dailyCap: 1000,
    purchasedCredits: 0,
    ...overrides,
  };
}

const NOW = Date.parse('2026-12-29T12:00:00.000Z');

describe('credit reservation and refund policy', () => {
  function deduct(user: UserProfileDoc, cost = 10, jobId = 'job_12345678') {
    return computeCreditDeduction({
      uid: user.uid ?? 'user-credit',
      user,
      cost,
      jobId,
      toolId: 'png-to-avif',
      toolName: 'PNG to AVIF',
      subtitle: 'PNG to AVIF image conversion',
      nowMs: NOW,
    });
  }

  it('charges daily credits first and writes a spend ledger entry', () => {
    const result = deduct(baseUser({ dailyCredits: 100, purchasedCredits: 50 }));
    expect(result).toMatchObject({
      unlimited: false,
      cost: 10,
      charged: 10,
      walletSource: 'daily',
      dailyUsed: 10,
      purchasedUsed: 0,
      nextDaily: 90,
      nextPurchased: 50,
    });
    expect(result.ledgerEntry).toMatchObject({
      id: 'spend_job_12345678',
      type: 'spend',
      walletSource: 'daily',
      toolId: 'png-to-avif',
      amountDelta: -10,
      dailyDelta: -10,
      purchasedDelta: 0,
      balanceAfterDaily: 90,
      balanceAfterPurchased: 50,
      referenceId: 'job_12345678',
    });
    expect(result.ledgerEntry?.createdAt).toBeInstanceOf(Date);
    expect(result.ledgerEntry?.createdAt.toISOString()).toBe('2026-12-29T12:00:00.000Z');
  });

  it('splits a deduction across daily and purchased credits (mixed wallet source)', () => {
    const result = deduct(baseUser({ dailyCredits: 4, purchasedCredits: 20 }));
    expect(result).toMatchObject({
      charged: 10,
      walletSource: 'mixed',
      dailyUsed: 4,
      purchasedUsed: 6,
      nextDaily: 0,
      nextPurchased: 14,
    });
    expect(result.ledgerEntry).toMatchObject({
      walletSource: 'mixed',
      dailyDelta: -4,
      purchasedDelta: -6,
    });
  });

  it('charges purchased credits only when the daily wallet is empty', () => {
    const result = deduct(baseUser({ dailyCredits: 0, purchasedCredits: 25 }));
    expect(result).toMatchObject({
      walletSource: 'purchased',
      dailyUsed: 0,
      purchasedUsed: 10,
      nextDaily: 0,
      nextPurchased: 15,
    });
  });

  it('rejects insufficient balances with 402 INSUFFICIENT_CREDITS', () => {
    const error = expectToolsError(
      () => deduct(baseUser({ dailyCredits: 3, purchasedCredits: 4 })),
      'INSUFFICIENT_CREDITS',
      402
    );
    expect(error.message).toContain('10 credits');
    expect(error.message).toContain('balance is 7');
  });

  it('never charges admins, moderators, or tier 10+ accounts and writes no ledger entry', () => {
    for (const user of [
      baseUser({ role: 'admin' }),
      baseUser({ role: 'Moderator' }),
      baseUser({ tier: 10 }),
      baseUser({ tier: 42 }),
    ]) {
      expect(isUnlimitedUser(user)).toBe(true);
      const result = deduct(user);
      expect(result).toMatchObject({
        unlimited: true,
        cost: 10,
        charged: 0,
        walletSource: 'unlimited',
        nextDaily: 100,
        nextPurchased: 0,
        ledgerEntry: null,
      });
    }
    expect(isUnlimitedUser(baseUser({ tier: 9 }))).toBe(false);
    expect(isUnlimitedUser(baseUser({ role: 'user', tier: 9 }))).toBe(false);
  });

  it('handles zero-cost tools without a ledger entry', () => {
    const result = deduct(baseUser(), 0);
    expect(result).toMatchObject({ charged: 0, ledgerEntry: null, nextDaily: 100 });
  });

  it('blocks missing profiles (404) and restricted accounts (403)', () => {
    expectToolsError(() => assertUserCanProcess(null), 'USER_PROFILE_NOT_FOUND', 404);
    expectToolsError(
      () => assertUserCanProcess(baseUser({ status: 'suspended' })),
      'ACCOUNT_RESTRICTED',
      403
    );
    expect(assertUserCanProcess(baseUser()).status).toBe('active');
  });

  function jobFor(charged: number, walletSource: ToolJobDoc['credit']['walletSource']): ToolJobDoc {
    return {
      id: 'job_12345678',
      uid: 'user-credit',
      toolId: 'png-to-avif',
      toolName: 'PNG to AVIF',
      credit: {
        cost: charged,
        charged,
        walletSource,
        dailyUsed: 0,
        purchasedUsed: 0,
        ledgerId: charged > 0 ? 'spend_job_12345678' : null,
        state: charged > 0 ? 'reserved' : 'none',
      },
    } as ToolJobDoc;
  }

  it('refunds daily charges back into daily credits up to the daily cap', () => {
    const refund = computeCreditRefund({
      user: baseUser({ dailyCredits: 90, dailyCap: 100, purchasedCredits: 5 }),
      job: jobFor(10, 'daily'),
      reason: 'Processing failed',
      nowMs: NOW,
    });
    expect(refund).toMatchObject({
      amount: 10,
      walletSource: 'daily',
      dailyDelta: 10,
      purchasedDelta: 0,
      nextDaily: 100,
      nextPurchased: 5,
    });
    expect(refund?.ledgerEntry).toMatchObject({
      id: 'refund_job_12345678',
      type: 'refund',
      walletSource: 'daily',
      amountDelta: 10,
      dailyDelta: 10,
      purchasedDelta: 0,
      balanceAfterDaily: 100,
      balanceAfterPurchased: 5,
      referenceId: 'job_12345678',
      note: 'Processing failed',
    });
    expect(refund?.ledgerEntry.createdAt).toBeInstanceOf(Date);
  });

  it('routes overflow above the daily cap to purchased credits', () => {
    const overflow = computeCreditRefund({
      user: baseUser({ dailyCredits: 995, dailyCap: 1000, purchasedCredits: 0 }),
      job: jobFor(10, 'daily'),
      reason: 'Cancelled',
      nowMs: NOW,
    });
    expect(overflow).toMatchObject({
      amount: 10,
      walletSource: 'mixed',
      dailyDelta: 5,
      purchasedDelta: 5,
      nextDaily: 1000,
      nextPurchased: 5,
    });
    expect(overflow?.ledgerEntry.walletSource).toBe('mixed');
  });

  it('refunds purchased and mixed charges fully into purchased credits', () => {
    for (const source of ['purchased', 'mixed'] as const) {
      const refund = computeCreditRefund({
        user: baseUser({ dailyCredits: 50, dailyCap: 1000, purchasedCredits: 10 }),
        job: jobFor(10, source),
        reason: 'Failed',
        nowMs: NOW,
      });
      expect(refund).toMatchObject({
        amount: 10,
        walletSource: 'purchased',
        dailyDelta: 0,
        purchasedDelta: 10,
        nextDaily: 50,
        nextPurchased: 20,
      });
    }
  });

  it('returns null when nothing was charged', () => {
    expect(
      computeCreditRefund({
        user: baseUser(),
        job: jobFor(0, 'unlimited'),
        reason: 'Failed',
        nowMs: NOW,
      })
    ).toBeNull();
  });
});

describe('request validation', () => {
  const definition = getToolDefinition('png-to-avif')!;

  it('validates upload requests: single file, allowed MIME, positive size, size cap', () => {
    const ok = validateUploadRequest(
      { toolId: 'png-to-avif', files: [{ name: 'C:\\fakepath\\photo.png', size: 1234, mime: 'IMAGE/PNG; charset=x' }] },
      definition
    );
    expect(ok).toEqual({ toolId: 'png-to-avif', files: [{ name: 'photo.png', size: 1234, mime: 'image/png' }] });

    expectToolsError(
      () => validateUploadRequest({ toolId: 'png-to-avif', files: [] }, definition),
      'INVALID_REQUEST',
      400
    );
    expectToolsError(
      () =>
        validateUploadRequest(
          { toolId: 'png-to-avif', files: [{ name: 'a.png', size: 10, mime: 'image/png' }, { name: 'b.png', size: 10, mime: 'image/png' }] },
          definition
        ),
      'INVALID_REQUEST',
      400
    );
    expectToolsError(
      () => validateUploadRequest({ toolId: 'png-to-avif', files: [{ name: 'a.jpg', size: 10, mime: 'image/jpeg' }] }, definition),
      'INVALID_FILE_TYPE',
      415
    );
    expectToolsError(
      () => validateUploadRequest({ toolId: 'png-to-avif', files: [{ name: 'a.png', size: 0, mime: 'image/png' }] }, definition),
      'INVALID_REQUEST',
      400
    );
    expectToolsError(
      () => validateUploadRequest({ toolId: 'png-to-avif', files: [{ name: 'a.png', size: 51 * 1024 * 1024, mime: 'image/png' }] }, definition),
      'PAYLOAD_TOO_LARGE',
      413
    );
    expectToolsError(
      () => validateUploadRequest({ toolId: 'png-to-avif', files: [{ name: '..', size: 10, mime: 'image/png' }] }, definition),
      'INVALID_REQUEST',
      400
    );
    // application/octet-stream is accepted and replaced by the tool's canonical type later.
    expect(
      validateUploadRequest({ toolId: 'png-to-avif', files: [{ name: 'a.bin', size: 10, mime: 'application/octet-stream' }] }, definition).files[0].mime
    ).toBe('application/octet-stream');
  });

  it('validates job requests and idempotency keys', () => {
    expect(validateJobRequest({ toolId: 'png-to-avif', uploads: [{ uploadId: 'upload_12345678' }], settings: {} })).toEqual({
      toolId: 'png-to-avif',
      uploadIds: ['upload_12345678'],
      settings: {},
    });
    expectToolsError(
      () => validateJobRequest({ toolId: 'png-to-avif', uploads: [], settings: {} }),
      'INVALID_REQUEST',
      400
    );
    expectToolsError(
      () =>
        validateJobRequest({
          toolId: 'png-to-avif',
          uploads: [{ uploadId: 'upload_12345678' }, { uploadId: 'upload_87654321' }],
          settings: {},
        }),
      'INVALID_REQUEST',
      400
    );
    expectToolsError(
      () => validateJobRequest({ toolId: 'png-to-avif', uploads: [{ uploadId: 'upload_12345678' }] }),
      'INVALID_SETTINGS',
      400
    );

    expectToolsError(() => validateIdempotencyKey(null), 'IDEMPOTENCY_KEY_REQUIRED', 400);
    expectToolsError(() => validateIdempotencyKey('   '), 'IDEMPOTENCY_KEY_REQUIRED', 400);
    expectToolsError(() => validateIdempotencyKey('short'), 'INVALID_REQUEST', 400);
    expectToolsError(() => validateIdempotencyKey('has spaces in it'), 'INVALID_REQUEST', 400);
    expect(validateIdempotencyKey('  valid-key_123:abc.def  ')).toBe('valid-key_123:abc.def');
  });

  it('sanitizes file names, builds safe output names, and hashes stably', () => {
    expect(sanitizeInputName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeInputName('photo<>:"|?.png')).toBe('photo______.png');
    expect(buildOutputFilename({ originalName: 'My Photo (1).PNG', suffix: '-min', ext: 'avif' })).toBe('My-Photo-1-min.avif');
    expect(buildOutputFilename({ originalName: 'фото.png', suffix: '', ext: 'jpg' })).toBe('output.jpg');
    expect(buildOutputFilename({ originalName: 'a.png', suffix: '-../x', ext: 'png' })).toBe('a-..x.png');
    expect(stableStringify({ b: 1, a: [2, { d: 4, c: 3 }] })).toBe('{"a":[2,{"c":3,"d":4}],"b":1}');
  });

  it('normalizes image settings strictly against the allowlist', () => {
    const defaults = normalizeImageSettings('png-to-avif', {});
    expect(defaults.ok).toBe(true);
    if (defaults.ok) {
      expect(defaults.settings).toMatchObject({ quality: 86, fit: 'max', autoOrient: true, stripMetadata: true, progressive: false });
      expect(Object.keys(defaults.settings)).toHaveLength(16);
    }

    const jpgDefaults = normalizeImageSettings('avif-to-jpg', {});
    expect(jpgDefaults.ok && jpgDefaults.settings.progressive).toBe(true);

    const custom = normalizeImageSettings('tiff-to-png', {
      width: '800',
      height: '',
      fit: 'pad',
      background: '#ff00aa',
      density: 300,
      filenameSuffix: '-web',
      progressive: false,
    });
    expect(custom.ok).toBe(true);
    if (custom.ok) {
      expect(custom.settings).toMatchObject({
        width: 800,
        height: null,
        fit: 'pad',
        background: '#FF00AA',
        density: 300,
        filenameSuffix: '-web',
        progressive: false,
      });
    }

    const unknown = normalizeImageSettings('png-to-avif', { bogus: true });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.issues[0]).toMatchObject({ field: 'bogus' });

    for (const bad of [
      { width: 0 },
      { width: 10_001 },
      { width: 12.5 },
      { quality: 101 },
      { quality: 0 },
      { density: 100 },
      { fit: 'stretch' },
      { colorSpace: 'cmyk' },
      { background: 'red' },
      { rotate: 45 },
      { filenameSuffix: '../evil' },
      { filenameSuffix: 'x'.repeat(41) },
      { sharpen: 'yes' },
    ]) {
      expect(normalizeImageSettings('png-to-avif', bad).ok, JSON.stringify(bad)).toBe(false);
    }
    expect(normalizeImageSettings('not-a-tool', {}).ok).toBe(false);
    expect(normalizeImageSettings('png-to-avif', null).ok).toBe(false);
  });
});

describe('server tool catalog resolution', () => {
  it('falls back to contract defaults when no catalog document exists', async () => {
    const store = new MemoryDocStore();
    const resolved = await resolveToolCatalogEntry(store, 'png-to-avif');
    expect(resolved).toMatchObject({ availability: 'AVAILABLE', available: true, cost: 10, xpReward: 5 });

    const all = await listResolvedTools(store);
    expect(all.map((tool) => tool.definition.toolId)).toEqual(TOOL_DEFINITIONS.map((tool) => tool.toolId));
    expect(all.every((tool) => tool.available)).toBe(true);
  });

  it('applies catalog overrides from payloadJson and enforces availability', async () => {
    const store = new MemoryDocStore();
    await store.setDoc('app_config/tools_catalog', {
      payloadJson: JSON.stringify({
        tools: [
          { slug: 'png-to-avif', name: 'PNG → AVIF Pro', availability: 'AVAILABLE', creditCost: 25, xpReward: 7 },
          { slug: 'jpg-to-avif', availability: 'COMING_SOON' },
          { slug: 'avif-to-png', availability: 'MAINTENANCE' },
          { slug: 'avif-to-jpg', availability: 'something-odd' },
          { slug: 'tiff-to-png', creditCost: -5, xpReward: 'abc', name: '  ' },
        ],
      }),
    });

    const available = await resolveToolCatalogEntry(store, 'png-to-avif');
    expect(available).toMatchObject({ name: 'PNG → AVIF Pro', cost: 25, xpReward: 7, available: true });

    const comingSoon = await resolveToolCatalogEntry(store, 'jpg-to-avif');
    expect(comingSoon).toMatchObject({ availability: 'COMING_SOON', available: false, cost: 10, xpReward: 5 });
    await expect(requireAvailableTool(store, 'jpg-to-avif')).rejects.toMatchObject({
      code: 'TOOL_NOT_AVAILABLE',
      status: 404,
    });

    const maintenance = await resolveToolCatalogEntry(store, 'avif-to-png');
    expect(maintenance.available).toBe(false);
    await expect(requireAvailableTool(store, 'avif-to-png')).rejects.toMatchObject({
      code: 'TOOL_NOT_AVAILABLE',
      status: 503,
    });

    // Unknown/invalid availability is treated as COMING_SOON, never available.
    const odd = await resolveToolCatalogEntry(store, 'avif-to-jpg');
    expect(odd).toMatchObject({ availability: 'COMING_SOON', available: false });

    // Invalid numeric/name overrides fall back to contract defaults, but an
    // entry without a valid availability is never treated as available.
    const fallback = await resolveToolCatalogEntry(store, 'tiff-to-png');
    expect(fallback).toMatchObject({
      name: 'TIFF to PNG',
      cost: 10,
      xpReward: 5,
      availability: 'COMING_SOON',
      available: false,
    });

    await expect(resolveToolCatalogEntry(store, 'not-registered')).rejects.toMatchObject({
      code: 'TOOL_NOT_AVAILABLE',
      status: 404,
    });
  });

  it('rejects catalog entries for tools outside the Phase 1 registry', async () => {
    const store = new MemoryDocStore();
    await expect(resolveToolCatalogEntry(store, 'pdf-to-word')).rejects.toMatchObject({
      code: 'TOOL_NOT_AVAILABLE',
      status: 404,
    });
  });

  it('handles raw tools arrays and corrupt payloadJson safely', async () => {
    const store = new MemoryDocStore();
    await store.setDoc('app_config/tools_catalog', { tools: [{ slug: 'tiff-to-jpg', availability: 'MAINTENANCE' }] });
    expect((await resolveToolCatalogEntry(store, 'tiff-to-jpg')).available).toBe(false);

    await store.setDoc('app_config/tools_catalog', { payloadJson: '{not json' });
    expect((await resolveToolCatalogEntry(store, 'tiff-to-jpg')).available).toBe(true);
  });
});

describe('MemoryDocStore', () => {
  it('applies create/update/delete atomically with preconditions and field masks', async () => {
    const store = new MemoryDocStore();
    await store.runTransaction(async (tx) => {
      tx.create('users/a', { dailyCredits: 100, purchasedCredits: 0, note: 'keep' });
    });

    await store.runTransaction(async (tx) => {
      const user = await tx.get<{ dailyCredits: number; purchasedCredits: number; note: string }>('users/a');
      expect(user).toEqual({ dailyCredits: 100, purchasedCredits: 0, note: 'keep' });
      tx.update('users/a', { dailyCredits: 90, purchasedCredits: 5, updatedAt: new Date(NOW) }, ['dailyCredits', 'updatedAt']);
    });
    const after = await store.getDoc<Record<string, unknown>>('users/a');
    expect(after?.data).toMatchObject({ dailyCredits: 90, purchasedCredits: 0, note: 'keep' });
    expect(after?.data.updatedAt).toBeInstanceOf(Date);

    await expect(store.runTransaction(async (tx) => tx.create('users/a', { x: 1 }))).rejects.toBeInstanceOf(
      StorePreconditionError
    );
    await expect(store.runTransaction(async (tx) => tx.update('users/missing', { x: 1 }))).rejects.toBeInstanceOf(
      StorePreconditionError
    );

    // A failed precondition must not partially apply earlier writes.
    await expect(
      store.runTransaction(async (tx) => {
        tx.create('users/b', { x: 1 });
        tx.update('users/missing', { x: 2 });
      })
    ).rejects.toBeInstanceOf(StorePreconditionError);
    expect(await store.getDoc('users/b')).toBeNull();

    await store.runTransaction(async (tx) => {
      tx.delete('users/a');
      tx.delete('users/never-existed');
    });
    expect(await store.getDoc('users/a')).toBeNull();
  });

  it('forbids reads after writes inside a transaction', async () => {
    const store = new MemoryDocStore();
    await expect(
      store.runTransaction(async (tx) => {
        tx.create('a/b', { x: 1 });
        await tx.get('a/b');
      })
    ).rejects.toThrow('reads must happen before writes');
    expect(await store.getDoc('a/b')).toBeNull();
  });

  it('retries a transaction when a document changes between read and commit', async () => {
    const store = new MemoryDocStore();
    await store.setDoc('counters/c', { value: 0 });
    let runs = 0;
    const result = await store.runTransaction(async (tx) => {
      runs += 1;
      const current = await tx.get<{ value: number }>('counters/c');
      if (runs === 1) {
        // Simulate another isolate writing while this transaction is open.
        await store.setDoc('counters/c', { value: 100 });
      }
      const next = (current?.value ?? 0) + 1;
      tx.update('counters/c', { value: next });
      return next;
    });
    expect(runs).toBe(2);
    expect(result).toBe(101);
    expect((await store.getDoc<{ value: number }>('counters/c'))?.data.value).toBe(101);
  });

  it('returns only due queue entries ordered by availability', async () => {
    const store = new MemoryDocStore();
    await store.setDoc('tool_queue/job_c', { availableAtMs: 300 });
    await store.setDoc('tool_queue/job_a', { availableAtMs: 100 });
    await store.setDoc('tool_queue/job_b', { availableAtMs: 100 });
    await store.setDoc('other/job_x', { availableAtMs: 1 });

    expect((await store.queryDueQueue(200, 10)).map((row) => row.id)).toEqual(['job_a', 'job_b']);
    expect((await store.queryDueQueue(100, 1)).map((row) => row.id)).toEqual(['job_a']);
    expect((await store.queryDueQueue(1000, 10)).map((row) => row.id)).toEqual(['job_a', 'job_b', 'job_c']);
    expect(await store.queryDueQueue(50, 10)).toEqual([]);
  });

  it('clones stored values so external mutation cannot corrupt state', async () => {
    const store = new MemoryDocStore();
    const original = { nested: { list: [1, 2] } };
    await store.setDoc('x/y', original);
    original.nested.list.push(3);
    const stored = await store.getDoc<typeof original>('x/y');
    expect(stored?.data.nested.list).toEqual([1, 2]);
    stored!.data.nested.list.push(9);
    expect((await store.getDoc<typeof original>('x/y'))?.data.nested.list).toEqual([1, 2]);
  });
});

function toPem(der: ArrayBuffer, label: string): string {
  const base64 = Buffer.from(der).toString('base64');
  const lines = base64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

async function makeServiceAccount() {
  const pair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;
  const der = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
  return {
    client_email: 'tools-test@nyrven-test.iam.gserviceaccount.com',
    private_key: toPem(der, 'PRIVATE KEY'),
    project_id: 'test-project',
  };
}

const FIRESTORE_PREFIX =
  'https://firestore.googleapis.com/v1/projects/test-project/databases/(default)/documents/';

interface MockWrite {
  update?: { name: string; fields: Record<string, unknown> };
  updateMask?: { fieldPaths: string[] };
  delete?: string;
  currentDocument?: { exists?: boolean };
}

function createFirestoreMock(options: { abortCommits?: number } = {}) {
  const docs = new Map<string, Record<string, unknown>>();
  const openTransactions = new Set<string>();
  let txSeq = 0;
  let commitsToAbort = options.abortCommits ?? 0;
  const calls: Array<{ url: string; method: string; body: any; authorization: string | null }> = [];

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const pathFromName = (name: string) => name.replace(/^projects\/[^/]+\/databases\/[^/]+\/documents\//, '');

  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const rawBody = typeof init?.body === 'string' ? init.body : null;
    const body = rawBody ? JSON.parse(rawBody) : null;
    const headers = new Headers(init?.headers);
    calls.push({ url, method, body, authorization: headers.get('Authorization') });

    if (url === 'https://oauth2.googleapis.com/token') {
      return json({ access_token: 'mock-access-token', expires_in: 3600, token_type: 'Bearer' });
    }
    if (url.endsWith(':beginTransaction')) {
      txSeq += 1;
      const transaction = `tx-${txSeq}`;
      openTransactions.add(transaction);
      return json({ transaction });
    }
    if (url.endsWith(':rollback')) {
      openTransactions.delete(body.transaction);
      return json({});
    }
    if (url.endsWith(':batchGet')) {
      if (!openTransactions.has(body.transaction)) {
        return json({ error: { status: 'NOT_FOUND', message: 'Transaction not found.' } }, 404);
      }
      const lines = (body.documents as string[]).map((name) => {
        const path = pathFromName(name);
        if (!docs.has(path)) return JSON.stringify({ missing: name });
        return JSON.stringify({
          found: {
            name,
            fields: encodeFirestoreFields(docs.get(path)!),
            updateTime: '2026-12-29T12:00:00.000000Z',
          },
        });
      });
      return new Response(lines.join('\n'), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.endsWith(':commit')) {
      const transaction = body.transaction as string;
      if (!openTransactions.has(transaction)) {
        return json({ error: { status: 'NOT_FOUND', message: 'Transaction not found.' } }, 404);
      }
      const simulated = new Map<string, Record<string, unknown> | null>();
      const current = (path: string) => (simulated.has(path) ? simulated.get(path)! : docs.get(path) ?? null);
      for (const write of body.writes as MockWrite[]) {
        if (write.update) {
          const path = pathFromName(write.update.name);
          const existing = current(path);
          if (write.currentDocument?.exists === false && existing) {
            return json({ error: { status: 'ALREADY_EXISTS', message: 'Document already exists.' } }, 409);
          }
          if (write.currentDocument?.exists === true && !existing) {
            return json(
              { error: { status: 'NOT_FOUND', message: 'No document to update in the transaction.' } },
              404
            );
          }
          const incoming = decodeFirestoreFields(write.update.fields);
          if (write.updateMask?.fieldPaths?.length) {
            const merged = { ...(existing ?? {}) };
            for (const field of write.updateMask.fieldPaths) merged[field] = incoming[field];
            simulated.set(path, merged);
          } else {
            simulated.set(path, incoming);
          }
        } else if (write.delete) {
          const path = pathFromName(write.delete);
          if (write.currentDocument?.exists === true && !current(path)) {
            return json(
              { error: { status: 'NOT_FOUND', message: 'No document to delete in the transaction.' } },
              404
            );
          }
          simulated.set(path, null);
        }
      }
      if (commitsToAbort > 0) {
        commitsToAbort -= 1;
        openTransactions.delete(transaction);
        return json({ error: { status: 'ABORTED', message: 'Too much contention.' } }, 409);
      }
      for (const [path, value] of simulated) {
        if (value === null) docs.delete(path);
        else docs.set(path, value);
      }
      openTransactions.delete(transaction);
      return json({ commitTime: '2026-12-29T12:00:00.000000Z' });
    }
    if (url.startsWith(FIRESTORE_PREFIX)) {
      const path = url
        .slice(FIRESTORE_PREFIX.length)
        .split('/')
        .map(decodeURIComponent)
        .join('/');
      if (method === 'GET') {
        const existing = docs.get(path);
        if (!existing) return json({ error: { status: 'NOT_FOUND', message: 'Document not found.' } }, 404);
        return json({
          name: `projects/test-project/databases/(default)/documents/${path}`,
          fields: encodeFirestoreFields(existing),
          updateTime: '2026-12-29T12:00:00.000000Z',
        });
      }
      if (method === 'PATCH') {
        const decoded = decodeFirestoreFields(body.fields);
        docs.set(path, decoded);
        return json({ name: `projects/test-project/databases/(default)/documents/${path}`, fields: body.fields });
      }
      if (method === 'DELETE') {
        if (!docs.has(path)) return json({ error: { status: 'NOT_FOUND', message: 'Document not found.' } }, 404);
        docs.delete(path);
        return json({});
      }
    }
    if (url.endsWith(':runQuery')) {
      const filterValue = body?.structuredQuery?.where?.fieldFilter?.value?.integerValue;
      const nowFilter = filterValue !== undefined ? Number(filterValue) : Number.POSITIVE_INFINITY;
      const limit = Number(body?.structuredQuery?.limit ?? 100);
      const rows = [...docs.entries()]
        .filter(([path, data]) => path.startsWith('tool_queue/') && Number(data.availableAtMs ?? 0) <= nowFilter)
        .sort((a, b) => Number(a[1].availableAtMs ?? 0) - Number(b[1].availableAtMs ?? 0))
        .slice(0, limit)
        .map(([path, data]) =>
          JSON.stringify({
            document: {
              name: `projects/test-project/databases/(default)/documents/${path}`,
              fields: encodeFirestoreFields(data),
            },
          })
        );
      return new Response(rows.join('\n'), { status: 200 });
    }
    return json({ error: { status: 'NOT_FOUND', message: `Unhandled mock URL ${url}` } }, 404);
  }) as typeof fetch;

  return { fetchImpl, docs, calls, get authorizationHeader() { return calls.find((call) => call.authorization)?.authorization; } };
}

describe('Firestore REST store', () => {
  it('round-trips Firestore values including timestamps, integers, maps, arrays, and nulls', () => {
    const createdAt = new Date('2026-12-29T12:00:00.000Z');
    const encoded = encodeFirestoreValue({
      text: 'hello',
      int: 42,
      negative: -7,
      float: 1.5,
      yes: true,
      nothing: null,
      when: createdAt,
      list: [1, 'two', null, { deep: true }],
      nested: { a: 'b' },
      skipped: undefined,
    });
    expect(encoded).toEqual({
      mapValue: {
        fields: {
          text: { stringValue: 'hello' },
          int: { integerValue: '42' },
          negative: { integerValue: '-7' },
          float: { doubleValue: 1.5 },
          yes: { booleanValue: true },
          nothing: { nullValue: null },
          when: { timestampValue: '2026-12-29T12:00:00.000Z' },
          list: {
            arrayValue: {
              values: [
                { integerValue: '1' },
                { stringValue: 'two' },
                { nullValue: null },
                { mapValue: { fields: { deep: { booleanValue: true } } } },
              ],
            },
          },
          nested: { mapValue: { fields: { a: { stringValue: 'b' } } } },
        },
      },
    });
    expect(encodeFirestoreFields({ empty: [], flag: false })).toEqual({
      empty: { arrayValue: {} },
      flag: { booleanValue: false },
    });
    expect(encodeFirestoreFields({ skipped: undefined })).toEqual({});

    const decoded = decodeFirestoreValue(encoded) as Record<string, unknown>;
    expect(decoded).toEqual({
      text: 'hello',
      int: 42,
      negative: -7,
      float: 1.5,
      yes: true,
      nothing: null,
      when: createdAt,
      list: [1, 'two', null, { deep: true }],
      nested: { a: 'b' },
    });
    expect(decoded.when).toBeInstanceOf(Date);
    expect(decodeFirestoreFields(undefined)).toEqual({});
    expect(decodeFirestoreValue(undefined)).toBeUndefined();
  });

  describe('with a mocked Firestore endpoint', () => {
    let mock: ReturnType<typeof createFirestoreMock>;
    let store: FirestoreRestStore;

    beforeEach(async () => {
      mock = createFirestoreMock();
      vi.stubGlobal('fetch', mock.fetchImpl);
      store = new FirestoreRestStore({
        projectId: 'test-project',
        databaseId: '(default)',
        serviceAccount: await makeServiceAccount(),
        fetchImpl: mock.fetchImpl,
      });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('reads, writes, deletes, and queries documents over REST with bearer auth', async () => {
      expect(await store.getDoc('users/missing')).toBeNull();

      await store.setDoc('users/u1', {
        uid: 'u1',
        dailyCredits: 100,
        updatedAt: new Date('2026-12-29T12:00:00.000Z'),
        nested: { items: [1, 2, 3] },
      });
      expect(mock.calls.some((call) => call.url === 'https://oauth2.googleapis.com/token')).toBe(true);
      expect(mock.authorizationHeader).toBe('Bearer mock-access-token');

      const loaded = await store.getDoc<Record<string, any>>('users/u1');
      expect(loaded?.data).toEqual({
        uid: 'u1',
        dailyCredits: 100,
        updatedAt: new Date('2026-12-29T12:00:00.000Z'),
        nested: { items: [1, 2, 3] },
      });
      expect(loaded?.updateTimeMs).toBe(Date.parse('2026-12-29T12:00:00.000000Z'));

      await store.setDoc('tool_queue/job_1', { jobId: 'job_1', availableAtMs: 100 });
      await store.setDoc('tool_queue/job_2', { jobId: 'job_2', availableAtMs: 200 });
      const due = await store.queryDueQueue(150, 10);
      expect(due).toEqual([{ id: 'job_1', data: { jobId: 'job_1', availableAtMs: 100 } }]);

      await store.deleteDoc('users/u1');
      expect(await store.getDoc('users/u1')).toBeNull();
      await expect(store.deleteDoc('users/u1')).resolves.toBeUndefined();
    });

    it('commits transactions with reads before writes, field masks, and preconditions', async () => {
      mock.docs.set('users/u1', { uid: 'u1', dailyCredits: 100, purchasedCredits: 0, note: 'keep' });
      const result = await store.runTransaction(async (tx) => {
        const user = await tx.get<Record<string, unknown>>('users/u1');
        tx.update(
          'users/u1',
          { dailyCredits: 90, purchasedCredits: 0, updatedAt: new Date('2026-12-29T12:00:00.000Z') },
          ['dailyCredits', 'purchasedCredits', 'updatedAt']
        );
        tx.create('users/u1/credit_ledger/spend_job_1', {
          type: 'spend',
          amountDelta: -10,
          createdAt: new Date('2026-12-29T12:00:00.000Z'),
        });
        return user?.dailyCredits;
      });
      expect(result).toBe(100);
      expect(mock.docs.get('users/u1')).toEqual({
        uid: 'u1',
        dailyCredits: 90,
        purchasedCredits: 0,
        note: 'keep',
        updatedAt: new Date('2026-12-29T12:00:00.000Z'),
      });
      expect(mock.docs.get('users/u1/credit_ledger/spend_job_1')).toEqual({
        type: 'spend',
        amountDelta: -10,
        createdAt: new Date('2026-12-29T12:00:00.000Z'),
      });

      const commitBody = [...mock.calls].reverse().find((call) => call.url.endsWith(':commit'))!.body;
      expect(commitBody.writes).toHaveLength(2);
      expect(commitBody.writes[0]).toMatchObject({
        update: { name: 'projects/test-project/databases/(default)/documents/users/u1' },
        currentDocument: { exists: true },
        updateMask: { fieldPaths: ['dailyCredits', 'purchasedCredits', 'updatedAt'] },
      });
      expect(commitBody.writes[0].update.fields.updatedAt).toEqual({ timestampValue: '2026-12-29T12:00:00.000Z' });
      expect(commitBody.writes[1]).toMatchObject({
        update: { name: 'projects/test-project/databases/(default)/documents/users/u1/credit_ledger/spend_job_1' },
        currentDocument: { exists: false },
      });

      // Reads after writes are rejected before any network commit happens.
      await expect(
        store.runTransaction(async (tx) => {
          tx.create('a/b', { x: 1 });
          await tx.get('a/b');
        })
      ).rejects.toThrow('reads must happen before writes');
      expect(mock.docs.has('a/b')).toBe(false);
    });

    it('retries a transaction when Firestore aborts the commit', async () => {
      const aborting = createFirestoreMock({ abortCommits: 1 });
      vi.stubGlobal('fetch', aborting.fetchImpl);
      aborting.docs.set('counters/c', { value: 1 });
      const abortingStore = new FirestoreRestStore({
        projectId: 'test-project',
        databaseId: '(default)',
        serviceAccount: await makeServiceAccount(),
        fetchImpl: aborting.fetchImpl,
      });

      let runs = 0;
      await abortingStore.runTransaction(async (tx) => {
        runs += 1;
        const current = await tx.get<{ value: number }>('counters/c');
        tx.update('counters/c', { value: (current?.value ?? 0) + 1 });
      });
      expect(runs).toBe(2);
      expect(aborting.docs.get('counters/c')).toEqual({ value: 2 });
      expect(aborting.calls.filter((call) => call.url.endsWith(':commit'))).toHaveLength(2);
      expect(aborting.calls.filter((call) => call.url.endsWith(':beginTransaction'))).toHaveLength(2);
    });

    it('fails create-on-existing and surfaces Firestore errors', async () => {
      mock.docs.set('a/existing', { value: 1 });
      await expect(
        store.runTransaction(async (tx) => {
          await tx.get('a/existing');
          tx.create('a/existing', { value: 2 });
        })
      ).rejects.toMatchObject({ httpStatus: 409, firestoreStatus: 'ALREADY_EXISTS' });
      expect(mock.docs.get('a/existing')).toEqual({ value: 1 });

      await expect(
        store.runTransaction(async (tx) => {
          await tx.get('a/missing');
          tx.update('a/missing', { value: 2 });
        })
      ).rejects.toBeInstanceOf(StorePreconditionError);
    });
  });
});

describe('local signed object storage', () => {
  const secret = 'unit-test-secret-0123456789abcdef';

  it('signs and verifies storage requests, rejecting tampering and expiry', async () => {
    const expiresAtSec = Math.floor(NOW / 1000) + 60;
    const signature = await signLocalStorageRequest({
      secret,
      op: 'get',
      key: 'tool-jobs/uid/outputs/job.avif',
      expiresAtSec,
      filename: 'photo.avif',
    });
    const verify = (overrides: Partial<Parameters<typeof verifyLocalStorageRequest>[0]> = {}) =>
      verifyLocalStorageRequest({
        secret,
        op: 'get',
        key: 'tool-jobs/uid/outputs/job.avif',
        expiresAtSec,
        filename: 'photo.avif',
        signature,
        nowMs: NOW,
        ...overrides,
      });

    expect(await verify()).toBe(true);
    expect(await verify({ signature: `${signature.slice(0, -2)}xx` })).toBe(false);
    expect(await verify({ key: 'tool-jobs/uid/outputs/other.avif' })).toBe(false);
    expect(await verify({ op: 'put' })).toBe(false);
    expect(await verify({ filename: 'other.avif' })).toBe(false);
    expect(await verify({ secret: 'another-secret' })).toBe(false);
    expect(await verify({ nowMs: (expiresAtSec + 1) * 1000 })).toBe(false);
    expect(await verify({ expiresAtSec: Number.NaN })).toBe(false);
  });

  it('validates object keys and rejects traversal in encoded paths', () => {
    expect(isValidObjectKey('tool-jobs/user_1/upload/0-abc')).toBe(true);
    expect(isValidObjectKey('single')).toBe(false);
    expect(isValidObjectKey('/leading/slash')).toBe(false);
    expect(isValidObjectKey('a//b')).toBe(false);
    expect(isValidObjectKey('a/../b')).toBe(false);
    expect(isValidObjectKey('a\\b')).toBe(false);
    expect(isValidObjectKey('a/\u0000/b')).toBe(false);
    expect(isValidObjectKey(`a/${'x'.repeat(400)}`)).toBe(false);

    const key = 'tool-jobs/user-1/uploads/abc 123/file name.png';
    const encoded = encodeObjectKeyPath(key);
    expect(encoded).not.toContain(' ');
    expect(decodeObjectKeyPath(encoded)).toBe(key);
    expect(decodeObjectKeyPath('../secret')).toBeNull();
    expect(decodeObjectKeyPath('a/%2e%2e/b')).toBeNull();
    expect(decodeObjectKeyPath('a/%2F/b')).toBeNull();
    expect(decodeObjectKeyPath('a//b')).toBeNull();
    expect(decodeObjectKeyPath('no-slash')).toBeNull();
    expect(decodeObjectKeyPath('a/%E0%A4%A')).toBeNull();
    expect(() => encodeObjectKeyPath('../bad')).toThrow('Invalid object key.');
  });

  it('creates signed upload and download URLs with expiry metadata', async () => {
    const storage = new LocalObjectStorage({ secret, now: () => NOW });
    const upload = await storage.createUploadUrl({
      key: 'tool-jobs/u1/upload-1/0-file',
      contentType: 'image/png',
      expiresInSec: 600,
      baseUrl: 'http://localhost:8787',
    });
    expect(upload.method).toBe('PUT');
    expect(upload.headers).toEqual({ 'Content-Type': 'image/png' });
    expect(upload.expiresAtMs).toBe(NOW + 600_000);
    const putUrl = new URL(upload.url);
    expect(putUrl.origin).toBe('http://localhost:8787');
    expect(putUrl.pathname).toBe('/api/tools/local-storage/tool-jobs/u1/upload-1/0-file');
    expect(putUrl.searchParams.get('op')).toBe('put');
    expect(putUrl.searchParams.get('exp')).toBe(String(Math.floor((NOW + 600_000) / 1000)));
    expect(putUrl.searchParams.get('sig')).toBeTruthy();
    expect(putUrl.searchParams.get('fn')).toBeNull();

    const download = await storage.createDownloadUrl({
      key: 'tool-jobs/u1/outputs/job.png',
      filename: 'My Photo (final).png',
      contentType: 'image/png',
      expiresInSec: 120,
      baseUrl: 'http://localhost:8787',
    });
    const getUrl = new URL(download.url);
    expect(getUrl.searchParams.get('op')).toBe('get');
    expect(getUrl.searchParams.get('fn')).toBe('My_Photo__final_.png');
    expect(download.expiresAtMs).toBe(NOW + 120_000);
    expect(
      await verifyLocalStorageRequest({
        secret,
        op: 'get',
        key: 'tool-jobs/u1/outputs/job.png',
        expiresAtSec: Math.floor((NOW + 120_000) / 1000),
        filename: 'My_Photo__final_.png',
        signature: getUrl.searchParams.get('sig')!,
        nowMs: NOW,
      })
    ).toBe(true);

    storage.putLocalObject('tool-jobs/u1/outputs/job.png', Uint8Array.from([1, 2, 3]), 'image/png');
    expect(await storage.head('tool-jobs/u1/outputs/job.png')).toEqual({ size: 3, contentType: 'image/png' });
    expect(await storage.head('tool-jobs/u1/outputs/missing.png')).toBeNull();
    expect(storage.getLocalObject('tool-jobs/u1/outputs/job.png')?.bytes).toEqual(Uint8Array.from([1, 2, 3]));
    await storage.delete('tool-jobs/u1/outputs/job.png');
    expect(await storage.head('tool-jobs/u1/outputs/job.png')).toBeNull();
  });
});

describe('R2 presigned URL generation', () => {
  const storage = new R2ObjectStorage(
    {
      endpoint: 'https://account.r2.cloudflarestorage.com/',
      bucket: 'nyrven-tools',
      accessKeyId: 'AKIAEXAMPLEKEYID0000',
      secretAccessKey: 'example-secret-access-key-value',
      region: 'auto',
    },
    () => NOW
  );

  it('creates query-signed PUT upload URLs with an expiry', async () => {
    const target = await storage.createUploadUrl({
      key: 'tool-jobs/uid-1/upload-1/0-file name',
      contentType: 'image/png',
      expiresInSec: 600,
      baseUrl: 'https://api.example.com',
    });
    expect(target.method).toBe('PUT');
    expect(target.headers).toEqual({ 'Content-Type': 'image/png' });
    expect(target.expiresAtMs).toBe(NOW + 600_000);
    const url = new URL(target.url);
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://account.r2.cloudflarestorage.com/nyrven-tools/tool-jobs/uid-1/upload-1/0-file%20name'
    );
    expect(url.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(url.searchParams.get('X-Amz-Credential')).toContain('AKIAEXAMPLEKEYID0000/');
    expect(url.searchParams.get('X-Amz-Credential')).toContain('/auto/s3/aws4_request');
    expect(url.searchParams.get('X-Amz-Date')).toMatch(/^\d{8}T\d{6}Z$/);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('host');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('creates query-signed GET download URLs with response overrides', async () => {
    const target = await storage.createDownloadUrl({
      key: 'tool-jobs/uid-1/outputs/job.avif',
      filename: 'photo final.avif',
      contentType: 'image/avif',
      expiresInSec: 300,
      baseUrl: 'https://api.example.com',
    });
    const url = new URL(target.url);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('response-content-disposition')).toBe('attachment; filename="photo_final.avif"');
    expect(url.searchParams.get('response-content-type')).toBe('image/avif');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
    expect(target.expiresAtMs).toBe(NOW + 300_000);
  });

  it('heads and deletes objects through the signed S3 client', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      // aws4fetch passes a signed Request object, so the method lives on it.
      const method = input instanceof Request ? input.method : init?.method ?? 'GET';
      calls.push({ url, method: method.toUpperCase() });
      if (url.endsWith('missing.png')) return new Response(null, { status: 404 });
      if (url.endsWith('present.png')) {
        return new Response(null, { status: 200, headers: { 'Content-Length': '4321', 'Content-Type': 'image/png' } });
      }
      return new Response(null, { status: 204 });
    });
    try {
      expect(await storage.head('tool-jobs/u/outputs/missing.png')).toBeNull();
      expect(await storage.head('tool-jobs/u/outputs/present.png')).toEqual({ size: 4321, contentType: 'image/png' });
      await storage.delete('tool-jobs/u/outputs/job.avif');
      expect(calls.map((call) => call.method)).toEqual(['HEAD', 'HEAD', 'DELETE']);
      expect(calls[0].url).toBe('https://account.r2.cloudflarestorage.com/nyrven-tools/tool-jobs/u/outputs/missing.png');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('tools configuration', () => {
  it('defaults to R2 + memory/firestore heuristics outside production', () => {
    // R2 is the default storage mode and must be configured explicitly.
    expectToolsError(() => loadToolsConfig({}), 'TOOLS_MISCONFIGURED', 503);

    const base = loadToolsConfig({ TOOLS_STORAGE_MODE: 'local' });
    expect(base).toMatchObject({
      appEnv: 'development',
      storageMode: 'local',
      storeMode: 'memory',
      uploadTtlSec: 600,
      downloadTtlSec: 300,
      jobTtlMs: 24 * 60 * 60 * 1000,
      leaseMs: 90_000,
      allowGuests: false,
      processorToken: null,
      publicBaseUrl: null,
      firebaseDatabaseId: '(default)',
    });
    expect(base.r2).toBeNull();

    const withServiceAccount = loadToolsConfig({
      TOOLS_STORAGE_MODE: 'local',
      FIREBASE_SERVICE_ACCOUNT_JSON: '{"client_email":"x"}',
    });
    expect(withServiceAccount.storeMode).toBe('firestore');
    expect(withServiceAccount.firebaseProjectId).toBe('');
  });

  it('normalizes explicit tools settings and clamps numeric ranges', () => {
    const config = loadToolsConfig({
      APP_ENV: 'staging',
      TOOLS_STORAGE_MODE: 'local',
      TOOLS_STORE_MODE: 'memory',
      TOOLS_ALLOW_GUESTS: 'TRUE',
      TOOLS_PROCESSOR_SERVICE_TOKEN: '  token-123  ',
      TOOLS_UPLOAD_TTL_SEC: '999999',
      TOOLS_DOWNLOAD_TTL_SEC: '1',
      TOOLS_JOB_TTL_HOURS: '0',
      TOOLS_PROCESSOR_LEASE_SEC: '999999',
      TOOLS_PUBLIC_BASE_URL: 'https://api.example.com/',
      TOOLS_LOCAL_STORAGE_SECRET: ' custom-secret ',
      FIREBASE_PROJECT_ID: 'proj-1',
      FIREBASE_DATABASE_ID: 'tools-db',
    });
    expect(config).toMatchObject({
      appEnv: 'staging',
      storageMode: 'local',
      storeMode: 'memory',
      allowGuests: true,
      processorToken: 'token-123',
      uploadTtlSec: 3600,
      downloadTtlSec: 30,
      jobTtlMs: 60 * 60 * 1000,
      leaseMs: 3600 * 1000,
      publicBaseUrl: 'https://api.example.com',
      localStorageSecret: 'custom-secret',
      firebaseProjectId: 'proj-1',
      firebaseDatabaseId: 'tools-db',
    });

    const badUrl = loadToolsConfig({ TOOLS_PUBLIC_BASE_URL: 'ftp://nope', TOOLS_STORAGE_MODE: 'local' });
    expect(badUrl.publicBaseUrl).toBeNull();
    const fallbackSecret = loadToolsConfig({ TOOLS_STORAGE_MODE: 'local', TOOLS_PROCESSOR_SERVICE_TOKEN: 'tok' });
    expect(fallbackSecret.localStorageSecret).toBe('tok');
  });

  it('builds R2 config from explicit credentials and reports incomplete R2 config', () => {
    const config = loadToolsConfig({
      TOOLS_STORAGE_MODE: 'r2',
      TOOLS_R2_ENDPOINT: 'https://acct.r2.cloudflarestorage.com/',
      TOOLS_R2_BUCKET: 'bucket-1',
      TOOLS_R2_ACCESS_KEY_ID: 'key',
      TOOLS_R2_SECRET_ACCESS_KEY: 'secret',
    });
    expect(config.r2).toEqual({
      endpoint: 'https://acct.r2.cloudflarestorage.com',
      bucket: 'bucket-1',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      region: 'auto',
    });

    expectToolsError(
      () => loadToolsConfig({ TOOLS_STORAGE_MODE: 'r2', TOOLS_R2_BUCKET: 'bucket-1' }),
      'TOOLS_MISCONFIGURED',
      503
    );
  });

  it('forbids local storage and in-memory stores in production', () => {
    expectToolsError(
      () => loadToolsConfig({ APP_ENV: 'production', TOOLS_STORAGE_MODE: 'local' }),
      'TOOLS_MISCONFIGURED',
      503
    );
    expectToolsError(
      () => loadToolsConfig({ APP_ENV: 'production', TOOLS_STORE_MODE: 'memory' }),
      'TOOLS_MISCONFIGURED',
      503
    );
    expectToolsError(
      () => loadToolsConfig({ APP_ENV: 'production', TOOLS_STORAGE_MODE: 'r2' }),
      'TOOLS_MISCONFIGURED',
      503
    );
    expectToolsError(
      () => loadToolsConfig({ FIREBASE_SERVICE_ACCOUNT_JSON: 'x', TOOLS_STORE_MODE: 'firestore' }),
      'TOOLS_MISCONFIGURED',
      503
    );
  });
});

describe('CORS origin handling', () => {
  const env = { ALLOWED_ORIGINS: 'https://nyrven.web.id, http://localhost:5173 , https://dup.test,https://dup.test,*' } as Env;

  it('parses an exact-origin allowlist and ignores wildcards', () => {
    expect([...parseAllowedOrigins(env.ALLOWED_ORIGINS)]).toEqual([
      'https://nyrven.web.id',
      'http://localhost:5173',
      'https://dup.test',
    ]);
    expect(parseAllowedOrigins(undefined).size).toBe(0);
    expect(parseAllowedOrigins('*').size).toBe(0);
  });

  it('resolves allowed, denied, and same-origin (no Origin header) requests', () => {
    const allowed = new Request('https://api.test/api/tools', { headers: { Origin: 'https://nyrven.web.id' } });
    expect(resolveCorsOrigin(allowed, env)).toEqual({
      origin: 'https://nyrven.web.id',
      allowedOrigin: 'https://nyrven.web.id',
      isAllowed: true,
    });

    const denied = new Request('https://api.test/api/tools', { headers: { Origin: 'https://evil.test' } });
    expect(resolveCorsOrigin(denied, env)).toEqual({
      origin: 'https://evil.test',
      allowedOrigin: null,
      isAllowed: false,
    });

    const noOrigin = new Request('https://api.test/api/tools');
    expect(resolveCorsOrigin(noOrigin, env)).toEqual({ origin: null, allowedOrigin: null, isAllowed: true });

    expect(resolveCorsOrigin(allowed, {} as Env).isAllowed).toBe(false);
  });
});
