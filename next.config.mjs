// Start with reporting only: Next's bootstrap scripts and inline card styling
// need an explicit policy design before the full candidate is enforced.
const reportOnlyCsp = [
  // Next's App Router emits inline bootstrap scripts whose hashes change on
  // every response, so no hash list can satisfy this directive and only a
  // per-request nonce could. Keep inline scripts permitted while reporting
  // violations of the remaining directives.
  "script-src 'self' 'unsafe-inline'",
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' https: data: blob:",
  "frame-src 'self' https://maps.google.com https://www.google.com",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "report-uri /api/security/csp-report",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: '/.well-known/security.txt', destination: '/api/security-disclosure' }];
  },
  async headers() {
    const production = process.env.NODE_ENV === 'production';
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          // Do not allow cross-origin executable scripts on the admin origin.
          // Next still uses inline bootstrap code until nonce/hash support ships.
          { key: 'Content-Security-Policy', value: production
            ? "frame-ancestors 'none'; script-src 'self' 'unsafe-inline'"
            : "frame-ancestors 'none'" },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' },
          ...(production ? [
            { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
            { key: 'Content-Security-Policy-Report-Only', value: reportOnlyCsp },
          ] : []),
        ],
      },
      // These URLs can contain reset tokens, personal RSVP links, or an
      // acceptance link retained in the sign-in destination.
      ...['/signin/:path*', '/reset/:path*', '/i/:path*', '/co-host/:path*'].map((source) => ({
        source,
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      })),
      ...['/admin/:path*', '/api/admin/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      })),
    ];
  },
  // Emits .next/standalone with the traced server and its dependencies, which is
  // what the Dockerfile runs. `next start` still works for the bare-metal deploy.
  output: 'standalone',
  experimental: {
    // `next build` forks one worker per CPU (up to four) to collect page data.
    // Hyperlift's build container only has room for the build itself, so the
    // forked workers were what got it killed at "Collecting page data ..." with
    // no error line. Every route is force-dynamic, so there is nothing to
    // prerender: one worker keeps peak memory to the main build plus a single
    // child instead of several.
    cpus: 1,
  },
};

export default nextConfig;
