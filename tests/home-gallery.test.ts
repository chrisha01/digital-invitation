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

  it('keeps invitation artwork but does not render decorative particles', async () => {
    const html = await gallery();
    expect(html.match(/class="inv-card /g)).toHaveLength(8);
    expect(html).not.toContain('card-drift');
  });
});
