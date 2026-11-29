import { getUserById } from './auth';
import { newId } from './defaults';
import { emailSetup, looksLikeEmail, sendEmail } from './email';
import { guestLink } from './guest-token';
import { smsAllowed } from './plan-caps';
import { reminderRecipients } from './reminder-audience';
import { smsSetup, sendText } from './sms';
import { getInvitation, mutateInvitation, ownerPlan, releaseTexts } from './store';
import { reserveTextAllowance } from './text-allowance';
import type { Guest, Invitation, Reminder, ReminderAudience } from './types';

function when(inv: Invitation): string {
  const start = inv.event.startsAt ? new Date(inv.event.startsAt) : null;
  if (!start || Number.isNaN(start.getTime())) return 'the day';
  return start.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function reminderSubject(inv: Invitation): string {
  return `A quick RSVP nudge — ${inv.title}`;
}

export function reminderBody(inv: Invitation, guest: Guest, link: string): string {
  const firstName = guest.name.split(' ')[0] || 'there';
  return [
    `Hello ${firstName},`,
    '',
    `We are still collecting replies for ${inv.event.title || inv.title} on ${when(inv)}.`,
    `Could you let us know whether you can make it? It only takes a moment:`,
    link,
    '',
    'Just reply to this email to reach the host.',
    '',
    `Thank you — ${inv.event.host}`,
  ].join('\n');
}

/** A text needs to fit in as few segments as possible. */
export function reminderText(inv: Invitation, guest: Guest, link: string): string {
  const firstName = guest.name.split(' ')[0] || 'there';
  return `Hi ${firstName}, still collecting replies for ${inv.title} on ${when(inv)}. Can you make it? ${link}`;
}

export function makeReminder(input: {
  sendAt: string;
  audience: ReminderAudience;
  channel: 'email' | 'text';
}): Reminder {
  return {
    id: newId('reminder'),
    sendAt: input.sendAt,
    audience: input.audience,
    channel: input.channel,
    createdAt: new Date().toISOString(),
    status: 'scheduled',
  };
}

type Outcome = Pick<Reminder, 'id' | 'status' | 'recipients' | 'delivered' | 'failed' | 'detail'>;

/** A send that crashed leaves its claim behind; after this long another run may take it. */
const CLAIM_TIMEOUT_MS = 15 * 60 * 1000;

/**
 * Sends every scheduled reminder whose time has passed. There is no cron in this
 * app, so this runs only when a host asks for it ("Send due reminders"), never
 * because a page was viewed or prefetched.
 *
 * Two tabs pressing the button at once must not text everyone twice, so a reminder
 * is first claimed inside the store's queued write. Exactly one request wins the
 * claim and owns the send; any request that loses the race sees the claim and
 * returns without sending. A claim left behind by a crashed send may be retried
 * after fifteen minutes.
 */
export async function runDueReminders(invitation: Invitation, origin = ''): Promise<Invitation> {
  const now = Date.now();
  const claimToken = newId('claim');
  const claimedAt = new Date(now).toISOString();
  const staleBefore = new Date(now - CLAIM_TIMEOUT_MS).toISOString();

  const claimed = await mutateInvitation(invitation.id, (current) => {
    const due = (current.reminders ?? [])
      .filter((reminder) => {
        if (reminder.status !== 'scheduled') return false;
        if (new Date(reminder.sendAt).getTime() > now) return false;
        return !reminder.sendingId || (reminder.claimedAt ?? '') < staleBefore;
      })
      .slice(0, 5)
      .map((reminder) => reminder.id);

    current.reminders = (current.reminders ?? []).map((reminder) =>
      due.includes(reminder.id) ? { ...reminder, sendingId: claimToken, claimedAt } : reminder,
    );
  });

  const mine = (claimed?.reminders ?? []).filter((reminder) => reminder.sendingId === claimToken);
  if (!claimed || !mine.length) {
    // Lost the claim to another request: read the state that request left behind.
    return (await getInvitation(invitation.id)) ?? claimed ?? invitation;
  }

  const mail = emailSetup();
  const sms = smsSetup();
  // A guest replying should reach the host, not the shared sending mailbox.
  const owner = claimed.ownerId ? await getUserById(claimed.ownerId) : null;
  const replyTo = owner && looksLikeEmail(owner.email) ? owner.email : undefined;
  const outcomes: Outcome[] = [];

  for (const reminder of mine) {
    const channel = reminder.channel === 'text' ? 'text' : 'email';
    const recipients = reminderRecipients(claimed.guests, reminder.audience, channel);

    if (!recipients.length) {
      outcomes.push({
        id: reminder.id,
        status: 'failed',
        recipients: 0,
        delivered: 0,
        failed: 0,
        detail: 'Nobody in that group can be reached on this channel.',
      });
      continue;
    }

    // A due text reminder is still a text: the plan gate and the month's claim
    // are read here, at send time, so a reminder scheduled while the account
    // was on Letter cannot text from a downgraded Note account, and one
    // scheduled earlier in the month cannot overspend the allowance.
    let textClaim: { id: string } | null = null;
    if (channel === 'text') {
      const plan = await ownerPlan(claimed.ownerId);
      if (!smsAllowed(plan)) {
        outcomes.push({
          id: reminder.id,
          status: 'failed',
          recipients: recipients.length,
          delivered: 0,
          failed: 0,
          detail: 'Text reminders start on the Letter plan, so this one was not sent.',
        });
        continue;
      }

      const claim = await reserveTextAllowance(claimed.ownerId, plan, recipients.length);
      if (!claim.ok) {
        outcomes.push({
          id: reminder.id,
          status: 'failed',
          recipients: recipients.length,
          delivered: 0,
          failed: 0,
          detail: `This month's text allowance has ${claim.remaining} left; this reminder needs ${recipients.length}.`,
        });
        continue;
      }
      textClaim = claim;
    }

    try {
      const provider = channel === 'email' ? mail.provider : sms.provider;
      if (!provider) {
        outcomes.push({
          id: reminder.id,
          status: 'not-configured',
          recipients: recipients.length,
          delivered: 0,
          failed: 0,
          detail:
            channel === 'email'
              ? 'Email is not switched on for this account yet.'
              : 'Texting is not switched on for this account yet.',
        });
        continue;
      }

      let delivered = 0;
      const failures: string[] = [];
      for (const guest of recipients) {
        const link = await guestLink(origin, invitation.id, guest.id);
        try {
          if (channel === 'email') {
            await sendEmail(mail, {
              to: (guest.email ?? '').trim(),
              subject: reminderSubject(invitation),
              text: reminderBody(invitation, guest, link),
              replyTo,
            });
          } else {
            await sendText(sms, (guest.phone ?? '').trim(), reminderText(invitation, guest, link));
          }
          delivered += 1;
        } catch (error) {
          failures.push(
            `${guest.name}: ${error instanceof Error ? error.message.slice(0, 120) : 'failed'}`,
          );
        }
      }

      outcomes.push({
        id: reminder.id,
        status: delivered === recipients.length ? 'sent' : delivered ? 'partial' : 'failed',
        recipients: recipients.length,
        delivered,
        failed: failures.length,
        ...(failures.length ? { detail: failures.slice(0, 3).join(' · ') } : {}),
      });
    } finally {
      if (textClaim) await releaseTexts(textClaim.id).catch(() => undefined);
    }
  }

  const updated = await mutateInvitation(invitation.id, (current) => {
    const stamp = new Date().toISOString();
    current.reminders = (current.reminders ?? []).map((reminder) => {
      if (reminder.sendingId !== claimToken) return reminder;
      const outcome = outcomes.find((entry) => entry.id === reminder.id);
      const rest = { ...reminder };
      delete rest.sendingId;
      delete rest.claimedAt;
      return outcome ? { ...rest, ...outcome, sentAt: stamp } : rest;
    });
  });

  return updated ?? claimed;
}
