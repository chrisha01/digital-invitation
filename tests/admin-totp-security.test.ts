import { describe, expect, it } from 'vitest';
import { matchingTotpStep, totpAtStep, parseAdminTotpSecrets } from '@/lib/admin-totp';
import { safeAuthDestination } from '@/lib/auth-destination';

// Published sample key from RFC 6238 Appendix B. Never use it for an operator.
const SAMPLE = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const sampleBytes = Buffer.from('12345678901234567890');

describe('operator TOTP and sign-in continuation', () => {
  it.each([[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'],
    [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']])(
    'matches RFC 6238 SHA-1 vector at epoch second %s', (epoch, code) => {
      const step = Math.floor(epoch / 30);
      expect(totpAtStep(sampleBytes, step, 8)).toBe(code);
      expect(totpAtStep(sampleBytes, step)).toBe(code.slice(2));
    },
  );

  it('allows one step of clock skew and rejects codes outside it or of the wrong shape', () => {
    const step = 1234;
    const code = totpAtStep(sampleBytes, step);
    for (const current of [step - 1, step, step + 1]) expect(matchingTotpStep(sampleBytes, code, current)).toBe(step);
    expect(matchingTotpStep(sampleBytes, code, step + 2)).toBeNull();
    expect(matchingTotpStep(sampleBytes, `${code}\n`, step)).toBeNull();
  });

  it('requires an explicit nonempty account-ID map with unique canonical secrets', () => {
    expect(parseAdminTotpSecrets(JSON.stringify({ user_fixture: SAMPLE }))?.get('user_fixture')).toEqual(sampleBytes);
    for (const raw of [undefined, '', '{}', '{', '[]', JSON.stringify({ 'operator@example.test': SAMPLE }),
      JSON.stringify({ user_fixture: 'MZXW6' }), JSON.stringify({ user_fixture: 42 }),
      JSON.stringify({ user_fixture: SAMPLE, user_other: SAMPLE }),
      `{"user_fixture":"${SAMPLE}","user_fixture":"${SAMPLE}"}`,
      JSON.stringify({ user_fixture: `${SAMPLE}B` }), JSON.stringify({ user_fixture: `${SAMPLE}=` })]) {
      expect(parseAdminTotpSecrets(raw)).toBeNull();
    }
  });

  it('preserves only the exact admin root as an authentication continuation', () => {
    expect(safeAuthDestination('/admin')).toBe('/admin');
    for (const value of ['/admin/', '/admin/unlock', '/admin?x=1', '/admin#x', '/%61dmin', '//admin', '/admin\n']) {
      expect(safeAuthDestination(value)).toBeUndefined();
    }
  });
});
