import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { deleteLocalObject, getLocalObject, listLocalObjects, localObjectRoot, putLocalObject } from './local-object-store';

/** Matches the limit the editor enforces before it even sends the file. */
export const MAX_IMAGE_BYTES = 3_500_000;
/** Generous account-level ceiling so unused uploads cannot grow without bound. */
export const MAX_ACCOUNT_IMAGE_BYTES = 128 * 1024 * 1024;
export const MAX_ACCOUNT_IMAGE_OBJECTS = 1_000;

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/**
 * Reads the container from the bytes rather than the declared type: the browser
 * decides what goes in the multipart part, and nothing stops a client from
 * labelling an HTML file as image/png.
 */
export function sniffImageType(bytes: Uint8Array): string | null {
  const head = (offset: number, length: number) =>
    bytes.length >= offset + length
      ? Buffer.from(bytes.subarray(offset, offset + length)).toString('latin1')
      : '';
  const startsWith = (expected: number[]) => expected.every((value, index) => bytes[index] === value);

  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (head(0, 4) === 'GIF8') return 'image/gif';
  if (head(0, 4) === 'RIFF' && head(8, 4) === 'WEBP') return 'image/webp';
  if (head(4, 4) === 'ftyp' && (head(8, 4) === 'avif' || head(8, 4) === 'avis')) return 'image/avif';
  return null;
}

type Settings = {
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  region: string;
  legacyPublicBase?: string;
};

type PrivateSettings = {
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  region: string;
};

/** Everything an upload needs, or null when the server has no bucket. */
function settings(): Settings | null {
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
  if (!bucket || !accessKeyId || !secretAccessKey) return null;

  // R2 needs an endpoint and region=auto; plain S3 needs neither.
  const endpoint = process.env.S3_ENDPOINT?.trim() || undefined;
  return {
    bucket,
    accessKeyId,
    secretAccessKey,
    endpoint,
    region: process.env.S3_REGION?.trim() || (endpoint ? 'auto' : 'us-east-1'),
    // Kept only so older public R2/S3 URLs already stored in invitations can
    // still be recognized for replacement and cleanup.
    legacyPublicBase: process.env.S3_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') || undefined,
  };
}

function privateSettings(): PrivateSettings | null {
  const bucket = process.env.CAMERA_S3_BUCKET?.trim();
  const accessKeyId = process.env.CAMERA_S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.CAMERA_S3_SECRET_ACCESS_KEY?.trim();
  if (!bucket || !accessKeyId || !secretAccessKey) return null;
  const endpoint = process.env.CAMERA_S3_ENDPOINT?.trim() || undefined;
  return {
    bucket,
    accessKeyId,
    secretAccessKey,
    endpoint,
    region: process.env.CAMERA_S3_REGION?.trim() || (endpoint ? 'auto' : 'us-east-1'),
  };
}

export function storageConfigured(): boolean {
  return settings() !== null || localObjectRoot('LOCAL_STORAGE_DIR') !== null;
}

let cached: { client: S3Client; settings: Settings } | null = null;
let privateCached: { client: S3Client; settings: PrivateSettings } | null = null;

function storage() {
  if (!cached) {
    const current = settings();
    if (!current) throw new Error('Object storage is not configured.');
    cached = {
      settings: current,
      client: new S3Client({
        region: current.region,
        endpoint: current.endpoint,
        forcePathStyle: Boolean(current.endpoint),
        credentials: {
          accessKeyId: current.accessKeyId,
          secretAccessKey: current.secretAccessKey,
        },
      }),
    };
  }
  return cached;
}

function privateStorage() {
  if (!privateCached) {
    const current = privateSettings();
    if (!current) throw new Error('Private camera object storage is not configured.');
    privateCached = {
      settings: current,
      client: new S3Client({
        region: current.region,
        endpoint: current.endpoint,
        forcePathStyle: Boolean(current.endpoint),
        credentials: {
          accessKeyId: current.accessKeyId,
          secretAccessKey: current.secretAccessKey,
        },
      }),
    };
  }
  return privateCached;
}

