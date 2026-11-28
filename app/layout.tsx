import type { Metadata } from 'next';
import { siteUrl } from '@/lib/share';
import './globals.css';

export const metadata: Metadata = {
  // Previews need absolute URLs; APP_URL is the origin the app is served from.
  metadataBase: siteUrl(),
  title: 'Gatherly — online invitations, properly dressed',
  applicationName: 'Gatherly',
  description:
    'Design a card, line the envelope, set the type, and collect RSVPs with a guest page of your own.',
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
      </head>
      <body>{children}</body>
    </html>
  );
}
