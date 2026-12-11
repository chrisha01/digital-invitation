import type { MetadataRoute } from 'next';
import { DESIGNS } from '@/lib/designs';

// Generated at build time, where APP_URL may be absent; fall back to production.
const origin = process.env.APP_URL?.trim().replace(/\/+$/, '') || 'https://withgatherly.com';

export default function sitemap(): MetadataRoute.Sitemap {
  // The homepage's canonical design pages use ?page=N. Category filters are
  // noindex and guest invitations are private, so neither belongs here.
  const pageCount = Math.ceil(DESIGNS.length / 8);
  return Array.from({ length: pageCount }, (_, index) => {
    const page = index + 1;
    return {
      url: page === 1 ? `${origin}/` : `${origin}/?page=${page}`,
      changeFrequency: 'weekly' as const,
      priority: page === 1 ? 1 : 0.7,
    };
  });
}