/** Key behind a URL this app stored; null for data URLs and foreign links. */
export function objectKey(url: string): string | null {
  const current = settings();
  if (!current && !localObjectRoot('LOCAL_STORAGE_DIR')) return null;
  const privatePrefix = '/api/images/';
  if (url.startsWith(privatePrefix)) {
    try {
      const encodedKey = url.slice(privatePrefix.length).split('?')[0];
      const key = encodedKey.split('/').map(decodeURIComponent).join('/');
      return /^invitations\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9-]+\.(jpg|png|webp|gif|avif)$/i.test(key)
        ? key
        : null;
    } catch {
      return null;
    }
  }
  if (!current?.legacyPublicBase || !url.startsWith(`${current.legacyPublicBase}/`)) return null;
  const legacyPath = url.slice(current.legacyPublicBase.length + 1).split('?')[0];
  try {
    const key = legacyPath ? decodeURIComponent(legacyPath) : '';
    return /^invitations\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9-]+\.(jpg|png|webp|gif|avif)$/i.test(key)
      ? key
      : null;
  } catch {
    return null;
  }
}

/** True when a stored image URL points at the legacy public bucket/CDN origin. */
export function isLegacyPublicImageUrl(url: string): boolean {
  const current = settings();
  return Boolean(
    current?.legacyPublicBase &&
    url.startsWith(`${current.legacyPublicBase}/`) &&
    objectKey(url),
  );
}

/** Rewrites legacy public storage links to this app's private-bucket route. */
export function privateImageUrl(url: string): string {
  const key = objectKey(url);
  return key ? `/api/images/${key.split('/').map(encodeURIComponent).join('/')}` : url;
}

