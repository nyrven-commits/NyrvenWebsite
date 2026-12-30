import {
  StorePreconditionError,
  type DocStore,
  type DocTransaction,
  type StoredDoc,
} from './types';

export function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

export function assertValidDocPath(path: string): void {
  if (!path || path.startsWith('/') || path.endsWith('/') || path.includes('//')) {
    throw new Error(`Invalid document path: ${path}`);
  }
  for (const segment of path.split('/')) {
    if (!segment || segment === '.' || segment === '..' || segment.includes('/')) {
      throw new Error(`Invalid document path: ${path}`);
    }
  }
}

type WriteOperation =
  | { kind: 'create'; path: string; data: unknown }
  | { kind: 'update'; path: string; data: unknown; fieldPaths?: string[] }
  | { kind: 'delete'; path: string };

interface MemoryEntry {
  data: unknown;
  version: number;
}

export class MemoryDocStore implements DocStore {
  private readonly docs = new Map<string, MemoryEntry>();
  private versionCounter = 0;
  private transactionTail: Promise<void> = Promise.resolve();

  async getDoc<T>(path: string): Promise<StoredDoc<T> | null> {
    assertValidDocPath(path);
    const entry = this.docs.get(path);
    if (!entry) return null;
    return { data: cloneValue(entry.data as T), updateTimeMs: entry.version };
  }

  async setDoc<T>(path: string, data: T): Promise<void> {
    assertValidDocPath(path);
    this.versionCounter += 1;
    this.docs.set(path, { data: cloneValue(data), version: this.versionCounter });
  }

  async deleteDoc(path: string): Promise<void> {
    assertValidDocPath(path);
    this.docs.delete(path);
  }

  async queryDueQueue(
    nowMs: number,
    limit: number
  ): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
    const rows: Array<{ id: string; availableAtMs: number; data: Record<string, unknown> }> = [];
    for (const [path, entry] of this.docs.entries()) {
      if (!path.startsWith('tool_queue/')) continue;
      const data = entry.data as Record<string, unknown>;
      const availableAtMs = Number(data.availableAtMs ?? 0);
      if (availableAtMs <= nowMs) {
        rows.push({ id: path.slice('tool_queue/'.length), availableAtMs, data: cloneValue(data) });
      }
    }
    rows.sort((a, b) => a.availableAtMs - b.availableAtMs || a.id.localeCompare(b.id));
    return rows.slice(0, limit).map(({ id, data }) => ({ id, data }));
  }

  async runTransaction<T>(fn: (tx: DocTransaction) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const reads = new Map<string, number | null>();
        const writes: WriteOperation[] = [];
        let readData = new Map<string, unknown>();

        const tx: DocTransaction = {
          get: async <D>(path: string): Promise<D | null> => {
            assertValidDocPath(path);
            if (writes.length > 0) {
              throw new Error('Transaction reads must happen before writes.');
            }
            if (!reads.has(path)) {
              const entry = this.docs.get(path);
              reads.set(path, entry ? entry.version : null);
              readData.set(path, entry ? cloneValue(entry.data) : null);
            }
            const value = readData.get(path);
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

        const result = await fn(tx);

        // Optimistic concurrency check against any mutation since reads.
        let conflict = false;
        for (const [path, version] of reads.entries()) {
          const current = this.docs.get(path);
          const currentVersion = current ? current.version : null;
          if (currentVersion !== version) {
            conflict = true;
            break;
          }
        }
        if (conflict) continue;

        // Validate all preconditions before mutating anything (atomic apply).
        const simulated = new Map<string, MemoryEntry | undefined>();
        const currentOf = (path: string): MemoryEntry | undefined => {
          if (simulated.has(path)) return simulated.get(path);
          return this.docs.get(path);
        };
        for (const op of writes) {
          const existing = currentOf(op.path);
          if (op.kind === 'create') {
            if (existing) throw new StorePreconditionError(`Document already exists: ${op.path}`);
            simulated.set(op.path, { data: cloneValue(op.data), version: -1 });
          } else if (op.kind === 'update') {
            if (!existing) throw new StorePreconditionError(`Document does not exist: ${op.path}`);
            let nextData: unknown;
            if (op.fieldPaths && op.fieldPaths.length > 0) {
              const merged: Record<string, unknown> = { ...(existing.data as Record<string, unknown>) };
              const patch = op.data as Record<string, unknown>;
              for (const field of op.fieldPaths) {
                merged[field] = cloneValue(patch[field]);
              }
              nextData = merged;
            } else {
              nextData = cloneValue(op.data);
            }
            simulated.set(op.path, { data: nextData, version: -1 });
          } else {
            if (existing) simulated.set(op.path, undefined);
          }
        }

        for (const op of writes) {
          if (op.kind === 'delete') {
            this.docs.delete(op.path);
          } else {
            const value = simulated.get(op.path);
            if (!value) continue;
            this.versionCounter += 1;
            this.docs.set(op.path, { data: value.data, version: this.versionCounter });
          }
        }

        return result;
      }
      throw new StorePreconditionError('Transaction conflicted too many times.');
    };

    const resultPromise = this.transactionTail.then(run, run);
    this.transactionTail = resultPromise.then(
      () => undefined,
      () => undefined
    );
    return resultPromise;
  }
}
