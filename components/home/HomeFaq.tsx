import { NOTE_DESIGN_LIMIT, NOTE_GUEST_LIMIT, PLAN_CAPS, PLAN_TEXT_ALLOWANCE } from '@/lib/plan-caps';

export type FaqItem = { q: string; a: string };

/**
 * The landing page's questions, in one place so the visible list and the
 * FAQPage structured data cannot say different things.
 *
 * Answers name the real limits and the places the product stops (no provider,
 * no texting on Note) rather than promising more than the build enforces.
 */
export const HOME_FAQ: FaqItem[] = [
  {
    q: 'Is Gatherly free?',
    a: `Yes. The free Note plan includes ${PLAN_CAPS.note} invitation at a time, up to ${NOTE_GUEST_LIMIT} guests and a choice of ${NOTE_DESIGN_LIMIT} designs. You can send an invitation link and track RSVPs. No credit card required.`,
  },
  {
    q: 'Do I need to download an app?',
    a: 'No. Gatherly works in your browser on a phone, tablet or computer. There’s nothing to download to create an invitation or RSVP.',
  },
  {
    q: 'Do guests need an account to reply?',
    a: 'No. Guests open the link and RSVP without signing in or installing anything. A personal link puts their name on the envelope and fills it in on the RSVP form.',
  },
  {
    q: 'What does a guest actually see?',
    a: 'Guests open a digital envelope to see the invitation, event details, directions and a link to add it to their calendar. If you turn on RSVPs, they can reply on the same page. Guests cannot see the guest list or anyone else’s reply.',
  },
  {
    q: 'Can I use my own photographs, colours and fonts?',
    a: 'Yes. Add a cover photo, a portrait or a page background, up to 3.5 MB each. You can also change the colours and choose the font, size and style for each line of text.',
  },
  {
    q: 'Can I ask about plus-ones, children, dietary needs and accessibility?',
    a: 'Yes. Set how many plus-ones guests can bring, count adults and children separately, and ask about dietary needs or accessibility. You can add your own questions, make them required, set a guest limit and choose when RSVPs close.',
  },
  {
    q: 'Can Gatherly text my guests?',
    a: `Letter includes up to ${PLAN_TEXT_ALLOWANCE.letter} guest texts a month; Suite includes up to ${PLAN_TEXT_ALLOWANCE.suite}. Guests must give you their number and agree to receive texts. Email and text updates need a connected sending service, but your invitation link works without one.`,
  },
  {
    q: 'What happens after the event?',
    a: 'Your invitation and RSVPs stay in your account. You can download the guest list as a CSV file, print the check-in report or review your seating plan. Deleting an invitation also deletes its guest list and replies.',
  },
];

export default function HomeFaq() {
  return (
    <section className="section" id="faq" tabIndex={-1}>
      <div className="section-head">
        <h2>Questions</h2>
        <span className="muted small">Straight answers, including the limits</span>
      </div>
      <div className="faq">
        {HOME_FAQ.map((item) => (
          <details className="faq-item" key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
