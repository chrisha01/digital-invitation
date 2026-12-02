import { afterEach, expect, it, vi } from 'vitest';
// @ts-expect-error The Next config is a JavaScript entry point without declarations.
import nextConfig from '../next.config.mjs';

type Rules = { source: string; headers: { key: string; value: string }[] }[];
function bySource(rules: Rules, source: string) {
  return Object.fromEntries((rules.find((rule) => rule.source === source)?.headers ?? []).map(
    ({ key, value }) => [key.toLowerCase(), value],
  ));
}

afterEach(() => vi.unstubAllEnvs());

it('adds production browser defenses without enforcing the candidate CSP or disabling the scanner camera', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  const global = bySource(await nextConfig.headers?.() ?? [], '/:path*');
  expect(global).toMatchObject({
    'strict-transport-security': 'max-age=31536000',
    'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'content-security-policy': "frame-ancestors 'none'; script-src 'self' 'unsafe-inline'",
  });
  // Next's inline bootstrap cannot be nonced under a report-only header, so the
  // candidate matches the enforced script-src instead of reporting every page.
  expect(global['content-security-policy-report-only']).toContain("script-src 'self' 'unsafe-inline'");
  expect(global['permissions-policy']).toContain('camera=(self)');
  expect(nextConfig.poweredByHeader).toBe(false);
});

it('does not publish HSTS from the development server', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  const global = bySource(await nextConfig.headers?.() ?? [], '/:path*');
  expect(global['x-content-type-options']).toBe('nosniff');
  expect(global).not.toHaveProperty('strict-transport-security');
  expect(global).not.toHaveProperty('content-security-policy-report-only');
});

it('does not send referrers from reset, personal invitation or co-host link pages', async () => {
  const rules = await nextConfig.headers?.() ?? [];
  for (const source of ['/signin/:path*', '/reset/:path*', '/i/:path*', '/co-host/:path*']) {
    expect(bySource(rules, source)['referrer-policy'], source).toBe('no-referrer');
  }
});

it('routes the standard disclosure URL to a deployable application route', async () => {
  expect(await nextConfig.rewrites?.()).toContainEqual({
    source: '/.well-known/security.txt', destination: '/api/security-disclosure',
  });
});

it('keeps admin pages and endpoints out of caches, referrers and search', async () => {
  const rules = await nextConfig.headers?.() ?? [];
  for (const source of ['/admin/:path*', '/api/admin/:path*']) {
    expect(bySource(rules, source), source).toMatchObject({
      'cache-control': 'private, no-store, max-age=0',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex, nofollow',
    });
  }
});
