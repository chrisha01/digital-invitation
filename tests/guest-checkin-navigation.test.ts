import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import CheckInPanel from '@/components/CheckInPanel';
import CheckInReport from '@/components/CheckInReport';
import AppGuestManager from '@/components/app/AppGuestManager';
import type { Invitation } from '@/lib/types';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));

const invitation = { id: 'event', title: 'Summer reception', event: {}, guests: [] } as unknown as Invitation;

it('offers a direct scanner link on the empty Guests page', () => {
  const html = renderToStaticMarkup(createElement(AppGuestManager, { initial: invitation, plan: 'note' }));
  expect(html).toMatch(/<a[^>]*href="\/host\/event\/checkin"[^>]*>Scan guest pass<\/a>/);
});

it('shows a Check-in heading with navigation to the workspace Guests and report', () => {
  const html = renderToStaticMarkup(createElement(CheckInPanel, { inv: invitation }));
  expect(html).toMatch(/<a[^>]*href="\/app\/i\/event\/guests"[^>]*>Back to Guests<\/a>/);
  expect(html).toMatch(/<a[^>]*href="\/host\/event\/checkin\/report"[^>]*>Report<\/a>/);
  expect(html).toMatch(/<h1[^>]*>Check-in<\/h1>/);
});

it('lets the report return to check-in', () => {
  const html = renderToStaticMarkup(createElement(CheckInReport, { inv: invitation }));
  expect(html).toMatch(/<a[^>]*href="\/host\/event\/checkin"[^>]*>Back to Check-in<\/a>/);
});
