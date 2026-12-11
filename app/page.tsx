import type { Metadata, ResolvingMetadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import BrandMark from '@/components/BrandMark';
import CategoryNav from '@/components/CategoryNav';
import HomeNavigation from '@/components/home/HomeNavigation';
import HeroMail from '@/components/home/HeroMail';
import SignOutButton from '@/components/SignOutButton';
import StartInvitation from '@/components/app/StartInvitation';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import { currentUser } from '@/lib/auth';
import { hasManageableInvitation } from '@/lib/store';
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
 * The create button for a first draft in the hero.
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
  // If the check is unavailable, open the workspace rather than starting a draft.
  const showWorkspace = user ? await hasManageableInvitation(user.id).catch(() => true) : false;
  // Use the real invitation and envelope, without the invitation’s optional particles.
  const hero = buildInvitation('gilded-arch');
  const heroCard = { ...hero, card: { ...hero.card, drift: null } };
  const alternate = buildInvitation('ivory-vow');

  // Premium badges are for someone who could still buy them: a paid account has
  // every feature already, so its price list reads clean.
  const showPremiumBadges = !user || user.plan === 'note';

  // The free band and the closing note print the same numbers the price list
  // and the create route read, so no tier can advertise another's limits.
  const checkoutReady = checkoutConfigured();
  const displayedPlan = PLANS.find((plan) => plan.key === planKey(user?.plan)) ?? PLANS[0];
  const upgradePlans = PLANS
    .filter((plan) => planRank(plan.key) > planRank(user?.plan))
    .map((plan) => plan.key);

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
            <h1>Create online invitations and track RSVPs</h1>
            <p className="hero-eyebrow">Invitations that arrive like post.</p>
            <p className="hero-sub">
              Send a personalized invitation by link and see who’s coming in one guest list.
            </p>
            <div className="hero-actions">
              {showWorkspace ? (
                <Link href="/app" className="btn btn-primary btn-large">Your invitations</Link>
              ) : (
                <CreateCta signedIn={Boolean(user)} className="btn btn-primary btn-large">Create an invitation</CreateCta>
              )}
            </div>
          </div>
          <p className="hero-trust">
            Free: {PLAN_CAPS.note} invitation, up to {NOTE_GUEST_LIMIT} guests, {NOTE_DESIGN_LIMIT}{' '}
            designs. No credit card required.
          </p>
        </div>

        <HeroMail
          envelope={<EnvelopeCard envelope={hero.envelope} designSlug={hero.designSlug} guestName={user?.name.trim() || 'Sample Guest'} />}
          card={<InvitationCard inv={heroCard} />}
        />
      </section>

      <section className="section" id="how" tabIndex={-1} aria-labelledby="tour-title">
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
            const availability = freeDesign ? 'Included in free plan' : 'Paid plan';
            const preview = buildInvitation(design.slug);
            const card = (
              <>
                <div className="gallery-card">
                  <InvitationCard inv={{ ...preview, card: { ...preview.card, drift: null } }} />
                </div>
                <div className="gallery-meta">
                  <span className="gallery-tag">{design.category}</span>
                  <strong>{design.name}</strong>
                  <span className="muted small">{canStart ? availability : 'See paid plans'} · {design.blurb}</span>
                </div>
              </>
            );
            return canStart ? (
              <Link key={design.slug} className="gallery-item" href={`/create?design=${design.slug}`} aria-label={`Start with ${design.name} (${availability})`}>
                {card}
              </Link>
            ) : (
              <PlanUpgrade
                key={design.slug}
                plans={upgradePlans}
                reason="designs"
                className="gallery-item gallery-item-upgrade"
                label={`${design.name} is on a paid plan. See upgrade options.`}
                signedIn={Boolean(user)}
                checkoutAvailable={checkoutReady}
              >
                {card}
              </PlanUpgrade>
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

      <section className="section moments-promo" id="moments" aria-labelledby="moments-title">
        <div className="moments-promo-copy">
          <p className="moments-promo-eyebrow">A companion app for the day</p>
          <span className="moments-suite-badge"><span aria-hidden="true">✦</span> Included with Suite</span>
          <h2 id="moments-title">The moments between the moments.</h2>
          <p className="moments-promo-lede">
            Meet Gatherly Moments: a separate event camera and shared album that gives every guest a
            way to capture the day. No app download for guests. Just scan, take a photo and be part
            of the story.
          </p>
          <ul className="moments-promo-points">
            <li>One event QR for everyone to use</li>
            <li>Photos stay private while you review them</li>
            <li>You choose when the album is revealed</li>
          </ul>
          <div className="moments-promo-actions">
            <a className="btn btn-primary" href="https://moments.withgatherly.com" target="_blank" rel="noreferrer">
              Explore Gatherly Moments <span aria-hidden="true">↗</span>
            </a>
            <PlanUpgrade
              plans={['suite']}
              reason="moments"
              className="moments-plan-link"
              label="See the Suite plan"
              signedIn={Boolean(user)}
              checkoutAvailable={checkoutReady}
              title="Gatherly Suite"
              showPlanDetails
            />
          </div>
          <p className="moments-promo-footnote">A separate companion app, included with Gatherly Suite at no extra purchase.</p>
        </div>
        <div className="moments-promo-art" aria-hidden="true">
          <div className="moments-art-glow" />
          <div className="moments-device">
            <div className="moments-device-top"><span>Gatherly <i>Moments</i></span><span className="moments-device-dots">•••</span></div>
            <div className="moments-device-photo"><span>THE DAY, FROM EVERY ANGLE</span></div>
            <div className="moments-device-album"><strong>Your shared album</strong><span>Private until you reveal it</span></div>
            <div className="moments-device-thumbs"><span /><span /><span /></div>
            <div className="moments-device-status"><span className="moments-device-status-dot" /> Camera open for guests</div>
          </div>
          <span className="moments-float-note">One shared story <span aria-hidden="true">✦</span></span>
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

        <div className="pricing-grid pricing-grid-featured">
          <article className={`price-card price-card-${displayedPlan.key}`} aria-labelledby="featured-plan-title">
            <div className="price-head">
              {displayedPlan.key === 'note' ? (
                <span className="price-note-badge"><span aria-hidden="true">✦</span> Your first invitation · free</span>
              ) : null}
              <h3 id="featured-plan-title">{displayedPlan.name}</h3>
              <p className="price-audience">{displayedPlan.audience}</p>
            </div>
            <p className="price-figure">
              <span className="price-amount">{displayedPlan.amount}</span>
              <span className="price-cadence">
                {displayedPlan.key === 'note' ? displayedPlan.cadence : `${PLAN_CURRENCY.toUpperCase()} · One-time payment`}
              </span>
            </p>
            <p className="price-blurb">{displayedPlan.blurb}</p>
            <ul className="price-features">
              {displayedPlan.features.map((feature) => (
                <li key={feature}>
                  {feature}
                  {showPremiumBadges && isPremiumFeature(feature) ? (
                    <span className="m-premium-badge">Premium</span>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="pricing-actions">
              {user ? (
                <Link className="btn btn-primary btn-small" href="/app">Your invitations</Link>
              ) : (
                <Link className="btn btn-primary btn-small" href="/create">{displayedPlan.cta}</Link>
              )}
              {upgradePlans.length > 0 ? (
                <PlanUpgrade
                  plans={upgradePlans}
                  className="btn btn-ghost btn-small"
                  label="Compare plans"
                  signedIn={Boolean(user)}
                  checkoutAvailable={checkoutReady}
                />
              ) : user ? (
                <span className="price-unavailable muted small">Current plan</span>
              ) : null}
            </div>
          </article>
        </div>
        <p className="pricing-note muted small">
          Paid upgrades are one-time payments, not subscriptions. Compare plans to see prices and what each one includes.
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
          <a href="#moments">Gatherly Moments</a>
          <a href="#pricing">Plans</a>
          <a href="#faq">FAQ</a>
        </nav>
        <nav className="footer-col" aria-label="Get started">
          <h3>Get started</h3>
          {!showWorkspace && <Link href="/create">Create an invitation</Link>}
          {user ? <Link href="/app">Your invitations</Link> : <Link href="/sample">Sample invitation</Link>}
          {user ? <SignOutButton /> : <Link href="/signin">Sign in</Link>}
        </nav>
      </footer>
    </div>
  );
}
