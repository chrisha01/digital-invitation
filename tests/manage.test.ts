import { describe, expect, it } from 'vitest';
import {
  dueReminders,
  emailAudienceCounts,
  emailTargetsFor,
  mailOk,
  REMINDER_STATUS,
  textAudienceCounts,
  textSegments,
  textTargetsFor,
  unaddressedCount,
  unconsentedCount,
} from '@/lib/manage';
import type { Guest, Reminder } from '@/lib/types';

const guest = (over: Partial<Guest> = {}): Guest => ({
  id: 'guest_1',
  name: 'Ada Lovelace',
  email: '',
  tag: '',
  status: 'invited',
  plusOnes: 0,
  adults: 0,
  children: 0,
  answers: {},
  message: '',
  respondedAt: null,
  ...over,
});

const reminder = (over: Partial<Reminder> = {}): Reminder => ({
  id: 'reminder_1',
  sendAt: '2026-06-02T09:00:00.000Z',
  audience: 'pending',
  channel: 'email',
  createdAt: '2026-06-01T09:00:00.000Z',
  status: 'scheduled',
  ...over,
});

describe('audience counts, shared by the dashboard and the app', () => {
  const guests = [
    guest({ id: 'yes', status: 'yes', email: 'yes@example.com', phone: '+1 555 0100', smsConsent: true }),
    guest({ id: 'pending', status: 'invited', email: 'pending@example.com', phone: '+1 555 0101', smsConsent: true }),
    guest({ id: 'declined', status: 'no', email: 'no@example.com', phone: '+1 555 0102', smsConsent: true }),
    guest({ id: 'no-email', status: 'yes', phone: '+1 555 0103', smsConsent: false }),
    guest({ id: 'bad-email', status: 'yes', email: 'not-an-address' }),
  ];

  it('counts text recipients by reply, over consent only', () => {
    expect(textAudienceCounts(guests)).toEqual({ attending: 1, pending: 1, all: 3 });
  });

  it('targets only guests with a number and a tick', () => {
    expect(textTargetsFor(guests, 'all').map((g) => g.id)).toEqual(['yes', 'pending', 'declined']);
    expect(textTargetsFor(guests, 'attending').map((g) => g.id)).toEqual(['yes']);
    expect(textTargetsFor(guests, 'pending').map((g) => g.id)).toEqual(['pending']);
  });

  it('counts a number without consent as skipped, not as a recipient', () => {
    expect(unconsentedCount(guests)).toBe(1);
  });

  it('counts email recipients by reply, over plausible addresses only', () => {
    expect(emailAudienceCounts(guests)).toEqual({ attending: 1, pending: 1, all: 3 });
    expect(emailTargetsFor(guests, 'all').map((g) => g.id)).toEqual([
      'yes',
      'pending',
      'declined',
    ]);
    expect(unaddressedCount(guests)).toBe(2);
  });

  it('rejects addresses the send route would reject', () => {
    expect(mailOk('ada@example.com')).toBe(true);
    expect(mailOk(' ada@example.com ')).toBe(true);
    expect(mailOk('not-an-address')).toBe(false);
    expect(mailOk('a@b')).toBe(false);
    expect(mailOk(undefined)).toBe(false);
  });
});

describe('reminder timing', () => {
  const now = new Date('2026-06-02T10:00:00.000Z').getTime();

  it('lists scheduled reminders whose time has passed', () => {
    const due = reminder({ id: 'due', sendAt: '2026-06-02T09:00:00.000Z' });
    const later = reminder({ id: 'later', sendAt: '2026-06-03T09:00:00.000Z' });
    expect(dueReminders([due, later], now).map((r) => r.id)).toEqual(['due']);
  });

  it('never lists one that has already been sent', () => {
    expect(dueReminders([reminder({ status: 'sent' })], now)).toEqual([]);
  });

  it('keeps the wording a host sees for each outcome', () => {
    expect(REMINDER_STATUS['not-configured']).toBe('Not sent — provider missing');
    expect(REMINDER_STATUS.scheduled).toBe('Scheduled');
    expect(REMINDER_STATUS.queued).toBe('Accepted by SMS provider');
    expect(REMINDER_STATUS.unknown).toBe('Delivery could not be confirmed');
  });
});

describe('text length', () => {
  it('counts segments at 160 characters, one at minimum', () => {
    expect(textSegments('')).toBe(1);
    expect(textSegments('a'.repeat(160))).toBe(1);
    expect(textSegments('a'.repeat(161))).toBe(2);
  });
});
