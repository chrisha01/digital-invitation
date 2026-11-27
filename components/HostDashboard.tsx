'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useCopy } from './useCopy';
import CopyFallback from './CopyFallback';
import BrandMark from './BrandMark';
import DeleteInvitationButton from './DeleteInvitationButton';
import {
  guestsOnPlan,
  PLAN_LABELS,
  PLAN_TEXT_ALLOWANCE,
  seatingAllowed,
  type PlanKey,
} from '@/lib/plan-caps';
import { REMINDER_AUDIENCES, reminderRecipients } from '@/lib/reminder-audience';
import { guestHeads } from '@/lib/checkin';
import type {
  EmailBlast,
  Guest,
  Invitation,
  Reminder,
  ReminderAudience,
  RsvpStatus,
  SeatingPlan,
  TextAudience,
  TextBlast,
} from '@/lib/types';

/** Same shape check the send route uses, so the counts here match what goes out. */
function mailOk(value?: string) {
  return Boolean(value && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()));
}

const STATUS_LABEL: Record<RsvpStatus, string> = {
  invited: 'Awaiting reply',
  yes: 'Attending',
  no: 'Declined',
  maybe: 'Maybe',
};

/** The two rows, their plus-ones and the seat plan a merge replaced, as the server kept them. */
type MergeUndo = {
  from: Guest;
  into: Guest;
  index: number;
  companions: string[];
  seating?: SeatingPlan | null;
};

/** What the toast at the bottom offers to take back. */
type UndoOffer =
  | { kind: 'remove'; message: string; guest: Guest }
  | { kind: 'merge'; message: string; merge: MergeUndo };

/** Chips above the guest list: "all" or one RSVP status. */
const GUEST_FILTERS = [
  ['all', 'All'],
  ['yes', 'Attending'],
  ['maybe', 'Maybe'],
  ['invited', 'Awaiting'],
  ['no', 'Declined'],
] as const;

const AUDIENCE_LABEL: Record<ReminderAudience, string> = {
  pending: 'No reply yet',
  maybe: 'Maybe',
  all: 'Everyone who has not declined',
};

const REMINDER_STATUS: Record<Reminder['status'], string> = {
  scheduled: 'Scheduled',
  sent: 'Sent',
  partial: 'Partly sent',
  failed: 'Failed',
  'not-configured': 'Not sent — provider missing',
};

