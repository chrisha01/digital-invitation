# Gatherly on cPanel (Linux / Passenger)

## Build outside the host

- Use Node 22, npm and Python 3 on the packaging machine. From the intended
  checkout run `npm run deploy -- --app-url https://withgatherly.com`.
  Use the intended public origin; it can be compiled into metadata. The packer
  builds a fresh allowlisted copy of the current files, including uncommitted app
  changes, and prints its input digest. Use an approved clean release checkout
  for a release; a working-tree ZIP is not proof of a reviewed revision.
  Update `app/api/health/required-migrations.json` when adding SQL; the packer
  rejects a mismatch.
- The ZIP is prebuilt: no `.env`, dependency tree or host-native dependency
  binaries are shipped. Do not run `next build` on the host.

## BayadGate cutover: complete before moving traffic

BayadGate accepts PHP amounts to two decimal places. Configure the merchant ID,
matching sandbox or live secret, and public HTTPS app origin in the managed app
environment. Keep secrets out of the ZIP and logs. Register the BayadGate
callback URL in the merchant dashboard and verify a sandbox payment before
enabling live checkout. Confirm plan prices before enabling payments.

- `BAYADGATE_CHECKOUT_ENABLED=1` enables new checkout requests.
- `BAYADGATE_MODE=sandbox` or `live` selects the matching merchant environment.
- `BAYADGATE_MERCHANT_ID` and `BAYADGATE_SECRET_KEY` come from the merchant
  dashboard for that environment. Never share the secret in chat.
- `APP_URL` must match the public HTTPS origin.
- Register `https://withgatherly.com/api/bayadgate/callback` as the live callback.
  Use a publicly reachable HTTPS staging callback and an isolated staging
  database for sandbox verification. Sandbox payments can grant plans in the
  connected database. Sandbox mode is blocked on the production domain.

Retain the legacy Polar webhook and its configuration until all old payments
have been reconciled. Existing Polar receipts remain in their original currency.

## Legacy Polar reconciliation

New checkout sessions require a local reservation. Sessions created by an older
release can still take payment but cannot be fulfilled automatically by this
build. If paid checkout was ever enabled on the old deployment:

1. Stop new legacy checkouts (block `POST /api/checkout` at the edge or put the
   legacy app in an equivalent checkout maintenance mode). Keep its webhook and
   payment-return paths available while outstanding sessions settle.
2. In Polar, verify that every previously issued checkout is terminal or can no
   longer accept payment. Reconcile completed orders against Gatherly's purchase
   records and resolve missing entitlements or refunds before switching. If
   that reconciliation is incomplete, do not switch the webhook or route traffic
   to this release. Disabling checkout in the new build does not close old links.
3. Keep `POLAR_CHECKOUT_ENABLED=0` for new checkouts. Retain the legacy Polar
   configuration and webhook until reconciliation is complete.

## Stage and migrate before routing traffic

1. Confirm that the account can run a persistent Node 22 app via Passenger,
   install npm production dependencies, bind the app at the domain root, and
   reach PostgreSQL. Extract `gatherly-app.zip` into a **new** private app root
   outside `public_html`; don't overlay a prior app. Preserve `.next/`.
2. Activate the host's Node 22 environment for this app in a shell, `cd` into
   that root, and run `npm ci --omit=dev`. This chooses Linux-native optional
   packages using the bundled lockfile. Confirm the shell and managed app both
   run Node 22; do not reuse a dependency folder from Windows or an old release.
3. Set `NODE_ENV=production`, `APP_URL` (same public origin), and `DATABASE_URL`
   in the managed app environment. Configure private integration values only
   for features you enable. Use the trusted-proxy setting only after confirming
   the host supplies trustworthy forwarded client addresses. Never put secrets
   in the ZIP or under the public document root.

### Required environment values

The app boots without these, but each feature refuses to run until its own are
present, so a missing value looks like a broken page rather than a config error.

