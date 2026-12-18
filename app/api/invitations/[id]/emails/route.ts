import { currentUserFromRequest } from '@/lib/auth';
import { sendInvitationEmail } from '@/lib/invitation-email';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return sendInvitationEmail(request, id, await currentUserFromRequest(request));
}