/** Stores one image and returns the URL to keep in the invitation document. */
export async function putImage(
  ownerId: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<string> {
  const extension = EXTENSIONS[contentType];
  if (!extension) throw new Error(`Unsupported image type ${contentType}.`);

  const key = `invitations/${ownerId}/${Date.now().toString(36)}-${randomBytes(6).toString('hex')}.${extension}`;
  const localRoot = localObjectRoot('LOCAL_STORAGE_DIR');
  if (localRoot) {
    await putLocalObject(localRoot, key, bytes);
    return `/api/images/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  const { client, settings: current } = storage();

  await client.send(
    new PutObjectCommand({
      Bucket: current.bucket,
      Key: key,
      Body: bytes,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );

  return `/api/images/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/** Reads a public invitation image from the private bucket for the image route. */
export async function getStoredImage(key: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!key.startsWith('invitations/')) return null;
  const localRoot = localObjectRoot('LOCAL_STORAGE_DIR');
  if (localRoot) {
    const bytes = await getLocalObject(localRoot, key);
    if (!bytes) return null;
    const extension = path.extname(key).toLowerCase();
    const contentType = Object.entries(EXTENSIONS).find(([, suffix]) => `.${suffix}` === extension)?.[0]
      ?? 'application/octet-stream';
    return { bytes, contentType };
  }

  const { client, settings: current } = storage();
  try {
    const object = await client.send(new GetObjectCommand({ Bucket: current.bucket, Key: key }));
    if (!object.Body) return null;
    const contentType = object.ContentType || 'application/octet-stream';
    return { bytes: await object.Body.transformToByteArray(), contentType };
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
}

/** Private camera bytes for the authenticated moderation review route only. */
export async function getPrivateCameraImage(key: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!key.startsWith('camera/')) return null;
  const localRoot = localObjectRoot('CAMERA_LOCAL_STORAGE_DIR');
  if (localRoot) {
    const bytes = await getLocalObject(localRoot, key);
    return bytes ? { bytes, contentType: 'image/jpeg' } : null;
  }
  const { client, settings: current } = privateStorage();
  try {
    const object = await client.send(new GetObjectCommand({ Bucket: current.bucket, Key: key }));
    return object.Body ? { bytes: await object.Body.transformToByteArray(), contentType: object.ContentType || 'application/octet-stream' } : null;
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
}

/**
 * Measures one account's stored invitation artwork before accepting another
 * upload. Stop once the object-count ceiling is crossed; callers serialize this
 * check with their account row lock so parallel uploads cannot race past quota.
 */
export async function imageStorageUsage(
  ownerId: string,
): Promise<{ bytes: number; objects: number }> {
  const prefix = `invitations/${ownerId}/`;
  const localRoot = localObjectRoot('LOCAL_STORAGE_DIR');
  if (localRoot) {
    const objects = await listLocalObjects(localRoot, prefix);
    return {
      bytes: objects.reduce((sum, object) => sum + object.size, 0),
      objects: objects.length,
    };
  }

  const { client, settings: current } = storage();
  let bytes = 0;
  let objects = 0;
  let token: string | undefined;

  do {
    const page = await client.send(
      new ListObjectsV2Command({
        Bucket: current.bucket,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    for (const entry of page.Contents ?? []) {
      if (!entry.Key) continue;
      objects += 1;
      bytes += entry.Size ?? 0;
      if (objects > MAX_ACCOUNT_IMAGE_OBJECTS) {
        return { bytes, objects };
      }
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);

  return { bytes, objects };
}

/** Deletes one stored object; anything that is not ours is ignored. */
export async function deleteImage(url: string): Promise<void> {
  const key = objectKey(url);
  if (!key) return;
  await deleteStoredKey(key);
}

export async function deleteStoredKey(key: string): Promise<void> {
  if (key.startsWith('camera:')) {
    const cameraKey = key.slice('camera:'.length);
    if (!cameraKey.startsWith('camera/')) throw new Error('Invalid private camera object key.');
    const localRoot = localObjectRoot('CAMERA_LOCAL_STORAGE_DIR');
    if (localRoot) {
      await deleteLocalObject(localRoot, cameraKey);
      return;
    }
    const { client, settings: current } = privateStorage();
    await client.send(new DeleteObjectCommand({ Bucket: current.bucket, Key: cameraKey }));
    return;
  }
  const localRoot = localObjectRoot('LOCAL_STORAGE_DIR');
  if (localRoot) {
    await deleteLocalObject(localRoot, key);
    return;
  }
  const { client, settings: current } = storage();
  await client.send(new DeleteObjectCommand({ Bucket: current.bucket, Key: key }));
}

/** Invitation artwork in the public bucket, for the orphan sweep. */
export async function listStoredImages(): Promise<{ key: string; lastModified: Date }[]> {
  const localRoot = localObjectRoot('LOCAL_STORAGE_DIR');
  if (localRoot) {
    return (await listLocalObjects(localRoot, 'invitations/')).map(({ key, lastModified }) => ({ key, lastModified }));
  }
  const { client, settings: current } = storage();
  return listPrefix(client, current.bucket, 'invitations/', '');
}

/** Photos in the private camera bucket, namespaced for the shared sweep. */
export async function listStoredCameraImages(): Promise<{ key: string; lastModified: Date }[]> {
  const localRoot = localObjectRoot('CAMERA_LOCAL_STORAGE_DIR');
  if (localRoot) {
    return (await listLocalObjects(localRoot, 'camera/')).map(({ key, lastModified }) => ({ key: `camera:${key}`, lastModified }));
  }
  const current = privateSettings();
  if (!current) return [];
  const { client } = privateStorage();
  return listPrefix(client, current.bucket, 'camera/', 'camera:');
}

async function listPrefix(
  client: S3Client,
  bucket: string,
  prefix: string,
  keyNamespace: string,
): Promise<{ key: string; lastModified: Date }[]> {
  const objects: { key: string; lastModified: Date }[] = [];
  let token: string | undefined;
  do {
    const page = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    for (const entry of page.Contents ?? []) {
      if (entry.Key) {
        objects.push({
          key: `${keyNamespace}${entry.Key}`,
          lastModified: entry.LastModified ?? new Date(0),
        });
      }
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return objects;
}
