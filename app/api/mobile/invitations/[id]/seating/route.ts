import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { seatingAllowed } from '@/lib/plan-caps';
import { cleanSeating, dropUnknownChairs, resolveSeating } from '@/lib/seating';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import type { Invitation } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const headers = { 'cache-control': 'private, no-store' };
const failure = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

function projection(inv: Invitation, plan: string) {
  const allowed = seatingAllowed(plan);
  return {
    allowed, plan,
    seating: resolveSeating(allowed ? inv.seating : undefined, new Map(inv.guests.map(guest => [guest.id, guest]))),
    guests: allowed ? inv.guests.map(({ id, name, status, approvalStatus, adults, children, plusOnes, tag, companionOf }) =>
      ({ id, name, status, approvalStatus, adults, children, plusOnes, tag, companionOf })) : [],
  };
}

async function authorize(request: Request, context: Context) {
  const user = await mobileUserFromRequest(request);
  if (!user) return failure('Sign in again to continue.', 401);
  const { id } = await context.params;
  const invitation = await getInvitation(id);
  if (!invitation || !canManage(invitation, user)) return failure('Invitation not found.', 404);
  const plan = await ownerPlan(invitation.ownerId);
  return { user, invitation, plan };
}

export async function GET(request: Request, context: Context) {
  try {
    const access = await authorize(request, context);
    if (access instanceof Response) return access;
    return NextResponse.json(projection(access.invitation, access.plan), { headers });
  } catch {
    return failure('Seating is temporarily unavailable.', 503);
  }
}

class SeatingConflict extends Error {}
class AccessRevoked extends Error {}

export async function PUT(request: Request, context: Context) {
  try {
    const access = await authorize(request, context);
    if (access instanceof Response) return access;
    if (!seatingAllowed(access.plan)) return failure('Seating is available on Letter and Suite.', 403);
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return failure('Invalid seating plan.', 400);
    }
    const reader = request.body?.getReader();
    if (!reader) return failure('Invalid seating plan.', 400);
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 2 * 1024 * 1024) {
          await reader.cancel();
          return failure('Seating plan is too large.', 413);
        }
        chunks.push(Buffer.from(value));
      }
    } finally { reader.releaseLock(); }
    let body: { seating?: unknown; expectedUpdatedAt?: unknown };
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { return failure('Invalid seating plan.', 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !(body.expectedUpdatedAt === null || typeof body.expectedUpdatedAt === 'string')) {
      return failure('A seating revision is required.', 400);
    }
    const seating = cleanSeating(body.seating);
    if (!seating) return failure('Invalid seating plan.', 400);
    const updated = await mutateInvitation(access.invitation.id, invitation => {
      if (!canManage(invitation, access.user)) throw new AccessRevoked();
      if ((invitation.seating?.updatedAt ?? null) !== body.expectedUpdatedAt) throw new SeatingConflict();
      invitation.seating = {
        ...dropUnknownChairs(seating, invitation.guests),
        updatedAt: new Date().toISOString(),
      };
    });
    if (!updated) return failure('Invitation not found.', 404);
    return NextResponse.json(projection(updated, access.plan), { headers });
  } catch (error) {
    if (error instanceof SeatingConflict) return failure('The seating plan changed. Reload it before saving.', 409);
    if (error instanceof AccessRevoked) return failure('Invitation not found.', 404);
    return failure('Seating is temporarily unavailable.', 503);
  }
}
