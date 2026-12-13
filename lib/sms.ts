import type { Guest, TextAudience } from './types';
import { isConfirmedAttendee } from './rsvp-status';
import { localOutboxConfigured, writeLocalOutboxMessage } from './dev-outbox';

export type SmsProvider = 'twilio' | 'webhook' | 'local' | null;

export type SmsSetup = {
  provider: SmsProvider;
  from: string;
};

const TWILIO_KEYS = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER'];
const WEBHOOK_KEYS = ['SMS_API_URL', 'SMS_API_KEY', 'SMS_FROM'];

/**
 * Twilio when its three variables are set, otherwise a generic JSON gateway
 * (MessageBird, Plivo, Vonage, an internal service) behind SMS_API_URL.
 */
export function smsSetup(): SmsSetup {
  if (process.env.SMS_ENABLED !== 'true') return { provider: null, from: '' };
  if (process.env.NODE_ENV !== 'production' && localOutboxConfigured('sms')) {
    return { provider: 'local', from: process.env.SMS_FROM?.trim() || 'Gatherly Local' };
  }
  const twilioMissing = TWILIO_KEYS.filter((key) => !process.env[key]);
  if (!twilioMissing.length) {
    return { provider: 'twilio', from: process.env.TWILIO_FROM_NUMBER as string };
  }

  const webhookMissing = WEBHOOK_KEYS.filter((key) => !process.env[key]);
  if (!webhookMissing.length) {
    return { provider: 'webhook', from: process.env.SMS_FROM as string };
  }

  return { provider: null, from: '' };
}

/** Only guests with a number and explicit consent are ever texted. */
export function textRecipients(guests: Guest[], audience: TextAudience): Guest[] {
  return guests.filter((guest) => {
    if (!guest.phone || !guest.smsConsent) return false;
    if (audience === 'attending') return isConfirmedAttendee(guest);
    if (audience === 'pending') return guest.status === 'invited';
    return true;
  });
}

/** 160 characters per segment; good enough for a cost estimate. */
export function smsSegments(body: string): number {
  return Math.max(1, Math.ceil(body.length / 160));
}

export type SmsResult = {
  provider: Exclude<NonNullable<SmsProvider>, 'local'>;
} & (
  | { outcome: 'accepted'; providerId: string | null }
  | { outcome: 'rejected' | 'unknown'; reason: string }
);

export async function sendText(setup: SmsSetup, to: string, body: string): Promise<SmsResult> {
  const { provider, from } = setup;
  if (process.env.SMS_ENABLED !== 'true' || !provider) throw new Error('SMS is disabled.');

  if (provider === 'local') {
    await writeLocalOutboxMessage('sms', { to, from, text: body });
    // Local deliveries use the webhook ledger label, the closest supported
    // accounting provider value, while never contacting an external service.
    return { outcome: 'accepted', provider: 'webhook', providerId: null };
  }

  const twilio = provider === 'twilio';
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const url = twilio
    ? `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`
    : process.env.SMS_API_URL as string;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
      headers: twilio
        ? {
            authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
            'content-type': 'application/x-www-form-urlencoded',
          }
        : {
            authorization: `Bearer ${process.env.SMS_API_KEY}`,
            'content-type': 'application/json',
          },
      body: twilio
        ? new URLSearchParams({ To: to, From: from, Body: body }).toString()
        : JSON.stringify({ to, from, body }),
    });
  } catch {
    return { outcome: 'unknown', provider, reason: 'No confirmation from the SMS provider.' };
  }

  if (!res.ok) {
    // Only a definite provider rejection releases quota. Timeouts and server
    // errors may occur after upstream acceptance; never retry them blindly.
    const rejected = twilio && res.status >= 400 && res.status < 500 && res.status !== 408;
    return {
      outcome: rejected ? 'rejected' : 'unknown', provider,
      reason: `SMS provider replied HTTP ${res.status}.`,
    };
  }

  const payload = await res.json().catch(() => null);
  const id: unknown = twilio ? payload?.sid : payload?.id ?? payload?.messageId;
  const providerId = typeof id === 'string' && id.length > 0 && id.length <= 200 ? id : null;
  return { outcome: 'accepted', provider, providerId };
}
