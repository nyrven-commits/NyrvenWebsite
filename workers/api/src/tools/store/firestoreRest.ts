import {
  getGoogleAccessToken,
  type ServiceAccountJson,
} from '../../utils/authCrypto';
import { StorePreconditionError, type DocStore, type DocTransaction, type StoredDoc } from './types';
import { assertValidDocPath, cloneValue } from './memory';

const FIRESTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';
const FIRESTORE_BASE = 'https://firestore.googleapis.com/v1';
const MAX_TRANSACTION_ATTEMPTS = 4;

export type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date);
}

export function encodeFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    if (Number.isInteger(value) && Number.isSafeInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) {
    const values = value.filter((item) => item !== undefined).map(encodeFirestoreValue);
    return { arrayValue: values.length > 0 ? { values } : {} };
  }
  if (isPlainObject(value)) {
    const fields: Record<string, FirestoreValue> = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) fields[key] = encodeFirestoreValue(item);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

export function encodeFirestoreFields(data: object): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (value !== undefined) fields[key] = encodeFirestoreValue(value);
  }
  return fields;
}

export function decodeFirestoreValue(value: FirestoreValue | undefined): unknown {
  if (!value) return undefined;
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('stringValue' in value) return value.stringValue;
  if ('timestampValue' in value) return new Date(value.timestampValue);
  if ('arrayValue' in value) {
    return (value.arrayValue.values ?? []).map(decodeFirestoreValue);
  }
  if ('mapValue' in value) {
    return decodeFirestoreFields(value.mapValue.fields ?? {});
  }
  return null;
}

export function decodeFirestoreFields(fields: Record<string, FirestoreValue> | undefined): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!fields) return result;
  for (const [key, value] of Object.entries(fields)) {
    result[key] = decodeFirestoreValue(value);
  }
  return result;
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  updateTime?: string;
}

interface FirestoreWrite {
  update?: { name: string; fields: Record<string, FirestoreValue> };
  updateMask?: { fieldPaths: string[] };
  delete?: string;
  currentDocument?: { exists?: boolean };
}

type PendingWrite =
  | { kind: 'create'; path: string; data: unknown }
  | { kind: 'update'; path: string; data: unknown; fieldPaths?: string[] }
  | { kind: 'delete'; path: string };

export class FirestoreRequestError extends Error {
  readonly httpStatus: number;
  readonly firestoreStatus: string;

  constructor(httpStatus: number, firestoreStatus: string, message: string) {
    super(message);
    this.name = 'FirestoreRequestError';
    this.httpStatus = httpStatus;
    this.firestoreStatus = firestoreStatus;
  }
}

export interface FirestoreRestStoreOptions {
  projectId: string;
  databaseId: string;
  serviceAccount: ServiceAccountJson;
  fetchImpl?: typeof fetch;
}

export class FirestoreRestStore implements DocStore {
  private readonly projectId: string;
  private readonly databaseId: string;
  private readonly serviceAccount: ServiceAccountJson;
  private readonly fetchImpl: typeof fetch;
  private readonly rootUrl: string;
  private readonly documentsRootName: string;

  constructor(options: FirestoreRestStoreOptions) {
    this.projectId = options.projectId;
    this.databaseId = options.databaseId;
    this.serviceAccount = options.serviceAccount;
    this.fetchImpl = options.fetchImpl ?? fetch;
    const base = `${FIRESTORE_BASE}/projects/${encodeURIComponent(this.projectId)}/databases/${encodeURIComponent(this.databaseId)}`;
    this.rootUrl = `${base}/documents`;
    this.documentsRootName = `projects/${this.projectId}/databases/${this.databaseId}/documents`;
  }

  private docName(path: string): string {
    assertValidDocPath(path);
    return `${this.documentsRootName}/${path}`;
  }

