import fs from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { config } from '../config.js';

/** Where image bytes live. Keys look like `shop/2026-12/<32 hex>.jpg` in every driver. */
export interface Storage {
  readonly name: 'local' | 'r2';
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Returns null when the object doesn't exist. */
  get(key: string): Promise<{ body: Readable; size?: number } | null>;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}

export const localRoot = path.resolve(config.UPLOAD_DIR);

/** Resolves a key under the root, refusing anything that escapes it. */
function localPath(key: string) {
  const full = path.resolve(localRoot, key);
  if (!full.startsWith(localRoot + path.sep)) throw new Error('Invalid storage key');
  return full;
}

export function localStorage(): Storage {
  return {
    name: 'local',
    async put(key, body) {
      const full = localPath(key);
      await fs.promises.mkdir(path.dirname(full), { recursive: true });
      await fs.promises.writeFile(full, body);
    },
    async get(key) {
      let full: string;
      try { full = localPath(key); } catch { return null; }
      const st = await fs.promises.stat(full).catch(() => null);
      if (!st?.isFile()) return null;
      return { body: fs.createReadStream(full), size: st.size };
    },
    async exists(key) {
      return !!(await fs.promises.stat(localPath(key)).catch(() => null))?.isFile();
    },
    async remove(key) {
      await fs.promises.rm(localPath(key), { force: true });
    },
  };
}

const isMissing = (e: any) => e?.name === 'NoSuchKey' || e?.name === 'NotFound' || e?.$metadata?.httpStatusCode === 404;

export function r2Storage(): Storage {
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_JURISDICTION } = config;
  if (!R2_ACCOUNT_ID || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error('STORAGE_DRIVER=r2 needs R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY');
  }
  const host = R2_JURISDICTION ? `${R2_ACCOUNT_ID}.${R2_JURISDICTION}.r2.cloudflarestorage.com` : `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${host}`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  const Bucket = R2_BUCKET;
  return {
    name: 'r2',
    async put(key, body, contentType) {
      await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }));
    },
    async get(key) {
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
        return { body: r.Body as Readable, size: r.ContentLength };
      } catch (e) {
        if (isMissing(e)) return null;
        throw e;
      }
    },
    async exists(key) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket, Key: key }));
        return true;
      } catch (e) {
        if (isMissing(e)) return false;
        throw e;
      }
    },
    async remove(key) {
      await s3.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
  };
}

export const storage: Storage = config.STORAGE_DRIVER === 'r2' ? r2Storage() : localStorage();

/** Public URL for a stored image: the bucket's public domain when configured, else streamed through the API. */
export function publicUrl(key: string | null | undefined) {
  if (!key) return null;
  if (storage.name === 'r2' && config.R2_PUBLIC_URL) return `${config.R2_PUBLIC_URL.replace(/\/$/, '')}/${key}`;
  return `/api/media/${key}`;
}
