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
    // no error line. Two workers still collect this app's routes quickly: every
    // route is force-dynamic, so there is nothing to prerender.
    cpus: 2,
  },
};

export default nextConfig;
