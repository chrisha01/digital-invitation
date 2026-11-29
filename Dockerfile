# syntax=docker/dockerfile:1

# Hyperlift builds this file from the connected repo and then runs the container.
# Tell it the path `Dockerfile` (repo root). The port is Hyperlift's
# APPLICATION_PORT variable, default 8080, so nothing is EXPOSE'd or hard-coded:
# the CMD reads the variable.
#
# Configuration belongs in Hyperlift → Environment variables (DATABASE_URL,
# APP_URL, TRUST_PROXY, CRON_SECRET, RESEND_API_KEY, EMAIL_FROM, S3_*, STRIPE_*).
# No .env is baked into the image — .dockerignore keeps it out.
#
# Migrations are not run here: the final image only holds the built server. Run
# `npm run db:migrate` against Neon from your machine before the first deploy.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# ci, not install: the lockfile is the source of truth and must not drift.
RUN npm ci

FROM node:22-bookworm-slim AS builder
WORKDIR /app
# Bound every build process's heap. Without a cap V8 happily lets the build and
# its page-data workers each grow to several hundred MB, and the sum is what
# gets the builder killed mid-build (no error line: the kernel just kills it).
# The whole build passes locally with half this budget.
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=768
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Every route is force-dynamic, so the build never opens a database connection:
# no DATABASE_URL is needed at this stage. `public` is created afterwards
# because the runner copies it unconditionally and this repo has no such folder.
RUN npm run build && mkdir -p public

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8080
# Unprivileged user: nothing in the app writes to disk, so it needs no ownership.
RUN groupadd --system --gid 1001 nodejs \
 && useradd --system --uid 1001 --gid nodejs nextjs

# Standalone output carries the traced node_modules and its own server.js;
# static assets and public/ are served by it but live outside that folder.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs

# exec keeps node as PID 1 so the platform's stop signal reaches it; the
# APPLICATION_PORT indirection lets the port be changed in Hyperlift without a
# rebuild.
CMD ["sh", "-c", "export PORT=\"${APPLICATION_PORT:-8080}\"; exec node server.js"]
