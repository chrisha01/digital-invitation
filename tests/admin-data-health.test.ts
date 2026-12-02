import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ connect: vi.fn(), query: vi.fn(), release: vi.fn() }));
vi.mock('@/lib/db', () => ({ getPool: () => ({ connect: db.connect }) }));

import { getAdminOverview } from '@/lib/admin-data';

beforeEach(() => {
  vi.resetAllMocks();
  db.connect.mockResolvedValue(db);
  for (const name of ['EMAIL_FROM', 'EMAIL_API_URL', 'EMAIL_API_KEY', 'RESEND_API_KEY', 'POLAR_ACCESS_TOKEN',
    'POLAR_SERVER', 'POLAR_ORGANIZATION_ID', 'POLAR_PRODUCT_LETTER', 'POLAR_PRODUCT_SUITE', 'POLAR_API_BASE',
    'POLAR_WEBHOOK_SECRET', 'SMS_ENABLED', 'SMS_API_URL', 'SMS_API_KEY', 'SMS_FROM', 'TWILIO_ACCOUNT_SID',
    'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER']) vi.stubEnv(name, undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it('reports configuration booleans without sending a probe or exposing config on outage', async () => {
  db.connect.mockRejectedValue(new Error('private connection detail'));
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  for (const [name, value] of Object.entries({
    EMAIL_FROM: 'secret@example.test', RESEND_API_KEY: 'email-private',
    SMS_ENABLED: 'true', SMS_API_URL: 'https://sms.example.test', SMS_API_KEY: 'sms-private', SMS_FROM: '+10000',
    POLAR_SERVER: 'sandbox', POLAR_ACCESS_TOKEN: 'polar-private', POLAR_WEBHOOK_SECRET: 'webhook-private',
    POLAR_ORGANIZATION_ID: '00000000-0000-4000-8000-000000000001', POLAR_PRODUCT_LETTER: '00000000-0000-4000-8000-000000000002',
    POLAR_PRODUCT_SUITE: '00000000-0000-4000-8000-000000000003',
  })) vi.stubEnv(name, value);
  expect(await getAdminOverview()).toEqual({
    counts: { accounts: 0, invitations: 0, rsvps: 0 }, billing: { unresolved: 0, creationUncertain: 0 },
    health: { database: 'down', schema: 'unknown', emailConfigured: true, polarConfigured: true, smsConfigured: true },
    totalsAvailable: false,
  });
  expect(fetch).not.toHaveBeenCalled();
});

it('discards a connection when a query exceeds the overview deadline', async () => {
  vi.useFakeTimers();
  db.query.mockReturnValue(new Promise(() => {}));
  const request = getAdminOverview();
  await vi.advanceTimersByTimeAsync(4_000);
  expect(await request).toMatchObject({ health: { database: 'down', schema: 'unknown' }, totalsAvailable: false });
  expect(db.release).toHaveBeenCalledWith(true);
});
