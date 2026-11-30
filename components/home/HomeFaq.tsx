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
    a: 'Yes. Every account starts on the free Note plan: one invitation at a time, up to five guests and five designs, with the envelope, liner, stamp, guest page and reply table included. No card is taken when you sign up. Letter and Suite are paid once if you need more invitations, guests, designs, seating or texts.',
  },
  {
    q: 'Do guests need an account to reply?',
    a: 'No. A guest opens the link and replies with their name — no account, no password, nothing to install. With a personal link their name is already on the envelope and the reply form is filled in for them.',
  },
  {
    q: 'What does a guest actually see?',
    a: 'Their own name on the envelope, then the flap opening and the card rising out, then one page with the date, place, dress code, description, notes and any schedules or links you added, plus Add to calendar and Directions. If replies are switched on, the form sits at the end of that page. A guest never sees your guest list or anyone else’s reply.',
  },
  {
    q: 'Can I use my own photographs, colours and fonts?',
    a: 'Yes. The cover photo, the framed portrait and the backdrop image are three separate slots, up to 3.5 MB each and downscaled on upload. Any colour takes a picker or a hex code, and every line of type can carry its own font, size, weight, spacing and colour.',
  },
  {
    q: 'Can I ask about plus-ones, children, dietary needs and access?',
    a: 'Yes. Allow plus-ones up to a maximum you set, keep separate adult and child counts, and collect dietary and accessibility notes, a note to the hosts, and your own text or choice questions with required flags. Capacity is enforced on the server, so a reply that would overfill the room is refused, and replies close at the deadline you set.',
  },
  {
    q: 'Can Gatherly text my guests?',
    a: 'Texting starts on Letter: 100 successful guest texts a calendar month, or 500 on Suite, and only to guests who left a number and ticked consent. Note has no texting. Email and text need a provider connected to your account — without one the dashboard records the attempt and names what is missing, and the guest link keeps working.',
  },
  {
    q: 'What happens after the event?',
    a: 'The invitation and its replies stay where they are. Export the guest list as CSV, print the check-in report, and the seating plan keeps the table each guest held. You can delete an invitation, with its guests and replies, whenever you are done with it.',
  },
];

export default function HomeFaq() {
  return (
    <section className="section" id="faq">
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