function tomorrowMorning() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T09:00`;
}

export default function HostDashboard({
  inv,
  plan,
  guestLinks = {},
  sms,
  mail,
  role,
}: {
  inv: Invitation;
  /** The owner's plan; it sets this invitation's guest ceiling. */
  plan: PlanKey;
  /** Signatures for each guest's personal link, issued by the server. */
  guestLinks?: Record<string, string>;
  sms: {
    configured: boolean;
    allowed: boolean;
    limit: number;
    used: number;
    remaining: number;
  };
  mail: { configured: boolean };
  role: 'owner' | 'collaborator';
}) {
  const isOwner = role === 'owner';
  const router = useRouter();
  const [guests, setGuests] = useState<Guest[]>(inv.guests);
  const [origin, setOrigin] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [tag, setTag] = useState('Friends');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const { copy: clipboardCopy, outcome: copyOutcome, clear: clearCopy } = useCopy();
  const [error, setError] = useState<string | null>(null);
  const [textBody, setTextBody] = useState('');
  const [textAudience, setTextAudience] = useState<TextAudience>('attending');
  const [textArmed, setTextArmed] = useState(false);
  const [textBusy, setTextBusy] = useState(false);
  const [textResult, setTextResult] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [texts, setTexts] = useState<TextBlast[]>(inv.texts ?? []);
  // Note has no texting, so the panel opens on the channel it can use.
  const [channel, setChannel] = useState<'text' | 'email'>(sms.allowed ? 'text' : 'email');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailAudience, setEmailAudience] = useState<TextAudience>('attending');
  const [emailIncludeLink, setEmailIncludeLink] = useState(true);
  const [emailArmed, setEmailArmed] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailResult, setEmailResult] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emails, setEmails] = useState<EmailBlast[]>(inv.emails ?? []);
  const [collaborators, setCollaborators] = useState<string[]>(inv.collaborators ?? []);
  const [coHostEmail, setCoHostEmail] = useState('');
  const [coHostBusy, setCoHostBusy] = useState(false);
  const [coHostError, setCoHostError] = useState<string | null>(null);
  const [household, setHousehold] = useState('');
  const [undoOffer, setUndoOffer] = useState<UndoOffer | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [guestQuery, setGuestQuery] = useState('');
  const [guestStatus, setGuestStatus] = useState<'all' | RsvpStatus>('all');
  const [mergeFrom, setMergeFrom] = useState<Guest | null>(null);
  const [mergeIntoId, setMergeIntoId] = useState('');
  const [reminders, setReminders] = useState<Reminder[]>(inv.reminders ?? []);
  const [reminderAt, setReminderAt] = useState(tomorrowMorning);
  const [reminderAudience, setReminderAudience] = useState<ReminderAudience>('pending');
  const [reminderChannel, setReminderChannel] = useState<'email' | 'text'>('email');
  const [reminderBusy, setReminderBusy] = useState(false);
  const [dueBusy, setDueBusy] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [reminderNote, setReminderNote] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  // The undo offer clears itself, and clears its timer if the toast is closed.
  useEffect(() => {
    if (!undoOffer) return;
    const timer = window.setTimeout(() => setUndoOffer(null), 8000);
    return () => window.clearTimeout(timer);
  }, [undoOffer]);

  // The same ceiling the guest routes enforce, read over what is on screen.
  // Suite's Infinity leaves this false.
  const room = guestsOnPlan(plan);
  const full = guests.length >= room;

  const yes = guests.filter((g) => g.status === 'yes');
  const no = guests.filter((g) => g.status === 'no');
  const pending = guests.filter((g) => g.status === 'invited');
  const headcount = yes.reduce((sum, g) => sum + guestHeads(g), 0);
  const answered = guests.filter((g) => g.status !== 'invited').length;
  const sharePath = `/i/${inv.id}`;

  const guestFilter = guestQuery.trim().toLowerCase();
  const filtering = guestFilter.length > 0 || guestStatus !== 'all';
  const visibleGuests = guests.filter((g) => {
    if (guestStatus !== 'all' && g.status !== guestStatus) return false;
    if (!guestFilter) return true;
    return [g.name, g.email, g.household, g.tag, g.phone]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(guestFilter));
  });

  // Announce a filter that leaves nobody, but only after the typing settles, so
  // a screen reader hears the outcome once instead of on every keystroke.
  const [emptyNotice, setEmptyNotice] = useState('');
  useEffect(() => {
    if (visibleGuests.length || !filtering) {
      setEmptyNotice('');
      return;
    }
    const timer = window.setTimeout(
      () =>
        setEmptyNotice(
          guestFilter ? 'No guests match that search.' : 'No guests match that filter.',
        ),
      600,
    );
    return () => window.clearTimeout(timer);
  }, [visibleGuests.length, filtering, guestFilter]);

  // What the print-only line says about a partial list.
  const filterSummary = [
    guestStatus !== 'all' ? `reply: ${STATUS_LABEL[guestStatus]}` : null,
    guestFilter ? `search: “${guestQuery.trim()}”` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  function clearGuestFilter() {
    setGuestQuery('');
    setGuestStatus('all');
  }
  const checkedIn = guests.filter((g) => g.checkedInAt);
  // The attendance report's rule: anyone inside is at least one head, even a walk-in.
  const checkedInHeads = checkedIn.reduce((sum, g) => sum + Math.max(1, guestHeads(g)), 0);
  const outstanding = pending.length + guests.filter((g) => g.status === 'maybe').length;

  const households = useMemo(() => {
    const map = new Map<
      string,
      { invited: number; attending: number; checkedIn: number; names: string[] }
    >();
    for (const guest of guests) {
      const key = guest.household?.trim() || guest.tag?.trim() || 'Unassigned';
      const entry = map.get(key) ?? { invited: 0, attending: 0, checkedIn: 0, names: [] };
      entry.invited += 1;
      if (guest.status === 'yes') entry.attending += 1;
      if (guest.checkedInAt) entry.checkedIn += 1;
      entry.names.push(guest.name);
      map.set(key, entry);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [guests]);

  const reminderReach = reminderRecipients(guests, reminderAudience, reminderChannel).length;
  // Nothing is sent by opening this page: due reminders wait for the button below.
  const dueReminders = reminders.filter(
    (reminder) =>
      reminder.status === 'scheduled' && new Date(reminder.sendAt).getTime() <= Date.now(),
  );

  // Texting only ever reaches guests with a number and a tick.
  const consented = guests.filter((g) => g.phone && g.smsConsent);
  const textCounts = {
    attending: consented.filter((g) => g.status === 'yes').length,
    pending: consented.filter((g) => g.status === 'invited').length,
    all: consented.length,
  };
  const textTargets = consented.filter((g) =>
    textAudience === 'attending'
      ? g.status === 'yes'
      : textAudience === 'pending'
        ? g.status === 'invited'
        : true,
  );
  const unconsented = guests.filter((g) => g.phone && !g.smsConsent).length;
  const textSegments = Math.max(1, Math.ceil(textBody.length / 160));

  const emailable = guests.filter((g) => mailOk(g.email));
  const emailCounts = {
    attending: emailable.filter((g) => g.status === 'yes').length,
    pending: emailable.filter((g) => g.status === 'invited').length,
    all: emailable.length,
  };
  const emailTargets = emailable.filter((g) =>
    emailAudience === 'attending'
      ? g.status === 'yes'
      : emailAudience === 'pending'
        ? g.status === 'invited'
        : true,
  );
  const unaddressed = guests.length - emailable.length;

  const answerLines = useMemo(
    () =>
      guests
        .filter((g) => Object.values(g.answers).some(Boolean) || g.message)
        .map((g) => ({ guest: g, entries: Object.entries(g.answers).filter(([, v]) => v) })),
    [guests],
  );

  /** quiet: the caller reports the failure itself, next to what it was doing. */
  async function call(url: string, init: RequestInit, quiet = false) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, init);
      const data = await res.json();
      if (!res.ok) {
        if (!quiet) setError(data?.error ?? 'That did not save.');
        return null;
      }
      return data;
    } catch {
      if (!quiet) setError('Network problem — please try again.');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function addGuest(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || full) return;
    const data = await call(`/api/invitations/${inv.id}/guests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email, tag, household }),
    });
    if (data?.guests) {
      setGuests(data.guests);
      setName('');
      setEmail('');
      setHousehold('');
      // Personal links are signed by the server, so a guest added now only gets
      // one once the page's props catch up.
      router.refresh();
    }
  }

  async function patchGuest(guestId: string, patch: Partial<Guest>) {
    const data = await call(`/api/invitations/${inv.id}/guests`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ guestId, patch }),
    });
    if (data?.guests) setGuests(data.guests);
  }

  async function scheduleReminder(sendNow = false) {
    setReminderBusy(true);
    setReminderError(null);
    setReminderNote(null);
    try {
      const res = await fetch(`/api/invitations/${inv.id}/reminders`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sendAt: reminderAt,
          audience: reminderAudience,
          channel: reminderChannel,
          sendNow,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReminderError(data?.error ?? 'That reminder did not save.');
      } else {
        setReminders(data.reminders ?? []);
        setReminderNote(
          sendNow
            ? 'Reminder sent. The result is in the list below.'
            : `Scheduled for ${new Date(reminderAt).toLocaleString()}.`,
        );
      }
    } catch {
      setReminderError('Network problem — the reminder was not saved.');
    } finally {
      setReminderBusy(false);
    }
  }

  async function sendDueReminders() {
    setDueBusy(true);
    setReminderError(null);
    setReminderNote(null);
    try {
      // A request of its own, so it is a deliberate send rather than a page load.
      const res = await fetch(`/api/invitations/${inv.id}/reminders`, { method: 'PUT' });
      const data = await res.json();
      if (!res.ok) {
        setReminderError(data?.error ?? 'Those reminders did not send.');
      } else {
        setReminders(data.reminders ?? []);
        setReminderNote('Due reminders sent. The result is in the list below.');
      }
    } catch {
      setReminderError('Network problem — no reminders were sent.');
    } finally {
      setDueBusy(false);
    }
  }

  async function cancelReminder(reminderId: string) {
    setReminderBusy(true);
    setReminderError(null);
    try {
      const res = await fetch(
        `/api/invitations/${inv.id}/reminders?reminderId=${encodeURIComponent(reminderId)}`,
        { method: 'DELETE' },
      );
      const data = await res.json();
      if (!res.ok) setReminderError(data?.error ?? 'That reminder did not cancel.');
      else setReminders(data.reminders ?? []);
    } catch {
      setReminderError('Network problem — the reminder was not cancelled.');
    } finally {
      setReminderBusy(false);
    }
  }

  async function updateStatus(guestId: string, status: RsvpStatus) {
    const data = await call(`/api/invitations/${inv.id}/guests`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ guestId, patch: { status } }),
    });
    if (data?.guests) setGuests(data.guests);
  }

  async function renameGuest(guestId: string, name: string) {
    const data = await call(`/api/invitations/${inv.id}/guests`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ guestId, patch: { name } }),
    });
    if (data?.guests) setGuests(data.guests);
  }

  async function removeGuest(guest: Guest) {
    setRemoveError(null);
    const data = await call(
      `/api/invitations/${inv.id}/guests?guestId=${encodeURIComponent(guest.id)}`,
      { method: 'DELETE' },
      true,
    );
    // Only a list that no longer holds them counts as a delete: a failed call and a
    // no-op success both leave the guest in place, and neither may offer an undo.
    if (!data?.guests || data.guests.some((candidate: Guest) => candidate.id === guest.id)) {
      setRemoveError(`${guest.name} is still on the list — nothing was deleted.`);
      return;
    }
    setGuests(data.guests);
    setUndoOffer({ kind: 'remove', message: `Removed ${guest.name}`, guest });
  }

  async function undoRemoval(guest: Guest) {
    setUndoOffer(null);
    setRemoveError(null);
    const data = await call(
      `/api/invitations/${inv.id}/guests`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ restore: guest }),
      },
      true,
    );
    if (!data?.guests) {
      // They are still deleted, so hand the offer back rather than lose it.
      setRemoveError(`Could not put ${guest.name} back. Undo is still available.`);
      setUndoOffer({ kind: 'remove', message: `Removed ${guest.name}`, guest });
      return;
    }
    setGuests(data.guests);
    router.refresh();
  }

  async function undoMerge(merge: MergeUndo) {
    setUndoOffer(null);
    const data = await call(
      `/api/invitations/${inv.id}/guests/merge`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ undo: merge }),
      },
      true,
    );
    if (!data?.guests) {
      setRemoveError('Could not undo that merge — both rows are still merged.');
      return;
    }
    setGuests(data.guests);
    router.refresh();
  }

  /** Opens the merge panel for a row, with the likely duplicate already chosen. */
  function startMerge(guest: Guest) {
    const name = guest.name.trim().toLowerCase();
    const duplicate = guests.find(
      (other) =>
        other.id !== guest.id &&
        ((guest.email && other.email.toLowerCase() === guest.email.toLowerCase()) ||
          other.name.trim().toLowerCase() === name),
    );
    setMergeFrom(guest);
    setMergeIntoId(duplicate?.id ?? '');
  }

  async function mergeSelected() {
    const from = mergeFrom;
    if (!from || !mergeIntoId) return;
    const data = await call(`/api/invitations/${inv.id}/guests/merge`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fromId: from.id, intoId: mergeIntoId }),
    });
    if (!data?.guests) return;
    setGuests(data.guests);
    setMergeFrom(null);
    setMergeIntoId('');
    if (data.undo) {
      setUndoOffer({
        kind: 'merge',
        message: `Merged ${from.name} into ${data.undo.into?.name ?? 'the other guest'}`,
        merge: data.undo,
      });
    }
    // The removed row's personal link goes away with it.
    router.refresh();
  }

  async function copy(text: string, key: string) {
    clearCopy();
    const result = await clipboardCopy(text);
    if (result?.outcome === 'copied') {
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1600);
    }
  }

  function exportCsv() {
    const header = [
      'Name',
      'Household',
      'Email',
      'Mobile',
      'Text updates',
      'Group',
      'Reply',
      'Additional guests',
      'Adults',
      'Children',
      'Dietary',
      'Accessibility',
      'Checked in',
      'Message',
    ];
    const rows = visibleGuests.map((g) => [
      g.name,
      g.household ?? '',
      g.email,
      g.phone ?? '',
      g.phone ? (g.smsConsent ? 'Yes' : 'No') : '',
      g.tag,
      STATUS_LABEL[g.status],
      String(g.plusOnes),
      String(g.adults),
      String(g.children),
      g.dietary ?? '',
      g.accessibility ?? '',
      g.checkedInAt ? new Date(g.checkedInAt).toLocaleString() : '',
      g.message.replace(/"/g, '""'),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.title.replace(/\s+/g, '-').toLowerCase()}-guests.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function sendTexts() {
    if (!textBody.trim() || !textTargets.length) return;
    if (!textArmed) {
      setTextArmed(true);
      setTextError(null);
      return;
    }
    setTextBusy(true);
    setTextError(null);
    setTextResult(null);
    try {
      const res = await fetch(`/api/invitations/${inv.id}/texts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body: textBody, audience: textAudience }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTextError(
          res.status === 501
            ? `Sending is off until an SMS provider is connected. Add ${(data.missing ?? []).join(', ')} to .env and restart.`
            : data?.error ?? 'Could not send.',
        );
        setTextArmed(false);
        if (data?.texts) setTexts(data.texts);
      } else {
        setTextResult(
          `Sent ${data.sent} of ${data.recipients} text${data.recipients === 1 ? '' : 's'}${
            data.failed ? ` · ${data.failed} failed` : ''
          }.`,
        );
        setTexts(data.texts ?? []);
        setTextBody('');
        setTextArmed(false);
      }
    } catch {
      setTextError('Network problem — the texts were not sent.');
    } finally {
      setTextBusy(false);
    }
  }

  async function sendEmails() {
    if (!emailSubject.trim() || !emailBody.trim() || !emailTargets.length) return;
    if (!emailArmed) {
      setEmailArmed(true);
      setEmailError(null);
      return;
    }
    setEmailBusy(true);
    setEmailError(null);
    setEmailResult(null);
    try {
      const res = await fetch(`/api/invitations/${inv.id}/emails`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          subject: emailSubject,
          body: emailBody,
          audience: emailAudience,
          includeLink: emailIncludeLink,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEmailError(
          res.status === 501
            ? `Sending is off until an email provider is connected. Add ${(data.missing ?? []).join(', ')} to .env and restart.`
            : data?.error ?? 'Could not send.',
        );
        setEmailArmed(false);
        if (data?.emails) setEmails(data.emails);
      } else {
        setEmailResult(
          `Sent ${data.sent} of ${data.recipients} email${data.recipients === 1 ? '' : 's'}${
            data.failed ? ` · ${data.failed} failed` : ''
          }.`,
        );
        setEmails(data.emails ?? []);
        setEmailArmed(false);
      }
    } catch {
      setEmailError('Network problem — the emails were not sent.');
    } finally {
      setEmailBusy(false);
    }
  }

  async function addCoHost(e: React.FormEvent) {
    e.preventDefault();
    if (!coHostEmail.trim()) return;
    setCoHostBusy(true);
    setCoHostError(null);
    try {
      const res = await fetch(`/api/invitations/${inv.id}/collaborators`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: coHostEmail }),
      });
      const data = await res.json();
      if (!res.ok) setCoHostError(data?.error ?? 'That did not save.');
      else {
        setCollaborators(data.collaborators ?? []);
        setCoHostEmail('');
      }
    } catch {
      setCoHostError('Network problem — please try again.');
    } finally {
      setCoHostBusy(false);
    }
  }

  async function removeCoHost(email: string) {
    setCoHostBusy(true);
    setCoHostError(null);
    try {
      const res = await fetch(
        `/api/invitations/${inv.id}/collaborators?email=${encodeURIComponent(email)}`,
        { method: 'DELETE' },
      );
      const data = await res.json();
      if (!res.ok) setCoHostError(data?.error ?? 'That did not save.');
      else setCollaborators(data.collaborators ?? []);
    } catch {
      setCoHostError('Network problem — please try again.');
    } finally {
      setCoHostBusy(false);
    }
  }

  function copyNumbers() {
    const lines = guests
      .filter((g) => g.phone && g.smsConsent)
      .map((g) => `${g.name}: ${g.phone}`);
    if (lines.length) copy(lines.join('\n'), 'phones');
  }

  return (
    <div className="host-shell">
      <header className="topbar">
        <div className="topbar-left">
          <Link href="/" className="brand">
            <BrandMark />
          </Link>
          <span className="crumb">/</span>
          <span className="host-title">{inv.title}</span>
        </div>
        <div className="topbar-right">
          {isOwner ? (
            <DeleteInvitationButton id={inv.id} title={inv.title} redirectTo="/" label="Delete" />
          ) : null}
          <Link className="btn btn-ghost" href={`/host/${inv.id}/checkin`}>
            Check-in
          </Link>
          <Link
            className="btn btn-ghost"
            href={seatingAllowed(plan) ? `/host/${inv.id}/seating` : '/#pricing'}
            title={seatingAllowed(plan) ? undefined : 'Seating plans start on Letter'}
          >
            {seatingAllowed(plan) ? 'Seating plan' : 'Seating plan · Letter'}
          </Link>
          <Link className="btn btn-ghost" href={`/create?id=${inv.id}`}>
            Edit design
          </Link>
          <Link className="btn btn-primary" href={sharePath} target="_blank" rel="noreferrer">
            View invitation
          </Link>
        </div>
      </header>

      <main className="host-main">
        <p className="sr-only" role="status">
          {copied === 'share'
            ? 'Invitation link copied'
            : copied === 'phones'
              ? 'Phone numbers copied'
              : copied
                ? 'Personal link copied'
                : ''}
        </p>
        <section className="share-panel">
          <div>
            <h1 className="host-heading">{inv.event.title}</h1>
            <p className="muted">
              {inv.event.host} · {inv.event.location}
            </p>
          </div>
          <div className="share-row">
            <input
              className="input mono"
              readOnly
              value={origin ? `${origin}${sharePath}` : sharePath}
              aria-label="Invitation link"
            />
            <button
              className="btn btn-ghost"
              onClick={() => copy(origin ? `${origin}${sharePath}` : sharePath, 'share')}
            >
              {copied === 'share' ? 'Copied' : 'Copy link'}
            </button>
            {copyOutcome && copyOutcome.outcome === 'copied' ? (
              <span className="muted small">Copied</span>
            ) : null}
            {copyOutcome &&
            copyOutcome.outcome === 'failed' ? (
              <CopyFallback outcome={copyOutcome} />
            ) : null}
          </div>
        </section>

        {/* An invitation with nobody on it has nothing to report, so it opens on
            the next step instead of a wall of zeros. */}
        {guests.length === 0 ? (
          <section className="host-card no-print">
            <h2 className="panel-title">Start with your guest list</h2>
            <p className="panel-note">
              Share the link above, or add guests below to send each person their own. Replies,
              check-in and reminders appear on this page as they come in.
            </p>
            <div className="row-actions">
              <a className="btn btn-primary btn-small" href="#guests">
                Add your first guest
              </a>
            </div>
          </section>
        ) : (
          <>
            <section className="stat-row">
              <div className="stat">
                <span className="stat-value">{guests.length}</span>
                <span className="stat-label">Invited</span>
              </div>
              <div className="stat">
                <span className="stat-value">{yes.length}</span>
                <span className="stat-label">Attending</span>
              </div>
              <div className="stat">
                <span className="stat-value">{headcount}</span>
                <span className="stat-label">Total heads</span>
              </div>
              <div className="stat">
                <span className="stat-value">{no.length}</span>
                <span className="stat-label">Declined</span>
              </div>
              <div className="stat">
                <span className="stat-value">{pending.length}</span>
                <span className="stat-label">Awaiting</span>
              </div>
              <div className="stat">
                <span className="stat-value">
                  {guests.length ? Math.round((answered / guests.length) * 100) : 0}%
                </span>
                <span className="stat-label">Replied</span>
              </div>
              <div className="stat">
                <span className="stat-value">
                  {checkedInHeads}
                  <span className="stat-sub"> / {headcount}</span>
                </span>
                <span className="stat-label">Checked in</span>
              </div>
            </section>

            {inv.settings.capacity ? (
              <p className="muted small">
                Capacity {inv.settings.capacity}. {headcount} seats taken.
                {headcount >= inv.settings.capacity ? ' The event is full.' : ''}
              </p>
            ) : null}
          </>
        )}

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <section className="host-card" id="guests">
          <div className="panel-head">
            <h2 className="panel-title">Guest list</h2>
            <div className="row-actions">
              <button
                className="btn btn-ghost btn-small"
                onClick={() => window.print()}
                disabled={!visibleGuests.length}
              >
                Print list
              </button>
              <button
                className="btn btn-ghost btn-small"
                onClick={exportCsv}
                disabled={!visibleGuests.length}
              >
                Export CSV{filtering ? ` (${visibleGuests.length})` : ''}
              </button>
              <button
                className="btn btn-ghost btn-small"
                onClick={copyNumbers}
                disabled={!guests.some((g) => g.phone && g.smsConsent)}
              >
                {copied === 'phones' ? 'Copied' : 'Copy numbers'}
              </button>
            </div>
          </div>

          {Number.isFinite(room) ? (
            <p className="panel-note">
              {full
                ? `${guests.length} of ${room} guests · this is the ${PLAN_LABELS[plan]} plan's limit. ` +
                  'Remove a guest or choose a larger plan to add more.'
                : `${guests.length} of ${room} guests · the ${PLAN_LABELS[plan]} plan's limit on this invitation.`}
            </p>
          ) : null}

          <form className="add-guest" onSubmit={addGuest}>
            <input
              className="input"
              placeholder="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={full}
              required
            />
            <input
              className="input"
              placeholder="Email (optional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={full}
            />
            <input
              className="input"
              placeholder="Household (optional)"
              value={household}
              onChange={(e) => setHousehold(e.target.value)}
              disabled={full}
            />
            <input
              className="input"
              placeholder="Group"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              disabled={full}
            />
            <button className="btn btn-primary" disabled={busy || full}>
              {full ? 'Guest limit reached' : 'Add guest'}
            </button>
          </form>

          {removeError ? (
            <p className="form-error" role="alert">
              {removeError}
            </p>
          ) : null}

          <div className="guest-tools">
            <input
              className="input guest-search"
              type="search"
              value={guestQuery}
              onChange={(e) => setGuestQuery(e.target.value)}
              placeholder="Name, household or email"
              aria-label="Search guests"
            />
            <div className="seg guest-filter" role="group" aria-label="Filter by reply">
              {GUEST_FILTERS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={guestStatus === value ? 'is-on' : ''}
                  aria-pressed={guestStatus === value}
                  onClick={() => setGuestStatus(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {filtering ? (
              <span className="muted small guest-filter-count">
                {visibleGuests.length} of {guests.length} shown
                <button type="button" className="btn btn-ghost btn-small" onClick={clearGuestFilter}>
                  Clear
                </button>
              </span>
            ) : null}
          </div>

          {mergeFrom ? (
            <div className="merge-panel no-print">
              <span>
                Merge <strong>{mergeFrom.name}</strong> into
              </span>
              <select
                className="input"
                aria-label="Guest to keep"
                value={mergeIntoId}
                onChange={(e) => setMergeIntoId(e.target.value)}
              >
                <option value="">Choose the guest to keep…</option>
                {guests
                  .filter((guest) => guest.id !== mergeFrom.id)
                  .map((guest) => (
                    <option key={guest.id} value={guest.id}>
                      {guest.name} — {STATUS_LABEL[guest.status]}
                      {guest.email ? ` — ${guest.email}` : ''}
                    </option>
                  ))}
              </select>
              <button
                className="btn btn-primary"
                disabled={busy || !mergeIntoId}
                onClick={mergeSelected}
              >
                {busy ? 'Merging…' : 'Merge guests'}
              </button>
              <button
                className="btn btn-ghost btn-small"
                onClick={() => {
                  setMergeFrom(null);
                  setMergeIntoId('');
                }}
              >
                Cancel
              </button>
              <p className="muted small merge-note">
                Nothing is thrown away: notes, answers and check-in from both rows move onto the
                guest you keep, and if both replied the later reply wins. The other row is removed.
              </p>
            </div>
          ) : null}

          {filtering ? (
            <p className="guest-print-note">
              Guest list filtered — showing {visibleGuests.length} of {guests.length} guests
              {filterSummary ? ` (${filterSummary})` : null}.
            </p>
          ) : null}

          <p className="sr-only" role="status">
            {emptyNotice}
          </p>

          {guests.length === 0 ? (
            <p className="panel-note">
              No guests yet. Add names here, then send each person their link — or share one link with
              everyone and let them reply.
            </p>
          ) : !visibleGuests.length ? (
            <p className="filter-empty">
              {guestFilter
                ? `No guest matches “${guestQuery.trim()}”. Try another name, or clear the search to see everyone.`
                : 'No guests with that reply yet. Clear the filter to see everyone.'}
            </p>
          ) : (
            <div className="table-wrap">
              <table className="guest-table guest-list-table cards">
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Household</th>
                    <th>Group</th>
                    <th>Reply</th>
                    <th>Party</th>
                    <th>Answers</th>
                    <th>Link</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visibleGuests.map((guest) => {
                    const entries = Object.entries(guest.answers).filter(([, value]) => value);
                    const hasDetails = Boolean(
                      entries.length ||
                        guest.message ||
                        guest.dietary ||
                        guest.accessibility ||
                        guest.checkedInAt,
                    );
                    return (
                      <tr key={guest.id}>
                        <td data-label="Guest">
                          <input
                            className="input guest-name"
                            defaultValue={guest.name}
                            aria-label={`Name for ${guest.name}`}
                            onBlur={(e) => {
                              const next = e.target.value.trim();
                              if (next && next !== guest.name) renameGuest(guest.id, next);
                              else e.target.value = guest.name;
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                          />
                          {guest.companionOf ? <div className="muted small">Plus one</div> : null}
                          {guest.email ? <div className="muted small">{guest.email}</div> : null}
                          {guest.phone ? (
                            <div className="muted small">
                              {guest.phone}
                              <span className={`sms-tag${guest.smsConsent ? '' : ' is-off'}`}>
                                {guest.smsConsent ? 'Text OK' : 'No consent'}
                              </span>
                            </div>
                          ) : null}
                        </td>
                        <td data-label="Household">
                          <input
                            className="input guest-name"
                            defaultValue={guest.household ?? ''}
                            placeholder="—"
                            aria-label={`Household for ${guest.name}`}
                            onBlur={(e) => {
                              const next = e.target.value.trim();
                              if (next !== (guest.household ?? '')) {
                                patchGuest(guest.id, { household: next });
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                          />
                        </td>
                        <td data-label="Group">{guest.tag || '—'}</td>
                        <td data-label="Reply">
                          <select
                            className={`input status-select is-${guest.status}`}
                            value={guest.status}
                            onChange={(e) => updateStatus(guest.id, e.target.value as RsvpStatus)}
                          >
                            {(Object.keys(STATUS_LABEL) as RsvpStatus[]).map((status) => (
                              <option key={status} value={status}>
                                {STATUS_LABEL[status]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td data-label="Party">
                          {guest.status === 'yes'
                            ? `${Math.max(1, guest.adults + guest.children, 1 + guest.plusOnes)}`
                            : '—'}
                        </td>
                        <td
                          className={`answers-cell${hasDetails ? '' : ' is-empty'}`}
                          data-label="Answers"
                        >
                          {entries.map(([questionId, value]) => {
                            const question = inv.settings.questions.find((q) => q.id === questionId);
                            return (
                              <div key={questionId} className="answer-line">
                                <span className="muted small">{question?.label ?? 'Answer'}</span>
                                <div>{value}</div>
                              </div>
                            );
                          })}
                          {guest.dietary ? (
                            <div className="answer-line">
                              <span className="muted small">Dietary</span>
                              <div>{guest.dietary}</div>
                            </div>
                          ) : null}
                          {guest.accessibility ? (
                            <div className="answer-line">
                              <span className="muted small">Access</span>
                              <div>{guest.accessibility}</div>
                            </div>
                          ) : null}
                          {guest.checkedInAt ? (
                            <div className="answer-line">
                              <span className="muted small">Checked in</span>
                              <div>{new Date(guest.checkedInAt).toLocaleTimeString()}</div>
                            </div>
                          ) : null}
                          {guest.message ? <div className="answer-line">“{guest.message}”</div> : null}
                          {!entries.length &&
                          !guest.message &&
                          !guest.dietary &&
                          !guest.accessibility &&
                          !guest.checkedInAt ? (
                            <span className="muted">—</span>
                          ) : null}
                        </td>
                        <td data-label="Link">
                          <button
                            className="btn btn-ghost btn-small"
                            onClick={() =>
                              copy(
                                `${origin}/i/${inv.id}?g=${encodeURIComponent(guest.id)}${
                                  guestLinks[guest.id] ? `&t=${guestLinks[guest.id]}` : ''
                                }`,
                                guest.id,
                              )
                            }
                          >
                            {copied === guest.id ? 'Copied' : 'Personal link'}
                          </button>
                        </td>
                        <td className="row-remove">
                          <div className="row-buttons">
                            <button
                              className="btn btn-ghost btn-small"
                              aria-label={`Merge ${guest.name} into another guest`}
                              disabled={busy || guests.length < 2}
                              onClick={() => startMerge(guest)}
                            >
                              Merge
                            </button>
                            <button
                              className="icon-btn"
                              aria-label={`Remove ${guest.name}`}
                              disabled={busy}
                              onClick={() => removeGuest(guest)}
                            >
                              ×
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Day-of tooling and group counts only speak once there is a list, and
            they follow it: the list is the work, so it leads at every width and
            the reading order never disagrees with the visible one. */}
        {guests.length === 0 ? null : (
          <>
            <section className="host-card host-door">
              <div className="panel-head">
                <h2 className="panel-title">On the door</h2>
                <div className="row-actions">
                  <Link className="btn btn-ghost btn-small" href={`/host/${inv.id}/checkin`}>
                    Open check-in
                  </Link>
                  <Link className="btn btn-ghost btn-small" href={`/host/${inv.id}/checkin/report`}>
                    Attendance report
                  </Link>
                </div>
              </div>
              <p className="panel-note">
                Each guest has a pass with a QR code on their invitation page. Scan it from a phone
                at the door, or check people in by name — one tap per guest.
              </p>
              <div className="checkin-mini">
                <span>
                  <strong>{checkedIn.length}</strong> guests scanned in
                </span>
                <span>
                  <strong>{checkedInHeads}</strong> of {headcount} heads inside
                </span>
                <span>
                  <strong>{outstanding}</strong> replies outstanding
                </span>
              </div>
            </section>

            <section className="host-card host-households">
              <div className="panel-head">
                <h2 className="panel-title">Households &amp; groups</h2>
                <span className="muted small">{households.length} groups</span>
              </div>
              <p className="panel-note">
                A household is the party one envelope is addressed to. Grouping guests this way
                keeps families together on the list, in the seating plan and on the attendance
                report.
              </p>
              {households.length ? (
                <div className="household-grid">
                  {households.map(([name, entry]) => (
                    <div className="household-chip" key={name}>
                      <strong>{name}</strong>
                      <span className="muted small">
                        {entry.invited} invited · {entry.attending} attending · {entry.checkedIn}{' '}
                        here
                      </span>
                      <span className="muted small household-names">{entry.names.join(' · ')}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted small">No groups yet.</p>
              )}
            </section>
          </>
        )}

        <section className="host-card no-print">
          <div className="panel-head">
            <h2 className="panel-title">Who can manage this</h2>
            <span className="muted small">{isOwner ? 'You are the owner' : 'You are a co-host'}</span>
          </div>
          <p className="panel-note">
            Co-hosts can see replies, edit the invitation, seat guests and send texts. Only the owner
            can delete the invitation or change this list.
          </p>
          {collaborators.length ? (
            <ul className="share-list">
              {collaborators.map((email) => (
                <li key={email}>
                  <span>{email}</span>
                  {isOwner ? (
                    <button
                      className="btn btn-ghost btn-small"
                      disabled={coHostBusy}
                      onClick={() => removeCoHost(email)}
                    >
                      Remove
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">Nobody else yet.</p>
          )}
          {isOwner ? (
            <form className="add-guest" onSubmit={addCoHost}>
              <input
                className="input"
                type="email"
                placeholder="Co-host email"
                value={coHostEmail}
                onChange={(e) => setCoHostEmail(e.target.value)}
                required
              />
              <button className="btn btn-primary" disabled={coHostBusy}>
                Add co-host
              </button>
            </form>
          ) : null}
          {isOwner ? (
            <p className="muted small">
              They get access as soon as they sign in with that email — no invitation email is sent.
            </p>
          ) : null}
          {coHostError ? (
            <p className="form-error" role="alert">
              {coHostError}
            </p>
          ) : null}
        </section>

                <section className="host-card no-print">
          <div className="panel-head">
            <h2 className="panel-title">RSVP reminders</h2>
            <span className="muted small">{outstanding} still to reply</span>
          </div>
          <p className="panel-note">
            Nudge only the people who owe a reply. A reminder that comes due waits for you: press
            “Send due reminders” when you next visit, or use “Send now” to send one straight away.
          </p>

          <div className="reminder-form">
            <label className="field">
              <span className="field-label">Send at</span>
              <input
                className="input"
                type="datetime-local"
                value={reminderAt}
                onChange={(e) => setReminderAt(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">Who</span>
              <select
                className="input"
                value={reminderAudience}
                onChange={(e) => setReminderAudience(e.target.value as ReminderAudience)}
              >
                {REMINDER_AUDIENCES.map((audience) => (
                  <option key={audience} value={audience}>
                    {AUDIENCE_LABEL[audience]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Channel</span>
              <select
                className="input"
                value={reminderChannel}
                onChange={(e) => setReminderChannel(e.target.value === 'text' ? 'text' : 'email')}
              >
                <option value="email">Email</option>
                <option value="text" disabled={!sms.allowed}>
                  Text{sms.allowed ? '' : ' (Letter)'}
                </option>
              </select>
            </label>
          </div>

          <div className="row-actions">
            {dueReminders.length ? (
              <button
                className="btn btn-primary"
                disabled={dueBusy}
                onClick={() => sendDueReminders()}
              >
                {dueBusy
                  ? 'Sending…'
                  : `Send ${dueReminders.length} due reminder${dueReminders.length === 1 ? '' : 's'}`}
              </button>
            ) : null}
            <button
              className="btn btn-ghost"
              disabled={reminderBusy}
              onClick={() => scheduleReminder(false)}
            >
              {reminderBusy ? 'Saving…' : 'Schedule reminder'}
            </button>
            <button
              className="btn btn-ghost"
              disabled={reminderBusy || !reminderReach}
              onClick={() => scheduleReminder(true)}
            >
              Send now
            </button>
            <span className="muted small">{reminderReach} reachable on this channel</span>
          </div>

          {reminderError ? (
            <p className="form-error" role="alert">
              {reminderError}
            </p>
          ) : null}
          {reminderNote ? (
            <p className="text-result" role="status">
              {reminderNote}
            </p>
          ) : null}

          {reminders.length ? (
            <div className="reminder-list">
              {reminders
                .slice()
                .reverse()
                .map((reminder) => (
                  <div className="reminder-row" key={reminder.id}>
                    <div>
                      <strong>{
                        reminder.status === 'scheduled'
                          ? new Date(reminder.sendAt).toLocaleString()
                          : `Sent ${reminder.sentAt ? new Date(reminder.sentAt).toLocaleString() : ''}`
                      }</strong>
                      <div className="muted small">
                        {reminder.channel === 'email' ? 'Email' : 'Text'} ·{' '}
                        {AUDIENCE_LABEL[reminder.audience]} · {REMINDER_STATUS[reminder.status]}
                        {reminder.recipients
                          ? ` · ${reminder.delivered ?? 0} of ${reminder.recipients} sent`
                          : ''}
                      </div>
                      {reminder.detail ? <div className="muted small">{reminder.detail}</div> : null}
                    </div>
                    {reminder.status === 'scheduled' ? (
                      <button
                        className="btn btn-ghost btn-small"
                        disabled={reminderBusy}
                        onClick={() => cancelReminder(reminder.id)}
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                ))}
            </div>
          ) : (
            <p className="muted small">No reminders yet.</p>
          )}
        </section>

        <section className="host-card no-print">
          <div className="panel-head">
            <h2 className="panel-title">Message guests</h2>
            <div className="seg">
              <button className={channel === 'text' ? 'is-on' : ''} onClick={() => setChannel('text')}>
                Text
              </button>
              <button
                className={channel === 'email' ? 'is-on' : ''}
                onClick={() => setChannel('email')}
              >
                Email
              </button>
            </div>
          </div>

          {channel === 'text' ? (
            !sms.allowed ? (
              <div className="text-setup">
                <p>
                  Text messages start on the Letter plan. On Note the invitation sends email;
                  Letter includes {PLAN_TEXT_ALLOWANCE.letter} texts a month and Suite more.
                </p>
                <Link className="btn btn-ghost btn-small" href="/#pricing">
                  See plans
                </Link>
              </div>
            ) : (
            <>
          <p className="panel-note">
            Only guests who left a number and ticked the consent box are messaged —{' '}
            {consented.length} of them. Useful for a time change, directions or a last-minute nudge.
          </p>
          <p className="muted small">
            {sms.remaining} of {sms.limit} texts left this month.
          </p>

          {!sms.configured ? (
            <p className="text-setup">
              Texting is not switched on for this account yet. Once it is, the message and audience
              you pick here go out by text.
            </p>
          ) : null}

          <textarea
            className="input textarea"
            rows={3}
            maxLength={480}
            value={textBody}
            placeholder="e.g. Doors at six — park nearby."
            onChange={(e) => {
              setTextBody(e.target.value);
              setTextArmed(false);
              setTextResult(null);
            }}
          />
          <div className="text-meta">
            <span>
              {textBody.length} characters · {textSegments} {textSegments === 1 ? 'message' : 'messages'}
            </span>
            <span>
              {textTargets.length} recipient{textTargets.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="row-actions">
            <select
              className="input"
              aria-label="Who to text"
              value={textAudience}
              onChange={(e) => {
                setTextAudience(e.target.value as TextAudience);
                setTextArmed(false);
                setTextResult(null);
              }}
            >
              <option value="attending">Guests who are coming ({textCounts.attending})</option>
              <option value="pending">No reply yet ({textCounts.pending})</option>
              <option value="all">Everyone with consent ({textCounts.all})</option>
            </select>
            <button
              className="btn btn-primary"
              onClick={sendTexts}
              disabled={
                !sms.configured ||
                textBusy ||
                !textBody.trim() ||
                !textTargets.length ||
                textTargets.length > sms.remaining
              }
            >
              {textBusy
                ? 'Sending…'
                : textArmed
                  ? `Confirm — send ${textTargets.length} text${textTargets.length === 1 ? '' : 's'}`
                  : 'Send text'}
            </button>
            {textArmed ? (
              <button className="btn btn-ghost btn-small" onClick={() => setTextArmed(false)}>
                Cancel
              </button>
            ) : null}
          </div>

          {unconsented ? (
            <p className="muted small">
              {unconsented} guest{unconsented === 1 ? ' has' : 's have'} a number without consent and
              will be skipped.
            </p>
          ) : null}
          {textTargets.length > sms.remaining ? (
            <p className="form-error" role="alert">
              This would send {textTargets.length} texts, and {sms.remaining} of this month&rsquo;s{' '}
              {sms.limit} are left.
            </p>
          ) : null}
          {textError ? (
            <p className="form-error" role="alert">
              {textError}
            </p>
          ) : null}
          {textResult ? (
            <p className="text-result" role="status">
              {textResult}
            </p>
          ) : null}

          {texts.length ? (
            <div className="text-history">
              <h3 className="field-label">Sent</h3>
              {texts
                .slice()
                .reverse()
                .map((blast) => (
                  <div className="text-history-row" key={blast.id}>
                    <p>{blast.body}</p>
                    <span className="muted small">
                      {new Date(blast.sentAt).toLocaleString()} ·{' '}
                      {blast.status === 'not-configured'
                        ? 'not sent — provider not connected'
                        : `${blast.delivered} of ${blast.recipients} sent${blast.failed ? ` · ${blast.failed} failed` : ''}`}
                    </span>
                  </div>
                ))}
            </div>
          ) : null}
            </>
            )
          ) : (
            <>
              <p className="panel-note">
                Guests with an address get a copy; {unaddressed}{' '}
                {unaddressed === 1 ? 'guest has' : 'guests have'} no address and are skipped.
              </p>

              {!mail.configured ? (
                <p className="text-setup">
                  Email is not switched on for this account yet. Until it is, share the invitation
                  link by hand — guests can still reply from their page.
                </p>
              ) : null}

              <label className="field">
                <span className="field-label">Subject</span>
                <input
                  className="input"
                  maxLength={140}
                  value={emailSubject}
                  placeholder={`${inv.title} — a quick update`}
                  onChange={(e) => {
                    setEmailSubject(e.target.value);
                    setEmailArmed(false);
                    setEmailResult(null);
                  }}
                />
              </label>

              <textarea
                className="input textarea"
                rows={5}
                maxLength={4000}
                value={emailBody}
                placeholder="e.g. Doors at six — park nearby."
                onChange={(e) => {
                  setEmailBody(e.target.value);
                  setEmailArmed(false);
                  setEmailResult(null);
                }}
              />
              <div className="text-meta">
                <span>{emailBody.length} characters</span>
                <span>
                  {emailTargets.length} recipient{emailTargets.length === 1 ? '' : 's'}
                </span>
              </div>

              <label className="inline-check message-link-check">
                <input
                  type="checkbox"
                  checked={emailIncludeLink}
                  onChange={(e) => setEmailIncludeLink(e.target.checked)}
                />
                Add each guest&rsquo;s personal link
              </label>

              <div className="row-actions">
                <select
                  className="input"
                  aria-label="Who to email"
                  value={emailAudience}
                  onChange={(e) => {
                    setEmailAudience(e.target.value as TextAudience);
                    setEmailArmed(false);
                    setEmailResult(null);
                  }}
                >
                  <option value="attending">Guests who are coming ({emailCounts.attending})</option>
                  <option value="pending">No reply yet ({emailCounts.pending})</option>
                  <option value="all">Everyone with an address ({emailCounts.all})</option>
                </select>
                <button
                  className="btn btn-primary"
                  onClick={sendEmails}
                  disabled={
                    !mail.configured ||
                    emailBusy ||
                    !emailSubject.trim() ||
                    !emailBody.trim() ||
                    !emailTargets.length
                  }
                >
                  {emailBusy
                    ? 'Sending…'
                    : emailArmed
                      ? `Confirm — send ${emailTargets.length} email${emailTargets.length === 1 ? '' : 's'}`
                      : 'Send email'}
                </button>
                {emailArmed ? (
                  <button className="btn btn-ghost btn-small" onClick={() => setEmailArmed(false)}>
                    Cancel
                  </button>
                ) : null}
              </div>

              {emailError ? (
                <p className="form-error" role="alert">
                  {emailError}
                </p>
              ) : null}
              {emailResult ? (
                <p className="text-result" role="status">
                  {emailResult}
                </p>
              ) : null}

              {emails.length ? (
                <div className="text-history">
                  <h3 className="field-label">Sent</h3>
                  {emails
                    .slice()
                    .reverse()
                    .map((blast) => (
                      <div className="text-history-row" key={blast.id}>
                        <p>
                          <strong>{blast.subject}</strong> — {blast.body}
                        </p>
                        <span className="muted small">
                          {new Date(blast.sentAt).toLocaleString()} ·{' '}
                          {blast.status === 'not-configured'
                            ? 'not sent — provider not connected'
                            : `${blast.delivered} of ${blast.recipients} sent${blast.failed ? ` · ${blast.failed} failed` : ''}`}
                        </span>
                      </div>
                    ))}
                </div>
              ) : null}
            </>
          )}
        </section>

        {answerLines.length ? (
          <section className="host-card no-print">
            <h2 className="panel-title">Notes from guests</h2>
            {answerLines.map(({ guest, entries }) => (
              <div key={guest.id} className="note-line">
                <strong>{guest.name}</strong>
                {entries.map(([questionId, value]) => {
                  const question = inv.settings.questions.find((q) => q.id === questionId);
                  return (
                    <div key={questionId}>
                      <span className="muted small">{question?.label ?? 'Answer'}: </span>
                      {value}
                    </div>
                  );
                })}
                {guest.message ? <div>“{guest.message}”</div> : null}
              </div>
            ))}
          </section>
        ) : null}
      </main>

      {undoOffer ? (
        <div className="undo-toast" role="status">
          <span>{undoOffer.message}</span>
          <button
            type="button"
            onClick={() =>
              undoOffer.kind === 'remove'
                ? undoRemoval(undoOffer.guest)
                : undoMerge(undoOffer.merge)
            }
          >
            Undo
          </button>
        </div>
      ) : null}
    </div>
  );
}
