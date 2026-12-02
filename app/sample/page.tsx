import type { Metadata } from 'next';
import Link from 'next/link';
import DesignFonts from '@/components/DesignFonts';
import GuestView from '@/components/GuestView';
import InvitationCard from '@/components/InvitationCard';
import SampleReply from '@/components/home/SampleReply';
import { sampleInvitation, sampleViewer } from '@/lib/sample-invitation';

const description = 'Open a sample Gatherly invitation and try a practice RSVP without sending anything.';
const socialCard = {
  title: 'Sample invitation — Gatherly',
  description,
  images: [{ url: '/sample/share-image', width: 1200, height: 630, alt: 'Gatherly sample invitation · Try a practice RSVP' }],
};

export const metadata: Metadata = {
  title: 'Sample invitation',
  description,
  robots: { index: false, follow: true },
  openGraph: { ...socialCard, type: 'website', siteName: 'Gatherly' },
  twitter: { ...socialCard, card: 'summary_large_image' },
};

export default function SampleInvitationPage() {
  return (
    <main className="sample-page">
      <DesignFonts />
      <header className="sample-banner">
        <div>
          <strong>Sample invitation</strong>
          <p className="sample-instruction">Open the envelope and try replying. Nothing is sent or saved.</p>
        </div>
        <nav aria-label="Sample invitation navigation">
          <Link className="btn btn-ghost" href="/">Back to home</Link>
          <Link className="btn btn-primary" href="/create">Create an invitation</Link>
        </nav>
      </header>
      <noscript>
        <section className="sample-static" aria-labelledby="sample-static-title">
          <h1 id="sample-static-title">{sampleInvitation.event.title}</h1>
          <p className="sample-no-script">
            JavaScript is needed to open the envelope and try a reply. You can still view the card below.
            {' '}<Link href="/#designs">Browse invitation designs</Link>.
          </p>
          <InvitationCard inv={{ ...sampleInvitation, card: { ...sampleInvitation.card, drift: null } }} />
        </section>
      </noscript>
      <GuestView
        inv={sampleInvitation}
        viewer={sampleViewer}
        sampleReply={<SampleReply />}
      />
    </main>
  );
}
