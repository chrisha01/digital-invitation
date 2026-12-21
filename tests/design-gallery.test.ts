import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import AppDesignsPage from '@/app/app/designs/page';
import { DESIGNS } from '@/lib/designs';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'test-user', plan: 'note' }) }));

const choices = (markup: string) => [...markup.matchAll(/aria-label="Preview ([^"]+)"/g)]
  .map((match) => match[1].replaceAll('&amp;', '&').replace(/ — new design$/, ''));

describe('signed-in design gallery', () => {
  it('shows the full catalog on the free plan', async () => {
    const html = renderToStaticMarkup(await AppDesignsPage());
    expect(html).toContain('Every design is included on every plan.');
    expect(html).toContain(`${DESIGNS.length} designs, all available`);
    expect(choices(html)).toEqual(expect.arrayContaining(DESIGNS.map((design) => design.name)));
    expect(choices(html)).toHaveLength(DESIGNS.length);
    expect(html).not.toContain('data-locked');
    expect(html).not.toContain('Locked · Letter plan');
  });
});
