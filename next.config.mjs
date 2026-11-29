/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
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
