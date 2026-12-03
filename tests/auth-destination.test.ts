import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import SignInPage from '@/app/signin/page';
import ResetPage from '@/app/reset/page';
import { POST as requestReset } from '@/app/api/auth/reset/request/route';
import { currentUser } from '@/lib/auth';
import { emailSetup, sendEmail } from '@/lib/email';

const redirect = vi.hoisted(() => vi.fn((target: string): never => { throw new Error(target); }));
vi.mock('next/navigation', () => ({ redirect, useRouter: () => ({}) }));
vi.mock('@/lib/auth', () => ({
  currentUser: vi.fn(async () => ({ id: 'host' })),
  createResetToken: vi.fn(async () => 'local-test-token'),
}));
vi.mock('@/lib/email', () => ({ emailSetup: vi.fn(), sendEmail: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({
  rateGate: async () => ({ ok: true, applyCookie: (response: Response) => response }),
}));

const signIn = (next?: string | string[]) => SignInPage({ searchParams: Promise.resolve({ next }) });
const resetRequest = (next?: unknown) => new Request('https://untrusted.example.invalid/api/auth/reset/request', {
  method: 'POST',
  headers: { origin: 'https://other-untrusted.example.invalid' },
  body: JSON.stringify({ email: 'host@example.invalid', next }),
});

describe('post-auth destinations', () => {
  it.each([undefined, '/', '/signin', '/reset', '/api/auth/signout', 'https://elsewhere.example.invalid', '//elsewhere.example.invalid', '/\\elsewhere.example.invalid', '/%5Celsewhere.example.invalid', '/app/../signin', '/app\t/account', ['/create', '/app/account']])(
    'sends an authenticated visitor to the dashboard rather than an invalid or generic target (%j)',
    async (next) => { await expect(signIn(next)).rejects.toThrow(/^\/app$/); },
  );

  it.each(['/create', '/create?design=gilded-arch', '/create?id=inv_123', '/app/i/inv_123', '/app/account', '/app/checkout/letter', '/app/checkout/suite', '/host/inv_123/checkin/report'])('preserves the task destination %s', async (next) => {
    await expect(signIn(next)).rejects.toThrow(new Error(next));
  });

  it('keeps the plan destination in the forgot-password link', async () => {
    vi.mocked(currentUser).mockResolvedValueOnce(null);
    const html = renderToStaticMarkup(await signIn('/app/checkout/letter'));
    expect(html).toContain('Sign in to continue to Letter checkout');
    expect(html).toContain('href="/reset?next=%2Fapp%2Fcheckout%2Fletter"');
  });

  it('keeps the selected design in the back-to-sign-in link', async () => {
    vi.mocked(emailSetup).mockReturnValueOnce({ provider: null, from: '' });
    const html = renderToStaticMarkup(await ResetPage({ searchParams: Promise.resolve({ next: '/create?design=gilded-arch' }) }));
    expect(html).toContain('href="/signin?next=%2Fcreate%3Fdesign%3Dgilded-arch"');
  });

  it('uses the configured origin in recovery email while preserving the task', async () => {
    vi.stubEnv('APP_URL', 'https://configured.example.invalid/');
    vi.mocked(emailSetup).mockReturnValueOnce({ provider: 'resend', from: 'gatherly@example.invalid' });
    try {
      const response = await requestReset(resetRequest('/create?design=gilded-arch'));
      expect(await response.json()).toEqual({ ok: true });
      const link = 'https://configured.example.invalid/reset?token=local-test-token&next=%2Fcreate%3Fdesign%3Dgilded-arch';
      const email = vi.mocked(sendEmail).mock.lastCall?.[1];
      expect(email?.text).toContain(link);
      expect(email?.template).toEqual({ env: 'RESEND_TEMPLATE_PASSWORD_RESET', variables: { RESET_URL: link } });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('does not reveal an account or send a token if the configured origin is malformed', async () => {
    vi.stubEnv('APP_URL', 'not-a-url');
    vi.mocked(emailSetup).mockReturnValueOnce({ provider: 'resend', from: 'gatherly@example.invalid' });
    vi.mocked(sendEmail).mockClear();
    try {
      const response = await requestReset(resetRequest());
      expect(await response.json()).toEqual({ ok: true });
      expect(sendEmail).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('describes the selected-design signup as a continuation, not an automatic editor launch', async () => {
    vi.mocked(currentUser).mockResolvedValueOnce(null);
    const html = renderToStaticMarkup(await signIn('/create?design=gilded-arch'));
    expect(html).toContain('Make an account to continue with your invitation.');
    expect(html).not.toContain('the editor opens');
  });

  it('does not put an invalid destination into the emailed reset link', async () => {
    vi.mocked(emailSetup).mockReturnValueOnce({ provider: 'resend', from: 'gatherly@example.invalid' });
    vi.stubEnv('APP_URL', 'https://configured.example.invalid');
    try {
      const response = await requestReset(resetRequest('//elsewhere.example.invalid'));
      expect(await response.json()).toEqual({ ok: true });
      const link = vi.mocked(sendEmail).mock.lastCall?.[1].text.split('\n')[3];
      expect(link).toBe('https://configured.example.invalid/reset?token=local-test-token');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
