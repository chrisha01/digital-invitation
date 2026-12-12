'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import CopyFallback from '@/components/CopyFallback';
import { useCopy } from '@/components/useCopy';

/** The invitation's public link, ready to paste into a message. */
export default function AppShareLink({ id, sectionId, guestListFull = false, privateEvent = false }: {
  id: string; sectionId?: string; guestListFull?: boolean; privateEvent?: boolean;
}) {
  const path = `/i/${id}`;
  // The absolute link only exists in the browser. Until hydration the field
  // shows the path, which is still the part that identifies the invitation.
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  const { copy: clipboardCopy, outcome, clear } = useCopy();

  useEffect(() => setOrigin(window.location.origin), []);

  async function copyLink() {
    clear();
    setCopied(false);
    const result = await clipboardCopy(`${window.location.origin}${path}`);
    if (result?.outcome === 'copied') {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  if (privateEvent) {
    return (
      <section id={sectionId} className="m-panel" aria-label="Share the invitation">
        <h2>Send personal guest links</h2>
        <p>This event is private. Guests can open it only through their signed personal invitation link.</p>
        <Link className="btn btn-primary" href={`/app/i/${encodeURIComponent(id)}/guests`}>Manage guest links</Link>
      </section>
    );
  }

  return (
    <section id={sectionId} className="m-panel" aria-label="Share the invitation">
      <h2>Send the invitation</h2>
      <p>
        {guestListFull
          ? 'The public link still opens the card, but the guest list is full. Send each guest their personal link so they can reply.'
          : 'Anyone with this link can open the card. For guests you’ve already added, use their personal links from the guest list.'}
      </p>
      <div className="m-form">
        <label className="field">
          <span className="field-label">Invitation link</span>
          <input
            className="input mono"
            readOnly
            value={`${origin}${path}`}
            aria-label="Invitation link"
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
        <button type="button" className="btn btn-primary" onClick={() => void copyLink()}>
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <p className="sr-only" role="status">
        {copied ? 'Invitation link copied' : ''}
      </p>
      {outcome?.outcome === 'failed' ? <CopyFallback outcome={outcome} /> : null}
    </section>
  );
}
