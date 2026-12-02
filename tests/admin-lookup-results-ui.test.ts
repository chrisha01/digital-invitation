import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LookupResult } from '@/app/admin/LookupResult';
import type { AdminLookupState } from '@/app/admin/actions';

const found = {
  status: 'found',
  account: { id: 'host-abc', name: 'Example Host', email: 'host@example.invalid', plan: 'letter', invitationCount: 12 },
  events: [{ id: 'event-exact', title: 'Example Dinner', rsvpCount: 22, coHostCount: 2 }],
  receipts: [{ plan: 'letter', amount: 1900, currency: 'usd', provider: 'polar', reference: 'receipt-id', createdAt: '2026-10-05T10:11:12Z' }],
  checkout: { plan: 'suite', reference: null, createdAt: '2026-10-10T10:11:12Z' },
} satisfies AdminLookupState;

const renderResult = (state: AdminLookupState, pending = false) =>
  renderToStaticMarkup(createElement(LookupResult, { state, pending }));

describe('admin lookup result display', () => {
  it('shows the account, bounded events, verified receipts, and unresolved checkout as separate records', () => {
    const html = renderResult(found);
    for (const label of ['Example Host', 'host@example.invalid', 'host-abc', 'Letter', '1 of 12', 'Example Dinner', 'event-exact', 'Co-hosts', 'Verified receipts', 'USD', '19.00', 'receipt-id', 'Unresolved checkout', 'Creation uncertain', 'does not confirm a charge']) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('No charge');
    expect(html).not.toContain('Refund');
  });

  it('shows a saved checkout reference without promoting it to payment confirmation', () => {
    const html = renderResult({ ...found, receipts: [], checkout: { ...found.checkout, reference: 'checkout-id' } });
    expect(html).toContain('checkout-id');
    expect(html).toContain('Unresolved');
    expect(html).toContain('No verified receipts on record.');
    expect(html).not.toContain('Creation uncertain');
  });

  it('gives distinct empty states without implying no provider activity', () => {
    const html = renderResult({ ...found, account: { ...found.account, invitationCount: 0 }, events: [], receipts: [], checkout: null });
    expect(html).toContain('No owned events on record.');
    expect(html).toContain('No verified receipts on record.');
    expect(html).toContain('No unresolved checkout on record.');
  });

  it('hides the previous account while another lookup runs', () => {
    const html = renderResult(found, true);
    expect(html).toContain('Looking up');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('host@example.invalid');
  });

  it.each([
    ['idle', 'No account looked up yet.'], ['invalid', 'Enter a full email address or exact event ID.'],
    ['not-found', 'No account or event matched exactly.'], ['forbidden', 'Lookup is not available.'],
    ['unavailable', 'Lookup is temporarily unavailable.'],
  ] as const)('gives %s accessible feedback without echoing the query', (status, message) => {
    const html = renderResult({ status });
    expect(html).toContain('role="status"');
    expect(html).toContain(message);
    expect(html).not.toContain('host@example.invalid');
  });
});