- Core: `NODE_ENV=production`, `APP_URL` (the public origin, used for absolute
  links and origin checks), `DATABASE_URL`.
- Email confirmation and password reset — `RESEND_API_KEY` and `EMAIL_FROM` (or
  the `EMAIL_API_URL`, `EMAIL_API_KEY`, `EMAIL_FROM` gateway triple). Sign-up
  emails a one-time confirmation link and nothing signs in until it is opened;
  with no provider configured, sign-up marks the address confirmed so a fresh
  install is still usable.
- Google sign-in — `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from a Google
  OAuth client whose authorised redirect URI is exactly
  `${APP_URL}/api/auth/google/callback`. With either unset the button is hidden
  and the routes refuse.
- Paid checkout — configure BayadGate as described in the cutover section.
  Legacy Polar settings are needed only while reconciling old Polar payments.
- `/admin` — `ADMIN_TOTP_SECRETS`, a JSON object of operator user UUID to Base32
  shared secret. With it unset, every `/admin` request is a `404` by design.
  Get operator UUIDs from `select id, email from users;`.

4. Confirm backups (including a restore procedure) and pause incompatible old
   app writers before migration. On a managed Node.js app, `DATABASE_URL` lives
   in the panel's environment variables, so the shell does not see it and there
   is no `.env` to load. Pass the **same database's** value to the migrator
   directly; `read -s` keeps it off the screen and out of shell history:

   ```bash
   read -rsp 'DATABASE_URL: ' DATABASE_URL; echo
   DATABASE_URL="$DATABASE_URL" node scripts/db-migrate.mjs
   unset DATABASE_URL
   ```

   Review all pending SQL first. The migrator picks the same driver as the runtime
   (`@neondatabase/serverless` over WebSocket on port 443 for a `.neon.tech`
   host, `pg` over TCP otherwise), so shared hosts that block outbound 5432 can
   still migrate their Neon database. A re-run reports `already applied` and
   writes nothing.
5. Register the private app root, with **`app.js`** as Passenger's startup file
   (it loads the prebuilt `server.js`). For a direct process use `node app.js`,
   not `npm start`. Leave listener selection to Passenger; do not set a fixed
   `PORT`. `BIND_HOST` is only needed for a direct process requiring a different
   bind address (default `127.0.0.1`). Restart through the panel.

### Rewrite legacy invitation image URLs

The app can serve existing direct R2 image links through `/api/images/` while
`S3_PUBLIC_BASE_URL` remains configured. To persist the rewrite and later remove
that compatibility setting, run this from a trusted full repository checkout
with `DATABASE_URL` and the old `S3_PUBLIC_BASE_URL` set in its protected
environment. The migration script is not included in the prebuilt runtime ZIP.

```bash
npm run db:rewrite-image-urls -- --dry-run
# Back up the database and review the counts and sample invitation IDs.
npm run db:rewrite-image-urls -- --apply
```

Dry-run is the default. The script rewrites only matching invitation image
keys, updates each changed invitation's `updatedAt` timestamp, and leaves the
objects in R2 untouched. Keep `S3_PUBLIC_BASE_URL` configured until a later
dry-run reports zero matching slots. The app's R2 key needs ListBucket on the
`invitations/` prefix, plus PutObject, GetObject, and DeleteObject for those
objects.

### Verified co-host migration

Migration `0009_verified_co_hosts.sql` removes legacy email-only co-host grants.
Before migrating, retain any contact list needed for re-inviting securely, and
prevent older app instances from writing grants during the cutover. Owners and
guest RSVP links remain usable; existing co-hosts need a fresh emailed invite.
Before rollout, verify a test recipient can accept and a former co-host cannot
manage the invitation without an accepted grant. Ensure outgoing email is
configured and redact `/co-host/*` and auth continuation URLs from access and
support logs.

## Verify before promotion

- Require HTTPS `GET /api/health` to return `200` with `status: ok`,
  `database: up` and `schema: current`. A `503` with `reason: schema` means the
  DB is reachable but lacks one or more required filenames in `schema_migrations`.
  Check that the migration ran against the actual app DB; never insert ledger
  rows to bypass the gate. `reason: unset`, `auth`, `timeout`, `dns`, `refused`,
  `ssl`, or `error` are redacted connection or query diagnostics.
- Load `/`, check a `/_next/static/` asset referenced by the page, and exercise
  a staging invitation flow. Verify routing, HTTPS headers and real integrations
  on the intended host; a local ZIP smoke doesn't prove Passenger or DB egress.
- If verification fails, keep traffic off the new release. Repointing to old
  code is safe only if the migrated DB is backward compatible; otherwise use
  the documented database recovery procedure.

## Browser protections and disclosure

On the staging host, check that the public HTTPS responses include HSTS,
`X-Content-Type-Options`, and anti-framing headers. `/signin`, `/reset`, `/i/`,
and `/co-host/` should use `Referrer-Policy: no-referrer`. Avoid duplicate or
contradictory policies in Passenger, Apache, or a CDN. Confirm the domain is
permanently HTTPS-only before releasing HSTS; this build does not request
preloading or opt subdomains in.

The full Content Security Policy is report-only. The enforced production
policy blocks framing and cross-origin scripts, but currently permits the
framework’s inline bootstrap code. Review candidate violations on staging, including the home demo,
editor, invitation photos and fonts, phone QR camera, and BayadGate sandbox checkout.
Next's inline bootstrap requires a reviewed nonce/hash strategy before the full
policy is enforced. No remote violation collector is configured; check browser
console output on staging. Keep any future collector from retaining secrets in
URL query strings.

For `withgatherly.com`, set these values in the managed app environment:

```dotenv
SECURITY_CONTACT_EMAIL=security@withgatherly.com
SECURITY_CONTACT_EXPIRES=2027-06-02
```

Use that address only once it is provisioned and monitored. The expiration is
midnight UTC on the stated date; if deploying later, choose a new future
`YYYY-MM-DD` and set a renewal reminder. Verify `/.well-known/security.txt`
returns plain text with `Contact: mailto:security@withgatherly.com` and the
intended `Expires`. Without valid values it returns 404. The outer web server
must pass this path to Next rather than answering with its own `.well-known`
fallback.


### Optional Resend templates

Keep the existing `RESEND_API_KEY` and verified `EMAIL_FROM`. After deploying,
set any of the following in the cPanel Node.js application's environment and
restart it. Each value must be a published template ID or alias in the same
Resend account. Leaving a setting blank keeps the existing plain-text send;
a generic email gateway always uses plain text. Messages that exceed Resend's
2,000-character limit for any template variable also use plain text, without
truncation. Link-bearing updates and reminders use the canonical `APP_URL`.
If a guest update times out or its submission is otherwise uncertain,
check Resend before manually sending it again; it is not included in app retries.

| Environment variable | Published alias |
| --- | --- |
| `RESEND_TEMPLATE_EMAIL_CONFIRMATION` | `gatherly-email-confirmation` |
| `RESEND_TEMPLATE_PASSWORD_RESET` | `gatherly-password-reset` |
| `RESEND_TEMPLATE_CO_HOST` | `gatherly-co-host-invitation` |
| `RESEND_TEMPLATE_GUEST_UPDATE` | `gatherly-guest-update` |
| `RESEND_TEMPLATE_RSVP_REMINDER` | `gatherly-rsvp-reminder` |

Before enabling each setting, confirm that the published template does not set
its own Reply-To default, uses the supplied link variables, and renders optional
content correctly. In Guest Update, render escaped host copy as text (preserve
line breaks), and render `INVITATION_BUTTON_HTML` as app-generated markup with no
fallback button. In RSVP Reminder, leave the `REPLY_TO_NOTE` fallback empty.
Use an inbox and account you control to verify each live send, links, and replies.
To roll back one flow, clear only its template setting and restart the app.
