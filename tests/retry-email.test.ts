import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Guest, Invitation } from '@/lib/types';

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  getUserById: vi.fn(),
  getInvitation: vi.fn(),
  pendingCoHostNonce: vi.fn(),
  mutateInvitation: vi.fn(),
  emailSetup: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  currentUser: mocks.currentUser,
  getUserById: mocks.getUserById,
  sessionSecret: async () => 'test-secret',
}));
vi.mock('@/lib/co-host-grants', () => ({ pendingCoHostNonce: mocks.pendingCoHostNonce }));
vi.mock('@/lib/store', () => ({
  getInvitation: mocks.getInvitation,
  mutateInvitation: mocks.mutateInvitation,
}));
vi.mock('@/lib/email', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/email')>()),
  emailSetup: mocks.emailSetup,
  sendEmail: mocks.sendEmail,
}));

import { POST } from '@/app/api/invitations/[id]/emails/[emailId]/retry/route';
import { POST as sendUpdates } from '@/app/api/invitations/[id]/emails/route';

const guest = (over: Partial<Guest> = {}): Guest => ({
  id: 'guest_1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  tag: '',
  status: 'invited',
  plusOnes: 0,
  adults: 0,
  children: 0,
  answers: {},
  message: '',
  respondedAt: null,
  ...over,
});

let invitation: Invitation;

function invite(over: Record<string, unknown> = {}) {
  invitation = {
    id: 'inv_1',
    ownerId: 'user_1',
    title: 'Late-summer supper',
    collaborators: [],
    guests: [],
    emails: [],
    ...over,
  } as unknown as Invitation;
  mocks.getInvitation.mockResolvedValue(invitation);
  return invitation;
}

function post(emailId = 'email_1') {
  return POST(
    new Request(`http://localhost/api/invitations/inv_1/emails/${emailId}/retry`, {
      method: 'POST',
    }),
    { params: Promise.resolve({ id: 'inv_1', emailId }) },
  );
}

afterEach(() => vi.unstubAllEnvs());

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('APP_URL', 'https://gatherly.example');
  mocks.pendingCoHostNonce.mockResolvedValue(null);
  mocks.currentUser.mockResolvedValue({ id: 'user_1', email: 'host@example.com', name: 'Ada' });
  mocks.getUserById.mockResolvedValue({ id: 'user_1', email: 'owner@example.com', name: 'Ada' });
  mocks.emailSetup.mockReturnValue({ provider: 'resend', from: 'Gatherly <message@withgatherly.com>' });
  mocks.sendEmail.mockResolvedValue(undefined);
  mocks.mutateInvitation.mockImplementation(
    async (_id: string, change: (current: Invitation) => void) => {
      change(invitation);
      return invitation;
    },
  );
});

