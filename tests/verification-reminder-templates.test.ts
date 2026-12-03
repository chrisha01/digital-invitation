import { afterEach, expect, it, vi } from 'vitest';
import type { Invitation } from '@/lib/types';
import { runDueReminders } from '@/lib/reminders';
import { sendVerification } from '@/lib/verify-email';

const mocks = vi.hoisted(() => ({ owner: vi.fn(), mutate: vi.fn() }));
vi.mock('@/lib/auth', () => ({
  createVerifyToken: async () => ({ token: 'fixture', name: 'Taylor' }),
  getUserById: mocks.owner,
  sessionSecret: async () => 'synthetic-fixture',
}));
vi.mock('@/lib/store', () => ({ mutateInvitation: mocks.mutate }));

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function capture() {
  vi.stubEnv('RESEND_API_KEY', 'fixture-key');
  vi.stubEnv('EMAIL_FROM', 'mail@example.test');
  vi.stubEnv('APP_URL', 'https://withgatherly.com');
  const fetchMock = vi.fn().mockImplementation(async () => new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

it('passes the existing confirmation URL, including its next destination, to Resend', async () => {
  const fetchMock = capture();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('RESEND_TEMPLATE_EMAIL_CONFIRMATION', 'gatherly-email-confirmation');
  await expect(sendVerification({ provider: 'resend', from: 'mail@example.test' },
    new URL('https://withgatherly.com'), 'Taylor@example.test', '/app/account')).resolves.toBe('sent');
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
    to: ['taylor@example.test'],
    template: { id: 'gatherly-email-confirmation', variables: {
      CONFIRMATION_URL: 'https://withgatherly.com/verify?token=fixture&next=%2Fapp%2Faccount',
    } },
  });
});

it.each([undefined, 'owner@example.test'])('sends each reminder with its personal link and matching reply note (%s)', async (replyTo) => {
  const fetchMock = capture();
  vi.stubEnv('RESEND_TEMPLATE_RSVP_REMINDER', 'gatherly-rsvp-reminder');
  mocks.owner.mockResolvedValue({ email: replyTo });
  const inv = {
    id: 'inv_example', ownerId: 'owner', title: 'Dinner', event: { title: '', host: 'Ada', startsAt: '' },
    guests: ['taylor', 'sam'].map((id) => ({ id, name: id, email: `${id}@example.test`, status: 'invited' })),
    reminders: [{ id: 'reminder', sendAt: '2020-01-01T00:00:00.000Z', status: 'scheduled', audience: 'all', channel: 'email' }],
  } as unknown as Invitation;
  mocks.mutate.mockImplementation(async (_id, change: (current: Invitation) => void) => { change(inv); return inv; });
  await runDueReminders(inv, 'https://proxy.example.test');
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const [taylor, sam] = fetchMock.mock.calls.map((call) => JSON.parse(call[1].body));
  expect(taylor.reply_to).toBe(replyTo);
  expect(taylor.template).toEqual({ id: 'gatherly-rsvp-reminder', variables: {
    EVENT_DATE: 'the day', EVENT_TITLE: 'Dinner', GUEST_FIRST_NAME: 'taylor', HOST_NAME: 'Ada',
    INVITATION_TITLE: 'Dinner', REPLY_TO_NOTE: replyTo ? 'Just reply to this email to reach the host.' : '',
    RSVP_URL: expect.stringContaining('https://withgatherly.com/i/inv_example?g=taylor&t='),
  } });
  expect(sam.template.variables.RSVP_URL).toContain('?g=sam&t=');
  expect(taylor.template.variables.RSVP_URL.split('&t=')[1]).not.toBe(sam.template.variables.RSVP_URL.split('&t=')[1]);
});
