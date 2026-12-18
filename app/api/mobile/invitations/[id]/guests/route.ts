import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { getInvitation } from '@/lib/store';
import type { Guest } from '@/lib/types';
import { postGuests as add, patchGuests as edit, deleteGuests as remove } from '@/lib/guest-management-handlers';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };
type Context = { params: Promise<{ id: string }> };
const publicGuest = ({ id, name, email, status, approvalStatus, checkedInAt }: Guest) =>
  ({ id, name, email, status, approvalStatus, checkedInAt });
const failure = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

async function authorize(request: Request, context: Context) {
  const user = await mobileUserFromRequest(request);
  if (!user) return failure('Sign in again to continue.', 401);
  const { id } = await context.params;
  const invitation = await getInvitation(id);
  if (!invitation || !canManage(invitation, user)) return failure('Invitation not found.', 404);
  return { invitation, user };
}

export async function GET(request: Request, context: Context) {
  try {
    const result = await authorize(request, context);
    if (result instanceof Response) return result;
    return NextResponse.json({ guests: result.invitation.guests.map(publicGuest) }, { headers });
  } catch {
    return failure('Guests are temporarily unavailable.', 503);
  }
}

// Reuse the web mutations so plan caps, capacity and seating rules stay shared.
async function mutate(request: Request, context: Context, action: typeof add) {
  try {
    const access = await authorize(request, context);
    if (access instanceof Response) return access;
    let forwarded = request;
    if (request.method !== 'DELETE') {
      const reader = request.body?.getReader();
      if (!reader) return failure('Missing guest details.', 400);
      const chunks: Buffer[] = [];
      let size = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 8192) { await reader.cancel(); return failure('Request too large.', 413); }
          chunks.push(Buffer.from(value));
        }
      } finally { reader.releaseLock(); }
      let body: Record<string, unknown>;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return failure('Invalid guest details.', 400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return failure('Invalid guest details.', 400);
      const clean = (value: unknown) => {
        const row = value && typeof value === 'object' ? value as Record<string, unknown> : {};
        return Object.fromEntries(['name', 'email'].filter(key => typeof row[key] === 'string').map(key => [key, row[key]]));
      };
      const payload = request.method === 'POST' ? clean(body) : {
        guestId: typeof body.guestId === 'string' ? body.guestId : '',
        patch: clean(body.patch),
      };
      forwarded = new Request(request.url, { method: request.method, headers: request.headers, body: JSON.stringify(payload) });
    }
    const response = await action(forwarded, context, access.user);
    const body = await response.json() as { guests?: Guest[]; error?: string };
    if (!response.ok) return failure(body.error || 'Could not update guests.', response.status);
    return NextResponse.json({ guests: (body.guests ?? []).map(publicGuest) }, { headers });
  } catch {
    return failure('Guests are temporarily unavailable.', 503);
  }
}
export function POST(request: Request, context: Context) { return mutate(request, context, add); }
export function PATCH(request: Request, context: Context) { return mutate(request, context, edit); }
export function DELETE(request: Request, context: Context) { return mutate(request, context, remove); }
