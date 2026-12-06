import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { sessionSecret } from './auth';
import { getPool } from './db';

/**
 * A personal link names one guest, and the id on its own cannot do that: the
 * guest id is printed in every entry pass and was, until the guest page was
 * reduced to a projection, in the public page's payload. So the link carries a
 * signature over the invitation and guest pair, and the reply endpoint only
 * trusts an id that arrives with a signature this server issued.
 *
 * Nothing here is user input: the key is the same session secret the cookies
 * are signed with, so a token survives a restart and works on every instance.
 */
const scope = (invitationId: string, guestId: string) => `guest:${invitationId}:${guestId}`;

export async function guestToken(invitationId: string, guestId: string): Promise<string> {
  const secret = await sessionSecret();
  return createHmac('sha256', secret).update(scope(invitationId, guestId)).digest('base64url').slice(0, 22);
}

export async function verifyGuestToken(
  invitationId: string,
  guestId: string,
  token: string | null | undefined,
): Promise<boolean> {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(token)) return false;
  const expected = Buffer.from(await guestToken(invitationId, guestId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Browser-held personal proof for someone who replied on a generic link. */
export const REPLY_COOKIE = 'gatherly_reply';

export function readReplyCookie(value: string | undefined) {
  const pair = value?.match(/^([A-Za-z0-9_-]{1,80})\.([A-Za-z0-9_-]{22})$/);
  return pair ? { id: pair[1], token: pair[2] } : null;
}

async function guestLinkCode(invitationId: string, guestId: string): Promise<string> {
  const pool = getPool();
  const existing = await pool.query<{ code: string }>(
    'select code from guest_link_aliases where invitation_id = $1 and guest_id = $2',
    [invitationId, guestId],
  );
  if (existing.rows[0]) return existing.rows[0].code;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomBytes(9).toString('base64url');
    try {
      const inserted = await pool.query<{ code: string }>(
        `insert into guest_link_aliases (code, invitation_id, guest_id)
         values ($1, $2, $3)
         on conflict (invitation_id, guest_id) do nothing
         returning code`,
        [code, invitationId, guestId],
      );
      if (inserted.rows[0]) return inserted.rows[0].code;
      const raced = await pool.query<{ code: string }>(
        'select code from guest_link_aliases where invitation_id = $1 and guest_id = $2',
        [invitationId, guestId],
      );
      if (raced.rows[0]) return raced.rows[0].code;
    } catch (error) {
      if ((error as { code?: string }).code !== '23505') throw error;
    }
  }
  throw new Error('Could not create a short guest link. Please try again.');
}

/** Short, stable guest links for the host dashboard and guest management page. */
export async function guestTokens(
  invitationId: string,
  guestIds: string[],
): Promise<Record<string, string>> {
  const entries = await Promise.all(
    guestIds.map(async (guestId) => [guestId, await guestLinkCode(invitationId, guestId)] as const),
  );
  return Object.fromEntries(entries);
}

/** The link a guest is sent: a compact alias that redirects to their signed RSVP. */
export async function guestLink(
  origin: string,
  invitationId: string,
  guestId: string,
): Promise<string> {
  return `${origin}/g/${await guestLinkCode(invitationId, guestId)}`;
}
