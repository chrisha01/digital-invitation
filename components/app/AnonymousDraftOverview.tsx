import Link from 'next/link';
import type { Invitation } from '@/lib/types';
import InvitationCard from '@/components/InvitationCard';
import AppShareLink from './AppShareLink';
import DraftVisibilityControl from './DraftVisibilityControl';
import { guestsOnPlan } from '@/lib/plan-caps';

export default function AnonymousDraftOverview({ invitation }: { invitation: Invitation }) {
  const id = encodeURIComponent(invitation.id);
  const next = encodeURIComponent(`/app/i/${id}`);
  const guestLimit = guestsOnPlan('note');

  return (
    <main className="m-page">
      <header className="m-head">
        <Link href="/create" className="m-back">‹ Start another invitation</Link>
        <p className="m-eyebrow">Draft invitation</p>
        <h1 className="m-title">{invitation.title || invitation.event.title || 'Your invitation'}</h1>
        <p className="m-sub">Your draft is saved in this browser. Choose who can see it and manage guests below.</p>
      </header>

      <section className="m-panel" aria-label="Invitation preview">
        <div className="m-preview">
          <InvitationCard inv={invitation} />
        </div>
        <div className="m-action-grid">
          <Link className="btn btn-primary" href={`/app/i/${id}/edit`}>Edit the card</Link>
          {invitation.settings.visibility !== 'private' ? (
            <Link className="btn btn-ghost" href={`/i/${id}`}>Preview as a guest</Link>
          ) : null}
        </div>
      </section>

      <section className="m-panel" aria-label="Event visibility">
        <p className="m-eyebrow">Privacy and discovery</p>
        <h2>Who can see this event?</h2>
        <DraftVisibilityControl invitation={invitation} />
      </section>

      {invitation.settings.visibility !== 'private' ? (
        <AppShareLink id={invitation.id} sectionId="share-invitation" />
      ) : null}

      <section className="m-panel" aria-label="Manage guests">
        <p className="m-eyebrow">Guest list · {invitation.guests.length}/{guestLimit}</p>
        <h2>{invitation.settings.visibility === 'private' ? 'Invite guests with personal links' : 'Add guests and share personal links'}</h2>
        <p>
          Add or update up to {guestLimit} guests on this draft and share each person’s personal link directly from your device.
          Email and text sending require an account.
        </p>
        <Link className="btn btn-primary" href={`/app/i/${id}/guests`}>Manage guests</Link>
      </section>

      <section className="m-panel" aria-label="Save and manage this invitation">
        <p className="m-eyebrow">Keep your invitation</p>
        <h2>Save it and manage your event</h2>
        <p>
          Create an account to keep this draft in your workspace and unlock email, text, and paid plan
          features. You can manage the basic guest list and share personal links without signing up.
        </p>
        <div className="m-action-grid">
          <Link className="btn btn-primary" href={`/signup?next=${next}`}>Create a free account</Link>
          <Link className="btn btn-ghost" href={`/signin?next=${next}`}>Sign in</Link>
        </div>
      </section>
    </main>
  );
}
