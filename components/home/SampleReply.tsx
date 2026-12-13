'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { focusSampleTarget } from './sample-focus';

const replies = [
  ['yes', "Yes, I’ll be there"],
  ['no', "No, I can’t make it"],
  ['maybe', 'Maybe'],
] as const;

export type SampleReplyChoice = (typeof replies)[number][0];

export default function SampleReply({
  onReply,
  preserveScroll = false,
}: {
  onReply?: (choice: SampleReplyChoice) => void;
  preserveScroll?: boolean;
}) {
  const [choice, setChoice] = useState<SampleReplyChoice>('yes');
  const [confirmed, setConfirmed] = useState(false);
  const confirmationNote = useId();
  const target = useRef<HTMLElement | null>(null);
  const moveFocus = useRef(false);

  useLayoutEffect(() => {
    if (!moveFocus.current || !target.current) return;
    moveFocus.current = false;
    focusSampleTarget(target.current, preserveScroll);
  }, [confirmed, preserveScroll]);

  function showConfirmation(show: boolean) {
    moveFocus.current = true;
    setConfirmed(show);
  }

  if (confirmed) {
    return (
      <div className="rsvp-thanks">
        <h3 tabIndex={-1} ref={(node) => { target.current = node; }} aria-describedby={confirmationNote}>
          Sample reply: {replies.find(([value]) => value === choice)?.[1]}.
        </h3>
        <p id={confirmationNote}>Nothing was sent or saved.</p>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => showConfirmation(false)}>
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
      <div className="rsvp-choices" role="group" aria-label="Sample reply options">
        {replies.map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={`rsvp-choice${choice === value ? ' is-on' : ''}`}
            aria-pressed={choice === value}
            ref={choice === value ? (node) => { target.current = node; } : undefined}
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
          showConfirmation(true);
        }}
      >
        Try this reply
      </button>
    </section>
  );
}
