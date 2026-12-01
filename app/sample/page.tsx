import type { Metadata } from 'next';
import Link from 'next/link';
import DesignFonts from '@/components/DesignFonts';
import GuestView from '@/components/GuestView';
import SampleReply from '@/components/home/SampleReply';
import { buildInvitation } from '@/lib/defaults';
import { guestFacing } from '@/lib/guest-view';

export const metadata: Metadata = {
  title: 'Sample invitation',
  description: 'Open a sample Gatherly invitation and try an RSVP without sending anything.',
  robots: { index: false, follow: true },
};

const invitation = buildInvitation('gilded-arch');
const sample = guestFacing({ ...invitation, id: 'sample' }, null);

export default function SampleInvitationPage() {
  return (
    <main className="sample-page">
      <DesignFonts />
      <header className="sample-banner">
        <div>
          <strong>Sample invitation</strong>
          <p>Open the envelope and try replying. Nothing is sent or saved.</p>
        </div>
        <nav aria-label="Sample invitation navigation">
          <Link className="btn btn-ghost" href="/">Back to home</Link>
          <Link className="btn btn-primary" href="/create">Create an invitation</Link>
        </nav>
      </header>
      <GuestView
        inv={sample}
        viewer={{ guest: null, name: 'Sample Guest', token: null, passSvg: null, linkExpired: false }}
        sampleReply={<SampleReply />}
      />
    </main>
  );
}
