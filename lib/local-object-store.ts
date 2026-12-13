import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type LocalObjectInfo = {
  key: string;
  size: number;
  lastModified: Date;
};

/** Local object storage is opt-in and never used by production builds. */
export function localObjectRoot(variable: string): string | null {
  if (process.env.NODE_ENV === 'production') return null;
  const configured = process.env[variable]?.trim();
  return configured ? path.resolve(process.cwd(), configured) : null;
}

function objectPath(root: string, key: string): string {
  const segments = key.replaceAll('\\', '/').split('/');
  if (!segments.length || segments.some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Invalid local object key.');
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, ...segments);
  if (!resolved.startsWith(`${resolvedRoot}${path.sep}`)) throw new Error('Invalid local object key.');
  return resolved;
}

export async function putLocalObject(root: string, key: string, bytes: Uint8Array): Promise<void> {
  const file = objectPath(root, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
}

export async function getLocalObject(root: string, key: string): Promise<Buffer | null> {
  try {
    return await readFile(objectPath(root, key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function deleteLocalObject(root: string, key: string): Promise<void> {
  try {
    await unlink(objectPath(root, key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

export async function listLocalObjects(root: string, prefix: string): Promise<LocalObjectInfo[]> {
  const normalizedPrefix = prefix.replaceAll('\\', '/').replace(/^\/+|\/+$/g, '');
  const directory = normalizedPrefix ? objectPath(root, normalizedPrefix) : path.resolve(root);
  const objects: LocalObjectInfo[] = [];

  const visit = async (current: string): Promise<void> => {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        await visit(fullPath);
      } else if (entry.isFile()) {
        const metadata = await stat(fullPath);
        const key = path.relative(root, fullPath).split(path.sep).join('/');
        if (key.startsWith(normalizedPrefix ? `${normalizedPrefix}/` : '')) {
          objects.push({ key, size: metadata.size, lastModified: metadata.mtime });
        }
      }
    }
  };

  await visit(directory);
  return objects;
}
