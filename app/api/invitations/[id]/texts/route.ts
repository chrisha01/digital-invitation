import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUser } from '@/lib/auth';
import { newId } from '@/lib/defaults';
import { smsAllowed } from '@/lib/plan-caps';
import { getInvitation, mutateInvitation, ownerPlan, releaseTexts } from '@/lib/store';
import { sendText, smsSetup, textRecipients } from '@/lib/sms';
import { reserveTextAllowance } from '@/lib/text-allowance';
import type { TextAudience, TextBlast } from '@/lib/types';

export const dynamic = 'force-dynamic';

const AUDIENCES: TextAudience[] = ['attending', 'pending', 'all'];

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as
    | { body?: string; audience?: string }
    | null;

  const text = (body?.body ?? '').trim().slice(0, 480);
  const audience = AUDIENCES.includes(body?.audience as TextAudience)
    ? (body?.audience as TextAudience)
    : 'attending';

  if (!text) return NextResponse.json({ error: 'Write the message first.' }, { status: 400 });

  const user = await currentUser();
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
        error: reservation.remaining
          ? `This would send ${recipients.length} texts, and ${reservation.remaining} of this month's ${reservation.limit} are left.`
          : `This month's ${reservation.limit} texts are used up. They renew on the first of next month.`,
        reason: 'allowance',
        ...reservation,
      },
      { status: 429 },
    );
  }

  try {
    const setup = smsSetup();
    const record = (blast: TextBlast) =>
      mutateInvitation(id, (current) => {
        current.texts = [...(current.texts ?? []), blast].slice(-30);
      });

    if (!setup.provider) {
      // Nothing leaves the app until a provider is connected; the attempt is logged.
      const blast: TextBlast = {
        id: newId('text'),
        body: text,
        audience,
        sentAt: new Date().toISOString(),
        recipients: recipients.length,
        delivered: 0,
        failed: 0,
        status: 'not-configured',
        detail: `Add ${setup.missing.join(', ')} to .env and restart to send.`,
      };
      const updated = await record(blast);
      return NextResponse.json(
        {
          error: 'Sending is off until an SMS provider is connected.',
          missing: setup.missing,
          recipients: recipients.length,
          texts: updated?.texts ?? [blast],
        },
        { status: 501 },
      );
    }

    let delivered = 0;
    const failures: { guest: string; reason: string }[] = [];
    for (const guest of recipients) {
      try {
        await sendText(setup, guest.phone as string, text);
        delivered += 1;
      } catch (error) {
        failures.push({
          guest: guest.name,
          reason: error instanceof Error ? error.message.slice(0, 200) : 'Unknown error',
        });
      }
    }

    const blast: TextBlast = {
      id: newId('text'),
      body: text,
      audience,
      sentAt: new Date().toISOString(),
      recipients: recipients.length,
      delivered,
      failed: failures.length,
      status: delivered === recipients.length ? 'sent' : delivered ? 'partial' : 'failed',
      ...(failures.length
        ? { detail: failures.slice(0, 3).map((f) => `${f.guest}: ${f.reason}`).join(' · ') }
        : {}),
    };

    const updated = await record(blast);

    return NextResponse.json({
      blast,
      sent: delivered,
      failed: failures.length,
      recipients: recipients.length,
      failures: failures.slice(0, 5),
      texts: updated?.texts ?? [blast],
      remaining: Math.max(0, reservation.remaining - delivered),
    });
  } finally {
    // The recorded delivered counts take over from the claim. A crash before
    // this point leaves the claim to expire on its own.
    await releaseTexts(reservation.id).catch(() => undefined);
  }
}
