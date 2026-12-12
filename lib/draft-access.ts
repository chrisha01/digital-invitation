import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import type { SessionUser } from './auth';
import { planCap, planKey } from './plan-caps';
import { claimInvitationDraft, createInvitationDraft, verifyInvitationDraft } from './store';
import { discardImages } from './images';
import type { Invitation } from './types';

const ACTIVE_DRAFT_COOKIE = 'gatherly_draft_active';
const DRAFT_LIFETIME_SECONDS = 365 * 24 * 60 * 60;
const DRAFT_ID = /^inv_[a-f0-9]{32}$/i;
const DRAFT_SECRET = /^[A-Za-z0-9_-]{43}$/;

export type DraftProof = { invitationId: string; secret: string };
export type DraftClaimResult = 'claimed' | 'limit' | 'invalid' | 'none';

function draftCookieName(invitationId: string): string {
  return `gatherly_draft_${invitationId}`;
}

function digest(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

export async function createDraftCredential(invitation: Invitation): Promise<{ secret: string }> {
  const secret = randomBytes(32).toString('base64url');
  const expiredImageUrls = await createInvitationDraft(
    invitation,
    digest(secret),
    new Date(Date.now() + DRAFT_LIFETIME_SECONDS * 1000),
  );
  await discardImages(expiredImageUrls);
  return { secret };
}

export function draftProofFromRequest(request: Request, invitationId?: string): DraftProof | null {
  const cookies = new Map((request.headers.get('cookie') ?? '').split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const separator = part.indexOf('=');
      return [part.slice(0, separator), part.slice(separator + 1)] as const;
    }));
  const selectedId = invitationId ?? cookies.get(ACTIVE_DRAFT_COOKIE) ?? '';
  if (!DRAFT_ID.test(selectedId)) return null;
  const secret = cookies.get(draftCookieName(selectedId)) ?? '';
  return DRAFT_SECRET.test(secret)
    ? { invitationId: selectedId, secret }
    : null;
}

export async function hasDraftAccess(request: Request, invitationId: string): Promise<boolean> {
  const proof = draftProofFromRequest(request, invitationId);
  return Boolean(
    proof && proof.invitationId === invitationId &&
    await verifyInvitationDraft(invitationId, digest(proof.secret)),
  );
}

export function setDraftCookie(response: NextResponse, invitationId: string, secret: string): void {
  const options = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DRAFT_LIFETIME_SECONDS,
  } as const;
  response.cookies.set(draftCookieName(invitationId), secret, options);
  response.cookies.set(ACTIVE_DRAFT_COOKIE, invitationId, options);
}

export function clearDraftCookie(response: NextResponse, invitationId?: string, activeId?: string): void {
  const options = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  } as const;
  if (invitationId && DRAFT_ID.test(invitationId)) {
    response.cookies.set(draftCookieName(invitationId), '', options);
  }
  if (!invitationId || !activeId || invitationId === activeId) {
    response.cookies.set(ACTIVE_DRAFT_COOKIE, '', options);
  }
}

/** Claims only the draft named by this browser's proof; cap failures retain it. */
export async function claimDraftForUser(request: Request, user: SessionUser, invitationId?: string): Promise<DraftClaimResult> {
  const proof = draftProofFromRequest(request, invitationId);
  if (!proof) return 'none';
  return claimInvitationDraft(
    proof.invitationId,
    digest(proof.secret),
    user.id,
    planCap(planKey(user.plan)),
  );
}

/** A successful claim consumes the verifier and drops the browser's bearer. */
export async function applyDraftClaim(
  request: Request,
  response: NextResponse,
  user: SessionUser,
  invitationId?: string,
): Promise<DraftClaimResult> {
  const result = await claimDraftForUser(request, user, invitationId);
  if (result === 'claimed') {
    const proof = draftProofFromRequest(request, invitationId);
    if (proof) {
      const active = draftProofFromRequest(request)?.invitationId;
      clearDraftCookie(response, proof.invitationId, active);
    }
  }
  return result;
}
