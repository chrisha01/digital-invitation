import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emailSetup, sendEmail } from '../lib/email';
import { readLocalOutbox } from '../lib/dev-outbox';
import { sendText, smsSetup } from '../lib/sms';

describe('local development message outbox', () => {
  const original = {
    nodeEnv: process.env.NODE_ENV,
    emailDir: process.env.LOCAL_EMAIL_OUTBOX_DIR,
    smsDir: process.env.LOCAL_SMS_OUTBOX_DIR,
    emailFrom: process.env.EMAIL_FROM,
    smsEnabled: process.env.SMS_ENABLED,
    twilioSid: process.env.TWILIO_ACCOUNT_SID,
    twilioToken: process.env.TWILIO_AUTH_TOKEN,
    twilioFrom: process.env.TWILIO_FROM_NUMBER,
  };
  let root: string | undefined;

  afterEach(async () => {
    if (root) await rm(root, { recursive: true, force: true });
    root = undefined;
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    vi.unstubAllEnvs();
    restore('LOCAL_EMAIL_OUTBOX_DIR', original.emailDir);
    restore('LOCAL_SMS_OUTBOX_DIR', original.smsDir);
    restore('EMAIL_FROM', original.emailFrom);
    restore('SMS_ENABLED', original.smsEnabled);
    restore('TWILIO_ACCOUNT_SID', original.twilioSid);
    restore('TWILIO_AUTH_TOKEN', original.twilioToken);
    restore('TWILIO_FROM_NUMBER', original.twilioFrom);
  });

  it('captures email and SMS locally without requiring provider credentials', async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'gatherly-local-outbox-'));
    vi.stubEnv('NODE_ENV', 'development');
    process.env.LOCAL_EMAIL_OUTBOX_DIR = path.join(root, 'email');
    process.env.LOCAL_SMS_OUTBOX_DIR = path.join(root, 'sms');
    process.env.EMAIL_FROM = 'Gatherly Local <hello@gatherly.test>';
    process.env.SMS_ENABLED = 'true';
    process.env.TWILIO_ACCOUNT_SID = '';
    process.env.TWILIO_AUTH_TOKEN = '';
    process.env.TWILIO_FROM_NUMBER = '';

    const email = emailSetup();
    const sms = smsSetup();
    expect(email.provider).toBe('local');
    expect(sms.provider).toBe('local');

    await sendEmail(email, { to: 'guest@example.test', subject: 'Invite', text: 'Local invitation link.' });
    const smsResult = await sendText(sms, '+15555550123', 'Local RSVP reminder.');

    expect(smsResult).toEqual({ outcome: 'accepted', provider: 'webhook', providerId: null });
    expect(await readLocalOutbox()).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'email', to: 'guest@example.test', subject: 'Invite' }),
      expect.objectContaining({ kind: 'sms', to: '+15555550123', text: 'Local RSVP reminder.' }),
    ]));
  });

  it('never selects the local provider in production', async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'gatherly-local-outbox-'));
    vi.stubEnv('NODE_ENV', 'production');
    process.env.LOCAL_EMAIL_OUTBOX_DIR = path.join(root, 'email');
    process.env.LOCAL_SMS_OUTBOX_DIR = path.join(root, 'sms');
    process.env.SMS_ENABLED = 'true';

    expect(emailSetup().provider).not.toBe('local');
    expect(smsSetup().provider).not.toBe('local');
  });
});
