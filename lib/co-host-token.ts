import { createHmac, timingSafeEqual } from 'node:crypto';
import { sessionSecret } from './auth';

const LINK_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

async function signature(id: string, payload: string): Promise<string> {
  return createHmac('sha256', await sessionSecret())
    .update(JSON.stringify(['gatherly.co-host.v1', id, payload]))
    .digest('base64url');
}

export async function coHostAcceptLink(origin: string, id: string, nonce: string, now = Date.now()) {
  const payload = `${nonce}.${now + LINK_LIFETIME_MS}`;
  const token = `${payload}.${await signature(id, payload)}`;
  return `${origin}/co-host/${encodeURIComponent(id)}?${new URLSearchParams({ token })}`;
}

export async function readCoHostToken(id: string, token: string) {
  const parts = /^([0-9a-f-]{36})\.([0-9]{1,15})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!parts) return null;
  const [, nonce, expiration, supplied] = parts;
  const expiresAt = Number(expiration);
  if (expiresAt <= Date.now()) return null;
  const expected = await signature(id, `${nonce}.${expiration}`);
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected)) ? { nonce, expiresAt } : null;
}
