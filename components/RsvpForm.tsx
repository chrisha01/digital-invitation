'use client';

import { useState } from 'react';
import type { GuestFacingInvitation, SavedReplyGuest } from '@/lib/guest-view';
import type { Guest } from '@/lib/types';

type Props = {
  inv: GuestFacingInvitation;
  guest: SavedReplyGuest | null;
  /** Signature from this guest's personal link, when they arrived on one. */
  guestToken?: string | null;
  /** The name on the envelope, for an unsigned link that knows no more. */
  defaultName?: string | null;
  onSaved: (guest: Guest, token: string | null) => void;
};

export default function RsvpForm({
  inv,
  guest,
  guestToken,
  defaultName,
  onSaved,
}: Props) {
  const [name, setName] = useState(guest?.name ?? defaultName ?? '');
  const [email, setEmail] = useState(guest?.email ?? '');
  const [household, setHousehold] = useState(guest?.household ?? '');
  const [dietary, setDietary] = useState(guest?.dietary ?? '');
  const [accessibility, setAccessibility] = useState(guest?.accessibility ?? '');
  const [phone, setPhone] = useState(guest?.phone ?? '');
  const [smsConsent, setSmsConsent] = useState(guest?.smsConsent ?? false);
  const [attending, setAttending] = useState<'yes' | 'no' | 'maybe'>(
    guest && guest.status !== 'invited' ? guest.status : 'yes',
  );
  // Prefer the latest saved projection when reopening in the same visit.
  const savedCompanions = guest ? guest.replyCompanions ?? inv.companions : [];
  const savedPlusOnes = Math.max(savedCompanions.length, guest?.plusOnes ?? 0);
  const [plusOnes, setPlusOnes] = useState(savedPlusOnes);
  const [companions, setCompanions] = useState<string[]>(savedCompanions);
  const [adults, setAdults] = useState(Math.max(1, guest?.adults ?? 1));
  const [children, setChildren] = useState(guest?.children ?? 0);
  const [answers, setAnswers] = useState<Record<string, string>>(guest?.answers ?? {});
  const [message, setMessage] = useState(guest?.message ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capacityPrompt, setCapacityPrompt] = useState(false);

  const closed =
    !!inv.settings.deadline && new Date(inv.settings.deadline).getTime() < Date.now();

  if (closed) {
    return (
      <div className="rsvp-card">
        <h3>RSVPs are closed</h3>
        <p>Replies closed on {new Date(inv.settings.deadline as string).toLocaleDateString()}. Send {inv.event.host} a note if you need to change yours.</p>
      </div>
    );
  }

  async function sendReply(joinWaitlist = false) {
    if (busy) return;
    if (!name.trim()) {
      setError('Please tell us your name.');
      return;
    }
    // Omitting party fields keeps the signed, attending party intact, even
    // if the host changed the RSVP settings since the original reply.
    const names = Array.from({ length: plusOnes }, (_, index) => companions[index] ?? '');
    const partyChanged = inv.settings.headcount
      ? adults !== Math.max(1, guest?.adults ?? 1) || children !== (guest?.children ?? 0)
      : inv.settings.allowPlusOnes && (plusOnes !== savedPlusOnes ||
        names.some((name, index) => name !== (savedCompanions[index] ?? '')));
    const preserveParty = Boolean(guestToken && guest?.status === 'yes' && attending === 'yes' && !partyChanged);
    setBusy(true);
    setError(null);
    setCapacityPrompt(false);
    try {
      const res = await fetch(`/api/invitations/${inv.id}/rsvp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          household,
          dietary,
          accessibility,
          phone: phone.trim(),
          smsConsent: phone.trim() ? smsConsent : false,
          attending,
          ...(joinWaitlist ? { joinWaitlist: true } : {}),
          ...(preserveParty ? {} : {
            plusOnes: inv.settings.allowPlusOnes ? plusOnes : 0,
            adults: inv.settings.headcount ? Math.max(1, adults) : 1,
            children: inv.settings.headcount ? children : 0,
            companions: names,
          }),
          answers,
          message,
          guestId: guest?.id,
          guestToken: guestToken ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.waitlistAvailable) setCapacityPrompt(true);
        else setError(data?.error ?? 'That did not save. Please try again.');
      } else {
        const saved: SavedReplyGuest = { ...data.guest, replyCompanions: data.replyCompanions };
        onSaved(saved, (data.guestToken as string | null) ?? null);
      }
    } catch {
      setError('Network problem — please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await sendReply(false);
  }

  return (
    <form className="rsvp-card" onSubmit={submit}>
      <h3>{guest && guest.status !== 'invited' ? 'Your reply' : 'Will you join us?'}</h3>
      {inv.settings.requireApproval ? <p className="field-hint">The host reviews requests to attend. You can return to this link to check your status.</p> : null}
      {/* Replying is a name, an answer and a button. The guest's own details
          are kept for the fold below, so the question comes first. */}
      <label className="field">
        <span className="field-label">Your name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
      </label>

      <div className="field">
        <span className="field-label">Reply</span>
        <div className="rsvp-choices" role="group" aria-label="Reply">
          {(['yes', 'no', 'maybe'] as const).map((option) => (
            <button
              type="button"
              key={option}
              aria-pressed={attending === option}
              className={`rsvp-choice${attending === option ? ' is-on' : ''}`}
              onClick={() => setAttending(option)}
            >
              {option === 'yes' ? "Yes, I’ll be there" : option === 'no' ? "No, I can’t make it" : 'Maybe'}
            </button>
          ))}
        </div>
      </div>

      {attending !== 'no' && inv.settings.allowPlusOnes && !inv.settings.headcount ? (
        <label className="field">
          <span className="field-label">Bringing anyone?</span>
          <select className="input" value={plusOnes} onChange={(e) => setPlusOnes(Number(e.target.value))}>
            {plusOnes > inv.settings.maxPlusOnes ? (
              <option value={plusOnes}>{plusOnes} guests (saved)</option>
            ) : null}
            {Array.from({ length: inv.settings.maxPlusOnes + 1 }, (_, i) => (
              <option key={i} value={i}>
                {i === 0 ? 'Just me' : `${i} guest${i > 1 ? 's' : ''}`}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {attending !== 'no' && inv.settings.allowPlusOnes && !inv.settings.headcount && plusOnes > 0 ? (
        <div className="companion-fields">
          {Array.from({ length: plusOnes }, (_, index) => (
            <label className="field" key={index}>
              <span className="field-label">
                {plusOnes === 1 ? "Your guest's name" : `Guest ${index + 1}'s name`}
              </span>
              <input
                className="input"
                value={companions[index] ?? ''}
                placeholder="Optional — helps with seating"
                onChange={(e) => {
                  const next = [...companions];
                  next[index] = e.target.value;
                  setCompanions(next);
                }}
              />
            </label>
          ))}
        </div>
      ) : null}

      {attending !== 'no' && inv.settings.headcount ? (
        <div className="grid-2">
          <label className="field">
            <span className="field-label">Adults</span>
            <input
              className="input"
              type="number"
              min={1}
              max={20}
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value) || 0)}
            />
          </label>
          <label className="field">
            <span className="field-label">Children</span>
            <input
              className="input"
              type="number"
              min={0}
              max={20}
              value={children}
              onChange={(e) => setChildren(Number(e.target.value) || 0)}
            />
          </label>
        </div>
      ) : null}

      {inv.settings.questions.map((question) => (
        <label className="field" key={question.id}>
          <span className="field-label">{question.label}</span>
          <input
            className="input"
            value={answers[question.id] ?? ''}
            required={question.required}
            onChange={(e) => setAnswers({ ...answers, [question.id]: e.target.value })}
          />
        </label>
      ))}

      <details className="rsvp-extras">
        <summary>Add a note, dietary needs or contact details</summary>
        <div className="rsvp-extras-body">
          <div className="grid-2 stack-phone">
            <label className="field">
              <span className="field-label">
                Email <span className="muted">(optional)</span>
              </span>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label className="field">
              <span className="field-label">
                Household or party <span className="muted">(optional)</span>
              </span>
              <input
                className="input"
                value={household}
                onChange={(e) => setHousehold(e.target.value)}
                placeholder="e.g. The Alvarez family"
              />
            </label>
          </div>

          <div className="grid-2 stack-phone">
            <label className="field">
              <span className="field-label">
                Dietary needs <span className="muted">(optional)</span>
              </span>
              <input
                className="input"
                value={dietary}
                onChange={(e) => setDietary(e.target.value)}
                placeholder="Allergies, vegetarian…"
              />
            </label>
            <label className="field">
              <span className="field-label">
                Access needs <span className="muted">(optional)</span>
              </span>
              <input
                className="input"
                value={accessibility}
                onChange={(e) => setAccessibility(e.target.value)}
                placeholder="Step-free access, seating…"
              />
            </label>
          </div>

          {inv.settings.textUpdates !== false ? (
            <div className="field">
              <label className="field-label" htmlFor="rsvp-phone">
                Mobile number <span className="muted">(optional)</span>
              </label>
              <input
                id="rsvp-phone"
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 555 123 4567"
              />
              {phone.trim() ? (
                <label className="consent-row">
                  <input
                    type="checkbox"
                    checked={smsConsent}
                    onChange={(e) => setSmsConsent(e.target.checked)}
                  />
                  <span>
                    Text me updates about this event. Message rates may apply, and I can ask you to
                    stop at any time.
                  </span>
                </label>
              ) : null}
              <span className="field-hint">
                Only used by the hosts to send updates about this event.
              </span>
            </div>
          ) : null}

          <label className="field">
            <span className="field-label">Note for the hosts</span>
            <textarea
              className="input textarea"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
        </div>
      </details>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {capacityPrompt ? (
        <div className="rsvp-capacity-prompt" role="group" aria-label="Join the waitlist">
          <p>This event is full. Would you like to join the waitlist?</p>
          <button type="button" className="btn btn-ghost btn-wide" disabled={busy} onClick={() => void sendReply(true)}>
            {busy ? 'Saving…' : 'Join the waitlist'}
          </button>
        </div>
      ) : null}

      <button className="btn btn-primary btn-wide" disabled={busy}>{busy ? 'Saving…' : inv.settings.requireApproval && attending === 'yes' ? 'Request to attend' : 'Send reply'}</button>
    </form>
  );
}
