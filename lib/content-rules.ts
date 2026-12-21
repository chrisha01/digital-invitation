import { getPool } from './db';
import { editorUserFromRequest } from './event-page-editor-auth';
import { currentUserFromRequest, mobileUserFromRequest } from './auth';
import { verifyGuestToken } from './guest-token';
import { getInvitation } from './store';
import { hasDraftAccess } from './draft-access';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { sessionSecret } from './auth';
import type { NextResponse } from 'next/server';

export const CONTENT_RULES_VERSION = '2026-12-19';
const ANONYMOUS_RULES_COOKIE = 'gatherly_content_rules';

async function anonymousSignature() {
  return createHmac('sha256', await sessionSecret()).update('content-rules:' + CONTENT_RULES_VERSION).digest('base64url');
}

export async function anonymousRulesAccepted(request: Request) {
  const value = request.headers.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(ANONYMOUS_RULES_COOKIE + '='))?.slice(ANONYMOUS_RULES_COOKIE.length + 1);
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return false;
  return timingSafeEqual(Buffer.from(value), Buffer.from(await anonymousSignature()));
}

export async function canUseAnonymousRules(request: Request, invitationId?: string) {
  return !request.headers.has('x-gatherly-guest-id') && !request.headers.has('x-gatherly-guest-token') &&
    (!invitationId || await hasDraftAccess(request, invitationId));
}

export async function setAnonymousRules(response: NextResponse) {
  response.cookies.set(ANONYMOUS_RULES_COOKIE, await anonymousSignature(), { httpOnly: true, sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 365 * 24 * 60 * 60 });
}

/** Resolve identities from verified credentials, never from a client-supplied key. */
export async function contentRulesActor(request: Request, invitationId?: string) {
  const guestId = request.headers.get('x-gatherly-guest-id');
  const guestToken = request.headers.get('x-gatherly-guest-token');
  if (guestId || guestToken) {
    if (!invitationId || !guestId || !await verifyGuestToken(invitationId, guestId, guestToken)) return null;
    const invitation = await getInvitation(invitationId);
    return invitation?.guests.some(guest => guest.id === guestId) ? 'guest:' + guestId : null;
  }
  const user = await mobileUserFromRequest(request) ?? await currentUserFromRequest(request) ??
    await editorUserFromRequest(request, invitationId);
  return user ? 'user:' + user.id : null;
}

export async function hasContentRules(actor: string) {
  const result = await getPool().query('select 1 from content_rule_acceptances where actor_key=$1 and version=$2',
    [actor, CONTENT_RULES_VERSION]);
  return Boolean(result.rowCount);
}

export async function acceptContentRules(actor: string) {
  await getPool().query(`insert into content_rule_acceptances (actor_key, version) values ($1, $2)
    on conflict (actor_key, version) do nothing`, [actor, CONTENT_RULES_VERSION]);
}
