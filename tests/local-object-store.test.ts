import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { deleteLocalObject, getLocalObject, listLocalObjects, putLocalObject } from '../lib/local-object-store';

describe('local object storage', () => {
  let root: string | undefined;

  afterEach(async () => {
    if (root) await rm(root, { recursive: true, force: true });
    root = undefined;
  });

  it('writes, reads, lists, and removes objects under a prefix', async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'gatherly-local-store-'));
    const bytes = Buffer.from('local image bytes');

    await putLocalObject(root, 'invitations/user-a/photo.jpg', bytes);

    expect(await getLocalObject(root, 'invitations/user-a/photo.jpg')).toEqual(bytes);
    expect(await listLocalObjects(root, 'invitations/user-a/')).toEqual([
      expect.objectContaining({ key: 'invitations/user-a/photo.jpg', size: bytes.length }),
    ]);
    await deleteLocalObject(root, 'invitations/user-a/photo.jpg');
    expect(await getLocalObject(root, 'invitations/user-a/photo.jpg')).toBeNull();
  });

  it('rejects object keys that escape the local storage root', async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'gatherly-local-store-'));
    await expect(putLocalObject(root, '../outside.txt', Buffer.from('no'))).rejects.toThrow('Invalid local object key');
  });
});
