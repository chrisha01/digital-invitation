import type { EmailBlast, Guest, Reminder, ReminderAudience, TextAudience } from './types';
import { isConfirmedAttendee } from './rsvp-status';

/** Same shape check the send routes use, so the counts on screen match what goes out. */
export function mailOk(value?: string) {
  return Boolean(value && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()));
}

export const AUDIENCE_LABEL: Record<ReminderAudience, string> = {
  pending: 'No reply yet',
  maybe: 'Maybe',
  all: 'Everyone who has not declined',
};

export const REMINDER_STATUS: Record<Reminder['status'], string> = {
  scheduled: 'Scheduled',
  sent: 'Sent',
  queued: 'Accepted by SMS provider',
  unknown: 'Delivery could not be confirmed',
  partial: 'Partly sent',
  failed: 'Failed',
  'not-configured': 'Not sent — provider missing',
};

/** Tomorrow at nine, so the first reminder form is already a sensible one. */
export function tomorrowMorning() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T09:00`;
}

/** A reminder that has come due but has not been sent; nothing sends on its own. */
export function dueReminders(reminders: Reminder[], now = Date.now()): Reminder[] {
  return reminders.filter(
    (reminder) =>
      reminder.status === 'scheduled' && new Date(reminder.sendAt).getTime() <= now,
  );
}

/** 160 characters per segment; good enough for a cost estimate. */
export function textSegments(body: string) {
  return Math.max(1, Math.ceil(body.length / 160));
}

/** Only guests who left a number and ticked consent are ever texted. */
export function consentedGuests(guests: Guest[]) {
  return guests.filter((guest) => guest.phone && guest.smsConsent);
}

export function textAudienceCounts(guests: Guest[]) {
  const consented = consentedGuests(guests);
  return {
    attending: consented.filter(isConfirmedAttendee).length,
    pending: consented.filter((guest) => guest.status === 'invited').length,
    all: consented.length,
  };
}

export function textTargetsFor(guests: Guest[], audience: TextAudience) {
  return consentedGuests(guests).filter((guest) =>
    audience === 'attending'
      ? isConfirmedAttendee(guest)
      : audience === 'pending'
        ? guest.status === 'invited'
        : true,
  );
}

export function unconsentedCount(guests: Guest[]) {
  return guests.filter((guest) => guest.phone && !guest.smsConsent).length;
}

export function emailableGuests(guests: Guest[]) {
  return guests.filter((guest) => mailOk(guest.email));
}

export function emailAudienceCounts(guests: Guest[]) {
  const emailable = emailableGuests(guests);
  return {
    attending: emailable.filter(isConfirmedAttendee).length,
    pending: emailable.filter((guest) => guest.status === 'invited').length,
    all: emailable.length,
  };
}

export function emailTargetsFor(guests: Guest[], audience: TextAudience) {
  return emailableGuests(guests).filter((guest) =>
    audience === 'attending'
      ? isConfirmedAttendee(guest)
      : audience === 'pending'
        ? guest.status === 'invited'
        : true,
  );
}

export function unaddressedCount(guests: Guest[]) {
  return guests.length - emailableGuests(guests).length;
}

export type SmsFacts = {
  configured: boolean;
  allowed: boolean;
  limit: number;
  used: number;
  remaining: number;
};

export type MailFacts = { configured: boolean };

/**
 * Whether a sent row can be tried again from the history: a co-host notice that
 * did not arrive, or a blast with guests still owed the message. A row recorded
 * before the failures were kept has nothing to retry, so it says nothing.
 */
export function canRetryEmail(blast: EmailBlast, mailConfigured: boolean): boolean {
  if (!mailConfigured || blast.status === 'sent') return false;
  if (blast.kind === 'co-host') return Boolean(blast.recipient);
  return Boolean(blast.failures?.length);
}
