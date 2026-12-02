import type { MetadataRoute } from 'next';

// Metadata routes are generated at build time, where APP_URL may be absent, so
// fall back to the origin the site is published on for the absolute sitemap URL.
const origin = process.env.APP_URL?.trim().replace(/\/+$/, '') || 'https://withgatherly.com';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Signed-in, transactional and API routes add nothing for a crawler and
        // should not compete with the public pages in an index.
        disallow: ['/api/', '/app/', '/host/', '/create', '/signin', '/reset', '/co-host/'],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
