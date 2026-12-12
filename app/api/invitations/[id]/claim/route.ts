import { NextResponse } from 'next/server';
import { currentUserFromRequest } from '@/lib/auth';
import {
  applyDraftClaim,
  clearDraftCookie,
  draftProofFromRequest,
} from '@/lib/draft-access';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'This request could not be verified.' }, { status: 403 });
  }
  const user = await currentUserFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Sign in to claim this invitation.' }, { status: 401 });

  const proof = draftProofFromRequest(request, id);
  if (!proof) {
    return NextResponse.json({ error: 'This browser cannot prove ownership of that draft.' }, { status: 404 });
  }

  const response = NextResponse.json({ ok: true });
  const result = await applyDraftClaim(request, response, user, id);
  if (result === 'claimed') return response;
  if (result === 'limit') {
    return NextResponse.json(
      { error: 'Your plan is at its invitation limit. Free a spot or upgrade, then try again.' },
      { status: 409 },
    );
  }
  const expired = NextResponse.json({ error: 'This draft recovery link has expired.' }, { status: 410 });
  const active = draftProofFromRequest(request)?.invitationId;
  clearDraftCookie(expired, id, active);
  return expired;
}
