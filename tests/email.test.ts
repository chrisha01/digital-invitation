import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendEmail } from '@/lib/email';

const setup = { provider: 'resend' as const, from: 'Gatherly <message@withgatherly.com>' };

function capture() {
  const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  process.env.RESEND_API_KEY = 'test-key';
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.RESEND_API_KEY;
});

describe('sendEmail', () => {
  it('sends the host as reply-to so a guest reply leaves the shared mailbox', async () => {
    const fetchMock = capture();
    await sendEmail(setup, {
      to: 'guest@example.com',
      subject: 'Doors at six',
      text: 'See you there.',
      replyTo: 'host@example.com',
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.reply_to).toBe('host@example.com');
    expect(body.to).toEqual(['guest@example.com']);
  });

  it('omits reply-to when the owner has no address to use', async () => {
    const fetchMock = capture();
    await sendEmail(setup, { to: 'guest@example.com', subject: 'Hi', text: 'Body' });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).not.toHaveProperty('reply_to');
  });
});

it('preserves the generic gateway reply_to wire contract for reminders', async () => {
  const fetchMock = capture();
  vi.stubEnv('EMAIL_API_URL', 'https://gateway.example.test/messages');
  vi.stubEnv('EMAIL_API_KEY', 'fixture-gateway-key');
  try {
    await sendEmail({ ...setup, provider: 'webhook' }, {
      to: 'guest@example.test', subject: 'Reminder', text: 'Please reply.', replyTo: 'host@example.test',
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({ to: 'guest@example.test', reply_to: 'host@example.test' });
    expect(body).not.toHaveProperty('replyTo');
  } finally {
    vi.unstubAllEnvs();
  }
});
