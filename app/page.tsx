import type { Metadata, ResolvingMetadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import BrandMark from '@/components/BrandMark';
import CheckoutButton from '@/components/CheckoutButton';
import { authPageHref, checkoutDestination } from '@/lib/auth-destination';
import CategoryNav from '@/components/CategoryNav';
import SignOutButton from '@/components/SignOutButton';
import StartInvitation from '@/components/app/StartInvitation';
import { currentUser } from '@/lib/auth';
import DesignFonts from '@/components/DesignFonts';
import EnvelopeCard from '@/components/EnvelopeCard';
import GuideSteps from '@/components/home/GuideSteps';
import HomeFaq, { HOME_FAQ } from '@/components/home/HomeFaq';
import InvitationCard from '@/components/InvitationCard';
import { checkoutConfigured } from '@/lib/billing';
import { buildInvitation } from '@/lib/defaults';
import { DESIGNS } from '@/lib/designs';
import {
  NOTE_DESIGN_LIMIT,
  NOTE_GUEST_LIMIT,
  PLAN_CAPS,
  PLAN_CURRENCY,
  designAllowed,
  isPremiumFeature,
  planKey,
  planRank,
} from '@/lib/plan-caps';
import { PLANS } from '@/lib/plans';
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

/** The strip under the hero: what a host already has that the studio takes as-is. */
const WORKS = [
  'Your own photos',
  'Your venue address',
  'Your colours and fonts',
  'Google Maps',
  '.ics calendar',
  'QR passes',
  'Export guest list',
  'Email updates',
  'Text updates on Letter',
];

/** The six extras under the tour: what happens before, during and after the day. */
const EXTRAS: { title: string; body: string }[] = [
  {
    title: 'Guest check-in',
    body: 'Scan a guest’s QR pass or type the code, undo a scan, and add a walk-in at the doorstep.',
  },
  {
    title: 'Seating',
    body: 'Round, long and square tables on a floor plan; place each party, then finalize so guests see their table.',
  },
  {
    title: 'Reminders',
    body: 'Schedule a nudge for pending, maybe or every guest. Nothing sends until you press the button.',
  },
  {
    title: 'Link previews',
    body: 'A pasted link unfurls with the title, host, date and place, plus a 1200×630 picture in the card’s palette.',
  },
  {
    title: 'In your pocket',
    body: 'Manage your invitations, guest list and replies from your phone’s browser.',
  },
  {
    title: 'Export guest list',
    body: 'Download the guest list as a spreadsheet-friendly CSV file, or print a check-in report.',
  },
];

/**
 * The create button in the hero and the free band.
 *
 * Signed in, the card is made on the spot and opens in the editor. Signed out
 * there is nobody to own it yet, so the create page starts it after sign-in,
 * as it always has.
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
  // The hero still life is the product's own artwork, so it can never go stale.
  // Held still: drifting confetti behind the headline reads as noise.
  const hero = buildInvitation('gilded-arch');
  const heroCard = { ...hero, card: { ...hero.card, drift: null } };
  const alternate = buildInvitation('ivory-vow');

  // Premium badges are for someone who could still buy them: a paid account has
  // every feature already, so its price list reads clean.
  const showPremiumBadges = !user || user.plan === 'note';

  // The free band and the closing note print the same numbers the price list
  // and the create route read, so no tier can advertise another's limits.
  const checkoutReady = checkoutConfigured();

  const categories = [...new Set(DESIGNS.map((design) => design.category))];
  const active = category && categories.includes(category) ? category : null;

  // Filter designs by active category (or all if none selected)
  const filteredDESIGNS = active
    ? DESIGNS.filter((design) => design.category === active)
    : DESIGNS;

  // Pagination: 8 designs per page
  const designsPerPage = 8;
  const totalPages = Math.ceil(filteredDESIGNS.length / designsPerPage);
  const page = parseInt(pageParam ?? '') || 1;
  const activePage = Math.min(Math.max(page, 1), totalPages);
  const start = (activePage - 1) * designsPerPage;
  const end = start + designsPerPage;
  const pageDESIGNS = filteredDESIGNS.slice(start, end);
  const shown = pageDESIGNS;

  // Absolute URLs for structured data; matches the sitemap's fallback origin.
  const origin = process.env.APP_URL?.trim().replace(/\/+$/, '') || 'https://withgatherly.com';
  const siteDescription =
    'Design a card, line the envelope, set the type, and collect RSVPs with a guest page of your own.';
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
      <header className="home-nav">
        <span className="brand">
          <BrandMark />
        </span>
        {/* Kept apart from the account links so a phone can give these links
            their own row instead of dropping them. */}
        <nav className="home-jumps" aria-label="Sections">
          <a href="#designs">Designs</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Plans</a>
          <a href="#faq">FAQ</a>
        </nav>
        <nav className="home-links" aria-label="Account navigation">
          {user ? (
            <>
              <Link className="btn btn-ghost btn-small" href="/app">Your invitations</Link>
              <span className="muted small home-account-name">{user.name}</span>
              <SignOutButton />
            </>
          ) : (
            <Link className="btn btn-ghost btn-small" href="/signin">
              Sign in
            </Link>
          )}
        </nav>
      </header>

      <main id="main-content" tabIndex={-1}>
      <section className="hero">
        <div className="hero-copy">
          <div className="hero-intro">
            <h1>Create online invitations and track RSVPs</h1>
            <p className="hero-eyebrow">Invitations that arrive like post.</p>
            <p className="hero-sub">
              Send a personalized invitation by link and see who’s coming in one guest list.
            </p>
            <div className="hero-actions">
              <CreateCta signedIn={Boolean(user)} className="btn btn-primary btn-large">
                Create an invitation
              </CreateCta>
            </div>
          </div>
          <p className="hero-trust">
            Free: {PLAN_CAPS.note} invitation, up to {NOTE_GUEST_LIMIT} guests, {NOTE_DESIGN_LIMIT}{' '}
            designs. No credit card required.
          </p>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="hero-art-envelope">
            <EnvelopeCard
              envelope={hero.envelope}
              designSlug={hero.designSlug}
              guestName="Sample Guest"
            />
          </div>
          <div className="hero-art-card">
            <InvitationCard inv={heroCard} />
          </div>
        </div>
      </section>

      <section className="section" id="how" aria-labelledby="tour-title">
        <div className="section-head">
          <h2 id="tour-title">How it works</h2>
          <span className="muted small">Try it with a sample invitation</span>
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
      </section>

      <section className="section" aria-labelledby="designs">
        <div className="section-head">
          <h2 id="designs" tabIndex={-1}>Start from a design</h2>
          <span className="muted small">
            <span id="designs-status" role="status">
              {active
                ? `${filteredDESIGNS.length} ${filteredDESIGNS.length === 1 ? 'design' : 'designs'} in ${active}`
                : `${DESIGNS.length} designs in the gallery`}
            </span>{' · '}
            {NOTE_DESIGN_LIMIT} designs are included on the free plan
          </span>
        </div>

        <CategoryNav categories={categories} active={active} />

        <div className="gallery">
          {shown.map((design) => {
            const designIndex = DESIGNS.indexOf(design);
            const freeDesign = designAllowed(null, designIndex);
            const canStart = designAllowed(user?.plan, designIndex);
            const GalleryLink = canStart ? Link : 'a';
            const availability = freeDesign ? 'Included in free plan' : 'Paid plan';
            const preview = buildInvitation(design.slug);
            return (
              <GalleryLink
                key={design.slug}
                className="gallery-item"
                href={canStart ? `/create?design=${design.slug}` : '#paid-plans'}
                aria-label={
                  canStart
                    ? `Start with ${design.name} (${availability})`
                    : `${design.name} (${availability}): See paid plans`
                }
              >
                <div className="gallery-card">
                  <InvitationCard inv={{ ...preview, card: { ...preview.card, drift: null } }} />
                </div>
                <div className="gallery-meta">
                  <span className="gallery-tag">{design.category}</span>
                  <strong>{design.name}</strong>
                  <span className="muted small">{canStart ? availability : 'See paid plans'} · {design.blurb}</span>
                </div>
              </GalleryLink>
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
                ← Previous designs
              </Link>
            ) : null}
            {activePage < totalPages ? (
              <Link
                className="pagination-btn"
                href={`/?${active ? `category=${encodeURIComponent(active)}&` : ''}page=${activePage + 1}#designs`}
              >
                More designs →
              </Link>
            ) : null}
            <span className="pagination-info">
              Page {activePage} of {totalPages}
            </span>
          </nav>
        ) : null}
      </section>

      <section className="section" id="together">
        <div className="section-head">
          <h2>Hosting isn’t always one person.</h2>
          <span className="muted small">Co-hosts, without handing over the keys</span>
        </div>
        <div className="together">
          <div>
            <h3>Add a co-host by email.</h3>
            <p>
              They open the same invitation from their own account: the guest list, the replies, the
              seating plan and guest check-in. Ownership stays with you, and only the owner can
              delete the event.
            </p>
            <ul className="guide-list">
              {/* One span per line: a grid list item would otherwise put each
                  text run either side of the <strong> in its own cell. */}
              <li>
                <span>
                  <strong>The same guest list and replies.</strong> Either of you can add a guest,
                  change a status and read a note.
                </span>
              </li>
              <li>
                <span>
                  <strong>Shared guest check-in.</strong> Either host can scan passes at the venue.
                  If your plan includes seating, both hosts can manage it.
                </span>
              </li>
              <li>
                <span>
                  <strong>Your invitation, still yours.</strong> A co-host edits and manages; they
                  cannot delete the event or take it over.
                </span>
              </li>
            </ul>
          </div>
          <div className="cohost-panel">
            <p className="guide-panel-label">Hosts on “Amelia &amp; Jonah”</p>
            <ul className="cohost-list">
              <li>
                <span>Amelia Hart</span>
                <span className="cohost-role">Owner</span>
              </li>
              <li>
                <span>Jonah Reed</span>
                <span className="cohost-role">Co-host</span>
              </li>
              <li>
                <span>Theo Marsh</span>
                <span className="cohost-role">Co-host</span>
              </li>
            </ul>
            <p className="guide-panel-note">Theo added a walk-in at 7:41 pm · 2 replies pending</p>
          </div>
        </div>
      </section>

      <section className="section" id="works">
        <div className="section-head">
          <h2>Works with what you already have</h2>
          <span className="muted small">Nothing to import, nothing to fit into</span>
        </div>
        <p className="works-lede">
          Your photographs, your venue, your wording and your colours — the event you have is the
          event the card describes.
        </p>
        <ul className="works-strip">
          {WORKS.map((item) => (
            <li className="works-chip" key={item}>
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section className="section" id="more">
        <div className="section-head">
          <h2>And a few more things</h2>
          <span className="muted small">The parts that show up on the day</span>
        </div>
        <div className="more-grid">
          {EXTRAS.map((extra) => (
            <article className="more-card" key={extra.title}>
              <h3>{extra.title}</h3>
              <p>{extra.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section pricing" id="pricing" tabIndex={-1} aria-labelledby="pricing-title">
        <div className="section-head">
          <h2 id="pricing-title">Plans</h2>
          <span className="muted small">No subscription</span>
        </div>

        <p className="pricing-lede muted small">
          <strong>Start free with Note.</strong> Create {PLAN_CAPS.note} invitation, invite up to {NOTE_GUEST_LIMIT}{' '}
          guests and track replies. No credit card required.
          {!checkoutReady && planKey(user?.plan) !== 'suite' ? ' Paid plans aren’t available to purchase right now.' : null}
        </p>

        <div className="pricing-grid">
          {PLANS.map((plan) => {
            const [dollars, cents] = plan.amount.split('.');
            const firstPaid = plan.key === 'letter';
            const checkoutUnavailable = !checkoutReady && planRank(user?.plan) < planRank(plan.key);
            return (
              <article
                key={plan.key}
                className="price-card"
                id={firstPaid ? 'paid-plans' : undefined}
                tabIndex={firstPaid ? -1 : undefined}
                aria-labelledby={firstPaid ? 'first-paid-plan-title' : undefined}
              >
                <div className="price-head">
                  <h3 id={firstPaid ? 'first-paid-plan-title' : undefined}>{plan.name}</h3>
                  <p className="price-audience">{plan.audience}</p>
                </div>
                {firstPaid && checkoutUnavailable ? (
                  <p className="price-unavailable muted small">
                    Paid checkout is currently unavailable. <Link href="/#designs">Browse free designs</Link>.
                  </p>
                ) : null}
                <p className="price-figure">
                  {cents ? (
                    <>
                      <span className="sr-only">{plan.amount}</span>
                      <span className="price-amount" aria-hidden="true">
                        {dollars}<span className="price-cents">.{cents}</span>
                      </span>
                    </>
                  ) : (
                    <span className="price-amount">{plan.amount}</span>
                  )}
                  <span className="price-cadence">
                    {plan.key === 'note' ? plan.cadence : `${PLAN_CURRENCY.toUpperCase()} · One-time payment`}
                  </span>
                </p>
                <p className="price-blurb">{plan.blurb}</p>
                <ul className="price-features">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      {feature}
                      {showPremiumBadges && isPremiumFeature(feature) ? (
                        <span className="m-premium-badge">Premium</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {plan.key === 'note' ? (
                  <Link className="btn btn-primary btn-small" href="/create">{plan.cta}</Link>
                ) : user && planRank(user.plan) >= planRank(plan.key) ? (
                  <p className="price-unavailable muted small">
                    {planKey(user.plan) === plan.key ? 'Current plan' : 'Your plan already includes these features.'}
                  </p>
                ) : !checkoutReady ? (
                  firstPaid ? null : <p className="price-unavailable muted small">Paid checkout is currently unavailable.</p>
                ) : user ? (
                  <CheckoutButton plan={plan.key} label={plan.cta} className="btn btn-ghost btn-small" />
                ) : (
                  <Link className="btn btn-ghost btn-small" href={authPageHref('/signin', checkoutDestination(plan.key))}>
                    {plan.cta}
                  </Link>
                )}
              </article>
            );
          })}
        </div>
        <p className="pricing-note muted small">
          When available, paid plans are paid once per account through Polar Checkout. Nothing renews.
        </p>
      </section>

      <HomeFaq />

      </main>

      <footer className="home-footer">
        <div className="footer-brand">
          <span className="brand">
            <BrandMark />
          </span>
          <p className="muted small">
            Invitations, envelopes and replies for the events you host.
          </p>
        </div>
        <nav className="footer-col" aria-label="Product">
          <h3>Product</h3>
          <a href="#how">How it works</a>
          <a href="#designs">Designs</a>
          <a href="#pricing">Plans</a>
          <a href="#faq">FAQ</a>
        </nav>
        <nav className="footer-col" aria-label="Get started">
          <h3>Get started</h3>
          <Link href="/create">Create an invitation</Link>
          {user ? <Link href="/app">Your invitations</Link> : <Link href="/sample">Sample invitation</Link>}
          {user ? <SignOutButton /> : <Link href="/signin">Sign in</Link>}
        </nav>
      </footer>
    </div>
  );
}