'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import EnvelopeCard from './EnvelopeCard';
import InvitationCard from './InvitationCard';
import ImmersivePlayer from './immersive/ImmersivePlayer';
import { isImmersiveId } from './immersive/scene-types';
import RsvpForm from './RsvpForm';
import GiftLinkCard, { GiftLinkList } from './GiftLinkCard';
import GatherlyIcon, { IconLabel } from './GatherlyIcon';
import { focusSampleTarget } from './home/sample-focus';
import { readableOn, withAlpha } from '@/lib/color';
import { envelopeAnimation } from '@/lib/envelope-animations';
import { resolveEnvelope } from '@/lib/designs';
import { playPaperOpen } from '@/lib/paper-sound';
import { backdropStyle } from '@/lib/backdrop';
import type { GuestFacingInvitation, GuestPageViewer } from '@/lib/guest-view';
import type { Guest } from '@/lib/types';

type Stage = 'closed' | 'opening' | 'peek' | 'card' | 'page';

function formatWhen(inv: GuestFacingInvitation): string {
  const start = inv.event.startsAt ? new Date(inv.event.startsAt) : null;
  if (!start || Number.isNaN(start.getTime())) return '';
  const date = start.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const time = start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${date} · ${time}`;
}

function safeExternalHttpUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Escape user-provided values as RFC 5545 TEXT, including physical newlines. */
function icsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
}

function icsTimestamp(value: string): string | null {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

function icsHref(inv: GuestFacingInvitation): string | null {
  // DTSTART is required by calendar clients. Incomplete quick setup drafts can
  // omit it, so leave out the download action until a valid date is available.
  const start = icsTimestamp(inv.event.startsAt);
  if (!start) return null;
  const end = inv.event.endsAt ? icsTimestamp(inv.event.endsAt) : null;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gatherly//Invitations//EN',
    'BEGIN:VEVENT',
    `UID:${inv.id}@envelope`,
    `DTSTAMP:${icsTimestamp(new Date().toISOString())}`,
    `DTSTART:${start}`,
    end ? `DTEND:${end}` : '',
    `SUMMARY:${icsText(inv.event.title)}`,
    `LOCATION:${icsText([inv.event.location, inv.event.address].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${icsText(inv.event.description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join('\r\n'))}`;
}

export default function GuestView({
  inv,
  viewer,
  sampleReply,
  readOnly = false,
  embeddedSample = false,
  preserveSampleScroll = false,
  startAtDetails = false,
  cameraUrl,
  eventPageHref,
}: {
  inv: GuestFacingInvitation;
  viewer: GuestPageViewer;
  cameraUrl?: string | null;
  eventPageHref?: string;
  /** A public sample substitutes its own local reply UI for the real RSVP form. */
  sampleReply?: ReactNode;
  /** An editor preview must never collect a real response. */
  readOnly?: boolean;
  /** The landing-page preview is compact and stays silent without storing a preference. */
  embeddedSample?: boolean;
  /** A sticky sample should not move the page when its internal focus changes. */
  preserveSampleScroll?: boolean;
  /** Explore links can land directly on the event details page. */
  startAtDetails?: boolean;
}) {
  const [stage, setStage] = useState<Stage>(
    startAtDetails ? 'page' : inv.envelope.enabled ? 'closed' : 'card',
  );
  const [guest, setGuest] = useState<Guest | null>(viewer.guest);
  // A reply on an open link is given a token back, so a correction later in the
  // same visit is still recognised as this guest rather than a new row.
  const [token, setToken] = useState<string | null>(viewer.token);
  const [justSaved, setJustSaved] = useState(false);
  const [settling, setSettling] = useState(false);
  const [leavingEnvelope, setLeavingEnvelope] = useState(false);
  const [soundOn, setSoundOn] = useState(!embeddedSample);
  const stageTarget = useRef<HTMLElement | null>(null);
  const pageHeading = useRef<HTMLHeadingElement | null>(null);
  const skipButton = useRef<HTMLButtonElement | null>(null);
  const focusFrom = useRef<Element | null>(null);
  const isSample = Boolean(sampleReply);
  const timers = useRef<number[]>([]);
  const resolvedEnvelope = resolveEnvelope(inv.envelope, inv.designSlug);
  const immersive = isImmersiveId(resolvedEnvelope.templateId) ? resolvedEnvelope.templateId : null;
  const opening = envelopeAnimation(resolvedEnvelope.openAnimation);
  const calendarHref = icsHref(inv);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  useEffect(() => {
    if (embeddedSample) return;
    try {
      if (window.localStorage.getItem('envelope:sound') === 'off') setSoundOn(false);
    } catch {
      // Private mode: keep the default.
    }
  }, [embeddedSample]);

  useLayoutEffect(() => {
    if (!focusFrom.current || !['closed', 'card', 'page'].includes(stage)) return;
    const from = focusFrom.current;
    focusFrom.current = null;
    const target = stageTarget.current;
    if (!target || (document.activeElement !== from && document.activeElement !== document.body)) return;
    focusSampleTarget(target, preserveSampleScroll, target.closest('.card-stage, .guest-page'));
  }, [preserveSampleScroll, stage]);

  function rememberSampleFocus() {
    if (isSample) focusFrom.current = document.activeElement;
  }

  function showInvitationPage() {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setLeavingEnvelope(false);
    setSettling(false);
    setStage('page');
    window.requestAnimationFrame(() => pageHeading.current?.focus());
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    try {
      window.localStorage.setItem('envelope:sound', next ? 'on' : 'off');
    } catch {
      // Storage is a nicety, not a requirement.
    }
    if (next) playPaperOpen();
  }

  function openEnvelope() {
    if (stage !== 'closed') return;
    if (soundOn) playPaperOpen();
    rememberSampleFocus();
    const still =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      showInvitationPage();
      return;
    }
    // Flap peels first, then the card rises out of the pocket and settles.
    setStage('opening');
    if (!embeddedSample) {
      window.requestAnimationFrame(() => skipButton.current?.focus());
    }
    timers.current.push(window.setTimeout(() => setStage('peek'), opening.peekAt));
    timers.current.push(
      window.setTimeout(() => {
        // The full card fades in while the envelope sinks away underneath it.
        setSettling(true);
        setLeavingEnvelope(true);
        setStage('card');
      }, opening.cardAt),
    );
    timers.current.push(window.setTimeout(() => {
      setLeavingEnvelope(false);
      if (opening.fullPageOnReveal) showInvitationPage();
    }, opening.doneAt));
  }

  const displayName = guest?.name ?? viewer.name;
  // A stale link still names someone, but printing that name would claim an
  // identity the link cannot prove; address the envelope to the reader instead.
  // The open link has no name to print either, and the envelope's own fallback
  // ("Guest name") is a placeholder, not something to address a guest with.
  const printedName = displayName ?? 'our guest';
  const envelopeVisible =
    stage === 'closed' || stage === 'opening' || stage === 'peek' || leavingEnvelope;

  return (
    <div
      className={`guest-stage${embeddedSample ? ' is-embedded-sample' : ''}`}
      data-sample={isSample || undefined}
      style={{
        ...backdropStyle(inv.backdrop),
        ['--hint-ink' as string]: withAlpha(readableOn(inv.backdrop.color1), 0.62),
      }}
    >
      {immersive && inv.envelope.enabled && stage !== 'page' ? (
        <ImmersivePlayer key={immersive} kind={immersive} envelope={resolvedEnvelope}
          recipient={printedName} monogram={inv.event.host} card={<InvitationCard inv={inv} />} onContinue={showInvitationPage} />
      ) : null}

      {envelopeVisible && !immersive ? (
        <>
        <div className="envelope-experience">
        <div className={`envelope-stage${leavingEnvelope ? ' is-leaving' : ''}`}>
          <button
            type="button"
            className="envelope-open"
            ref={isSample && stage === 'closed' ? (node) => { stageTarget.current = node; } : undefined}
            onClick={openEnvelope}
            disabled={!isSample && stage !== 'closed'}
            aria-disabled={isSample && stage !== 'closed' ? true : undefined}
            tabIndex={isSample && stage !== 'closed' ? -1 : undefined}
            aria-label={`Open the invitation to ${inv.event.title}`}
          >
            <EnvelopeCard
              envelope={inv.envelope}
              designSlug={inv.designSlug}
              guestName={printedName}
              monogram={inv.event.host}
              open={stage !== 'closed'}
              peeking={stage === 'peek' || leavingEnvelope}
              peek={stage === 'closed' ? null : <InvitationCard inv={inv} />}
              className={
                stage === 'closed' ? 'is-clickable' : stage === 'peek' ? 'is-peek' : 'is-opening'
              }
            />
          </button>
          <p className="envelope-hint" aria-live="polite">
            {stage === 'closed'
              ? viewer.linkExpired
                ? 'Link out of date — tap the envelope'
                : 'Tap the envelope'
              : stage === 'opening'
                ? 'Opening…'
                : ''}
          </p>
          {/* Kept mounted once the envelope is open so the stage keeps its height
              and the envelope never shifts under the tap. */}
          {!embeddedSample ? <button
            type="button"
            className={`sound-toggle${stage === 'closed' ? '' : ' is-hidden'}`}
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-hidden={stage !== 'closed'}
            tabIndex={stage === 'closed' ? 0 : -1}
            disabled={stage !== 'closed'}
            aria-label={soundOn ? 'Turn opening sound off' : 'Turn opening sound on'}
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden>
              <path
                d="M2.5 6h2l3-2.5v9L4.5 10h-2z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="0.6"
              />
              {soundOn ? (
                <>
                  <path d="M10 5.4c1.2 1.2 1.2 4 0 5.2" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
                  <path d="M12.2 3.6c2.3 2.3 2.3 7.1 0 9.4" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" opacity="0.65" />
                </>
              ) : (
                <path d="M10.2 6.2l4 3.6M14.2 6.2l-4 3.6" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
              )}
            </svg>
            {soundOn ? 'Sound on' : 'Sound off'}
          </button> : null}
        </div>
          {!embeddedSample && stage !== 'page' ? (
            <button
              type="button"
              className={`envelope-skip envelope-skip-reserved${stage === 'closed' ? '' : ' is-hidden'}`}
              onClick={showInvitationPage}
              aria-hidden={stage !== 'closed'}
              tabIndex={stage === 'closed' ? 0 : -1}
              disabled={stage !== 'closed'}
            >
              Skip to invitation
            </button>
          ) : null}
        {!embeddedSample && stage !== 'closed' && stage !== 'page' ? (
          <button
            ref={skipButton}
            type="button"
            className="envelope-skip envelope-skip-interrupt"
            onClick={showInvitationPage}
          >
            Skip to invitation
          </button>
        ) : null}
        </div>
        </>
      ) : null}

      {stage === 'card' ? (
        <div className={`card-stage${settling ? ' is-settling' : ''}`}>
          <InvitationCard inv={inv} />
          <div className="card-stage-actions">
            {!opening.fullPageOnReveal ? <button
              type="button"
              className="btn btn-primary"
              ref={isSample ? (node) => { stageTarget.current = node; } : undefined}
              onClick={() => { rememberSampleFocus(); showInvitationPage(); }}
            >
              Open the invitation
            </button> : null}
            {inv.envelope.enabled && !opening.fullPageOnReveal ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  rememberSampleFocus();
                  if (isSample) {
                    timers.current.forEach(window.clearTimeout);
                    timers.current = [];
                    setLeavingEnvelope(false);
                    setSettling(false);
                  }
                  setStage('closed');
                }}
              >
                Back to envelope
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {stage === 'page' ? (
        <div
          className="guest-page"
          style={{
            background: inv.page.background,
            color: inv.page.text,
            fontFamily: inv.page.fontBody,
          }}
        >
          <div className="guest-page-inner">
            <p className="guest-eyebrow" style={{ color: inv.page.accent }}>
              {inv.event.host}
            </p>
            {embeddedSample ? (
              <h4 className="guest-title" tabIndex={-1} ref={(node) => { stageTarget.current = node; }}
                style={{ fontFamily: inv.page.fontHeading }}>{inv.event.title}</h4>
            ) : <h1
              ref={pageHeading}
              tabIndex={-1}
              style={{ fontFamily: inv.page.fontHeading }}
            >{inv.event.title}</h1>}
            <p className="guest-when">{formatWhen(inv)}</p>
            <p className="guest-where">
              {inv.event.location}
              {inv.event.address ? (
                <>
                  <br />
                  <span className="muted">{inv.event.address}</span>
                </>
              ) : null}
            </p>
            {viewer.linkExpired ? (
              <p
                className="guest-link-note"
                style={{ borderColor: withAlpha(inv.page.text, 0.3) }}
              >
                This link is out of date, so we can’t confirm it’s yours. Ask the host for a fresh
                one to see your pass and keep your reply on the right guest.
              </p>
            ) : null}

            {!embeddedSample && inv.event.description ? <p className="guest-desc">{inv.event.description}</p> : null}
            {!embeddedSample && inv.event.dressCode ? (
              <p className="guest-dress">
                <span style={{ color: inv.page.accent }}>Dress</span> {inv.event.dressCode}
              </p>
            ) : null}

            {!embeddedSample && (() => {
              const info = inv.event.guestInfo;
              const registryUrl = safeExternalHttpUrl(info?.registryUrl);
              const gifts = (info?.gifts ?? []).filter(gift => safeExternalHttpUrl(gift.url));
              const details = (info?.customDetails ?? []).filter((item) => item.label.trim() && item.value.trim());
              if (!info || (!info.giftNote && !gifts.length && !(info.gifts === undefined && (registryUrl || info.registryImage)) && !info.parking && !info.accessibility && !details.length)) return null;
              return (
                <section className="guest-info" aria-labelledby="guest-info-title">
                  <h2 id="guest-info-title" style={{ fontFamily: inv.page.fontHeading }}>Good to know</h2>
                  {info.giftNote ? <p>{info.giftNote}</p> : null}
                  {info.gifts !== undefined ? (gifts.length > 0 && <GiftLinkList gifts={gifts} />) : registryUrl ? (
                    <GiftLinkCard url={registryUrl} title={info.registryTitle}
                      siteName={info.registrySiteName} image={info.registryImage} />
                  ) : info.registryImage ? <div className="guest-registry"><img src={info.registryImage} alt="Suggested gift" loading="lazy" /></div> : null}
                  {info.parking ? <p><strong>Parking &amp; arrival</strong><span>{info.parking}</span></p> : null}
                  {info.accessibility ? <p><strong>Accessibility</strong><span>{info.accessibility}</span></p> : null}
                  {details.map((item) => <p key={item.id}><strong>{item.label}</strong><span>{item.value}</span></p>)}
                </section>
              );
            })()}

            {inv.seat ? (
              <p className="guest-seat">
                <span style={{ color: inv.page.accent }}>Your table</span>
                {inv.seat.tableName} · chair {inv.seat.chair}
              </p>
            ) : null}

            {!sampleReply ? (
              <div className="guest-actions">
                {calendarHref ? (
                  <a className="btn btn-primary" href={calendarHref} download={`${inv.title}.ics`}>
                    <IconLabel name="calendar">Add to calendar</IconLabel>
                  </a>
                ) : null}
                {inv.event.address ? (
                  <a
                    className="btn btn-ghost"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://maps.google.com/?q=${encodeURIComponent(`${inv.event.location} ${inv.event.address}`)}`}
                  >
                    <IconLabel name="pin">Directions</IconLabel>
                  </a>
                ) : null}
              </div>
            ) : null}

            {cameraUrl && !readOnly && !embeddedSample ? (
              <a className="guest-camera-cta" href={cameraUrl} target="_blank" rel="noreferrer">
                <IconLabel name="camera">Add a photo to the shared album</IconLabel>
              </a>
            ) : null}

            {guest && viewer.passSvg ? (
              <details className="guest-pass">
                <summary>Your entry pass</summary>
                <div
                  className="guest-pass-code"
                  // Generated on the server from our own pass code, never guest input.
                  dangerouslySetInnerHTML={{ __html: viewer.passSvg }}
                />
                <p className="muted small">
                  Show this at the door, or read out the code <code>{guest.id}</code>.
                </p>
              </details>
            ) : null}

            {!embeddedSample && inv.blocks.map((block) => (
              <section className="guest-block" key={block.id}>
                <h2 style={{ fontFamily: inv.page.fontHeading }}>{block.title}</h2>
                {block.body ? (
                  <div className="guest-block-body">
                    {block.body.split('\n').map((line, index) => (
                      <p key={index}>{line}</p>
                    ))}
                  </div>
                ) : null}
                {block.type === 'link' && block.url ? (
                  <a className="guest-link" href={block.url} target="_blank" rel="noreferrer">
                    {block.title.trim() ? `Visit ${block.title.trim()}` : 'Visit link'} <GatherlyIcon name="external" size={15} />
                  </a>
                ) : null}
              </section>
            ))}

            {!embeddedSample && (inv.updates.length || inv.rsvpMomentum) ? (
              <section className="guest-block guest-event-feed" aria-label="Event updates and RSVP activity">
                <h2 style={{ fontFamily: inv.page.fontHeading }}>The gathering is coming together</h2>
                {inv.updates.map((update) => (
                  <article className="guest-event-update" key={update.id}>
                    <p>{update.message}</p>
                    <time dateTime={update.createdAt}>{new Date(update.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time>
                  </article>
                ))}
                {inv.rsvpMomentum ? (
                  <p className="guest-rsvp-activity">
                    {inv.headcount} {inv.headcount === 1 ? 'guest is' : 'guests are'} looking forward to it
                  </p>
                ) : null}
              </section>
            ) : null}

            {eventPageHref && !readOnly && !embeddedSample && (
              <a className="btn btn-ghost" href={eventPageHref}>Open event page</a>
            )}

            {!embeddedSample && guest?.status === 'yes' && guest.approvalStatus && guest.approvalStatus !== 'approved' ? (
              <p className="guest-approval-note" role="status">
                {guest.approvalStatus === 'pending'
                  ? 'Your request to attend is waiting for the host’s approval. Return to this invitation link to check your status.'
                  : guest.approvalStatus === 'waitlisted'
                    ? 'You’re on the waitlist. Return to this invitation link to check for updates.'
                    : 'The host could not approve this request. You can contact them if you have questions.'}
              </p>
            ) : null}

            {sampleReply ?? (inv.settings.collectRsvp ? (
              readOnly ? (
                <p className="guest-link-note">Replies are disabled in this preview.</p>
              ) : justSaved ? (
                <div className="rsvp-thanks">
                  {/* Only the confirmation is announced; the button stays a plain control. */}
                  <div role="status">
                    <h3>Thank you{guest?.name ? `, ${guest.name.split(' ')[0]}` : ''}.</h3>
                    <p>
                      {guest?.status === 'yes' && guest.approvalStatus === 'pending'
                        ? 'Your request is with the host. Return to this invitation link to check your status.'
                        : guest?.status === 'yes' && guest.approvalStatus === 'waitlisted'
                          ? 'You’re on the waitlist. Return to this invitation link to check for updates.'
                          : guest?.status === 'yes' && guest.approvalStatus === 'declined'
                            ? 'The host could not approve this request. You can contact them if you have questions.'
                            : guest?.status === 'yes'
                              ? 'Your reply is in — we cannot wait to see you.'
                        : guest?.status === 'no'
                          ? 'Your reply is in. You will be missed.'
                          : 'Your reply is in. Let us know if anything changes.'}
                    </p>
                  </div>
                  <button className="btn btn-ghost btn-small" onClick={() => setJustSaved(false)}>
                    Change my reply
                  </button>
                </div>
              ) : (
                <RsvpForm
                  inv={inv}
                  guest={guest}
                  guestToken={token}
                  defaultName={viewer.name}
                  onSaved={(saved, savedToken) => {
                    setGuest(saved);
                    if (savedToken) setToken(savedToken);
                    setJustSaved(true);
                  }}
                />
              )
            ) : null)}

            {inv.guestNames.length > 0 ? (
              <section className="guest-block">
                <h2 style={{ fontFamily: inv.page.fontHeading }}>Who&rsquo;s coming</h2>
                <p className="guest-list-line">
                  {inv.guestNames.join(' · ')}
                  {inv.headcount > inv.guestNames.length ? ` · ${inv.headcount} guests in all` : ''}
                </p>
              </section>
            ) : null}

            <footer className="guest-footer" style={{ color: inv.page.accent }}>
              Sent with Gatherly
            </footer>
          </div>
        </div>
      ) : null}
    </div>
  );
}
