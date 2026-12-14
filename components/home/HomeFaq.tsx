import { NOTE_GUEST_LIMIT, PLAN_CAPS } from '@/lib/plan-caps';

export type FaqItem = { q: string; a: string };

/**
 * The landing page's questions, in one place so the visible list and the
 * FAQPage structured data cannot say different things.
 *
 * Answers name the real limits and service requirements rather than promising
 * more than the build enforces.
 */
export const HOME_FAQ: FaqItem[] = [
  {
    q: 'Is Gatherly free?',
    a: `Yes. Create ${PLAN_CAPS.note === 1 ? 'one' : PLAN_CAPS.note} free invitation at a time for up to ${NOTE_GUEST_LIMIT} guests, with every invitation design, shareable links and RSVP tracking. No credit card required.`,
  },
  {
    q: 'Can I create an invitation without an account?',
    a: 'Yes. You can create a draft and share its invitation link without signing in. To save it to your Gatherly account and return to edit it later, or to use account-only features such as guest messaging, create an account. Some features also require a paid plan.',
  },
  {
    q: 'Do guests need an account or app?',
    a: 'No. Guests open the link in a browser and RSVP without signing in or installing anything. A personal link puts their name on the envelope and fills it in on the RSVP form.',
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
    q: 'Can I message my guests?',
    a: 'Guest messages are separate from the free invitation and RSVP tools and require an account and a paid plan. Text updates also need a connected sending service. Guests must provide a number and agree to receive texts. The invitation link works without messaging.',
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
        <span className="muted small">Free invitations, clear answers</span>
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
