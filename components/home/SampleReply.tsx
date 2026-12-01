'use client';

import { useState } from 'react';

const replies = [
  ['yes', 'Joyfully accept'],
  ['no', 'Regretfully decline'],
  ['maybe', 'Maybe'],
] as const;

export type SampleReplyChoice = (typeof replies)[number][0];

export default function SampleReply({
  onReply,
}: {
  onReply?: (choice: SampleReplyChoice) => void;
}) {
  const [choice, setChoice] = useState<SampleReplyChoice>('yes');
  const [confirmed, setConfirmed] = useState(false);

  if (confirmed) {
    return (
      <div className="rsvp-thanks">
        <div role="status">
          <h3>Sample reply: {replies.find(([value]) => value === choice)?.[1]}.</h3>
          <p>Nothing was sent or saved.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setConfirmed(false)}>
          Change my sample reply
        </button>
      </div>
    );
  }

  // This is intentionally not a form: even before hydration, there is no
  // submit action or destination, and it never asks for personal details.
  return (
    <section className="rsvp-card" aria-labelledby="sample-rsvp-title">
      <h3 id="sample-rsvp-title">Will you join us?</h3>
      <p>Try a sample RSVP without entering any personal information.</p>
      <div className="seg seg-wrap" role="group" aria-label="Sample reply options">
        {replies.map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={choice === value ? 'is-on' : ''}
            aria-pressed={choice === value}
            onClick={() => setChoice(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-primary btn-wide"
        onClick={() => {
          onReply?.(choice);
          setConfirmed(true);
        }}
      >
        Try this reply
      </button>
    </section>
  );
}
