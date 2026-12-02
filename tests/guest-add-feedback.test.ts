import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import AppGuestManager from '@/components/app/AppGuestManager';
import type { Guest, Invitation } from '@/lib/types';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));

const invitation = { id: 'event', title: 'Reception', event: {}, guests: [] } as unknown as Invitation;

it('mounts an empty live region by the add form before feedback arrives', () => {
  const html = renderToStaticMarkup(createElement(AppGuestManager, { initial: invitation, plan: 'note' }));
  const addPanel = html.match(/<section[^>]*><h2>Add a guest<\/h2>.*?<\/section>/)?.[0];
  expect(addPanel).toMatch(/<p\b[^>]*role="status"[^>]*aria-atomic="true"[^>]*><\/p>/);
});

it('labels email as optional on the add form', () => {
  const html = renderToStaticMarkup(createElement(AppGuestManager, { initial: invitation, plan: 'note' }));
  expect(html).toMatch(/<label[^>]*><span[^>]*>Email <span[^>]*>\(optional\)<\/span><\/span><input[^>]*type="email"/);
});
it('offers edit and remove on each named guest row in the workspace', () => {
  const initial = { ...invitation, guests: [
    { id: 'guest_ada', name: 'Ada', status: 'invited' } as Guest,
  ] };
  const html = renderToStaticMarkup(createElement(AppGuestManager, { initial, plan: 'note' }));
  const row = html.match(/<li[^>]*id="guest-row-guest_ada".*?<\/li>/)?.[0];
  expect(row).toContain('aria-label="Edit Ada"');
  expect(row).toContain('aria-label="Remove Ada"');
});
