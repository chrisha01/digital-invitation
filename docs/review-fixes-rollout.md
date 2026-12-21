# Review fixes rollout

The shared request limiter requires `0030_shared_rate_limits.sql`. Apply pending migrations to the intended database before starting the updated web application. The limiter denies requests if its database table is unavailable.

Run `npm run db:migrate` in the deployment environment after confirming its database target. The command applies all pending migrations, so review the migration list and take the usual backup first. Check the application health endpoint after deployment.

Restart the Gatherly Moments service to pick up upload protections. Its limits and proxy considerations are documented in `camera-service/README.md`.

New email confirmations now ask the recipient to choose a password. This invalidates any password or sessions previously associated with the unverified signup. Existing verified accounts are unaffected. Review suspicious historical accounts separately.

The browser policy remains report-only for additional CSP directives. Review directive reports before enforcing a stricter policy. Inline Next.js bootstrap scripts still require a nonce or another compatible strategy for stricter script enforcement.
