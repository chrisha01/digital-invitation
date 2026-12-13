import type { Guest, TextAudience } from './types';
import { isConfirmedAttendee } from './rsvp-status';
import { localOutboxConfigured, writeLocalOutboxMessage } from './dev-outbox';

export type EmailProvider = 'resend' | 'webhook' | 'local' | null;

export type EmailSetup = {
  provider: EmailProvider;
  from: string;
};

export type ResendTemplate = {
  env: `RESEND_TEMPLATE_${string}`;
  variables: Record<string, string>;
};

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  template?: ResendTemplate;
  /** where a reply should go; without it replies land on the shared sender */
  replyTo?: string;
};

const RESEND_KEYS = ['RESEND_API_KEY', 'EMAIL_FROM'];
const WEBHOOK_KEYS = ['EMAIL_API_URL', 'EMAIL_API_KEY', 'EMAIL_FROM'];

/**
 * Resend when its two variables are set, otherwise a generic JSON gateway
 * (Postmark, Mailgun, Plunk, an internal service) behind EMAIL_API_URL.
 *
 * Neither option is a mail server we run: the provider does the delivering and
 * a verified sender address does the authenticating, so nothing here touches
 * SPF, DKIM or port 25.
 */
export function emailSetup(): EmailSetup {
  if (process.env.NODE_ENV !== 'production' && localOutboxConfigured('email')) {
    return { provider: 'local', from: process.env.EMAIL_FROM?.trim() || 'Gatherly Local <hello@gatherly.test>' };
  }
  const resendMissing = RESEND_KEYS.filter((key) => !process.env[key]);
  if (!resendMissing.length) {
    return { provider: 'resend', from: process.env.EMAIL_FROM as string };
  }

  const webhookMissing = WEBHOOK_KEYS.filter((key) => !process.env[key]);
  if (!webhookMissing.length) {
    return { provider: 'webhook', from: process.env.EMAIL_FROM as string };
  }

  return { provider: null, from: '' };
}

/** Cheap shape check; a bounce is the provider's job to report. */
export function looksLikeEmail(value: string | undefined): value is string {
  return Boolean(value && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()));
}

/** Everyone with an address, narrowed by the audience the host picked. */
export function emailRecipients(guests: Guest[], audience: TextAudience): Guest[] {
  return guests.filter((guest) => {
    if (!looksLikeEmail(guest.email)) return false;
    if (audience === 'attending') return isConfirmedAttendee(guest);
    if (audience === 'pending') return guest.status === 'invited';
    return true;
  });
}

/** Recovery logs only this classification and the HTTP status, never provider text. */
export class EmailDeliveryError extends Error {
  constructor(readonly reason: 'timeout' | 'transport' | 'rejected', readonly status?: number) {
    super('Email delivery failed.');
  }
}

function uncertainEmailStatus(status: number): boolean {
  return status === 408 || status >= 500;
}

/** A timed-out or interrupted submission may already have reached the provider. */
export function emailSubmissionUncertain(error: unknown): boolean {
  return error instanceof EmailDeliveryError &&
    (error.reason !== 'rejected' || uncertainEmailStatus(error.status ?? 0));
}

export async function sendEmail(
  setup: EmailSetup,
  email: OutgoingEmail,
  options?: { timeoutMs: number },
): Promise<void> {
  if (!setup.provider) throw new Error('No email provider configured.');

  if (setup.provider === 'local') {
    await writeLocalOutboxMessage('email', {
      to: email.to,
      from: setup.from,
      subject: email.subject,
      text: email.text,
    });
    return;
  }

  const resend = setup.provider === 'resend';
  const endpoint = resend ? 'https://api.resend.com/emails' : process.env.EMAIL_API_URL as string;
  const apiKey = resend ? process.env.RESEND_API_KEY : process.env.EMAIL_API_KEY;
  const templateId = resend && email.template ? process.env[email.template.env]?.trim() : undefined;
  // Resend caps string substitutions at 2,000 characters. Preserve the full
  // message in the rendered path instead of truncating or retrying a send.
  const template = templateId && email.template && Object.values(email.template.variables).every((value) => value.length <= 2000)
    ? { id: templateId, variables: email.template.variables }
    : undefined;
  const signal = options || template ? AbortSignal.timeout(options?.timeoutMs ?? 10_000) : undefined;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: setup.from,
        to: resend ? [email.to] : email.to,
        subject: email.subject,
        ...(template ? { template } : { text: email.text }),
        ...(email.replyTo ? { reply_to: email.replyTo } : {}),
      }),
      ...(signal ? { signal, redirect: 'error' as const } : {}),
    });
  } catch {
    throw new EmailDeliveryError(signal?.aborted ? 'timeout' : 'transport');
  }

  if (signal || uncertainEmailStatus(res.status)) {
    // Timed sends and uncertain responses need only the status. Avoid hanging on a response
    // body or propagating any recipient, message text, or credentials in it.
    void res.body?.cancel().catch(() => {});
    if (!res.ok) throw new EmailDeliveryError('rejected', res.status);
  } else if (!res.ok) {
    throw new Error(`${resend ? 'Resend' : 'Email gateway'} replied ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}
