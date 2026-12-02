import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RsvpForm from '@/components/RsvpForm';
import { buildInvitation } from '@/lib/defaults';
import { guestFacing } from '@/lib/guest-view';
import type { Guest } from '@/lib/types';

const saved: Guest = {
  id: 'guest_test', name: 'Ada', email: '', tag: '', status: 'yes', plusOnes: 0,
  adults: 1, children: 0, answers: {}, message: '', respondedAt: '2026-01-01',
};
const inv = buildInvitation();
inv.settings = { ...inv.settings, allowPlusOnes: true, maxPlusOnes: 2, headcount: false };
inv.guests = [saved, { ...saved, id: 'guest_companion', name: 'Grace', companionOf: saved.id }];

function render(guest: Guest = saved) {
  return renderToStaticMarkup(createElement(RsvpForm, { inv: guestFacing(inv, guest), guest, onSaved: () => {} }));
}

describe('RSVP reply controls', () => {
  it('prefills the saved party count and companion name', () => {
    const html = render();
    expect(html).toContain('<option value="1" selected="">1 guest</option>');
    expect(html).toContain('value="Grace"');
  });

  it('exposes the current reply in a labelled group', () => {
    const html = render({ ...saved, status: 'maybe' });
    expect(html).toContain('role="group" aria-label="Reply"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Maybe<\/button>/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Joyfully accept<\/button>/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Regretfully decline<\/button>/);
  });
});
