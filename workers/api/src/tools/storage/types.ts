export interface SignedUploadTarget {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAtMs: number;
}

export interface SignedDownloadTarget {
  url: string;
  expiresAtMs: number;
}

export interface ObjectHead {
  size: number;
  contentType?: string;
}

export interface StoredObject {
  bytes: Uint8Array;
  contentType?: string;
}

export interface ObjectStorage {
  putObject(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  getObject(key: string): Promise<StoredObject | null>;
  createUploadUrl(input: {
    key: string;
    contentType: string;
    expiresInSec: number;
    baseUrl: string;
  }): Promise<SignedUploadTarget>;
  createDownloadUrl(input: {
    key: string;
    filename: string;
    contentType?: string;
    expiresInSec: number;
    baseUrl: string;
  }): Promise<SignedDownloadTarget>;
  head(key: string): Promise<ObjectHead | null>;
  delete(key: string): Promise<void>;
}
