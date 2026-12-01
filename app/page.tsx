import type { Metadata, ResolvingMetadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import BrandMark from '@/components/BrandMark';
import CategoryNav from '@/components/CategoryNav';
import DeleteInvitationButton from '@/components/DeleteInvitationButton';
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
} from '@/lib/plan-caps';
import { PLANS } from '@/lib/plans';
import { cachedMyInvitations } from '@/lib/my-invitations';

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
 * The create button at the hero, the free band and the closing invitation.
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
    <StartInvitation className={className} hrefPrefix="/create?id=">
      {children}
    </StartInvitation>
  );
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; page?: string; events?: string }>;
}) {
  const { category, page: pageParam, events } = await searchParams;
  const user = await currentUser();
  // One read answers both sections below; the role says which one a row belongs
  // to, so this page and the app can never disagree about who may manage what.
  const mine = user ? await cachedMyInvitations(user.id, user.email) : [];
  const saved = mine.filter((invitation) => invitation.role === 'owner');
  const shared = mine.filter((invitation) => invitation.role === 'co-host');
  // The hero still life is the product's own artwork, so it can never go stale.
  // Held still: drifting confetti behind the headline reads as noise.
  const hero = buildInvitation('gilded-arch');
  const heroCard = { ...hero, card: { ...hero.card, drift: null } };

  const now = Date.now();
  const eventFilter = events === 'upcoming' || events === 'past' ? events : 'all';
  const eventTime = (value: string) => {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  };
  // Nearest event first, then the archive newest-first.
  const orderedSaved = [...saved].sort((a, b) => {
    const aUp = eventTime(a.startsAt) >= now;
    const bUp = eventTime(b.startsAt) >= now;
    if (aUp !== bUp) return aUp ? -1 : 1;
    return aUp
      ? eventTime(a.startsAt) - eventTime(b.startsAt)
      : eventTime(b.startsAt) - eventTime(a.startsAt);
  });
  const shownSaved = orderedSaved.filter((item) =>
    eventFilter === 'all'
      ? true
      : eventFilter === 'upcoming'
        ? eventTime(item.startsAt) >= now
        : eventTime(item.startsAt) < now,
  );
  const editionTotals = {
    events: saved.length,
    guests: saved.reduce((sum, item) => sum + item.headcount, 0),
    replies: saved.reduce((sum, item) => sum + item.yesCount + item.maybeCount, 0),
    here: saved.reduce((sum, item) => sum + item.checkedIn, 0),
  };

  // Premium badges are for someone who could still buy them: a paid account has
  // every feature already, so its price list reads clean.
  const showPremiumBadges = !user || user.plan === 'note';

  // The free band and the closing note print the same numbers the price list
  // and the create route read, so no tier can advertise another's limits.
  const notePlan = PLANS.find((plan) => plan.key === 'note') ?? PLANS[0];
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
              <Link href="/app">Your invitations</Link>
              <span className="muted small">{user.name}</span>
              <SignOutButton />
            </>
          ) : (
            <Link className="btn btn-ghost btn-small" href="/signin?next=%2Fapp">
              Sign in
            </Link>
          )}
        </nav>
      </header>

      <main id="main-content" tabIndex={-1}>
      <section className="hero">
        <div className="hero-copy">
          <h1>Create online invitations and track RSVPs</h1>
          <p className="hero-eyebrow">Invitations that arrive like post.</p>
          <p className="hero-sub">
            Send a personalized invitation by link and see who’s coming in one guest list.
          </p>
          <div className="hero-actions">
            <CreateCta signedIn={Boolean(user)} className="btn btn-primary btn-large">
              Create an invitation
            </CreateCta>
            <Link className="btn btn-ghost btn-large" href="/sample">
              Try a sample invitation
            </Link>
          </div>
          <p className="hero-trust">
            Free: {PLAN_CAPS.note} invitation, up to {NOTE_GUEST_LIMIT} guests, {NOTE_DESIGN_LIMIT}{' '}
            designs. No credit card required.
          </p>
          <p className="hero-path">
            Hosting with someone? <a href="#together">Add a co-host</a>.
          </p>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="hero-art-envelope">
            <EnvelopeCard
              envelope={hero.envelope}
              designSlug={hero.designSlug}
              guestName="Amelia & Jonah"
            />
          </div>
          <div className="hero-art-card">
            <InvitationCard inv={heroCard} />
          </div>
        </div>
      </section>

      {saved.length > 0 ? (
        <section className="section" id="yours">
          <div className="section-head">
            <h2>Your events</h2>
            <span className="muted small">
              {editionTotals.events} invitation{editionTotals.events === 1 ? '' : 's'} ·{' '}
              {editionTotals.guests} heads expected · {editionTotals.replies} replies ·{' '}
              {editionTotals.here} checked in
            </span>
          </div>

          <nav className="cat-nav event-filters" aria-label="Event filters">
            <Link
              className={eventFilter === 'all' ? 'cat-chip is-on' : 'cat-chip'}
              href="/#yours"
              scroll={false}
            >
              All
            </Link>
            <Link
              className={eventFilter === 'upcoming' ? 'cat-chip is-on' : 'cat-chip'}
              href="/?events=upcoming#yours"
              scroll={false}
            >
              Upcoming
            </Link>
            <Link
              className={eventFilter === 'past' ? 'cat-chip is-on' : 'cat-chip'}
              href="/?events=past#yours"
              scroll={false}
            >
              Past
            </Link>
          </nav>

          <div className="event-grid">
            {shownSaved.map((item) => {
              const start = new Date(item.startsAt);
              const valid = !Number.isNaN(start.getTime());
              const upcoming = eventTime(item.startsAt) >= now;
              const replied = item.yesCount + item.maybeCount;
              const replyPct = item.guestCount
                ? Math.round((replied / item.guestCount) * 100)
                : 0;
              return (
                <article className="event-card" key={item.id}>
                  <div className="event-date">
                    <span className="event-day">{valid ? start.getDate() : '—'}</span>
                    <span className="event-month">
                      {valid ? start.toLocaleDateString(undefined, { month: 'short' }) : 'No date'}
                    </span>
                  </div>
                  <div className="event-body">
                    <div className="event-title-row">
                      <strong>{item.title}</strong>
                      <span className={`event-pill ${upcoming ? 'is-upcoming' : 'is-past'}`}>
                        {upcoming ? 'Upcoming' : 'Past'}
                      </span>
                    </div>
                    <p className="muted small">
                      {valid
                        ? start.toLocaleDateString(undefined, {
                            weekday: 'long',
                            month: 'long',
                            day: 'numeric',
                            year: 'numeric',
                          })
                        : 'No date set'}
                      {item.location ? ` · ${item.location}` : ''}
                    </p>
                    <p className="muted small event-counts">
                      {item.yesCount} attending · {item.headcount} heads · {item.checkedIn} checked in
                      · {item.guestCount} invited
                    </p>
                    <div
                      className="event-meter"
                      aria-label={`${replyPct}% of guests replied`}
                      title={`${replyPct}% of guests replied`}
                    >
                      <span style={{ width: `${replyPct}%` }} />
                    </div>
                    <p className="muted small">{replyPct}% replied</p>
                    <div className="row-actions">
                      <Link className="btn btn-ghost btn-small" href={`/host/${item.id}`}>
                        Dashboard
                      </Link>
                      <Link className="btn btn-ghost btn-small" href={`/host/${item.id}/checkin`}>
                        Guest check-in
                      </Link>
                      <Link className="btn btn-ghost btn-small" href={`/create?id=${item.id}`}>
                        Edit
                      </Link>
                      <Link
                        className="btn btn-ghost btn-small"
                        href={`/i/${item.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View
                      </Link>
                      <DeleteInvitationButton id={item.id} title={item.title} />
                    </div>
                  </div>
                </article>
              );
            })}
            {!shownSaved.length ? (
              <p className="muted">No {eventFilter} events yet.</p>
            ) : null}
          </div>
        </section>
      ) : null}

      {shared.length > 0 ? (
        <section className="section" id="shared">
          <div className="section-head">
            <h2>Shared with you</h2>
            <span className="muted small">Invitations where you are a co-host</span>
          </div>
          <div className="saved-grid">
            {shared.map((item) => (
              <div className="saved-card" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <p className="muted small">
                    {item.preview || 'Untitled'} · {item.guestCount} guests · {item.yesCount} attending
                  </p>
                </div>
                <div className="row-actions">
                  <Link className="btn btn-ghost btn-small" href={`/host/${item.id}`}>
                    Open
                  </Link>
                  <Link
                    className="btn btn-ghost btn-small"
                    href={`/i/${item.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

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

      <section className="section" id="how">
        <div className="section-head">
          <h2>From a blank card to a full guest list.</h2>
          <span className="muted small">Five steps, in the order you do them</span>
        </div>
        <GuideSteps />
      </section>

      <section className="section" id="designs">
        <div className="section-head">
          <h2>Start from a design</h2>
          <span className="muted small">
            {active ? `${filteredDESIGNS.length} in ${active}` : `${DESIGNS.length} in the gallery`} ·{' '}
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
                href={canStart ? `/create?design=${design.slug}` : '#pricing'}
                aria-label={
                  canStart
                    ? `Start with ${design.name} (${availability})`
                    : `${design.name} (${availability}): See plans`
                }
              >
                <div className="gallery-card">
                  <InvitationCard inv={preview} />
                </div>
                <div className="gallery-meta">
                  <span className="gallery-tag">{design.category}</span>
                  <strong>{design.name}</strong>
                  <span className="muted small">{availability} · {design.blurb}</span>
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
                scroll={false}
              >
                ← Previous designs
              </Link>
            ) : null}
            {activePage < totalPages ? (
              <Link
                className="pagination-btn"
                href={`/?${active ? `category=${encodeURIComponent(active)}&` : ''}page=${activePage + 1}#designs`}
                scroll={false}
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
        </p>

        <div className="pricing-grid">
          {PLANS.map((plan) => {
            const [dollars, cents] = plan.amount.split('.');
            return (
              <article key={plan.key} className="price-card">
                <div className="price-head">
                  <h3>{plan.name}</h3>
                  <p className="price-audience">{plan.audience}</p>
                </div>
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
                {plan.key === 'note' || checkoutReady ? (
                  <Link
                    className={`btn ${plan.key === 'note' ? 'btn-primary' : 'btn-ghost'} btn-small`}
                    href={plan.key === 'note' ? '/create' : user ? '/app/account' : '/signin?next=%2Fapp%2Faccount'}
                  >
                    {plan.cta}
                  </Link>
                ) : (
                  <p className="price-unavailable muted small">Paid checkout is currently unavailable.</p>
                )}
              </article>
            );
          })}
        </div>
        <p className="pricing-note muted small">
          When available, paid plans are paid once per account through Polar Checkout. Nothing renews.
        </p>
      </section>

      <section className="section" id="free">
        <div className="free-band">
          <div className="free-copy">
            <p className="free-figure">
              <span>{notePlan.amount}</span> {notePlan.name} is free.
            </p>
            <p className="free-note">
              No credit card required. No subscription to cancel.
            </p>
          </div>
          <ul className="free-list">
            <li>{PLAN_CAPS.note} invitation at a time</li>
            <li>Up to {NOTE_GUEST_LIMIT} guests</li>
            <li>{NOTE_DESIGN_LIMIT} designs to choose from</li>
            <li>Envelope, liner, stamp and the reply table</li>
          </ul>
          <CreateCta signedIn={Boolean(user)} className="btn btn-primary btn-small">
            Start free
          </CreateCta>
        </div>
      </section>

      <HomeFaq />

      <section className="section cta-band" id="start">
        <h2>The reply list you can actually read.</h2>
        <p>
          Design the card, dress the envelope, send one link — then know who is coming before you
          order the chairs.
        </p>
        <div className="hero-actions">
          <CreateCta signedIn={Boolean(user)} className="btn btn-primary btn-large">
            Create an invitation
          </CreateCta>
          <a className="btn btn-ghost btn-large" href="#designs">
            Browse the designs
          </a>
        </div>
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
          {user ? <Link href="/app">Your invitations</Link> : <Link href="/sample">Try a sample invitation</Link>}
          {user ? <SignOutButton /> : <Link href="/signin?next=%2Fapp">Sign in</Link>}
        </nav>
      </footer>
    </div>
  );
}