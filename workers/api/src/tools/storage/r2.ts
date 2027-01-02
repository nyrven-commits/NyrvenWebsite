import { AwsClient } from 'aws4fetch';
import type { R2StorageConfig } from '../config';
import type { ObjectHead, ObjectStorage, SignedDownloadTarget, SignedUploadTarget } from './types';

function sanitizeDispositionFilename(filename: string): string {
  const cleaned = filename.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
  return cleaned || 'download.bin';
}

export class R2ObjectStorage implements ObjectStorage {
  private readonly client: AwsClient;
  private readonly bucket: string;
  private readonly endpoint: string;
  private readonly now: () => number;

  constructor(config: R2StorageConfig, now: () => number = () => Date.now()) {
    this.client = new AwsClient({
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      service: 's3',
      region: config.region,
      retries: 2,
    });
    this.bucket = config.bucket;
    this.endpoint = config.endpoint.replace(/\/+$/, '');
    this.now = now;
  }

  private objectUrl(key: string, pathStyle: 'path'): URL {
    const encodedKey = key.split('/').map(encodeURIComponent).join('/');
    return new URL(
      pathStyle === 'path'
        ? `${this.endpoint}/${encodeURIComponent(this.bucket)}/${encodedKey}`
        : `${this.endpoint}/${encodedKey}`
    );
  }

  async createUploadUrl(input: {
    key: string;
    contentType: string;
    expiresInSec: number;
    baseUrl: string;
  }): Promise<SignedUploadTarget> {
    const url = this.objectUrl(input.key, 'path');
    url.searchParams.set('X-Amz-Expires', String(Math.max(1, Math.floor(input.expiresInSec))));
    const signed = await this.client.sign(url.toString(), {
      method: 'PUT',
      aws: { signQuery: true },
    });
    return {
      url: signed.url.toString(),
      method: 'PUT',
      headers: { 'Content-Type': input.contentType },
      expiresAtMs: this.now() + input.expiresInSec * 1000,
    };
  }

  async createDownloadUrl(input: {
    key: string;
    filename: string;
    contentType?: string;
    expiresInSec: number;
    baseUrl: string;
  }): Promise<SignedDownloadTarget> {
    const url = this.objectUrl(input.key, 'path');
    const safeName = sanitizeDispositionFilename(input.filename);
    url.searchParams.set('X-Amz-Expires', String(Math.max(1, Math.floor(input.expiresInSec))));
    url.searchParams.set('response-content-disposition', `attachment; filename="${safeName}"`);
    if (input.contentType) {
      url.searchParams.set('response-content-type', input.contentType);
    }
    const signed = await this.client.sign(url.toString(), {
      method: 'GET',
      aws: { signQuery: true },
    });
    return {
      url: signed.url.toString(),
      expiresAtMs: this.now() + input.expiresInSec * 1000,
    };
  }

  async putObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const res = await this.client.fetch(this.objectUrl(key, 'path').toString(), {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: bytes as unknown as BodyInit,
    });
    if (!res.ok) {
      throw new Error(`R2 PUT failed with HTTP ${res.status}.`);
    }
  }

  async getObject(key: string): Promise<{ bytes: Uint8Array; contentType?: string } | null> {
    const res = await this.client.fetch(this.objectUrl(key, 'path').toString(), {
      method: 'GET',
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`R2 GET failed with HTTP ${res.status}.`);
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    return {
      bytes,
      contentType: res.headers.get('Content-Type') || undefined,
    };
  }

  async head(key: string): Promise<ObjectHead | null> {
    const res = await this.client.fetch(this.objectUrl(key, 'path').toString(), {
      method: 'HEAD',
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`R2 HEAD failed with HTTP ${res.status}.`);
    }
    const rawLength = res.headers.get('Content-Length');
    const size = rawLength ? Number(rawLength) : NaN;
    if (!Number.isFinite(size) || size < 0) {
      throw new Error('R2 HEAD response did not include a valid Content-Length.');
    }
    return {
      size,
      contentType: res.headers.get('Content-Type') || undefined,
    };
  }

  async delete(key: string): Promise<void> {
    const res = await this.client.fetch(this.objectUrl(key, 'path').toString(), {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`R2 DELETE failed with HTTP ${res.status}.`);
    }
  }
}
