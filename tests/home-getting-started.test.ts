import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';
import { currentUser } from '@/lib/auth';
import { cachedMyInvitations } from '@/lib/my-invitations';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('@/lib/auth', () => ({ currentUser: vi.fn(async () => null) }));
vi.mock('@/lib/my-invitations', () => ({ cachedMyInvitations: vi.fn(async () => []) }));

const renderHome = async () => renderToStaticMarkup(await HomePage({ searchParams: Promise.resolve({}) }));

describe('getting started from the homepage', () => {
  it('keeps the hero focused on creating an invitation', async () => {
    const html = await renderHome();
    const hero = html.match(/<section class="hero">[^]*?<\/section>/)?.[0] ?? '';
    expect(hero).toMatch(/<a[^>]*btn-primary[^>]*href="\/create">Create an invitation<\/a>/);
    expect(hero).not.toContain('href="/sample"');
    expect(hero).not.toContain('No sign-in needed');
    expect(hero).not.toContain('Open the app');
    expect(html).toContain('href="#how">How it works');
    expect(html).toContain('href="/signin">Sign in');
  });

  it('puts the interactive tour directly after the hero and keeps the public design gallery', async () => {
    const html = await renderHome();
    expect(html).toMatch(/<section class="hero">[^]*?<\/section>\s*<section[^>]*id="how"/);
    expect(html).not.toContain('An invitation for your kind of gathering');
    expect(html).toMatch(/id="designs"[^]*?aria-label="Design categories"[^]*?href="\/\?page=2#designs"/);
  });

  it('ends its three-step tour with an example guest list before introducing co-hosts', async () => {
    const html = await renderHome();
    const tour = html.match(/id="how"[^]*?<\/section>/)?.[0] ?? '';
    expect([...tour.matchAll(/<h3>([^<]+)<\/h3>/g)].map(([, title]) => title)).toEqual([
      'Design it', 'Share the link', 'See who’s coming',
    ]);
    expect(tour).toMatch(/See who’s coming[^]*?Example guest list[^]*?Attending[^]*?Awaiting reply[^]*?Declined/);
    expect(html.indexOf('id="how"')).toBeLessThan(html.indexOf('id="together"'));
    expect(html.indexOf('id="how"')).toBeLessThan(html.indexOf('id="works"'));
  });

  it('links returning hosts to their dashboard without reading or rendering their invitations', async () => {
    vi.mocked(currentUser).mockResolvedValueOnce({
      id: 'host', email: 'host@example.invalid', name: 'Sample Host', plan: 'note',
      createdAt: '2026-01-01T00:00:00.000Z', sessionVersion: '1',
    });
    const html = await renderHome();
    expect(html).toContain('href="/app">Your invitations');
    expect(cachedMyInvitations).not.toHaveBeenCalled();
    expect(html).not.toContain('Your events');
    expect(html).not.toContain('Shared with you');
    expect(html).toMatch(/<button[^>]*btn-primary[^>]*>Create an invitation<\/button>/);
  });

  it('explains that Gatherly works in a browser without a download', async () => {
    expect(await renderHome()).toMatch(/works in (?:your|a) browser[^<]*nothing to download/i);
  });
});

const polarSettings = ['POLAR_ACCESS_TOKEN', 'POLAR_WEBHOOK_SECRET', 'POLAR_PRODUCT_LETTER', 'POLAR_PRODUCT_SUITE'];
const renderPlans = async () => (await renderHome()).match(/<section class="section pricing"[^]*?<\/section>/)?.[0] ?? '';

describe('comparing plans on the homepage', () => {
  it('leads with free, labels each use case and presents each paid amount as one accessible string', async () => {
    const plans = await renderPlans();
    expect((await renderHome()).includes('href="#pricing">Plans')).toBe(true);
    expect(plans.includes('Start free with Note')).toBe(true);
    expect((await renderHome()).includes('id="free"')).toBe(false);
    expect(plans.includes('Recommended')).toBe(false);
    for (const use of ['Small gathering', 'Larger event', 'Frequent hosts']) {
      expect(plans.includes(use), use).toBe(true);
    }
    for (const [price, cents] of [['$23.65', '.65'], ['$78.69', '.69']]) {
      expect(plans.includes(`<span class="sr-only">${price}</span>`), price).toBe(true);
      expect(plans.includes(`<span class="price-cents">${cents}</span>`), cents).toBe(true);
    }
    expect(plans.includes('USD · One-time payment')).toBe(true);
  });

  it('only offers paid-plan links when the existing Polar configuration is complete', async () => {
    try {
      for (const key of polarSettings) vi.stubEnv(key, '');
      let plans = await renderPlans();
      expect(plans.match(/Paid checkout is currently unavailable/g)).toHaveLength(2);
      expect(plans.includes('Choose Letter')).toBe(false);
      for (const key of polarSettings) vi.stubEnv(key, 'unit-test-placeholder');
      plans = await renderPlans();
      expect(plans.includes('Paid checkout is currently unavailable')).toBe(false);
      expect(plans.match(/href="\/signin\?next=%2Fapp%2Faccount"/g)).toHaveLength(2);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
