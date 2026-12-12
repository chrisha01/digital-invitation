import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import DesignFonts from '@/components/DesignFonts';
import Loading from '@/components/Loading';
import { invitationForRequest } from '@/lib/invitation-cache';
import { isExpiredInvitationDraft } from '@/lib/store';
import { shareDescription, shareTitle, siteUrl } from '@/lib/share';
import { GuestCard } from './guest-card';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

// Guest links remain crawlable so search engines can see the noindex; social
// preview bots still get the event-specific metadata and its generated image.
const robots: Metadata['robots'] = {
  index: false,
  follow: true,
  googleBot: { index: false, follow: true },
};

/**
 * What the link says wherever it is pasted. Only what any guest may see is read
 * here — the same projection rules as the page itself: no guest list, no replies.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const invitation = await invitationForRequest(id);
  if (!invitation) return { title: 'Invitation not found' };
  if (await isExpiredInvitationDraft(id)) return { title: 'Invitation expired | Gatherly', robots: { index: false, follow: false } };

  // Link unfurlers do not carry an invited guest's bearer proof. Never put a
  // private event title, date, location or artwork into their cached previews.
  if (invitation.settings.visibility === 'private') {
    return {
      title: 'Private invitation | Gatherly',
      description: 'This invitation is shared with invited guests.',
      robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
      referrer: 'no-referrer',
      openGraph: {
        type: 'website',
        siteName: 'Gatherly',
        title: 'Private invitation',
        description: 'This invitation is shared with invited guests.',
      },
      twitter: { card: 'summary', title: 'Private invitation', description: 'Shared with invited guests.' },
    };
  }

  const title = shareTitle(invitation);
  const description = shareDescription(invitation);
  // og:url has to be absolute, so it is only published when the origin is known.
  const base = siteUrl();
  const canonical = base ? new URL(`/i/${id}`, base).toString() : `/i/${id}`;

  return {
    title,
    description,
    robots,
    alternates: { canonical: `/i/${id}` },
    openGraph: {
      type: 'website',
      siteName: 'Gatherly',
      url: base ? canonical : undefined,
      title,
      description,
    },
    // The generated picture is 1200×630, so ask for the wide card explicitly.
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function InvitationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ g?: string; t?: string; view?: string }>;
}) {
  const { id } = await params;
  const { g, t, view } = await searchParams;
  // The card has to exist before anything streams, or a missing link would be
  // answered with a 200 shell instead of a real 404.
  const invitation = await invitationForRequest(id);
  if (!invitation || await isExpiredInvitationDraft(id)) notFound();


  return (
    <>
      <DesignFonts />
      <Suspense fallback={<Loading />}>
        <GuestCard invitation={invitation} id={id} g={g} t={t} startAtDetails={view === 'details'} />
      </Suspense>
    </>
  );
}
