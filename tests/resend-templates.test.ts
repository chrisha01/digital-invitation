import { afterEach, expect, it, vi } from 'vitest';
import { emailSubmissionUncertain, sendEmail } from '@/lib/email';

const setup = { provider: 'resend' as const, from: 'Gatherly <mail@example.test>' };
const message = {
  to: 'guest@example.test', replyTo: 'host@example.test', subject: 'Host subject',
  text: 'Plain-text fallback',
  template: { env: 'RESEND_TEMPLATE_EMAIL_CONFIRMATION' as const,
    variables: { CONFIRMATION_URL: 'https://withgatherly.com/verify?token=fixture&next=%2Fapp' } },
};

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('sends a configured alias with exact variables instead of rendered text', async () => {
  vi.stubEnv(message.template.env, ' gatherly-email-confirmation ');
  const fetchMock = vi.fn().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
  await sendEmail(setup, message);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    from: setup.from, to: [message.to], reply_to: message.replyTo, subject: message.subject,
    template: { id: 'gatherly-email-confirmation', variables: message.template.variables },
  });
});

it.each(['unconfigured', 'gateway'])('keeps rendered text for %s sends', async (mode) => {
  vi.stubEnv(message.template.env, mode === 'gateway' ? 'gatherly-email-confirmation' : ' ');
  vi.stubEnv('EMAIL_API_URL', 'https://gateway.example.test');
  const fetchMock = vi.fn().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
  await sendEmail({ ...setup, provider: mode === 'gateway' ? 'webhook' : 'resend' }, message);
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(body.text).toBe(message.text);
  expect(body).not.toHaveProperty('template');
});

it('does not leak provider response text or retry with plain text', async () => {
  vi.stubEnv(message.template.env, 'gatherly-email-confirmation');
  const fetchMock = vi.fn().mockResolvedValue(new Response('private link echo', { status: 422 }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(sendEmail(setup, message)).rejects.toMatchObject({
    message: 'Email delivery failed.', reason: 'rejected', status: 422,
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('keeps host content as text and emits only app-owned button HTML', async () => {
  const { guestUpdateEmail } = await import('@/lib/email-templates');
  vi.stubEnv('APP_URL', 'https://withgatherly.com');
  const message = guestUpdateEmail({ to: 'guest@example.test', subject: 'A & <B>', body: 'Hello <b>guest</b>\nLine two',
    link: 'https://withgatherly.com/i/invite?g=guest&t=fixture' });
  expect(message.subject).toBe('A & <B>');
  expect(message.template?.variables).toEqual({
    UPDATE_SUBJECT: 'A &amp; &lt;B&gt;', UPDATE_MESSAGE: 'Hello &lt;b&gt;guest&lt;/b&gt;\nLine two',
    INVITATION_BUTTON_HTML: expect.stringContaining('href="https://withgatherly.com/i/invite?g=guest&amp;t=fixture"'),
  });
  expect(guestUpdateEmail({ to: 'guest@example.test', subject: 'Update', body: 'No link' }).template?.variables.INVITATION_BUTTON_HTML).toBe('');
});

it('preserves the full message in plain text if a variable exceeds Resend’s limit', async () => {
  vi.stubEnv('RESEND_TEMPLATE_GUEST_UPDATE', 'gatherly-guest-update');
  const { guestUpdateEmail } = await import('@/lib/email-templates');
  const body = '<'.repeat(501);
  const fetchMock = vi.fn().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
  await sendEmail(setup, guestUpdateEmail({ to: 'guest@example.test', subject: 'Update', body }));
  const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(payload.text).toBe(body);
  expect(payload).not.toHaveProperty('template');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it.each(['transport', 'gateway timeout'])('classifies an ambiguous plain-text response: %s', async (failure) => {
  vi.stubEnv(message.template.env, '');
  const fetchMock = failure === 'transport'
    ? vi.fn().mockRejectedValue(new TypeError('Network connection ended'))
    : vi.fn().mockResolvedValue(new Response('provider payload', { status: 504 }));
  vi.stubGlobal('fetch', fetchMock);
  const send = sendEmail(setup, message);
  await expect(send).rejects.toMatchObject({ message: 'Email delivery failed.' });
  const error: unknown = await send.catch((error: unknown) => error);
  expect(emailSubmissionUncertain(error)).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
