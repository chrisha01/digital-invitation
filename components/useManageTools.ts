'use client';

import { useState } from 'react';
import { ensureContentRules } from '@/lib/client-content-rules';
import {
  dueReminders as dueOnes,
  emailAudienceCounts,
  emailTargetsFor,
  textAudienceCounts,
  textSegments as segmentsOf,
  textTargetsFor,
  tomorrowMorning,
  unaddressedCount,
  unconsentedCount,
  type SmsFacts,
} from '@/lib/manage';
import { reminderRecipients } from '@/lib/reminder-audience';
import type {
  EmailBlast,
  Guest,
  Invitation,
  Reminder,
  ReminderAudience,
  TextAudience,
  TextBlast,
} from '@/lib/types';

/**
 * The three things a host does after the list exists — nudge replies, write to
 * guests and share the work — as one implementation. The dashboard and the app
 * render it with their own markup; the requests, the state and the wording of
 * the outcomes live here so the two surfaces cannot drift.
 */
export default function useManageTools({
  inv,
  guests,
  sms,
}: {
  inv: Invitation;
  guests: Guest[];
  sms: SmsFacts;
}) {
  // Reminders
  const [reminders, setReminders] = useState<Reminder[]>(inv.reminders ?? []);
  const [reminderAt, setReminderAt] = useState(tomorrowMorning);
  const [reminderAudience, setReminderAudience] = useState<ReminderAudience>('pending');
  const [reminderChannel, setReminderChannel] = useState<'email' | 'text'>('email');
  const [reminderBusy, setReminderBusy] = useState(false);
  const [dueBusy, setDueBusy] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [reminderNote, setReminderNote] = useState<string | null>(null);

  // Messages
  // Note has no texting, so the panel opens on the channel it can use.
  const [channel, setChannel] = useState<'text' | 'email'>(sms.allowed ? 'text' : 'email');
  const [textBody, setTextBody] = useState('');
  const [textAudience, setTextAudience] = useState<TextAudience>('attending');
  const [textArmed, setTextArmed] = useState(false);
  const [textBusy, setTextBusy] = useState(false);
  const [textResult, setTextResult] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [texts, setTexts] = useState<TextBlast[]>(inv.texts ?? []);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailAudience, setEmailAudience] = useState<TextAudience>('attending');
  const [emailIncludeLink, setEmailIncludeLink] = useState(true);
  const [emailArmed, setEmailArmed] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailResult, setEmailResult] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emails, setEmails] = useState<EmailBlast[]>(inv.emails ?? []);

  // Co-hosts
  const [collaborators, setCollaborators] = useState<string[]>(inv.collaborators ?? []);
  const [pendingCollaborators, setPendingCollaborators] = useState<string[]>(inv.pendingCollaborators ?? []);
  const [coHostEmail, setCoHostEmail] = useState('');
  const [coHostBusy, setCoHostBusy] = useState(false);
  const [coHostError, setCoHostError] = useState<string | null>(null);
  // A pending invitation and delivery of its email are separate outcomes.
  const [coHostNotice, setCoHostNotice] = useState<string | null>(null);
  const [coHostDetail, setCoHostDetail] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryNote, setRetryNote] = useState<string | null>(null);

  const reminderReach = reminderRecipients(guests, reminderAudience, reminderChannel).length;
  const dueReminders = dueOnes(reminders);

  const textCounts = textAudienceCounts(guests);
  const textTargets = textTargetsFor(guests, textAudience);
  const unconsented = unconsentedCount(guests);
  const textSegments = segmentsOf(textBody);

  const emailCounts = emailAudienceCounts(guests);
  const emailTargets = emailTargetsFor(guests, emailAudience);
  const unaddressed = unaddressedCount(guests);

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
      else {
        setReminders(data.reminders ?? []);
        // The schedule line described the row that is gone now.
        setReminderNote(null);
      }
    } catch {
      setReminderError('Network problem — the reminder was not cancelled.');
    } finally {
      setReminderBusy(false);
    }
  }

  async function sendTexts() {
    if (!textBody.trim() || !textTargets.length) return;
    // Two steps: the first press arms the send, the second one sends.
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
        setTextError(data?.error ?? 'Could not send.');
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
      if (!await ensureContentRules(inv.id)) { setEmailArmed(false); return; }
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
        setEmailError(data?.error ?? 'Could not send.');
        setEmailArmed(false);
        if (Array.isArray(data?.emails)) setEmails(data.emails);
      } else {
        const { sent = 0, recipients = 0, failed = 0, unknown = 0 } = data ?? {};
        setEmailResult(
          `Sent ${sent} of ${recipients} email${recipients === 1 ? '' : 's'}${
            failed ? ` · ${failed} failed` : ''
          }${unknown ? ` · ${unknown} unconfirmed. Check Resend before sending again` : ''}.`,
        );
        setEmails(data?.emails ?? []);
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
    setCoHostNotice(null);
    setCoHostDetail(null);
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
        setPendingCollaborators(data.pendingCollaborators ?? []);
        if (Array.isArray(data?.emails)) setEmails(data.emails);
        setCoHostNotice(data?.notice ?? null);
        setCoHostDetail(data?.emailDetail ?? null);
        setCoHostEmail('');
      }
    } catch {
      setCoHostError('Network problem — please try again.');
    } finally {
      setCoHostBusy(false);
    }
  }

  /** Sends a recorded co-host notice again; the row updates in place. */
  async function retryEmail(emailId: string) {
    setRetryingId(emailId);
    setRetryNote(null);
    try {
      const res = await fetch(`/api/invitations/${inv.id}/emails/${emailId}/retry`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setRetryNote(data?.error ?? 'That did not send.');
      } else {
        if (Array.isArray(data?.emails)) setEmails(data.emails);
        setRetryNote(data?.notice ?? null);
      }
    } catch {
      setRetryNote('Network problem — the email was not sent.');
    } finally {
      setRetryingId(null);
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
      else {
        setCollaborators(data.collaborators ?? []);
        setPendingCollaborators(data.pendingCollaborators ?? []);
      }
    } catch {
      setCoHostError('Network problem — please try again.');
    } finally {
      setCoHostBusy(false);
    }
  }

  return {
    reminders,
    reminderAt,
    setReminderAt,
    reminderAudience,
    setReminderAudience,
    reminderChannel,
    setReminderChannel,
    reminderBusy,
    dueBusy,
    reminderError,
    reminderNote,
    reminderReach,
    dueReminders,
    scheduleReminder,
    sendDueReminders,
    cancelReminder,

    channel,
    setChannel,
    textBody,
    setTextBody,
    textAudience,
    setTextAudience,
    textArmed,
    setTextArmed,
    textBusy,
    textResult,
    setTextResult,
    textError,
    texts,
    textCounts,
    textTargets,
    unconsented,
    textSegments,
    emailSubject,
    setEmailSubject,
    emailBody,
    setEmailBody,
    emailAudience,
    setEmailAudience,
    emailIncludeLink,
    setEmailIncludeLink,
    emailArmed,
    setEmailArmed,
    emailBusy,
    emailResult,
    setEmailResult,
    emailError,
    emails,
    emailCounts,
    emailTargets,
    unaddressed,
    sendTexts,
    sendEmails,

    collaborators,
    pendingCollaborators,
    coHostEmail,
    setCoHostEmail,
    coHostBusy,
    coHostError,
    coHostNotice,
    coHostDetail,
    retryingId,
    retryNote,
    retryEmail,
    addCoHost,
    removeCoHost,
  };
}
