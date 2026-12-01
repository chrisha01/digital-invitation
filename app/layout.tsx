import type { Metadata, Viewport } from 'next';
import { siteUrl } from '@/lib/share';
import './globals.css';

const SITE_TITLE = 'Online Invitations with RSVP Tracking | Gatherly';
const SITE_DESCRIPTION =
  'Create and share online invitations for weddings, birthdays, and other events. Collect and track RSVPs in one place.';
const SITE_IMAGE = {
  url: '/share-image',
  width: 1200,
  height: 630,
  alt: 'Gatherly — online invitations with RSVP tracking',
};

export const metadata: Metadata = {
  // Previews need absolute URLs; APP_URL is the origin the app is served from.
  metadataBase: siteUrl() ?? new URL('https://withgatherly.com'),
  title: {
    default: SITE_TITLE,
    // Child pages give a short title (e.g. "Sign in"); the brand is added once.
    template: '%s — Gatherly',
  },
  applicationName: 'Gatherly',
  description: SITE_DESCRIPTION,
  keywords: [
    'online invitations',
    'digital invitations',
    'invitation maker',
    'RSVP',
    'wedding invitations',
    'party invitations',
    'event invitations',
    'seating plan',
  ],
  authors: [{ name: 'Gatherly' }],
  creator: 'Gatherly',
  publisher: 'Gatherly',
  category: 'events',
  // The public marketing pages are indexable; signed-in and transactional
  // routes opt out in their own metadata.
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: {
    type: 'website',
    siteName: 'Gatherly',
    locale: 'en_US',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SITE_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SITE_IMAGE],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f7f2e7',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* The faces every screen needs. Card-only families are requested by
            DesignFonts on the pages that draw a card, so the app's own screens
            do not download half a catalogue of typefaces they never set. */}
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300..700;1,9..40,300..700&family=Jost:ital,wght@0,300..700;1,300..700&family=Playfair+Display:ital,wght@0,400..800;1,400..800&family=Space+Mono:ital,wght@0,400;0,700;1,400&display=swap"
          rel="stylesheet"
        />
        {/* Hackathon tracker: must load on every page, so it lives in the root
            head rather than on individual screens. `defer` keeps it off the
            critical path. */}
        <script
          defer
          src="https://www.ship-or-die.com/hackathon/verify.js"
          data-site="74e8f054d6c99651409772c941c8dfd07b381be7"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
