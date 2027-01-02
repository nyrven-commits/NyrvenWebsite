import { constantTimeEqual } from '../../utils/authCrypto';
import type { ObjectHead, ObjectStorage, SignedDownloadTarget, SignedUploadTarget } from './types';

const MAX_KEY_LENGTH = 320;

export interface LocalObjectRecord {
  bytes: Uint8Array;
  contentType: string;
  updatedAtMs: number;
}

const GLOBAL_STORAGE_KEY = '__nyrvenLocalToolObjects';

function localObjectMap(): Map<string, LocalObjectRecord> {
  const root = globalThis as typeof globalThis & {
    [GLOBAL_STORAGE_KEY]?: Map<string, LocalObjectRecord>;
  };
  if (!root[GLOBAL_STORAGE_KEY]) {
    root[GLOBAL_STORAGE_KEY] = new Map<string, LocalObjectRecord>();
  }
  return root[GLOBAL_STORAGE_KEY];
}

export function clearLocalObjectStorageForTests(): void {
  localObjectMap().clear();
}

export function isValidObjectKey(key: string): boolean {
  if (!key || key.length > MAX_KEY_LENGTH) return false;
  if (key.startsWith('/') || key.endsWith('/') || key.includes('\\')) return false;
  if (/[\u0000-\u001f\u007f]/.test(key)) return false;
  const segments = key.split('/');
  if (segments.length < 2) return false;
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') return false;
  }
  return true;
}

export function encodeObjectKeyPath(key: string): string {
  if (!isValidObjectKey(key)) {
    throw new Error('Invalid object key.');
  }
  return key.split('/').map(encodeURIComponent).join('/');
}

export function decodeObjectKeyPath(encodedPath: string): string | null {
  const rawSegments = encodedPath.split('/');
  const decoded: string[] = [];
  try {
    for (const raw of rawSegments) {
      const segment = decodeURIComponent(raw);
      if (!segment || segment === '.' || segment === '..' || segment.includes('/') || segment.includes('\\')) {
        return null;
      }
      decoded.push(segment);
    }
  } catch {
    return null;
  }
  const key = decoded.join('/');
  return isValidObjectKey(key) ? key : null;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export type LocalStorageOperation = 'put' | 'get' | 'head';

export async function signLocalStorageRequest(params: {
  secret: string;
  op: LocalStorageOperation;
  key: string;
  expiresAtSec: number;
  filename?: string;
}): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(params.secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const message = `${params.op}\n${params.key}\n${params.expiresAtSec}\n${params.filename ?? ''}`;
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(message));
  return bytesToBase64Url(new Uint8Array(signature));
}

export async function verifyLocalStorageRequest(params: {
  secret: string;
  op: LocalStorageOperation;
  key: string;
  expiresAtSec: number;
  filename?: string;
  signature: string;
  nowMs?: number;
}): Promise<boolean> {
  if (!Number.isFinite(params.expiresAtSec)) return false;
  const nowMs = params.nowMs ?? Date.now();
  if (params.expiresAtSec < Math.floor(nowMs / 1000)) return false;
  const expected = await signLocalStorageRequest(params);
  return constantTimeEqual(expected, params.signature);
}

function normalizeContentType(raw: string | undefined): string {
  const value = (raw || '').split(';')[0].trim().toLowerCase();
  return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(value) ? value : 'application/octet-stream';
}

export class LocalObjectStorage implements ObjectStorage {
  private readonly secret: string;
  private readonly now: () => number;

  constructor(options: { secret: string; now?: () => number }) {
    this.secret = options.secret;
    this.now = options.now ?? (() => Date.now());
  }

  async createUploadUrl(input: {
    key: string;
    contentType: string;
    expiresInSec: number;
    baseUrl: string;
  }): Promise<SignedUploadTarget> {
    const expiresAtMs = this.now() + input.expiresInSec * 1000;
    const expiresAtSec = Math.floor(expiresAtMs / 1000);
    const signature = await signLocalStorageRequest({
      secret: this.secret,
      op: 'put',
      key: input.key,
      expiresAtSec,
    });
    const url = new URL(
      `/api/tools/local-storage/${encodeObjectKeyPath(input.key)}`,
      input.baseUrl
    );
    url.searchParams.set('op', 'put');
    url.searchParams.set('exp', String(expiresAtSec));
    url.searchParams.set('sig', signature);
    return {
      url: url.toString(),
      method: 'PUT',
      headers: { 'Content-Type': normalizeContentType(input.contentType) },
      expiresAtMs,
    };
  }

  async createDownloadUrl(input: {
    key: string;
    filename: string;
    contentType?: string;
    expiresInSec: number;
    baseUrl: string;
  }): Promise<SignedDownloadTarget> {
    const expiresAtMs = this.now() + input.expiresInSec * 1000;
    const expiresAtSec = Math.floor(expiresAtMs / 1000);
    const safeName = input.filename.replace(/[^A-Za-z0-9._-]/g, '_') || 'download.bin';
    const signature = await signLocalStorageRequest({
      secret: this.secret,
      op: 'get',
      key: input.key,
      expiresAtSec,
      filename: safeName,
    });
    const url = new URL(
      `/api/tools/local-storage/${encodeObjectKeyPath(input.key)}`,
      input.baseUrl
    );
    url.searchParams.set('op', 'get');
    url.searchParams.set('exp', String(expiresAtSec));
    url.searchParams.set('fn', safeName);
    url.searchParams.set('sig', signature);
    return { url: url.toString(), expiresAtMs };
  }

  async putObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    this.putLocalObject(key, bytes, contentType);
  }

  async getObject(key: string): Promise<{ bytes: Uint8Array; contentType?: string } | null> {
    const record = this.getLocalObject(key);
    if (!record) return null;
    return { bytes: record.bytes, contentType: record.contentType };
  }

  async head(key: string): Promise<ObjectHead | null> {
    if (!isValidObjectKey(key)) return null;
    const record = localObjectMap().get(key);
    if (!record) return null;
    return { size: record.bytes.byteLength, contentType: record.contentType };
  }

  async delete(key: string): Promise<void> {
    if (!isValidObjectKey(key)) return;
    localObjectMap().delete(key);
  }

  putLocalObject(key: string, bytes: Uint8Array, contentType?: string): ObjectHead {
    if (!isValidObjectKey(key)) {
      throw new Error('Invalid object key.');
    }
    const normalized = normalizeContentType(contentType);
    localObjectMap().set(key, {
      bytes,
      contentType: normalized,
      updatedAtMs: this.now(),
    });
    return { size: bytes.byteLength, contentType: normalized };
  }

  getLocalObject(key: string): LocalObjectRecord | null {
    if (!isValidObjectKey(key)) return null;
    return localObjectMap().get(key) ?? null;
  }
}
