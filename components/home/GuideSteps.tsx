import type { ReactNode } from 'react';
import EnvelopeCard from '@/components/EnvelopeCard';
import InvitationCard from '@/components/InvitationCard';
import { buildInvitation } from '@/lib/defaults';

/** One step of the tour: the words on one side, the product's own still on the other. */
function GuideRow({
  step,
  title,
  body,
  note,
  flipped = false,
  children,
}: {
  step: string;
  title: string;
  body: ReactNode;
  note?: string;
  flipped?: boolean;
  children: ReactNode;
}) {
  return (
    <article className={flipped ? 'guide-row is-flipped' : 'guide-row'}>
      <div className="guide-copy">
        <span className="step-no">{step}</span>
        <h3>{title}</h3>
        <p>{body}</p>
        {note ? <p className="guide-note">{note}</p> : null}
      </div>
      <div className="guide-art">{children}</div>
    </article>
  );
}

/**
 * The five-step tour under the hero.
 *
 * Every panel is the product rendering itself — the real card, the real
 * envelope, the real numbers — so the page cannot drift from what the app does
 * and there is no screenshot to re-take. The copy names the limits the build
 * actually enforces (percent-based type, 3.5 MB photos, server-side capacity)
 * rather than describing a workflow in the abstract.
 */
export default function GuideSteps() {
  // Held still: drifting confetti behind a small still life reads as noise.
  const card = buildInvitation('gilded-arch');
  const still = { ...card, card: { ...card.card, drift: null } };
  const envelope = buildInvitation('garden-trellis');

  return (
    <div className="guide">
      <GuideRow
        step="01 · Design"
        title="Move the words until it sounds like you."
        body="Drag any line where you want it, then set the font, size, weight and spacing. Positions
          are stored as a percentage of the card width, so the 5:7 card in the editor is exactly
          the card a guest opens — nothing reflows between the preview and the send."
        note="Ten font families, any hex colour, six palettes to start from."
      >
        <div className="guide-frame">
          <div className="guide-card">
            <InvitationCard inv={still} />
          </div>
        </div>
      </GuideRow>

      <GuideRow
        step="02 · Dress"
        title="An envelope with your guest’s own name on the front."
        body="Choose the paper, the flap shape, the lined interior, the stamp and a wax seal. On the
          guest’s phone the flap lifts on its top edge and the card rises out of the pocket;
          switch the envelope off and the link opens straight to the card."
        note="Liner, stamp and seal are independent of the design."
        flipped
      >
        <div className="guide-frame is-paper">
          <div className="guide-envelope">
            <EnvelopeCard
              envelope={envelope.envelope}
              designSlug={envelope.designSlug}
              guestName="Amelia & Jonah"
              monogram="Amelia"
            />
          </div>
          <p className="guide-caption">Smooth stock · pointed flap · monogram seal</p>
        </div>
      </GuideRow>

      <GuideRow
        step="03 · Describe"
        title="One page holds the date, the place and the fine print."
        body="Title, host, start and end, venue, address, dress code and a description — then notes,
          schedules and links for the registry or the travel. Guests get Add to calendar and
          Directions from the page itself."
        note="Blocks keep their line breaks; the .ics carries the real times."
      >
        <div className="guide-frame">
          <div className="guide-panel">
            <p className="guide-panel-label">Saturday, 11 September · six for half past</p>
            <p className="guide-panel-title">Amelia &amp; Jonah</p>
            <p className="guide-panel-line">The Old Barn, Bexley</p>
            <p className="guide-panel-line">Summer formal · Supper and dancing</p>
            <div className="guide-panel-actions">
              <span className="guide-chip">Add to calendar</span>
              <span className="guide-chip">Directions</span>
            </div>
            <p className="guide-panel-note">Gifts: a bottle for the cellar, or a note for us.</p>
          </div>
        </div>
      </GuideRow>

      <GuideRow
        step="04 · Invite"
        title="One shared link, or a personal one for every guest."
        body="Send the same link to everyone, or copy a signed personal link per guest so their
          envelope arrives addressed to them and their reply is already theirs. Add guests by
          name, email and household — the list, the reply table and the CSV read the same rows."
        note="A personal link is signed, so the address alone proves nothing."
        flipped
      >
        <div className="guide-frame">
          <div className="guide-panel">
            <p className="guide-panel-label">Shared link</p>
            <p className="guide-link">/i/amelia-jonah</p>
            <p className="guide-panel-label">Personal link · The Jones party</p>
            <p className="guide-link">/i/amelia-jonah?g=…&amp;t=…</p>
            <p className="guide-panel-note">
              Their envelope prints <em>For The Jones party</em> on the front.
            </p>
          </div>
        </div>
      </GuideRow>

      <GuideRow
        step="05 · Track"
        title="Know the headcount before you order the chairs."
        body="Replies arrive with plus-ones, adult and child counts, dietary and access notes and
          answers to your own questions. Capacity and the deadline are checked on the server, not
          just in the form, so a reply that would overfill the room is refused."
      >
        <div className="guide-frame">
          <div className="stat-row guide-stats">
            <div className="stat">
              <span className="stat-value">34</span>
              <span className="stat-label">Invited</span>
            </div>
            <div className="stat">
              <span className="stat-value">24</span>
              <span className="stat-label">Attending</span>
            </div>
            <div className="stat">
              <span className="stat-value">41</span>
              <span className="stat-label">Heads</span>
            </div>
            <div className="stat">
              <span className="stat-value">76%</span>
              <span className="stat-label">Replied</span>
            </div>
          </div>
          <p className="guide-caption">Example counts from one event.</p>
        </div>
      </GuideRow>
    </div>
  );
}
