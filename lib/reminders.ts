import { appOrigin } from './app-origin';
import { getUserById } from './auth';
import { newId } from './defaults';
import { emailSetup, looksLikeEmail, sendEmail } from './email';
import { escapeEmailHtml } from './email-templates';
import { guestLink } from './guest-token';
import { smsAllowed } from './plan-caps';
import { reminderRecipients } from './reminder-audience';
import { smsSetup } from './sms';
import { getInvitation, mutateInvitation, ownerPlan } from './store';
import { dispatchReservedText, reserveTextAllowance, SMS_CUTOVER_MESSAGE, SMS_DISABLED_MESSAGE } from './text-allowance';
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

export function reminderBody(inv: Invitation, guest: Guest, link: string, replyTo?: string): string {
  const firstName = guest.name.split(' ')[0] || 'there';
  return [
    `Hello ${firstName},`,
    '',
    `We are still collecting replies for ${inv.event.title || inv.title} on ${when(inv)}.`,
    `Could you let us know whether you can make it? It only takes a moment:`,
    link,
    '',
    ...(replyTo ? ['Just reply to this email to reach the host.', ''] : []),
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

type Outcome = Pick<Reminder, 'id' | 'status' | 'recipients' | 'delivered' | 'queued' | 'unknown' | 'failed' | 'detail'>;

/** A send that crashed leaves its claim behind; after this long another run may take it. */
const CLAIM_TIMEOUT_MS = 15 * 60 * 1000;
// A full SMS batch can take over two hours with a 15-second provider timeout.
const SMS_STALE_CLAIM_MS = 3 * 60 * 60 * 1000;

/**
 * Sends every scheduled reminder whose time has passed. There is no cron in this
 * app, so this runs only when a host asks for it ("Send due reminders"), never
 * because a page was viewed or prefetched.
 *
 * Two tabs pressing the button at once must not text everyone twice, so a reminder
 * is first claimed inside the store's queued write. Exactly one request wins the
 * claim and owns the send; any request that loses the race sees the claim and
 * returns without sending. A claim left behind by a crashed send may be retried
 * after fifteen minutes for email only. SMS with an interrupted claim is not replayed.
 */
export async function runDueReminders(invitation: Invitation, origin = ''): Promise<Invitation> {
  const now = Date.now();
  const claimToken = newId('claim');
  const claimedAt = new Date(now).toISOString();
  const staleBefore = new Date(now - CLAIM_TIMEOUT_MS).toISOString();
  const smsStaleBefore = new Date(now - SMS_STALE_CLAIM_MS).toISOString();

  const claimed = await mutateInvitation(invitation.id, (current) => {
    const due = (current.reminders ?? [])
      .filter((reminder) => {
        if (reminder.status !== 'scheduled') return false;
        if (new Date(reminder.sendAt).getTime() > now) return false;
        return !reminder.sendingId || (reminder.channel !== 'text' && (reminder.claimedAt ?? '') < staleBefore);
      })
      .slice(0, 5)
      .map((reminder) => reminder.id);

    current.reminders = (current.reminders ?? []).map((reminder) => {
      if (reminder.channel === 'text' && reminder.status === 'scheduled' && reminder.sendingId &&
          (reminder.claimedAt ?? '') < smsStaleBefore) {
        const rest = { ...reminder };
        delete rest.sendingId;
        delete rest.claimedAt;
        return { ...rest, status: 'unknown', detail: 'Submission was interrupted. Check before trying again.' };
      }
      return due.includes(reminder.id) ? { ...reminder, sendingId: claimToken, claimedAt } : reminder;
    });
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

    if (channel === 'text') {
      const plan = await ownerPlan(claimed.ownerId);
      const base = { id: reminder.id, recipients: recipients.length, queued: 0, failed: 0 };
      if (!smsAllowed(plan)) {
        outcomes.push({ ...base, status: 'failed', detail: 'Text reminders start on the Letter plan, so this one was not sent.' });
        continue;
      }
      if (!sms.provider) {
        outcomes.push({ ...base, status: 'not-configured', detail: SMS_DISABLED_MESSAGE });
        continue;
      }
      const claim = await reserveTextAllowance(claimed.ownerId, plan, recipients.length);
      if (!claim.ok) {
        outcomes.push({
          ...base,
          status: 'failed',
          detail: claim.reason === 'cutover' ? SMS_CUTOVER_MESSAGE
            : `This month's text allowance has ${claim.remaining} left; this reminder needs ${recipients.length}.`,
        });
        continue;
      }

      let queued = 0;
      let unknown = 0;
      const failures: string[] = [];
      for (const [index, guest] of recipients.entries()) {
        const link = await guestLink(origin, invitation.id, guest.id);
        const result = await dispatchReservedText(
          claim.id, index + 1, sms, (guest.phone ?? '').trim(), reminderText(invitation, guest, link),
        );
        if (result.outcome === 'accepted') queued += 1;
        else if (result.outcome === 'unknown') unknown += 1;
        else failures.push(`${guest.name}: ${result.reason}`);
      }
      outcomes.push({
        ...base,
        status: queued === recipients.length ? 'queued' : queued ? 'partial' : unknown ? 'unknown' : 'failed',
        queued,
        unknown,
        failed: failures.length,
        ...(failures.length ? { detail: failures.slice(0, 3).join(' · ') } : {}),
      });
      continue;
    }

    if (!mail.provider) {
      outcomes.push({
        id: reminder.id,
        status: 'not-configured',
        recipients: recipients.length,
        delivered: 0,
        failed: 0,
        detail: 'Email is not switched on for this account yet.',
      });
      continue;
    }

    const emailOrigin = appOrigin()?.origin;
    if (!emailOrigin) {
      outcomes.push({ id: reminder.id, status: 'failed', recipients: recipients.length,
        delivered: 0, failed: 0, detail: 'Invitation links are unavailable until the site URL is configured.' });
      continue;
    }
    let delivered = 0;
    const failures: string[] = [];
    for (const guest of recipients) {
      const link = await guestLink(emailOrigin, invitation.id, guest.id);
      try {
        await sendEmail(mail, {
          to: (guest.email ?? '').trim(),
          subject: reminderSubject(invitation),
          text: reminderBody(invitation, guest, link, replyTo),
          template: {
            env: 'RESEND_TEMPLATE_RSVP_REMINDER',
            variables: {
              EVENT_DATE: when(invitation),
              EVENT_TITLE: escapeEmailHtml(invitation.event.title || invitation.title),
              GUEST_FIRST_NAME: escapeEmailHtml(guest.name.split(' ')[0] || 'there'),
              HOST_NAME: escapeEmailHtml(invitation.event.host),
              INVITATION_TITLE: escapeEmailHtml(invitation.title),
              REPLY_TO_NOTE: replyTo ? 'Just reply to this email to reach the host.' : '',
              RSVP_URL: link,
            },
          },
          replyTo,
        });
        delivered += 1;
      } catch (error) {
        failures.push(`${guest.name}: ${error instanceof Error ? error.message.slice(0, 120) : 'failed'}`);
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
