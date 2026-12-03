import { createVerifyToken, revokeVerifyToken } from './auth';
import { DEFAULT_AUTH_DESTINATION } from './auth-destination';
import { EmailDeliveryError, type EmailSetup, sendEmail } from './email';

const DELIVERY_TIMEOUT_MS = 5_000;

export function verificationLink(origin: URL, token: string, next?: string): URL {
  const link = new URL('/verify', origin.origin);
  link.searchParams.set('token', token);
  if (next && next !== DEFAULT_AUTH_DESTINATION) link.searchParams.set('next', next);
  return link;
}

/**
 * Mints and emails a confirmation link. `none` means there is nothing to confirm
 * (an unknown or already confirmed address), so the caller says nothing either.
 */
export async function sendVerification(
  setup: EmailSetup,
  origin: URL,
  email: string,
  next: string,
): Promise<'sent' | 'failed' | 'none'> {
  const created = await createVerifyToken(email);
  if (!created) return 'none';

  const link = verificationLink(origin, created.token, next);
  if (process.env.NODE_ENV !== 'production') {
    // No inbox on a development machine; the link is the only way through.
    console.info('email_verification_link_development', link.href);
  }

  try {
    await sendEmail(
      setup,
      {
        to: email.trim().toLowerCase(),
        subject: 'Confirm your Gatherly email',
        template: { env: 'RESEND_TEMPLATE_EMAIL_CONFIRMATION', variables: { CONFIRMATION_URL: link.href } },
        text: [
          `Hi ${created.name},`,
          '',
          'Confirm this address to finish setting up Gatherly. The link works once',
          'and expires in 24 hours:',
          link.href,
          '',
          'If you did not create an account, ignore this message and nothing happens.',
        ].join('\n'),
      },
      { timeoutMs: DELIVERY_TIMEOUT_MS },
    );
    return 'sent';
  } catch (error) {
    const reason = error instanceof EmailDeliveryError ? error.reason : 'transport';
    const status = error instanceof EmailDeliveryError ? error.status : undefined;
    console.warn('email_verification_failed', { reason, ...(status === undefined ? {} : { status }) });
    // A timeout or connection failure is ambiguous: the provider may have
    // accepted the message before the connection failed, so leave its link
    // usable rather than quietly invalidating an email that does arrive.
    if (reason === 'rejected') {
      try {
        await revokeVerifyToken(email, created.token);
      } catch {
        console.warn('email_verification_failed', { reason: 'token_cleanup_failed' });
      }
    }
    return 'failed';
  }
}