  private docUrl(path: string): string {
    assertValidDocPath(path);
    return `${this.rootUrl}/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  private async authHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
    const token = await getGoogleAccessToken(this.serviceAccount, FIRESTORE_SCOPE);
    return {
      Authorization: `Bearer ${token}`,
      ...extra,
    };
  }

  private async parseError(res: Response): Promise<FirestoreRequestError> {
    let firestoreStatus = '';
    let message = `Firestore request failed with HTTP ${res.status}.`;
    try {
      const body = (await res.json()) as { error?: { status?: string; message?: string } };
      if (body.error?.status) firestoreStatus = body.error.status;
      if (body.error?.message) message = body.error.message;
    } catch {
      // Keep generic message
    }
    return new FirestoreRequestError(res.status, firestoreStatus, message);
  }

  private parseDocument(doc: FirestoreDocument): StoredDoc<Record<string, unknown>> {
    const updateTimeMs = doc.updateTime ? Date.parse(doc.updateTime) : 0;
    return {
      data: decodeFirestoreFields(doc.fields),
      updateTimeMs: Number.isFinite(updateTimeMs) ? updateTimeMs : 0,
    };
  }

  async getDoc<T>(path: string): Promise<StoredDoc<T> | null> {
    const res = await this.fetchImpl(this.docUrl(path), {
      method: 'GET',
      headers: await this.authHeaders(),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw await this.parseError(res);
    const doc = (await res.json()) as FirestoreDocument;
    return this.parseDocument(doc) as StoredDoc<T>;
  }

  async setDoc<T>(path: string, data: T): Promise<void> {
    const res = await this.fetchImpl(this.docUrl(path), {
      method: 'PATCH',
      headers: await this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ fields: encodeFirestoreFields(data as object) }),
    });
    if (!res.ok) throw await this.parseError(res);
  }

  async deleteDoc(path: string): Promise<void> {
    const res = await this.fetchImpl(this.docUrl(path), {
      method: 'DELETE',
      headers: await this.authHeaders(),
    });
    if (!res.ok && res.status !== 404) throw await this.parseError(res);
  }

  private async beginTransaction(): Promise<string> {
    const res = await this.fetchImpl(`${this.rootUrl}:beginTransaction`, {
      method: 'POST',
      headers: await this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ options: { readWrite: {} } }),
    });
    if (!res.ok) throw await this.parseError(res);
    const body = (await res.json()) as { transaction?: string };
    if (!body.transaction) throw new Error('Firestore did not return a transaction id.');
    return body.transaction;
  }

  private async rollbackTransaction(transaction: string): Promise<void> {
    try {
      await this.fetchImpl(`${this.rootUrl}:rollback`, {
        method: 'POST',
        headers: await this.authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ transaction }),
      });
    } catch {
      // Best effort only; uncommitted read-write transactions expire on their own.
    }
  }

  private async batchGetInTransaction(
    transaction: string,
    path: string
  ): Promise<Record<string, unknown> | null> {
    const fullName = this.docName(path);
    const res = await this.fetchImpl(`${this.rootUrl}:batchGet`, {
      method: 'POST',
      headers: await this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ documents: [fullName], transaction }),
    });
    if (!res.ok) throw await this.parseError(res);
    const text = await res.text();
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let parsed: { found?: FirestoreDocument; missing?: string };
      try {
        parsed = JSON.parse(trimmed) as { found?: FirestoreDocument; missing?: string };
      } catch {
        continue;
      }
      if (parsed.found) return decodeFirestoreFields(parsed.found.fields);
      if (parsed.missing) return null;
    }
    return null;
  }

  private encodeWrite(op: PendingWrite): FirestoreWrite {
    const name = this.docName(op.path);
    if (op.kind === 'create') {
      return {
        update: { name, fields: encodeFirestoreFields((op.data ?? {}) as object) },
        currentDocument: { exists: false },
      };
    }
    if (op.kind === 'update') {
      const write: FirestoreWrite = {
        update: { name, fields: encodeFirestoreFields((op.data ?? {}) as object) },
        currentDocument: { exists: true },
      };
      if (op.fieldPaths && op.fieldPaths.length > 0) {
        write.updateMask = { fieldPaths: [...op.fieldPaths] };
      }
      return write;
    }
    return { delete: name, currentDocument: { exists: true } };
  }

  private async commit(transaction: string, writes: PendingWrite[]): Promise<void> {
    if (writes.length === 0) {
      await this.rollbackTransaction(transaction);
      return;
    }
    const res = await this.fetchImpl(`${this.rootUrl}:commit`, {
      method: 'POST',
      headers: await this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        writes: writes.map((op) => this.encodeWrite(op)),
        transaction,
      }),
    });
    if (!res.ok) throw await this.parseError(res);
  }

  async runTransaction<T>(fn: (tx: DocTransaction) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
      const transaction = await this.beginTransaction();
      const reads = new Map<string, Record<string, unknown> | null>();
      const writes: PendingWrite[] = [];

      const tx: DocTransaction = {
        get: async <D>(path: string): Promise<D | null> => {
          assertValidDocPath(path);
          if (writes.length > 0) {
            throw new Error('Transaction reads must happen before writes.');
          }
          if (!reads.has(path)) {
            const data = await this.batchGetInTransaction(transaction, path);
            reads.set(path, data);
          }
          const value = reads.get(path);
          return (value === null || value === undefined ? null : cloneValue(value)) as D | null;
        },
        create: <D>(path: string, data: D) => {
          assertValidDocPath(path);
          writes.push({ kind: 'create', path, data: cloneValue(data) });
        },
        update: <D extends object>(path: string, data: D, fieldPaths?: string[]) => {
          assertValidDocPath(path);
          writes.push({ kind: 'update', path, data: cloneValue(data), fieldPaths });
        },
        delete: (path: string) => {
          assertValidDocPath(path);
          writes.push({ kind: 'delete', path });
        },
      };

      try {
        const result = await fn(tx);
        await this.commit(transaction, writes);
        return result;
      } catch (error) {
        await this.rollbackTransaction(transaction);
        const retryable =
          error instanceof FirestoreRequestError &&
          (error.firestoreStatus === 'ABORTED' || error.httpStatus === 409);
        if (!retryable || attempt === MAX_TRANSACTION_ATTEMPTS - 1) {
          if (
            error instanceof FirestoreRequestError &&
            error.firestoreStatus === 'NOT_FOUND' &&
            error.message.toLowerCase().includes('transaction')
          ) {
            throw new StorePreconditionError(error.message);
          }
          throw error;
        }
        // Exponential-ish jitter before retrying the whole transaction callback.
        await new Promise((resolve) => setTimeout(resolve, 15 * 2 ** attempt + Math.random() * 20));
      }
    }
    throw new StorePreconditionError('Transaction conflicted too many times.');
  }

  async queryDueQueue(
    nowMs: number,
    limit: number
  ): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
    const res = await this.fetchImpl(`${this.rootUrl}:runQuery`, {
      method: 'POST',
      headers: await this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'tool_queue' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'availableAtMs' },
              op: 'LESS_THAN_OR_EQUAL',
              value: { integerValue: String(Math.floor(nowMs)) },
            },
          },
          orderBy: [{ field: { fieldPath: 'availableAtMs' }, direction: 'ASCENDING' }],
          limit,
        },
      }),
    });
    if (!res.ok) throw await this.parseError(res);
    const text = await res.text();
    const rows: Array<{ id: string; data: Record<string, unknown> }> = [];
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let parsed: { document?: FirestoreDocument };
      try {
        parsed = JSON.parse(trimmed) as { document?: FirestoreDocument };
      } catch {
        continue;
      }
      const doc = parsed.document;
      if (!doc?.name) continue;
      const id = doc.name.split('/').pop() || '';
      if (!id) continue;
      rows.push({ id, data: decodeFirestoreFields(doc.fields) });
    }
    return rows;
  }
}
