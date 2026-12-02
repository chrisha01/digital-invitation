import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/security-disclosure/route';

beforeEach(() => {
  vi.setSystemTime(new Date('2026-12-02T10:00:00Z'));
  vi.stubEnv('SECURITY_CONTACT_EMAIL', 'security+reports@example.test');
  vi.stubEnv('SECURITY_CONTACT_EXPIRES', '2027-03-01');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

it('publishes only the configured reporting mailbox and a machine-readable expiry', async () => {
  const response = GET();
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.text()).toBe('Contact: mailto:security%2Breports@example.test\nExpires: 2027-03-01T00:00:00Z\n');
});

it.each([
  ['SECURITY_CONTACT_EMAIL', undefined],
  ['SECURITY_CONTACT_EMAIL', 'security@example.test\nPolicy: https://fake.example.test'],
  ['SECURITY_CONTACT_EMAIL', 'security@example.test?subject=unapproved'],
  ['SECURITY_CONTACT_EMAIL', 'security@-example.test'],
  ['SECURITY_CONTACT_EXPIRES', undefined],
  ['SECURITY_CONTACT_EXPIRES', '2027-02-31'],
  ['SECURITY_CONTACT_EXPIRES', '2026-12-02'],
] as const)('does not advertise a malformed, missing or expired reporting contact (%s)', async (name, value) => {
  vi.stubEnv(name, value);
  const response = GET();
  expect(response.status).toBe(404);
  expect(await response.text()).not.toContain('Contact:');
});
