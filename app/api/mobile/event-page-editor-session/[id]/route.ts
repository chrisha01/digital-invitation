import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { EDITOR_COOKIE, editorCookieOptions, issueEditorSession } from '@/lib/event-page-editor-auth';
import { eventPagesAllowed } from '@/lib/plan-caps';
import { getInvitation, isExpiredInvitationDraft, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };

/** Exchange an authenticated app request for a short-lived WebView session. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await mobileUserFromRequest(request);
  if (!user) return new Response('Sign in again to open the editor.', { status: 401, headers });
  const { id } = await params;
  const invitation = await getInvitation(id);
  if (!invitation || await isExpiredInvitationDraft(id) || !canManage(invitation, user) ||
      !await eventPagesAllowed(await ownerPlan(invitation.ownerId))) {
    return new Response('Event Page unavailable.', { status: 404, headers });
  }
  const response = new NextResponse(null, { status: 303, headers: {
    ...headers, Location: '/mobile-event-page-editor/' + encodeURIComponent(id),
  } });
  response.cookies.set(EDITOR_COOKIE, await issueEditorSession(user, id), editorCookieOptions());
  return response;
}
