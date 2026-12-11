import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { newId } from '@/lib/defaults';
import { smsAllowed } from '@/lib/plan-caps';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import { smsSetup, textRecipients } from '@/lib/sms';
import { dispatchReservedText, reserveTextAllowance, SMS_CUTOVER_MESSAGE, SMS_DISABLED_MESSAGE } from '@/lib/text-allowance';
import type { TextAudience, TextBlast } from '@/lib/types';

export const dynamic = 'force-dynamic';

const AUDIENCES: TextAudience[] = ['attending', 'pending', 'all'];

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as
    | { body?: string; audience?: string }
    | null;

  const text = typeof body?.body === 'string' ? body.body.trim().slice(0, 480) : '';
  const audience = AUDIENCES.includes(body?.audience as TextAudience)
    ? (body?.audience as TextAudience)
    : 'attending';

  if (!text) return NextResponse.json({ error: 'Write the message first.' }, { status: 400 });

  const user = await currentUserFromRequest(request);
  const invitation = await getInvitation(id);
  if (!invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  // Texting is a paid feature. The owner's plan decides, not the co-host's,
  // exactly as the guest cap and the seating plan do.
  const plan = await ownerPlan(invitation.ownerId);
  if (!smsAllowed(plan)) {
    return NextResponse.json(
      {
        error: 'Text messages start on the Letter plan. Upgrade to send texts.',
        reason: 'sms',
        plan,
      },
      { status: 403 },
    );
  }

  const setup = smsSetup();
  if (!setup.provider) {
    return NextResponse.json({ error: SMS_DISABLED_MESSAGE, reason: 'sms-disabled' }, { status: 503 });
  }

  const recipients = textRecipients(invitation.guests, audience);
  if (!recipients.length) {
    return NextResponse.json(
      { error: 'Nobody in that group has a number and consent to be texted.' },
      { status: 400 },
    );
  }

  // A monthly ceiling, so a paid account cannot turn the app into a bulk SMS
  // gateway. The claim is taken against the account row before the provider is
  // called, so two sends arriving together cannot both pass it.
  const reservation = await reserveTextAllowance(invitation.ownerId, plan, recipients.length);
  if (!reservation.ok) {
    return NextResponse.json(
      {
        error: reservation.reason === 'cutover' ? SMS_CUTOVER_MESSAGE : reservation.remaining
          ? `This would send ${recipients.length} texts, and ${reservation.remaining} of this month's ${reservation.limit} are left.`
          : `This month's ${reservation.limit} texts are used up. They renew on the first of next month (UTC).`,
        ...reservation,
      },
      { status: 429 },
    );
  }

  let queued = 0;
  let unknown = 0;
  const failures: { guest: string; reason: string }[] = [];
  for (const [index, guest] of recipients.entries()) {
    const result = await dispatchReservedText(reservation.id, index + 1, setup, guest.phone as string, text);
    if (result.outcome === 'accepted') queued += 1;
    else if (result.outcome === 'unknown') unknown += 1;
    else failures.push({ guest: guest.name, reason: result.reason });
  }

  const blast: TextBlast = {
    id: newId('text'),
    body: text,
    audience,
    sentAt: new Date().toISOString(),
    recipients: recipients.length,
    queued,
    unknown,
    failed: failures.length,
    status: queued === recipients.length ? 'queued' : queued ? 'partial' : unknown ? 'unknown' : 'failed',
    ...(failures.length
      ? { detail: failures.slice(0, 3).map((f) => `${f.guest}: ${f.reason}`).join(' · ') }
      : {}),
  };
  const updated = await mutateInvitation(id, (current) => {
    current.texts = [...(current.texts ?? []), blast].slice(-30);
  });

  return NextResponse.json({
    blast,
    queued,
    unknown,
    failed: failures.length,
    recipients: recipients.length,
    failures: failures.slice(0, 5),
    texts: updated?.texts ?? [blast],
  });
}
