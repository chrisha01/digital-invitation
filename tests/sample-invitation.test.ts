import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

it('renders a labeled, unindexed sample using the guest envelope', async () => {
  const { default: Sample, metadata } = await import('../app/sample/page');
  expect(metadata.robots).toMatchObject({ index: false, follow: true });
  const html = renderToStaticMarkup(Sample());
  expect(html.includes('Sample invitation')).toBe(true);
  expect(html.includes('Nothing is sent')).toBe(true);
  expect(html.includes('class="envelope-open"')).toBe(true);
});

it('offers a static invitation and next step when JavaScript is unavailable', async () => {
  const { default: Sample } = await import('../app/sample/page');
  const fallback = renderToStaticMarkup(Sample()).match(/<noscript>[\s\S]*?<\/noscript>/)?.[0] ?? '';
  expect(fallback.includes('JavaScript is needed to open the envelope and try a reply.')).toBe(true);
  expect(fallback).toContain('A Late-Summer Supper');
  expect(fallback.includes('class="inv-card ')).toBe(true);
  expect(fallback.includes('href="/#designs">Browse invitation designs')).toBe(true);
});

it('describes the practice invitation on social cards, not the homepage', async () => {
  const { metadata } = await import('../app/sample/page');
  const sampleCard = {
    title: 'Sample invitation — Gatherly',
    description: expect.stringContaining('practice RSVP'),
    images: [{ url: '/sample/share-image', width: 1200, height: 630 }],
  };
  expect(metadata.openGraph).toMatchObject(sampleCard);
  expect(metadata.twitter).toMatchObject({ ...sampleCard, card: 'summary_large_image' });
});
