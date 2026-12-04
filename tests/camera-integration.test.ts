import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cameraServiceOrigin, createCameraTicket } from '../lib/camera-integration';

const secret = 'camera-integration-test-secret-0123456789';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('camera integration handoff', () => {
  it('signs a short-lived ticket with only the event context', () => {
    vi.stubEnv('CAMERA_INTEGRATION_SECRET', secret);
    const ticket = createCameraTicket({
      id: 'inv_test',
      title: 'The event',
      event: { title: 'Summer gathering', startsAt: '2027-06-10T18:00:00.000Z' },
    });
    const [payload, signature] = ticket.split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const expected = createHmac('sha256', secret).update(payload).digest('base64url');

    expect(signature).toBe(expected);
    expect(claims).toMatchObject({
      iss: 'gatherly',
      aud: 'gatherly-camera',
      invitationId: 'inv_test',
      title: 'Summer gathering',
      startsAt: '2027-06-10T18:00:00.000Z',
    });
    expect(claims.expiresAt - claims.issuedAt).toBe(120);
    expect(ticket).not.toContain(secret);
  });

  it('uses only an HTTPS origin for the companion in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('CAMERA_PUBLIC_URL', 'https://moments.example.test/');

    expect(cameraServiceOrigin()).toBe('https://moments.example.test');
  });

  it('rejects insecure production origins', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('CAMERA_PUBLIC_URL', 'http://moments.example.test');

    expect(() => cameraServiceOrigin()).toThrow('CAMERA_PUBLIC_URL must be an HTTPS origin in production.');
  });
});
