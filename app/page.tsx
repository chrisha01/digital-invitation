import type { Metadata, ResolvingMetadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import BrandMark from '@/components/BrandMark';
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
import HomeFaq, { HOME_FAQ } from '@/components/home/HomeFaq';
import InvitationCard from '@/components/InvitationCard';
import { buildInvitation } from '@/lib/defaults';
import { DESIGNS } from '@/lib/designs';
import {
  NOTE_GUEST_LIMIT,
  PLAN_CAPS,
} from '@/lib/plan-caps';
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

/** A few useful moments under the tour, paired with a preview of the app. */
const EXTRAS: { title: string; body: string; visual: 'checkin' | 'seating' | 'reminders' | 'wrapup' }[] = [
  {
    title: 'Check in guests',
    body: 'Scan a pass or search by name.',
    visual: 'checkin',
  },
  {
    title: 'Plan seating',
    body: 'Arrange tables and share seats with guests.',
    visual: 'seating',
  },
  {
    title: 'Send reminders',
    body: 'Nudge guests when you’re ready.',
    visual: 'reminders',
  },
  {
    title: 'Wrap up',
    body: 'Export your guest list and check-in report.',
    visual: 'wrapup',
  },
];

const ENVELOPE_FORM_NAMES: Record<string, string> = {
  classic: 'Classic pocket',
  gatefold: 'Opera gatefold',
  'belly-band': 'Vellum belly band',
  square: 'Square mailer',
  folio: 'Booklet folio',
  slipcase: 'Side-slip sleeve',
  'ribbon-wrap': 'Ribbon wrap',
};

const ENVELOPE_MOTION_NAMES: Record<string, string> = {
  classic: 'classic peel',
  quick: 'quick open',
  slow: 'slow reveal',
  wide: 'wide reveal',
  gatefold: 'doors swing wide',
  band: 'band slides away',
  pop: 'pocket lift',
  folio: 'folio folds open',
  slide: 'sleeve glides away',
  untie: 'bow unties, card lifts',
};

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
  const hero = buildInvitation('gilded-arch');
  const heroCard = { ...hero, card: { ...hero.card, drift: null } };
  const alternate = buildInvitation('ivory-vow');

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
    'Create free online invitations, choose any design, and collect RSVPs in one place.';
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
            <p className="hero-eyebrow">Free invitations · no subscription</p>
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
            Create {PLAN_CAPS.note === 1 ? 'one' : PLAN_CAPS.note} free invitation at a time, invite up to {NOTE_GUEST_LIMIT} guests,
            and choose from all {DESIGNS.length} designs. No credit card required.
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
            All {DESIGNS.length} designs included, free
          </span>
        </div>

        <CategoryNav categories={categories} active={active} />

        <div className="gallery">
          {shown.map((design) => {
            const availability = 'Free';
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
                    />
                  </div>
                </div>
                <div className="gallery-meta">
                  <div className="gallery-meta-heading">
                    <span className="gallery-tag">{design.category}</span>
                    {design.newTemplate ? <span className="gallery-new-badge">New</span> : null}
                  </div>
                  <strong>{design.name}</strong>
                  <span className="muted small">{availability} · {design.blurb}</span>
                  <span className="gallery-envelope-meta">{ENVELOPE_FORM_NAMES[design.envelope.form ?? 'classic']} · {ENVELOPE_MOTION_NAMES[design.envelope.openAnimation ?? 'classic']}</span>
                </div>
              </>
            );
            return (
              <Link key={design.slug} className="gallery-item" href={`/create?design=${design.slug}`} aria-label={`Start with ${design.name} (${availability})`}>
                {card}
              </Link>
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
          <h2>Invite a co-host</h2>
          <span className="muted small">Share the work. Keep control.</span>
        </div>
        <div className="together">
          <div>
            <p>
              Share guest lists, RSVPs and check-in. You stay the owner.
            </p>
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
          <h2>Helpful on the day</h2>
        </div>
        <div className="more-grid">
          {EXTRAS.map((extra) => (
            <article className={`more-card more-card-${extra.visual}`} key={extra.title}>
              <div className={`more-visual more-visual-${extra.visual}`} aria-hidden="true">
                {extra.visual === 'checkin' ? (
                  <div className="checkin-preview-panel">
                    <div className="preview-topline"><span>Guest check-in</span><span className="preview-live"><i /> LIVE</span></div>
                    <div className="checkin-preview-row"><span className="preview-avatar">AM</span><span><b>Amelia Hart</b><small>2 guests · Table 4</small></span><strong className="preview-check">✓</strong></div>
                    <div className="preview-scan-line" />
                  </div>
                ) : extra.visual === 'seating' ? (
                  <div className="seating-preview-panel">
                    <div className="preview-topline"><span>Seating plan</span><span>12 guests</span></div>
                    <div className="seating-preview-room">
                      <div className="preview-table"><b>Table 1</b><i /><i /><i /><i /></div>
                      <div className="preview-table preview-table-two"><b>Table 2</b><i /><i /><i /><i /></div>
                      <span className="preview-seat-tag">Amelia</span>
                    </div>
                  </div>
                ) : extra.visual === 'reminders' ? (
                  <div className="reminder-preview-panel">
                    <div className="preview-topline"><span>Send a reminder</span><span className="preview-draft">DRAFT</span></div>
                    <div className="preview-message">A little note before Saturday…</div>
                    <div className="preview-send-row"><span>To 8 guests who haven’t replied</span><b>Send</b></div>
                  </div>
                ) : (
                  <div className="report-preview-panel">
                    <div className="preview-topline"><span>Event report</span><span className="preview-download">↓ CSV</span></div>
                    <div className="report-preview-count"><b>24</b><span>guests checked in</span></div>
                    <div className="report-preview-bars"><i /><i /><i /><i /><i /><i /><i /></div>
                    <div className="report-preview-footer"><span>RSVPs</span><span>Check-ins</span><span>Guest list</span></div>
                  </div>
                )}
              </div>
              <div className="more-card-copy">
                <h3>{extra.title}</h3>
                <p>{extra.body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section moments-promo" id="moments" aria-labelledby="moments-title">
        <div className="moments-promo-copy">
          <p className="moments-promo-eyebrow">A companion app for the day</p>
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
          </div>
          <p className="moments-promo-footnote">A separate companion app for the day itself.</p>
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
