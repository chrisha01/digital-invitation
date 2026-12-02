import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import AppInvitationPage from '@/app/app/i/[id]/page';
import AppShareLink from '@/components/app/AppShareLink';
import GuestView from '@/components/GuestView';
import { buildInvitation } from '@/lib/defaults';
import { NOTE_GUEST_LIMIT } from '@/lib/plan-caps';
import type { Guest } from '@/lib/types';

const invitation = { ...buildInvitation(), ownerId: 'host' };
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'host' }) }));
vi.mock('@/lib/store', () => ({ getInvitation: async () => invitation, ownerPlan: async () => 'note' }));
vi.mock('@/components/GuestView', () => ({ default: () => null }));
vi.mock('@/components/app/PlanUpgrade', () => ({ default: () => null }));

type Props = { children?: ReactNode; id?: string; sectionId?: string; guestListFull?: boolean; href?: string; open?: boolean; className?: string; readOnly?: boolean };
function find(node: ReactNode, match: (node: ReactElement<Props>) => boolean): ReactElement<Props> | undefined {
  if (!isValidElement<Props>(node)) return;
  if (match(node)) return node;
  return Children.toArray(node.props.children).map((child) => find(child, match)).find(Boolean);
}

function overview(search: { guide?: string; preview?: string } = {}) {
  const props = { params: Promise.resolve({ id: invitation.id }), searchParams: Promise.resolve(search) };
  return AppInvitationPage(props);
}

it('opens the optional guide after Done and leaves it reopenable from an ordinary overview', async () => {
  const justFinished = find(await overview({ guide: 'open' }), (node) => node.type === 'details');
  const returning = find(await overview(), (node) => node.type === 'details');
  expect(justFinished?.props.open).toBe(true);
  expect(returning?.props.open).toBe(false);
  expect(find(returning, (node) => node.type === 'summary')?.props.children).toBe('What’s next?');
  expect(find(returning, (node) => node.props.className?.includes('btn-primary') === true)?.props.href).toContain('guide=open&preview=guest');
});

it('leads with a guest preview, then points to the existing sharing, guest list and reply controls', async () => {
  const view = await overview({ guide: 'open' });
  const guide = find(view, (node) => node.type === 'details');
  const base = `/app/i/${invitation.id}`;
  expect(find(guide, (node) => node.props.className?.includes('btn-primary') === true)?.props.href).toBe(`${base}?guide=open&preview=guest`);
  expect(find(guide, (node) => node.props.href === '#share-invitation')).toBeDefined();
  expect(find(view, (node) => node.type === AppShareLink)?.props.sectionId).toBe('share-invitation');
  expect(find(guide, (node) => node.props.href === `${base}/guests`)).toBeDefined();
  expect(find(guide, (node) => node.props.href === '#guest-replies')).toBeDefined();
  expect(find(view, (node) => node.props.id === 'guest-replies')).toBeDefined();
});

it('shows the same guest view without accepting real replies and returns to the guide', async () => {
  const view = await overview({ guide: 'open', preview: 'guest' });
  expect(find(view, (node) => node.type === GuestView)?.props.readOnly).toBe(true);
  expect(find(view, (node) => node.props.href === `/app/i/${invitation.id}?guide=open`)).toBeDefined();
});

it('leads with personal links and does not promote the public link when the guest list is full', async () => {
  const guests = invitation.guests;
  invitation.guests = Array.from({ length: NOTE_GUEST_LIMIT }, (_, index) => ({
    id: `guest-${index}`, name: `Guest ${index}`, status: 'invited',
  } as Guest));
  try {
    const view = await overview({ guide: 'open' });
    const guide = find(view, (node) => node.type === 'details');
    const personal = find(guide, (node) => node.props.href === `/app/i/${invitation.id}/guests`);
    expect(personal?.props.children).toBe('Send personal links');
    expect(find(guide, (node) => node.props.href === '#share-invitation')).toBeUndefined();
    expect(find(view, (node) => node.type === AppShareLink)?.props.guestListFull).toBe(true);
  } finally {
    invitation.guests = guests;
  }
});
