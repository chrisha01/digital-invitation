import type { ResolvingMetadata } from 'next';
import { describe, expect, it, vi } from 'vitest';
import { metadata as defaults } from '../app/layout';
import robots from '../app/robots';
import { DESIGNS } from '../lib/designs';

const title = 'Online Invitations with RSVP Tracking | Gatherly';
const origin = 'http://localhost:3210';
const parent = Promise.resolve({ metadataBase: new URL(origin) }) as ResolvingMetadata;

describe('site metadata', () => {
  it('sets a plain title and description for search and social', () => {
    expect(defaults.title).toMatchObject({ default: title });
    expect(defaults.description).toContain('track RSVPs');
    expect(defaults.openGraph).toMatchObject({ title, description: defaults.description });
    expect(defaults.twitter).toMatchObject({ title, description: defaults.description });
  });

  it('declares a branded wide image on both social cards', () => {
    const image = { url: '/share-image', width: 1200, height: 630 };
    expect(defaults.openGraph).toMatchObject({ images: [image] });
    expect(defaults.twitter).toMatchObject({ card: 'summary_large_image', images: [image] });
  });
});

describe('gallery metadata', () => {
  it('gives real numbered pages their own clean canonical', async () => {
    const home = await import('../app/page');
    expect(home).toHaveProperty('generateMetadata');
    const metadata = async (page: string, category?: string) =>
      home.generateMetadata({ searchParams: Promise.resolve({ page, category }) }, parent);

    expect(await metadata('1')).toMatchObject({ alternates: { canonical: '/' } });
    expect(await metadata('02', 'not-a-category')).toMatchObject({
      metadataBase: null,
      alternates: { canonical: `${origin}/?page=2` },
    });
    expect(await metadata('100')).toMatchObject({
      alternates: { canonical: `${origin}/?page=${Math.ceil(DESIGNS.length / 8)}` },
    });
  });

  it('keeps filtered galleries out of search without pretending they are unfiltered pages', async () => {
    const home = await import('../app/page');
    expect(home).toHaveProperty('generateMetadata');
    const metadata = await home.generateMetadata(
      { searchParams: Promise.resolve({ category: 'Birthday' }) },
      parent,
    );
    expect(metadata.robots).toMatchObject({ index: false, follow: true, googleBot: { index: false } });
    expect(metadata.alternates).toBeUndefined();
  });
});

describe('invitation metadata', () => {
  it('keeps guest routes crawlable so bots can see the noindex tag', () => {
    const rules = [robots().rules].flat();
    const publicRule = rules.find((rule) => rule.userAgent === '*');
    expect(publicRule?.allow).toBe('/');
    expect([publicRule?.disallow].flat()).not.toContain('/i/');
  });

  it('opts out of indexing without removing invitation share copy', async () => {
    const { buildInvitation } = await import('../lib/defaults');
    vi.doMock('../lib/invitation-cache', () => ({
      invitationForRequest: async () => {
        const invitation = buildInvitation('gilded-arch');
        invitation.settings.visibility = 'link-only';
        return invitation;
      },
    }));
    try {
      const { generateMetadata } = await import('../app/i/[id]/page');
      const metadata = await generateMetadata({ params: Promise.resolve({ id: 'invitation-fixture' }) });
      expect(metadata.robots).toMatchObject({ index: false, googleBot: { index: false } });
      expect(metadata.openGraph).toMatchObject({ title: expect.any(String), description: expect.any(String) });
      expect(metadata.twitter).toMatchObject({ card: 'summary_large_image', title: expect.any(String) });
    } finally {
      vi.doUnmock('../lib/invitation-cache');
    }
  });
});
