import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import AppCreatePage from '@/app/app/create/page';
import AppDesignsPage from '@/app/app/designs/page';
import { DESIGNS } from '@/lib/designs';
import { designAllowed, type PlanKey } from '@/lib/plan-caps';

const { session } = vi.hoisted(() => ({ session: { plan: 'note' } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => session }));
vi.mock('@/lib/billing', () => ({ checkoutConfigured: () => false }));

const render = async (plan: PlanKey, view?: string | string[]) => {
  session.plan = plan;
  return renderToStaticMarkup(await AppDesignsPage({ searchParams: Promise.resolve({ view }) }));
};

const choices = (markup: string) => [...markup.matchAll(/aria-label="Preview ([^"]+)"/g)].map((match) => match[1].replaceAll('&amp;', '&'));
const noteDesigns = DESIGNS.filter((_, index) => designAllowed('note', index));

describe('signed-in design gallery', () => {
  it('defaults to only the designs on Note, with counts even without checkout', async () => {
    const html = await render('note');
    expect(html).toContain(`${noteDesigns.length} of ${DESIGNS.length} designs available on your Note plan.`);
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*>Available/);
    expect(choices(html)).toEqual(noteDesigns.map((design) => design.name));
    expect(html).not.toContain('data-locked');
    expect(html.match(/class="m-designs"/g)).toHaveLength(1);
    expect(html).toContain('Preview designs before creating a draft.');
  });

  it('lets hosts preview locked designs without presenting them as usable', async () => {
    const html = await render('note', 'all');
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*>All designs/);
    expect(choices(html)).toEqual(expect.arrayContaining(DESIGNS.map((design) => design.name)));
    expect(choices(html)).toHaveLength(DESIGNS.length);
    expect(html.match(/data-locked="true"/g)).toHaveLength(DESIGNS.length - noteDesigns.length);
    expect(html).not.toContain('aria-disabled="true"');
    expect(html.match(/Locked · Letter plan/g)).toHaveLength(DESIGNS.length - noteDesigns.length);
  });

  it.each(['letter', 'suite'] as const)('shows all designs available on %s', async (plan) => {
    const html = await render(plan);
    expect(html).toContain(`${DESIGNS.length} of ${DESIGNS.length} designs available`);
    expect(choices(html)).toEqual(expect.arrayContaining(DESIGNS.map((design) => design.name)));
    expect(choices(html)).toHaveLength(DESIGNS.length);
    expect(html).not.toContain('data-locked');
  });

  it('exposes preview buttons instead of a draft action in the grid', async () => {
    const html = await render('note');
    for (const design of noteDesigns) {
      const name = design.name.replaceAll('&', '&amp;');
      expect(html).toContain(`aria-label="Preview ${name}"`);
    }
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(noteDesigns.length);
    expect(html).not.toContain('Start draft');
    expect(html).not.toMatch(/<button[^>]*>Use design<\/button>/);
  });

  it('falls back to available designs for an unsupported or repeated filter', async () => {
    for (const view of ['bogus', ['all', 'all']]) {
      expect(choices(await render('note', view))).toEqual(noteDesigns.map((design) => design.name));
    }
  });

  it('does not claim a fixed number of moods on the creation choice', async () => {
    expect(renderToStaticMarkup(await AppCreatePage())).not.toContain('eight moods');
  });
});
