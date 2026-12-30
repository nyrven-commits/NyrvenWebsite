export interface StoredDoc<T> {
  data: T;
  updateTimeMs: number;
}

export interface DocTransaction {
  get<T>(path: string): Promise<T | null>;
  create<T>(path: string, data: T): void;
  /**
   * Replaces the document when fieldPaths is omitted. When fieldPaths is
   * provided, only those top-level fields are merged into the existing doc.
   */
  update<T extends object>(path: string, data: T, fieldPaths?: string[]): void;
  delete(path: string): void;
}

export interface DocStore {
  getDoc<T>(path: string): Promise<StoredDoc<T> | null>;
  setDoc<T>(path: string, data: T): Promise<void>;
  deleteDoc(path: string): Promise<void>;
  runTransaction<T>(fn: (tx: DocTransaction) => Promise<T>): Promise<T>;
  queryDueQueue(nowMs: number, limit: number): Promise<Array<{ id: string; data: Record<string, unknown> }>>;
}

export class StorePreconditionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorePreconditionError';
  }
}
