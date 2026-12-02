import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';
import { DESIGNS } from '@/lib/designs';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('@/lib/auth', () => ({ currentUser: async () => null }));

async function gallery(searchParams: { category?: string; page?: string } = {}) {
  const page = await HomePage({ searchParams: Promise.resolve(searchParams) });
  const html = renderToStaticMarkup(page);
  return html.match(/<section[^>]*aria-labelledby="designs"[^>]*>[^]*?<\/section>/)?.[0] ?? '';
}

describe('public design gallery', () => {
  it('renders a focusable heading as the destination of real pagination links', async () => {
    const first = await gallery();
    expect(first).toContain('<h2 id="designs" tabindex="-1">Start from a design</h2>');
    expect(first).toContain('href="/?page=2#designs">More designs');
    const second = await gallery({ page: '2' });
    expect(second).toContain('href="/?page=1#designs">← Previous designs');
    expect(second).toContain(`<strong>${DESIGNS[8].name}</strong>`);
  });

  it('renders the current category and results count without client JavaScript', async () => {
    const all = await gallery();
    expect(all).toContain(`role="status">${DESIGNS.length} designs in the gallery<`);
    expect(all).toMatch(/<a[^>]*aria-current="true"[^>]*href="\/#designs">All/);
    const garden = await gallery({ category: 'Garden' });
    const gardenCount = DESIGNS.filter((design) => design.category === 'Garden').length;
    expect(garden).toContain(`role="status">${gardenCount} designs in Garden<`);
    expect(garden).toMatch(/<a[^>]*aria-current="true"[^>]*href="\/\?category=Garden#designs">Garden/);
    expect(garden.match(/aria-current=/g)).toHaveLength(1);
    expect(garden.match(/class="gallery-item"/g)).toHaveLength(gardenCount);
  });

  it('offers a visible mobile cue for categories beyond the first row', async () => {
    const html = await gallery();
    expect(html).toMatch(/id="design-category-hint"[^>]*>Scroll for more categories/);
    expect(html).toMatch(/aria-label="Design categories" aria-describedby="design-category-hint"/);
  });

  it('takes a guest from a paid design to the eligible plans, not Note', async () => {
    const html = await gallery();
    const paidLink = html.match(/<a[^>]*aria-label="Pressed Bloom[^>]*>/)?.[0] ?? '';
    expect(paidLink).toContain('href="#paid-plans"');
    expect(paidLink).toContain('See paid plans');
    expect(html.includes('href="/create?design=gilded-arch"')).toBe(true);
  });

  it('explains unavailable paid checkout before the price details and links back to free designs', async () => {
    try {
      vi.stubEnv('POLAR_ACCESS_TOKEN', '');
      const html = renderToStaticMarkup(await HomePage({ searchParams: Promise.resolve({}) }));
      expect(html.includes('Paid plans aren’t available to purchase right now.')).toBe(true);
      const letter = html.match(/<article[^>]*id="paid-plans"[^>]*>[\s\S]*?<\/article>/)?.[0] ?? '';
      expect(letter).toContain('tabindex="-1"');
      expect(letter).toContain('<h3 id="first-paid-plan-title">Letter</h3>');
      expect(letter.indexOf('Paid checkout is currently unavailable.')).toBeGreaterThan(0);
      expect(letter.indexOf('Paid checkout is currently unavailable.')).toBeLessThan(letter.indexOf('price-figure'));
      expect(letter).toContain('href="/#designs">Browse free designs');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps invitation artwork but does not render decorative particles', async () => {
    const html = await gallery();
    expect(html.match(/class="inv-card /g)).toHaveLength(8);
    expect(html).not.toContain('card-drift');
  });
});
