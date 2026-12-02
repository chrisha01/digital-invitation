import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLANS } from '@/lib/plans';
import { sendText, smsSetup } from '@/lib/sms';

function configureTwilio() {
  vi.stubEnv('TWILIO_ACCOUNT_SID', 'test-account');
  vi.stubEnv('TWILIO_AUTH_TOKEN', 'test-token');
  vi.stubEnv('TWILIO_FROM_NUMBER', '+15005550006');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('SMS operational opt-in', () => {
  it('does not enable even a configured provider without exact opt-in', () => {
    configureTwilio();
    for (const value of [undefined, 'false', '1', 'TRUE']) {
      vi.stubEnv('SMS_ENABLED', value);
      expect(smsSetup().provider).toBeNull();
    }
    vi.stubEnv('SMS_ENABLED', 'true');
    expect(smsSetup().provider).toBe('twilio');
  });

  it('reports a Twilio message ID as acceptance, not delivery', async () => {
    configureTwilio();
    vi.stubEnv('SMS_ENABLED', 'true');
    const fetchStub = vi.fn().mockResolvedValue(Response.json({ sid: 'SMtest', status: 'queued' }));
    vi.stubGlobal('fetch', fetchStub);
    await expect(sendText(smsSetup(), '+15005550006', 'Test only')).resolves.toEqual({
      outcome: 'accepted', provider: 'twilio', providerId: 'SMtest',
    });
    expect(fetchStub).toHaveBeenCalledOnce();
  });

  it('distinguishes rejection from an ambiguous upstream error', async () => {
    configureTwilio();
    vi.stubEnv('SMS_ENABLED', 'true');
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 400 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new Error('timeout')));
    for (const outcome of ['rejected', 'unknown', 'unknown']) {
      await expect(sendText(smsSetup(), '+15005550006', 'Test only')).resolves.toMatchObject({ outcome });
    }
  });
});

it('does not sell currently available SMS as part of a paid plan', () => {
  for (const plan of PLANS.filter(({ key }) => key !== 'note')) {
    expect(plan.features.find((feature) => feature.includes('texts a month'))).toMatch(/unavailable/i);
  }
});
