import { createSign, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyGoogleIdToken } from '@/lib/google';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const { n, e } = publicKey.export({ format: 'jwk' }) as { n: string; e: string };
const jwks = { keys: [{ kid: 'test-key', kty: 'RSA', n, e }] };

const CLIENT_ID = 'client-id.apps.googleusercontent.com';
const NOW = 1_700_000_000_000;

type Claims = Record<string, unknown>;

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

function idToken(
  claims: Claims,
  header: Record<string, unknown> = { alg: 'RS256', kid: 'test-key', typ: 'JWT' },
  key = privateKey,
) {
  const unsigned = `${encode(header)}.${encode(claims)}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(key).toString('base64url');
  return `${unsigned}.${signature}`;
}

function claims(overrides: Claims = {}): Claims {
  return {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: 'google-sub-1',
    email: 'Ann@Example.com',
    email_verified: true,
    name: 'Ann Example',
    iat: NOW / 1000 - 60,
    exp: NOW / 1000 + 300,
    ...overrides,
  };
}

const verify = (token: string) => verifyGoogleIdToken(token, { clientId: CLIENT_ID, jwks, now: NOW });

describe('Google ID tokens', () => {
  it('returns the confirmed profile from a signed token', () => {
    expect(verify(idToken(claims()))).toEqual({
      sub: 'google-sub-1',
      email: 'ann@example.com',
      name: 'Ann Example',
    });
  });

  it('falls back to the address for a display name', () => {
    expect(verify(idToken(claims({ name: '  ' })))?.name).toBe('ann');
  });

  it('refuses a token signed by another key', () => {
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    expect(verify(idToken(claims(), undefined, other))).toBeNull();
  });

  it('refuses a tampered payload', () => {
    const [header, , signature] = idToken(claims()).split('.');
    expect(verify(`${header}.${encode(claims({ sub: 'attacker' }))}.${signature}`)).toBeNull();
  });

  it('refuses an unsigned token', () => {
    const unsignedHeader = encode({ alg: 'none', kid: 'test-key' });
    expect(verify(`${unsignedHeader}.${encode(claims())}.`)).toBeNull();
  });

  it('refuses an unknown key id', () => {
    expect(verify(idToken(claims(), { alg: 'RS256', kid: 'other-key' }))).toBeNull();
  });

  it('refuses another audience, issuer, or expiry', () => {
    expect(verify(idToken(claims({ aud: 'someone-else' })))).toBeNull();
    expect(verify(idToken(claims({ iss: 'https://evil.example' })))).toBeNull();
    expect(verify(idToken(claims({ exp: NOW / 1000 })))).toBeNull();
  });

  it('refuses an address Google has not verified', () => {
    expect(verify(idToken(claims({ email_verified: false })))).toBeNull();
    expect(verify(idToken(claims({ email_verified: undefined })))).toBeNull();
  });

  it('refuses a missing address or subject', () => {
    expect(verify(idToken(claims({ email: undefined })))).toBeNull();
    expect(verify(idToken(claims({ sub: '' })))).toBeNull();
  });
});
