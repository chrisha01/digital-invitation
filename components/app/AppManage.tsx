'use client';

import Link from 'next/link';
import { paidPlansAbove, PLAN_LABELS, PLAN_TEXT_ALLOWANCE, type PlanKey } from '@/lib/plan-caps';
import {
  AUDIENCE_LABEL,
  canRetryEmail,
  REMINDER_STATUS,
  type MailFacts,
  type SmsFacts,
} from '@/lib/manage';
import { REMINDER_AUDIENCES } from '@/lib/reminder-audience';
import useManageTools from '@/components/useManageTools';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import EventUpdates from '@/components/app/EventUpdates';
import GuestDiscussion from '@/components/GuestDiscussion';
import type { Invitation, ReminderAudience, TextAudience } from '@/lib/types';

/** Reminders, guest messages and co-hosts: the dashboard's side of the app. */
export default function AppManage({
  initial,
  plan,
  sms,
  mail,
  role,
}: {
  initial: Invitation;
  plan: PlanKey;
  sms: SmsFacts;
  mail: MailFacts;
  role: 'owner' | 'collaborator';
}) {
  const isOwner = role === 'owner';
  const guests = initial.guests;
  // Reminders, messages and co-hosts come from the same hook the dashboard uses.
  const {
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
  } = useManageTools({ inv: initial, guests, sms });

  // Nudges only ever go to people who still owe a reply.
  const outstanding =
    guests.filter((guest) => guest.status === 'invited' || guest.status === 'maybe').length;

  return (
    <main className="m-page">
      <Link href={`/app/i/${initial.id}`} className="m-back">
        ‹ Invitation
      </Link>

      <header className="m-head">
        <p className="m-eyebrow">{initial.title || initial.event.title}</p>
        <h1 className="m-title">Manage</h1>
        <p className="m-sub">Nudge replies, write to guests and share the work.</p>
      </header>

      {plan === 'suite' && <div id="guest-discussion">
        <a className="m-meta" href={`/app/i/${encodeURIComponent(initial.id)}/event-page#discussion`}>Edit discussion access in Event Page editor ›</a>
        <GuestDiscussion invitationId={initial.id} manage />
      </div>}
      <EventUpdates invitationId={initial.id} initial={initial.updates ?? []} />

      <section id="co-hosts" className="m-panel">
        <div className="m-panel-head">
          <h2>Who can manage this</h2>
          <span className="m-meta">{isOwner ? 'You are the owner' : 'You are a co-host'}</span>
        </div>
        <p>
          Co-hosts can see replies, edit the invitation, seat guests and send texts. Only the owner
          can delete the invitation or change this list.
        </p>

        {collaborators.length ? (
          <div className="m-rows">
            {collaborators.map((email) => (
              <div className="m-row" key={email}>
                <div className="m-row-main">
                  <strong>{email}{pendingCollaborators.includes(email) ? ' — pending acceptance' : ''}</strong>
                </div>
                {isOwner ? (
                  <button
                    className="btn btn-ghost btn-small"
                    disabled={coHostBusy}
                    onClick={() => void removeCoHost(email)}
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="m-meta">Nobody else yet.</p>
        )}

        {isOwner ? (
          <form className="m-form" onSubmit={addCoHost}>
            <label className="field">
              <span className="field-label">Co-host email</span>
              <input
                className="input"
                type="email"
                value={coHostEmail}
                onChange={(e) => setCoHostEmail(e.target.value)}
                required
              />
            </label>
            <button className="btn btn-primary" disabled={coHostBusy}>
              {coHostBusy ? 'Saving…' : 'Invite co-host'}
            </button>
          </form>
        ) : null}
        {isOwner ? (
          <p className="m-meta">
            They get access only after opening the link we email them, signing in with that
            address, and accepting the invitation.
          </p>
        ) : null}
        {coHostNotice ? (
          <p className="m-meta" role="status">
            {coHostNotice}
          </p>
        ) : null}
        {coHostDetail ? <p className="co-host-detail">{coHostDetail}</p> : null}
        {coHostError ? (
          <p className="m-error" role="alert">
            {coHostError}
          </p>
        ) : null}
      </section>

      <section className="m-panel">
        <div className="m-panel-head">
          <h2>RSVP reminders</h2>
          <span className="m-meta">{outstanding} still to reply</span>
        </div>
        <p>
          Nudge only the people who owe a reply. A reminder that comes due waits for you: press
          &ldquo;Send due&rdquo; when you next open this page, or &ldquo;Send now&rdquo; to send one
          straight away.
        </p>

        <div className="m-form">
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
              className="m-select m-select-wide"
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
              className="m-select m-select-wide"
              value={reminderChannel}
              onChange={(e) => setReminderChannel(e.target.value === 'text' ? 'text' : 'email')}
            >
              <option value="email">Email</option>
              <option value="text" disabled={!sms.allowed}>
                Text{sms.allowed ? '' : ' ◆'}
              </option>
            </select>
          </label>
        </div>

        <div className="m-buttons">
          {dueReminders.length ? (
            <button
              className="btn btn-primary"
              disabled={dueBusy}
              onClick={() => void sendDueReminders()}
            >
              {dueBusy
                ? 'Sending…'
                : `Send ${dueReminders.length} due reminder${dueReminders.length === 1 ? '' : 's'}`}
            </button>
          ) : null}
          <button
            className="btn btn-ghost"
            disabled={reminderBusy}
            onClick={() => void scheduleReminder(false)}
          >
            {reminderBusy ? 'Saving…' : 'Schedule reminder'}
          </button>
          <button
            className="btn btn-ghost"
            disabled={reminderBusy || !reminderReach}
            onClick={() => void scheduleReminder(true)}
          >
            Send now
          </button>
        </div>
        <p className="m-meta">{reminderReach} reachable on this channel</p>

        {reminderError ? (
          <p className="m-error" role="alert">
            {reminderError}
          </p>
        ) : null}
        {reminderNote ? (
          <p className="m-meta" role="status">
            {reminderNote}
          </p>
        ) : null}

        {reminders.length ? (
          <div className="m-rows">
            {reminders
              .slice()
              .reverse()
              .map((reminder) => (
                <div className="m-row" key={reminder.id}>
                  <div className="m-row-main">
                    <strong>
                      {reminder.status === 'scheduled'
                        ? new Date(reminder.sendAt).toLocaleString()
                        : `Sent ${reminder.sentAt ? new Date(reminder.sentAt).toLocaleString() : ''}`}
                    </strong>
                    <small>
                      {reminder.channel === 'email' ? 'Email' : 'Text'} ·{' '}
                      {AUDIENCE_LABEL[reminder.audience]} · {REMINDER_STATUS[reminder.status]}
                      {reminder.recipients
                        ? ` · ${reminder.delivered ?? 0} of ${reminder.recipients} sent`
                        : ''}
                    </small>
                    {reminder.detail ? <small>{reminder.detail}</small> : null}
                  </div>
                  {reminder.status === 'scheduled' ? (
                    <button
                      className="btn btn-ghost btn-small"
                      disabled={reminderBusy}
                      onClick={() => void cancelReminder(reminder.id)}
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              ))}
          </div>
        ) : (
          <p className="m-meta">No reminders yet.</p>
        )}
      </section>

      <section className="m-panel">
        <div className="m-panel-head">
          <h2>Message guests</h2>
          <div className="m-seg">
            <button
              type="button"
              className={channel === 'text' ? 'is-on' : ''}
              onClick={() => setChannel('text')}
            >
              Text
            </button>
            <button
              type="button"
              className={channel === 'email' ? 'is-on' : ''}
              onClick={() => setChannel('email')}
            >
              Email
            </button>
          </div>
        </div>

        {channel === 'text' ? (
          !sms.allowed ? (
            <>
              <p>
                Text messages start on the Letter plan. On Note the invitation sends email; Letter
                includes {PLAN_TEXT_ALLOWANCE.letter} texts a month and Suite more.
              </p>
              <PlanUpgrade
                plans={paidPlansAbove(plan)}
                reason="texting"
                plan={plan}
                className="btn btn-ghost btn-small"
                label="See plans"
              />
            </>
          ) : (
            <>
              <p>
                Only guests who left a number and ticked the consent box are messaged —{' '}
                {textCounts.all} of them. Useful for a time change, directions or a last-minute
                nudge.
              </p>
              <p className="m-meta">
                {sms.remaining} of {sms.limit} texts left this month.
              </p>

              {!sms.configured ? (
                <p>
                  Texting is not switched on for this account yet. Once it is, the message and
                  audience you pick here go out by text.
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
              <p className="m-meta">
                {textBody.length} characters · {textSegments}{' '}
                {textSegments === 1 ? 'message' : 'messages'} · {textTargets.length} recipient
                {textTargets.length === 1 ? '' : 's'}
              </p>

              <select
                className="m-select m-select-wide"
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

              <div className="m-buttons">
                <button
                  className="btn btn-primary"
                  onClick={() => void sendTexts()}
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
                <p className="m-meta">
                  {unconsented} guest{unconsented === 1 ? ' has' : 's have'} a number without
                  consent and will be skipped.
                </p>
              ) : null}
              {textTargets.length > sms.remaining ? (
                <p className="m-error" role="alert">
                  This would send {textTargets.length} texts, and {sms.remaining} of this
                  month&rsquo;s {sms.limit} are left.
                </p>
              ) : null}
              {textError ? (
                <p className="m-error" role="alert">
                  {textError}
                </p>
              ) : null}
              {textResult ? (
                <p className="m-meta" role="status">
                  {textResult}
                </p>
              ) : null}

              {texts.length ? (
                <div className="m-rows">
                  <h3 className="m-group-title">Sent</h3>
                  {texts
                    .slice()
                    .reverse()
                    .map((blast) => (
                      <div className="m-row" key={blast.id}>
                        <div className="m-row-main">
                          <strong>{blast.body}</strong>
                          <small>
                            {new Date(blast.sentAt).toLocaleString()} ·{' '}
                            {blast.status === 'not-configured'
                              ? 'not sent — provider not connected'
                              : `${blast.delivered} of ${blast.recipients} sent${blast.failed ? ` · ${blast.failed} failed` : ''}`}
                          </small>
                        </div>
                      </div>
                    ))}
                </div>
              ) : null}
            </>
          )
        ) : (
          <>
            <p>
              Guests with an address get a copy; {unaddressed}{' '}
              {unaddressed === 1 ? 'guest has' : 'guests have'} no address and are skipped.
            </p>

            {!mail.configured ? (
              <p>
                Email is not switched on for this account yet. Until it is, share the invitation link
                by hand — guests can still reply from their page.
              </p>
            ) : null}

            <label className="field">
              <span className="field-label">Subject</span>
              <input
                className="input"
                maxLength={140}
                value={emailSubject}
                placeholder={`${initial.title} — a quick update`}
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
            <p className="m-meta">
              {emailBody.length} characters · {emailTargets.length} recipient
              {emailTargets.length === 1 ? '' : 's'}
            </p>

            <label className="m-check">
              <input
                type="checkbox"
                checked={emailIncludeLink}
                onChange={(e) => setEmailIncludeLink(e.target.checked)}
              />
              Add each guest&rsquo;s personal link
            </label>

            <select
              className="m-select m-select-wide"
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

            <div className="m-buttons">
              <button
                className="btn btn-primary"
                onClick={() => void sendEmails()}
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
              <p className="m-error" role="alert">
                {emailError}
              </p>
            ) : null}
            {emailResult ? (
              <p className="m-meta" role="status">
                {emailResult}
              </p>
            ) : null}

            {emails.length ? (
              <div className="m-rows">
                <h3 className="m-group-title">Sent</h3>
                {retryNote ? (
                  <p className="m-meta" role="status">
                    {retryNote}
                  </p>
                ) : null}
                {emails
                  .slice()
                  .reverse()
                  .map((blast) => (
                    <div className="m-row" key={blast.id}>
                      <div className="m-row-main">
                        <strong>{blast.subject}</strong>
                        <small>{blast.body}</small>
                        <small>
                          {new Date(blast.sentAt).toLocaleString()} ·{' '}
                          {blast.status === 'not-configured'
                            ? 'not sent — provider not connected'
                            : `${blast.delivered} of ${blast.recipients} sent${blast.failed ? ` · ${blast.failed} failed` : ''}`}
                          {blast.recipient ? ` · to ${blast.recipient}` : ''}
                        </small>
                        {blast.detail && (blast.status === 'failed' || blast.status === 'partial') ? (
                          <div className="co-host-detail">{blast.detail}</div>
                        ) : null}
                        {(blast.kind === 'co-host'
                          ? isOwner && mail.configured && pendingCollaborators.includes(blast.recipient ?? '')
                          : canRetryEmail(blast, mail.configured)) ? (
                          <button
                            className="btn btn-ghost btn-small co-host-retry"
                            onClick={() => retryEmail(blast.id)}
                            disabled={retryingId === blast.id}
                          >
                            {retryingId === blast.id ? 'Sending…' : 'Try again'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
              </div>
            ) : null}
          </>
        )}
      </section>

      <p className="m-note">
        The {PLAN_LABELS[plan]} plan decides how many guests this invitation holds and whether texts
        are available.
      </p>
    </main>
  );
}
