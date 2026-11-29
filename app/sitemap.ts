import type { MetadataRoute } from 'next';

// Generated at build time, where APP_URL may be absent; fall back to production.
const origin = process.env.APP_URL?.trim().replace(/\/+$/, '') || 'https://withgatherly.com';

export default function sitemap(): MetadataRoute.Sitemap {
  // The guest invitations under /i/<id> are unlisted and user-owned, so they are
  // not listed here; the marketing homepage is the one public page.
  return [
    {
      url: `${origin}/`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}
