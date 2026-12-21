import type { Metadata, ResolvingMetadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import BrandMark from '@/components/BrandMark';
import GatherlyIcon from '@/components/GatherlyIcon';
import CategoryNav from '@/components/CategoryNav';
import HomeNavigation from '@/components/home/HomeNavigation';
import HeroMail from '@/components/home/HeroMail';
import SignOutButton from '@/components/SignOutButton';
import StartInvitation from '@/components/app/StartInvitation';
import { currentUser } from '@/lib/auth';
import { hasManageableInvitation } from '@/lib/store';
import DesignFonts from '@/components/DesignFonts';
import EnvelopeCard from '@/components/EnvelopeCard';
import GuideSteps from '@/components/home/GuideSteps';
import HomeEventPages from '@/components/home/HomeEventPages';
import HomeDesignCard from '@/components/home/HomeDesignCard';
import HomePlanGuide from '@/components/home/HomePlanGuide';
import HomeFaq, { HOME_FAQ } from '@/components/home/HomeFaq';
import InvitationCard from '@/components/InvitationCard';
import { buildInvitation } from '@/lib/defaults';
import { DESIGNS } from '@/lib/designs';
import { NOTE_GUEST_LIMIT } from '@/lib/plan-caps';
import { sampleInvitation, sampleViewer } from '@/lib/sample-invitation';

export const dynamic = 'force-dynamic';

export async function generateMetadata(
  { searchParams }: { searchParams: Promise<{ category?: string; page?: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { category, page } = await searchParams;
  // The category filter changes the gallery, so do not canonicalize it to a
  // different set of designs or introduce indexable category landing pages.
  if (DESIGNS.some((design) => design.category === category)) {
    return { robots: { index: false, follow: true, googleBot: { index: false, follow: true } } };
  }

  // Match the unfiltered gallery's 8-design pages and clamped page selection.
  // Page 1 and irrelevant query parameters collapse to the clean URL.
  const totalPages = Math.ceil(DESIGNS.length / 8);
  const activePage = Math.min(Math.max(parseInt(page ?? '') || 1, 1), totalPages);
  if (activePage <= 1) return { alternates: { canonical: '/' } };

  const { metadataBase } = await parent;
  const canonical = new URL(`/?page=${activePage}`, metadataBase ?? 'https://withgatherly.com');
  // Next 15 strips the query when it resolves canonical URLs whose pathname is
  // '/'. Pass an already absolute string without asking it to resolve again.
  return { metadataBase: null, alternates: { canonical: canonical.href } };
}

// A mix of everyday occasions and distinctive stationery mechanisms starts
// the gallery with range. The remaining designs stay available through the
// existing pagination and category filters.
const FEATURED_DESIGN_SLUGS = [
  'gilded-arch',
  'balloon-bunch',
  'botanical-romance',
  'opera-gatefold',
  'bunny-post-brunch',
  'satin-ribbon-keepsake',
  'the-heirloom',
  'the-postmark',
];

/**
 * The create button for a first draft in the hero.
 *
 * Signed in, the card is made on the spot and opens in the editor. Anyone can
 * start a browser-linked draft from the public create page without signing in.
 */
function CreateCta({
  signedIn,
  className,
  children,
}: {
  signedIn: boolean;
  className: string;
  children: ReactNode;
}) {
  if (!signedIn) {
    return (
      <Link className={className} href="/create">
        {children}
      </Link>
    );
  }
  return (
    <StartInvitation className={className}>
      {children}
    </StartInvitation>
  );
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; page?: string }>;
}) {
  const { category, page: pageParam } = await searchParams;
  const user = await currentUser();
  // If the check is unavailable, open the workspace rather than starting a draft.
  const showWorkspace = user ? await hasManageableInvitation(user.id).catch(() => true) : false;
  // Use the real invitation and envelope, without the invitation’s optional particles.
  const heroScenes = ['gilded-arch', 'botanical-romance', 'balloon-bunch'].map(slug => {
    const invitation = buildInvitation(slug);
    return {
      id: slug,
      envelope: <EnvelopeCard envelope={invitation.envelope} designSlug={slug} guestName="Sample Guest" />,
      card: <InvitationCard inv={{ ...invitation, card: { ...invitation.card, drift: null } }} />,
    };
  });
  const alternate = buildInvitation('ivory-vow');

  const categories = [...new Set(DESIGNS.map((design) => design.category))];
  const active = category && categories.includes(category) ? category : null;

  // Filter designs by active category (or show a curated first page that
  // demonstrates different occasions and envelope constructions).
  const filteredDESIGNS = active
    ? DESIGNS.filter((design) => design.category === active)
    : DESIGNS;
  const orderedDESIGNS = active
    ? filteredDESIGNS
    : [
        ...FEATURED_DESIGN_SLUGS.flatMap((slug) => {
          const design = filteredDESIGNS.find((item) => item.slug === slug);
          return design ? [design] : [];
        }),
        ...filteredDESIGNS.filter((design) => !FEATURED_DESIGN_SLUGS.includes(design.slug)),
      ];

  // Pagination: 8 designs per page
  const designsPerPage = 8;
  const totalPages = Math.ceil(filteredDESIGNS.length / designsPerPage);
  const page = parseInt(pageParam ?? '') || 1;
  const activePage = Math.min(Math.max(page, 1), totalPages);
  const start = (activePage - 1) * designsPerPage;
  const end = start + designsPerPage;
  const pageDESIGNS = orderedDESIGNS.slice(start, end);
  const shown = pageDESIGNS;

  // Absolute URLs for structured data; matches the sitemap's fallback origin.
  const origin = process.env.APP_URL?.trim().replace(/\/+$/, '') || 'https://withgatherly.com';
  const siteDescription =
    'Create free online invitations, collect RSVPs, and publish customizable Event Pages with Letter or Suite.';
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${origin}/#organization`,
        name: 'Gatherly',
        url: `${origin}/`,
        logo: `${origin}/icon.svg`,
        description: siteDescription,
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        url: `${origin}/`,
        name: 'Gatherly',
        description: siteDescription,
        publisher: { '@id': `${origin}/#organization` },
      },
      {
        '@type': 'WebApplication',
        '@id': `${origin}/#application`,
        name: 'Gatherly',
        url: `${origin}/`,
        description: siteDescription,
        applicationCategory: 'EventPlanningApplication',
        operatingSystem: 'Any',
        browserRequirements: 'Requires a modern web browser.',
        isAccessibleForFree: true,
        featureList: [
          'Create and share online invitations',
          'Collect and track guest RSVPs',
          'Manage guest lists and personal RSVP links',
          'Customize invitation designs, photos, colours and fonts',
          'Manage event seating and guest check-in',
          'Publish customizable Event Pages on Letter and Suite',
        ],
        publisher: { '@id': `${origin}/#organization` },
      },
      {
        '@type': 'FAQPage',
        '@id': `${origin}/#faq`,
        mainEntity: HOME_FAQ.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };

  return (
    <div className="home">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <DesignFonts />
      <a className="home-skip btn btn-primary" href="#main-content">
        Skip to main content
      </a>
      <HomeNavigation signedIn={Boolean(user)} />

      <main id="main-content" tabIndex={-1}>
      <section className="hero">
        <div className="hero-copy">
          <div className="hero-intro">
            <p className="home-hero-kicker">Online invitations &amp; RSVP tracking</p>
            <h1>Send the invite. Know who’s coming.</h1>
            <p className="hero-sub">
              Send a beautifully designed invitation and see replies in your guest list as they arrive. Start your draft free, without signing up.
            </p>
            <div className="hero-actions">
              {showWorkspace ? (
                <Link href="/app/create" className="btn btn-primary btn-large">Create an invitation</Link>
              ) : (
                <CreateCta signedIn={Boolean(user)} className="btn btn-primary btn-large">{user ? 'Create an invitation' : 'Create a free invitation'}</CreateCta>
              )}
              <a className="home-hero-secondary" href="#designs">Explore designs <GatherlyIcon name="forward" size={16} /></a>
            </div>
          </div>
          <p className="hero-trust">
            Free for up to {NOTE_GUEST_LIMIT} guests · All {DESIGNS.length} designs included.
            {' '}<a href="#plans">See plan limits</a>
          </p>
        </div>

        <HeroMail scenes={heroScenes} />
      </section>

      <section className="section" aria-labelledby="designs">
        <div className="section-head">
          <h2 id="designs" tabIndex={-1}>Start from a design</h2>
          <span className="muted small">
            {active ? (
              <>
                <span id="designs-status" role="status">
                  {filteredDESIGNS.length} {filteredDESIGNS.length === 1 ? 'design' : 'designs'} in {active}
                </span>{' · '}
              </>
            ) : null}
            All {DESIGNS.length} designs are free
          </span>
        </div>

        <CategoryNav categories={categories} active={active} />

        <div className="gallery">
          {shown.map((design) => {
            const preview = buildInvitation(design.slug);
            const card = (
              <>
                <div className="gallery-stage">
                  <div className="gallery-card">
                    <InvitationCard inv={{ ...preview, card: { ...preview.card, drift: null } }} />
                  </div>
                  <div className="gallery-envelope" aria-hidden="true">
                    <EnvelopeCard
                      envelope={preview.envelope}
                      designSlug={design.slug}
                      guestName="You are invited"
                      showRecipientLabel={false}
                      showRecipientName={false}
                    />
                  </div>
                </div>
                <div className="gallery-meta">
                  <div className="gallery-meta-heading">
                    <span className="gallery-tag">{design.category}</span>
                    {design.newTemplate ? <span className="gallery-new-badge">New</span> : null}
                  </div>
                  <strong>{design.name}</strong>
                </div>
              </>
            );
            return (
              <HomeDesignCard key={design.slug} href={`/create?design=${design.slug}`} name={design.name}>
                {card}
              </HomeDesignCard>
            );
          })}
        </div>

        {/* Below the cards, so the designs are the first thing under the
            filters and the count says where you are without a row of numbers. */}
        {totalPages > 1 ? (
          <nav className="pagination" aria-label="Design pages">
            {activePage > 1 ? (
              <Link
                className="pagination-btn"
                href={`/?${active ? `category=${encodeURIComponent(active)}&` : ''}page=${activePage - 1}#designs`}
              >
                <GatherlyIcon name="back" size={16} /> Previous designs
              </Link>
            ) : null}
            {activePage < totalPages ? (
              <Link
                className="pagination-btn"
                href={`/?${active ? `category=${encodeURIComponent(active)}&` : ''}page=${activePage + 1}#designs`}
              >
                More designs <GatherlyIcon name="forward" size={16} />
              </Link>
            ) : null}
            <span className="pagination-info">
              Page {activePage} of {totalPages}
            </span>
          </nav>
        ) : null}
      </section>

      <section className="section" id="how" tabIndex={-1} aria-labelledby="tour-title">
        <div className="section-head">
          <h2 id="tour-title">How it works</h2>
        </div>
        <noscript>
          <p className="sample-no-script">
            JavaScript is needed to try the interactive sample. <Link href="/sample">View the sample invitation</Link> without it.
          </p>
        </noscript>
        <GuideSteps
          sample={sampleInvitation}
          viewer={sampleViewer}
          alternate={{ designSlug: alternate.designSlug, card: alternate.card }}
        />
        <p className="home-tools-note" id="more">
          Hosts can also check in guests, invite co-hosts and send reminders. Letter and Suite include seating plans.
        </p>
      </section>

      <section className="section home-suite" id="suite" tabIndex={-1} aria-labelledby="suite-title">
        <div className="section-head"><h2 id="suite-title">Event Pages &amp; Moments</h2></div>
        <div className="home-suite-grid">
          <HomeEventPages />
          <article className="home-suite-moments" id="moments" tabIndex={-1} aria-labelledby="moments-title">
        <div className="moments-promo-art" aria-hidden="true">
          <div className="moments-device">
            <div className="moments-device-top"><span>Gatherly <i>Moments</i></span><span className="moments-device-dots">•••</span></div>
            <div className="moments-device-camera">
              <span>Amelia &amp; Jonah</span>
              <strong>Capture a moment</strong>
              <span className="moments-shutter" />
            </div>
            <div className="moments-device-album"><strong>Your shared album</strong><span>Private until you reveal it</span></div>
            <div className="moments-device-status"><span className="moments-device-status-dot" /> Camera open for guests</div>
          </div>
        </div>
        <div className="moments-promo-copy">
          <p className="home-feature-tier">Suite</p>
          <h3 id="moments-title">Gatherly Moments</h3>
          <p className="moments-promo-lede">
            Suite hosts can collect guest photos by QR, review them privately and choose when to reveal the album.
          </p>
          <div className="moments-promo-actions">
            <a className="btn btn-primary" href="https://moments.withgatherly.com" target="_blank" rel="noreferrer" aria-label="Explore Gatherly Moments (opens in a new tab)">
              Explore Gatherly Moments <GatherlyIcon name="external" size={16} />
            </a>
          </div>
        </div>
          </article>
        </div>
      </section>

      <HomePlanGuide />
      <HomeFaq />

      <section className="home-final-cta" aria-labelledby="final-cta-title">
        <h2 id="final-cta-title">Your next invitation starts free.</h2>
        {showWorkspace ? (
          <Link href="/app/create" className="btn btn-primary btn-large">Create an invitation</Link>
        ) : (
          <CreateCta signedIn={Boolean(user)} className="btn btn-primary btn-large">{user ? 'Create an invitation' : 'Create a free invitation'}</CreateCta>
        )}
      </section>

      </main>

      <footer className="home-footer">
        <div className="footer-brand">
          <span className="brand">
            <BrandMark />
          </span>
          <p className="muted small">
            Invitations, envelopes and replies for the events you host.
          </p>
          <p className="muted small">Gatherly for iOS and Android is coming soon.</p>
        </div>
        <nav className="footer-col" aria-label="Product">
          <h3>Product</h3>
          <a href="#how">How it works</a>
          <a href="#designs">Designs</a>
          <a href="#event-pages">Event Pages</a>
          <a href="#moments">Gatherly Moments</a>
          <a href="#faq">FAQ</a>
        </nav>
        <nav className="footer-col" aria-label="Get started">
          <h3>Get started</h3>
          {!showWorkspace && <Link href="/create">Create an invitation</Link>}
          {user ? <Link href="/app">Your invitations</Link> : <Link href="/sample">Sample invitation</Link>}
          {user ? <SignOutButton /> : <Link href="/signin">Sign in</Link>}
        </nav>
        <nav className="footer-col" aria-label="Information">
          <h3>Information</h3>
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/terms">Terms of use</Link>
          <Link href="/support">Support</Link>
        </nav>
      </footer>
    </div>
  );
}
