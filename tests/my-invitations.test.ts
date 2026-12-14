import { describe, expect, it } from 'vitest';
import { withRoles } from '@/lib/my-invitations';
import type { InvitationSummary } from '@/lib/types';

const summary = (id: string, over: Partial<InvitationSummary> = {}): InvitationSummary => ({
  id,
  title: `Invitation ${id}`,
  designSlug: 'gilded-arch',
  updatedAt: '2026-11-01T10:00:00.000Z',
  startsAt: '2026-12-01T19:00:00.000Z',
  location: 'The Old Fig House',
  guestCount: 0,
  repliedCount: 0,
  yesCount: 0,
  maybeCount: 0,
  checkedIn: 0,
  headcount: 0,
  preview: 'Please join us',
  ...over,
});

describe('withRoles', () => {
  it('marks what you own and what you co-host', () => {
    const rows = withRoles([summary('inv_a')], [summary('inv_b')]);
    expect(rows.map((row) => [row.id, row.role])).toEqual([
      ['inv_a', 'owner'],
      ['inv_b', 'co-host'],
    ]);
  });

  it('keeps the summary values on every row', () => {
    const rows = withRoles([summary('inv_a', { guestCount: 4, yesCount: 2 })], []);
    expect(rows[0].guestCount).toBe(4);
    expect(rows[0].yesCount).toBe(2);
  });

  it('lists a row once, as the owner, when it appears in both halves', () => {
    const rows = withRoles([summary('inv_a')], [summary('inv_a')]);
    expect(rows).toHaveLength(1);
    expect(rows[0].role).toBe('owner');
  });

  it('is empty for someone with nothing yet', () => {
    expect(withRoles([], [])).toEqual([]);
  });
});
