import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

export type DevOutboxMessage = {
  id: string;
  kind: 'email' | 'sms';
  createdAt: string;
  to: string;
  from: string;
  subject?: string;
  text: string;
};

function outboxDirectory(kind: DevOutboxMessage['kind']): string | null {
  if (process.env.NODE_ENV === 'production') return null;
  const key = kind === 'email' ? 'LOCAL_EMAIL_OUTBOX_DIR' : 'LOCAL_SMS_OUTBOX_DIR';
  const configured = process.env[key]?.trim();
  return configured ? path.resolve(process.cwd(), configured) : null;
}

export function localOutboxConfigured(kind: DevOutboxMessage['kind']): boolean {
  return outboxDirectory(kind) !== null;
}

export async function writeLocalOutboxMessage(
  kind: DevOutboxMessage['kind'],
  message: Omit<DevOutboxMessage, 'id' | 'kind' | 'createdAt'>,
): Promise<void> {
  const directory = outboxDirectory(kind);
  if (!directory) throw new Error('Local outbox is available only in development.');
  const id = `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}`;
  const entry: DevOutboxMessage = { ...message, id, kind, createdAt: new Date().toISOString() };
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, `${id}.json`), JSON.stringify(entry, null, 2), { mode: 0o600 });
}

export async function readLocalOutbox(): Promise<DevOutboxMessage[]> {
  const entries: DevOutboxMessage[] = [];
  for (const kind of ['email', 'sms'] as const) {
    const directory = outboxDirectory(kind);
    if (!directory) continue;
    let names: string[];
    try {
      names = await readdir(directory);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      try {
        const entry = JSON.parse(await readFile(path.join(directory, name), 'utf8')) as DevOutboxMessage;
        if (entry.kind === kind && typeof entry.to === 'string' && typeof entry.text === 'string') entries.push(entry);
      } catch {
        // Ignore partial writes and unrelated files in the local outbox.
      }
    }
  }
  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
