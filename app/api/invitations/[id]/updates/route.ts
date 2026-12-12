import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { newId } from '@/lib/defaults';
import { getInvitation, mutateInvitation } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const [{ id }, user, body] = await Promise.all([
    ctx.params,
    currentUserFromRequest(request),
    request.json().catch(() => null) as Promise<{ message?: string } | null>,
  ]);
  const invitation = await getInvitation(id);
  if (!invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Invitation not found.' }, { status: 404 });
  }
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 500) {
    return NextResponse.json({ error: 'Write an update of 1 to 500 characters.' }, { status: 400 });
  }

  const update = { id: newId('update'), message, createdAt: new Date().toISOString() };
  const updated = await mutateInvitation(id, (current) => {
    current.updates = [...(current.updates ?? []), update].slice(-20);
  });
  if (!updated) return NextResponse.json({ error: 'Invitation not found.' }, { status: 404 });
  return NextResponse.json({ update }, { status: 201 });
}