describe('retry route guards', () => {
  it('answers 404 when the invitation is not there', async () => {
    mocks.getInvitation.mockResolvedValue(null);

    expect((await post()).status).toBe(404);
  });

  it('answers 404 when the row is not in the history', async () => {
    invite();

    expect((await post()).status).toBe(404);
  });

  it('answers 400 when a guest blast had nothing fail', async () => {
    invite({
      emails: [
        {
          id: 'email_1',
          subject: 'Doors at six',
          body: 'See you there.',
          audience: 'attending',
          sentAt: '2026-06-01T09:00:00.000Z',
          recipients: 2,
          delivered: 2,
          failed: 0,
          status: 'sent',
        },
      ],
    });

    const res = await post();
    expect(res.status).toBe(400);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('answers 409 for a co-host notice recorded before recipients were kept', async () => {
    invite({
      emails: [
        {
          id: 'email_1',
          kind: 'co-host',
          subject: 'You are co-hosting',
          body: 'Ada added you.',
          sentAt: '2026-06-01T09:00:00.000Z',
          recipients: 1,
          delivered: 0,
          failed: 1,
          status: 'failed',
        },
      ],
    });

    expect((await post()).status).toBe(409);
  });

  it('answers 409 when the co-host has since lost access', async () => {
    invite({
      collaborators: [],
      emails: [
        {
          id: 'email_1',
          kind: 'co-host',
          recipient: 'sam@example.com',
          subject: 'You are co-hosting',
          body: 'Ada added you.',
          sentAt: '2026-06-01T09:00:00.000Z',
          recipients: 1,
          delivered: 0,
          failed: 1,
          status: 'failed',
        },
      ],
    });

    expect((await post()).status).toBe(409);
  });

  it('answers 501 when sending is switched off', async () => {
    mocks.pendingCoHostNonce.mockResolvedValue('d7482439-c6f0-4517-bb74-ba42c32c9c7d');
    mocks.emailSetup.mockReturnValue({ provider: null, from: '' });
    invite({
      collaborators: ['sam@example.com'],
      emails: [
        {
          id: 'email_1',
          kind: 'co-host',
          recipient: 'sam@example.com',
          subject: 'You are co-hosting',
          body: 'Ada added you.',
          sentAt: '2026-06-01T09:00:00.000Z',
          recipients: 1,
          delivered: 0,
          failed: 1,
          status: 'failed',
        },
      ],
    });

    const res = await post();
    expect(res.status).toBe(501);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});

describe('retrying a guest blast', () => {
  const partial = () => ({
    id: 'email_1',
    subject: 'Doors at six',
    body: 'See you there.',
    audience: 'attending',
    sentAt: '2026-06-01T09:00:00.000Z',
    recipients: 2,
    delivered: 1,
    failed: 1,
    status: 'partial',
    includeLinks: true,
    failures: [{ guestId: 'guest_2', name: 'Bo', reason: 'Resend replied 403' }],
  });

  it('sends only to the guests who failed, with their link rebuilt', async () => {
    invite({
      guests: [guest({ id: 'guest_1' }), guest({ id: 'guest_2', name: 'Bo', email: 'bo@example.com' })],
      emails: [partial()],
    });

    const res = await post();
    expect(res.status).toBe(200);

    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const [, message] = mocks.sendEmail.mock.calls[0];
    expect(message.to).toBe('bo@example.com');
    expect(message.text).toContain('/i/inv_1?g=guest_2&t=');
    expect(message.template).toEqual({ env: 'RESEND_TEMPLATE_GUEST_UPDATE', variables: {
      UPDATE_SUBJECT: 'Doors at six', UPDATE_MESSAGE: 'See you there.',
      INVITATION_BUTTON_HTML: expect.stringContaining('https://gatherly.example/i/inv_1?g=guest_2&amp;t='),
    } });
    expect(message.replyTo).toBe('owner@example.com');

    const body = await res.json();
    expect(body.emails[0]).toMatchObject({
      delivered: 2,
      failed: 0,
      status: 'sent',
      failures: [],
    });
    expect(body.emails[0].detail).toBeUndefined();
  });

  it('keeps whoever failed again on the list for another try', async () => {
    mocks.sendEmail.mockRejectedValue(new Error('Resend replied 403: domain unverified'));
    invite({
      guests: [guest({ id: 'guest_2', name: 'Bo', email: 'bo@example.com' })],
      emails: [partial()],
    });

    const body = await (await post()).json();
    expect(body.emails[0]).toMatchObject({
      delivered: 1,
      failed: 1,
      status: 'partial',
      failures: [{ guestId: 'guest_2', name: 'Bo' }],
    });
    expect(body.emails[0].detail).toContain('Resend replied 403');
  });

  it('answers 409 when every failed guest has left the list', async () => {
    invite({ guests: [], emails: [partial()] });

    expect((await post()).status).toBe(409);
  });
});

describe('retrying a co-host notice', () => {
  it('reaches the pending co-host with a fresh link and keeps the owner as reply-to', async () => {
    mocks.pendingCoHostNonce.mockResolvedValue('d7482439-c6f0-4517-bb74-ba42c32c9c7d');
    invite({
      collaborators: ['sam@example.com'],
      emails: [
        {
          id: 'email_1',
          kind: 'co-host',
          recipient: 'sam@example.com',
          subject: 'You are co-hosting Late-summer supper',
          body: 'Ada added you as a co-host of Late-summer supper on Gatherly.',
          sentAt: '2026-06-01T09:00:00.000Z',
          recipients: 1,
          delivered: 0,
          failed: 1,
          status: 'failed',
        },
      ],
    });

    const body = await (await post()).json();
    const [, message] = mocks.sendEmail.mock.calls[0];
    expect(message.to).toBe('sam@example.com');
    expect(message.template).toEqual({ env: 'RESEND_TEMPLATE_CO_HOST', variables: {
      HOST_NAME: 'Ada', INVITED_EMAIL: 'sam@example.com', INVITATION_TITLE: 'Late-summer supper',
      ACCEPT_URL: expect.stringContaining('https://gatherly.example/co-host/inv_1?token='),
    } });
    expect(message.text).toContain('https://gatherly.example/co-host/inv_1?token=');
    expect(message.replyTo).toBe('owner@example.com');
    expect(body.emails[0].status).toBe('sent');
  });
});

it('does not allow accepted co-hosts to resend an acceptance link', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'user_helper' });
  mocks.pendingCoHostNonce.mockResolvedValue('d7482439-c6f0-4517-bb74-ba42c32c9c7d');
  invite({
    collaboratorAccountIds: ['user_helper'], collaborators: ['sam@example.com'],
    emails: [{ id: 'email_1', kind: 'co-host', recipient: 'sam@example.com', body: 'Invitation' }],
  });
  expect((await post()).status).toBe(403);
  expect(mocks.sendEmail).not.toHaveBeenCalled();
});

it('does not offer another retry when a templated guest update may already have been accepted', async () => {
  const { EmailDeliveryError } = await import('@/lib/email');
  mocks.sendEmail.mockRejectedValueOnce(new EmailDeliveryError('timeout'));
  invite({ guests: [guest()], emails: [{
    id: 'email_1', subject: 'Update', body: 'Body', recipients: 1, delivered: 0, failed: 1,
    status: 'failed', failures: [{ guestId: 'guest_1', name: 'Ada', reason: 'Delivery failed' }],
  }] });
  const first = await (await post()).json();
  expect(first.email).toMatchObject({ unknown: 1, failed: 0, failures: [] });
  expect((await post()).status).toBe(400);
  expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
});

it('refuses a link-bearing guest retry when APP_URL is invalid', async () => {
  vi.stubEnv('APP_URL', 'invalid');
  invite({ guests: [guest()], emails: [{
    id: 'email_1', subject: 'Update', body: 'Body', recipients: 1, delivered: 0, failed: 1,
    status: 'failed', failures: [{ guestId: 'guest_1', name: 'Ada', reason: 'Delivery failed' }],
  }] });
  expect((await post()).status).toBe(503);
  expect(mocks.sendEmail).not.toHaveBeenCalled();
});

it('uses one canonical guest URL for text and templates and does not queue uncertain submissions for retry', async () => {
  const { EmailDeliveryError } = await import('@/lib/email');
  mocks.sendEmail.mockRejectedValueOnce(new EmailDeliveryError('transport'));
  invite({ guests: [guest()] });
  const res = await sendUpdates(new Request('https://proxy.example/api/invitations/inv_1/emails', {
    method: 'POST', headers: { origin: 'https://request-origin.example' },
    body: JSON.stringify({ subject: 'Update', body: 'Body', audience: 'all' }),
  }), { params: Promise.resolve({ id: 'inv_1' }) });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ unknown: 1, failed: 0, blast: { unknown: 1 } });
  expect(invitation.emails?.[0]?.failures ?? []).toEqual([]);
  const [, message] = mocks.sendEmail.mock.calls[0];
  const link = message.text.split('Your invitation: ')[1];
  expect(link).toMatch(/^https:\/\/gatherly\.example\/i\/inv_1\?g=guest_1&t=/);
  expect(message.template.variables.INVITATION_BUTTON_HTML).toContain(link.replace('&', '&amp;'));
});
