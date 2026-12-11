import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { smsAllowed } from '@/lib/plan-caps';
import { REMINDER_AUDIENCES } from '@/lib/reminder-audience';
import { makeReminder, runDueReminders } from '@/lib/reminders';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import { smsSetup } from '@/lib/sms';
import { SMS_DISABLED_MESSAGE } from '@/lib/text-allowance';
import type { ReminderAudience } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function managed(id: string, request: Request) {
  const user = await currentUserFromRequest(request);
  const invitation = await getInvitation(id);
  if (!invitation || !canManage(invitation, user)) return null;
  return invitation;
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const invitation = await managed(id, request);
  if (!invitation) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = (await request.json().catch(() => null)) as
    | {
        sendAt?: string;
        audience?: string;
        channel?: string;
        sendNow?: boolean;
      }
    | null;

  const audience = REMINDER_AUDIENCES.includes(body?.audience as ReminderAudience)
    ? (body?.audience as ReminderAudience)
    : 'pending';
  const channel = body?.channel === 'text' ? 'text' : 'email';
  const sendNow = Boolean(body?.sendNow);

  const when = new Date(body?.sendAt ?? '');
  if (!sendNow && Number.isNaN(when.getTime())) {
    return NextResponse.json({ error: 'Pick a date and time for the reminder.' }, { status: 400 });
  }
  const sendAt = sendNow ? new Date().toISOString() : when.toISOString();

  // A text reminder is texting too: the same plan gate applies when it is
  // scheduled, and again when the due reminder is sent in case the plan fell.
  if (channel === 'text') {
    const plan = await ownerPlan(invitation.ownerId);
    if (!smsAllowed(plan)) {
      return NextResponse.json(
        {
          error: 'Text reminders start on the Letter plan. Email reminders are still free.',
          reason: 'sms',
          plan,
        },
        { status: 403 },
      );
    }
    if (!smsSetup().provider) {
      return NextResponse.json({ error: SMS_DISABLED_MESSAGE, reason: 'sms-disabled' }, { status: 503 });
    }
  }

  const reminder = makeReminder({ sendAt, audience, channel });
  await mutateInvitation(id, (current) => {
    current.reminders = [...(current.reminders ?? []), reminder].slice(-25);
  });

  if (sendNow) {
    const origin = request.headers.get('origin') ?? new URL(request.url).origin;
    const fresh = await getInvitation(id);
    if (fresh) await runDueReminders(fresh, origin);
  }

  const latest = await getInvitation(id);
  return NextResponse.json({
    reminders: latest?.reminders ?? [],
    remindersSent: sendNow,
  });
}

/**
 * Sends every reminder whose time has passed. This is the only path that sends a
 * due reminder: opening the dashboard used to do it, so a page view (or a
 * prefetch of the link) could send messages and rewrite the invitation.
 */
export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const invitation = await managed(id, request);
  if (!invitation) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const origin = request.headers.get('origin') ?? new URL(request.url).origin;
  const updated = await runDueReminders(invitation, origin);
  return NextResponse.json({ reminders: updated.reminders ?? [] });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const invitation = await managed(id, request);
  if (!invitation) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const reminderId = new URL(request.url).searchParams.get('reminderId');
  if (!reminderId) return NextResponse.json({ error: 'Missing reminder' }, { status: 400 });

  const updated = await mutateInvitation(id, (current) => {
    current.reminders = (current.reminders ?? []).filter(
      (reminder) => reminder.id !== reminderId || reminder.status !== 'scheduled',
    );
  });

  return NextResponse.json({ reminders: updated?.reminders ?? [] });
}
