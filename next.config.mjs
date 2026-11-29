/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emits .next/standalone with the traced server and its dependencies, which is
  // what the Dockerfile runs. `next start` still works for the bare-metal deploy.
  output: 'standalone',
};

export default nextConfig;
