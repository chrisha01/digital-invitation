# Gatherly

An online-invitation studio: design a card, dress the envelope, publish a guest page, collect RSVPs.
Gatherly Moments is a separate companion service for private, guest-contributed event photos.
Built as an original implementation of the paper-stationery workflow — no third-party artwork, code
or copy.

Full functional spec, business rules and known limitations: **[REQUIREMENTS.md](./REQUIREMENTS.md)**.

## Run it

```bash
npm install
npm run dev        # http://localhost:3210
```

Production build:

```bash
npm run build && npm start
```

One command checks the repo:

```bash
npm run check      # tsc --noEmit && eslint . && vitest run
npm run lint       # ESLint only (next/core-web-vitals)
npm test           # the reply-rule tests only
npm run test:db    # route and authorization tests, against a real Postgres
```

The first suite covers the §4 rules in `lib/rsvp-rules.ts` — reply identity, party size,
clamping, capacity and the deadline gate. It imports the rules directly, so it needs no server
and no database.

`npm run test:db` is the other half: it calls the real guest page and RSVP route against
Postgres and checks who is allowed in — a signed personal link, a bare guest id that proves
nothing, a token minted for a different invitation, an unknown id, and replies that are closed
or past the deadline. It empties the `invitations` table, so it only runs against a database
whose name ends in `_test` and refuses anything else:

```bash
createdb gatherly_test
DATABASE_URL=postgresql://localhost/gatherly_test npm run db:migrate
DATABASE_URL=postgresql://localhost/gatherly_test npm run test:db
```

CI runs it in the `integration` job, which starts a Postgres service and migrates it first.

## Where things are

| Path | What |
| --- | --- |
| `/` | Design gallery, how it works, the price list (`#pricing`) + saved invitations |
| `/create` | Editor — design, text, colours, envelope, backdrop, details, RSVP settings, page style, blocks |
| `/i/<id>` | What a guest sees: envelope → card → event page → RSVP |
| `/host/<id>` | Guest list, replies, headcount, CSV export |
| `/host/<id>/checkin` | Door screen: scan or type a pass, undo, walk-ins |
| `/host/<id>/checkin/report` | Printable check-in report |
| `/host/<id>/seating` | Seating plan editor |
| `/api/invitations/<id>/camera` | Signed handoff from an authorized host to Gatherly Moments |
| `/app/*` | Phone-shaped app shell: designs, create, editor, guests, seating, account |
| `camera-service/` | Separate Gatherly Moments service, guest camera and host album |
| `/signin`, `/reset` | Accounts and password reset |
| `lib/types.ts` | The whole data model |
| `lib/designs.ts` | The design catalogue and its palettes |
| `lib/motifs.tsx` | Original decorative SVG artwork |
| `lib/defaults.ts` | Sample wording and invitation factory |
| `lib/store.ts` | Postgres store — one document row per invitation |
| `lib/rsvp-rules.ts` | Reply identity, party size, capacity and deadline rules (pure, tested) |
| `lib/checkin.ts` | Pass codes, scan parsing and door headcounts |
| `lib/reminders.ts` | Scheduled RSVP nudges, with a claim so a send never doubles |
| `tests/` | Vitest tests for the §4 rules and the share helpers |
| `tests/db/` | Guest page and RSVP route tests, run against Postgres |
| `vitest.db.config.ts` | Config for the database suite (`npm run test:db`) |
| `eslint.config.mjs` | Flat ESLint config (`next/core-web-vitals`) |
| `db/migrations/` | SQL migrations, applied in order |
| `lib/auth.ts` | Accounts, password hashing, signed session cookies |
| `components/` | Editor, card renderer, envelope, guest view, RSVP form, host dashboard |

## Data

Invitations, replies, accounts and the session signing key all live in Postgres: one document per
invitation in the `invitations` table, password hashes in `users`, and the cookie key in
`app_settings` so every instance signs and verifies the same sessions. Put your connection string in
`.env`:

```bash
DATABASE_URL=postgresql://…
npm run db:migrate         # create or upgrade the tables
npm run db:import          # one-off: copy .data/invitations.json in
npm run db:import-users    # one-off: copy .data/users.json and the session secret in
```

### Local database

For local testing the repo can carry its own PostgreSQL, so nothing leaves the machine. The server
binaries live in `.localdb/` (git-ignored) and listen on `127.0.0.1:5544`:

```bash
npm run db:use:local    # .env DATABASE_URL → postgresql://postgres@127.0.0.1:5544/gatherly
npm run db:use:neon     # .env DATABASE_URL → the saved # NEON_DATABASE_URL line
npm run db:local:start  # start on 127.0.0.1:5544 by hand (npm run dev does this itself)
npm run db:local:stop   # stop; data stays in .localdb/data
```

For a production-like local run, point `.env` at the bundled database and apply the migrations:

```bash
npm run db:use:local
npm run db:migrate
npm run dev
```

The ignored `.env.local` file keeps local-only integration settings: the camera service uses
`127.0.0.1:3220`, invitation and camera uploads stay under `.localdb/`, email and SMS are captured
in the local inbox at `http://localhost:3210/dev-inbox`, and checkout is disabled. No production
email, text, billing, OAuth, or object-storage credentials are needed for normal local testing.
Start Moments in another terminal with `npm run dev:camera`. Both services use the isolated local
database. Configure provider sandbox credentials separately only when testing a provider itself.

Photos uploaded before the editor started downscaling them are still stored at camera size.
`npm run db:shrink-images` re-encodes those inline pictures in place (1400px on the long edge,
within a 300 kB budget, `--dry-run` to preview), which is what makes an old invitation as light
as a new one. It bumps each rewritten invitation's `updatedAt` so the photo route's cache-busting
version changes; that also moves it to the top of the "recently edited" order.

`npm run dev` starts the bundled server when nothing is listening on port 5544, and carries on
untouched when `.localdb/` is absent. `.localdb/postgres.log` holds the server log, and the Neon
connection string stays in `.env` as a commented `# NEON_DATABASE_URL=` line, so the two switches
never lose it. Both are idempotent, and either one needs a server restart to take effect.

Copying data between the two databases is four commands, no ad-hoc scripts:

```bash
npm run db:use:neon     # read from the hosted database
npm run db:export       # → .data/export/{invitations.json,users.json,session-secret}
npm run db:use:local    # write into the local one
GATHERLY_DATA_DIR=.data/export npm run db:import-users
GATHERLY_DATA_DIR=.data/export npm run db:import
```

`db:export` prints those last two lines for you, and takes an optional directory
(`npm run db:export -- /some/dir`). Both imports only **add** rows that are missing, so re-running
them never overwrites edits made on the target; `.data/export/` holds password hashes and the
session key, so treat it like `.env` and delete it when you are done.

Both imports only **add** rows the database does not already have. An id or email that is already
present is skipped and left exactly as it is, so re-running an import can never roll back edits made
since — they bring a fresh database up to date, they do not sync backwards. Invitation writes go
through a transaction that locks the row, so two requests editing the same invitation cannot lose
each other's changes.

`db:import-users` also carries over `.data/session-secret`, and only when that key is not already in
`app_settings`; that is what keeps the cookies already in people's browsers valid across the move.
The `.data/` files are now read by those two import scripts and nothing else — the app itself never
touches them. `GATHERLY_DATA_DIR` still points the imports somewhere else.

### Images

Uploads go to S3-compatible object storage through `POST /api/uploads`, and the invitation keeps
the returned URL instead of the image bytes. Any S3 API works; these are the R2 settings, and for
AWS S3 you leave the endpoint and region overrides out:

```bash
S3_BUCKET=gatherly
S3_ACCESS_KEY_ID=…
S3_SECRET_ACCESS_KEY=…
S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com  # R2 only
S3_REGION=auto                                          # R2 only
```

Uploads are signed-in only, capped at 3.5 MB (with multipart overhead bounded before parsing),
rate limited, and the bytes are sniffed rather than trusting the declared type; keys are scoped
`invitations/<owner>/<random>.<ext>`. Each account can store up to 128 MiB or 1,000 image objects,
with one image of replacement headroom so an editor can upload before its save removes the old
image. The bucket can stay private: Gatherly serves uploaded artwork from `/api/images/...` on the
app's own domain, so no public R2 domain is needed. These immutable image URLs are public because
they appear in the invitation guests are meant to view. Replacing a photo or deleting an invitation
removes the old object once no invitation still references it. The R2 key needs ListBucket access
for the `invitations/` prefix and PutObject, GetObject, and DeleteObject access to those objects.
Keep `S3_PUBLIC_BASE_URL` set to the previous direct-image URL base while any invitation still
stores one of those links. Existing records are rewritten opportunistically when edited, or in bulk
with `npm run db:rewrite-image-urls` (dry-run by default; back up first, then pass `-- --apply`).
Once no legacy links remain, the variable can be removed. Without the bucket and access keys, the
endpoint answers 503 and the editor falls back to inlining images as data URLs, so a bare checkout
still works. Invitations created before this change keep their data URLs.

Images uploaded and never saved still leave an object behind. A sweep lists the objects under
`invitations/` that no invitation references, removes them, and records each run — with the keys it
deleted — in the `job_runs` table.

```bash
SWEEP_INTERVAL_MINUTES=1440   # how often the scheduler sweeps
CRON_SECRET=…                 # required by the endpoint, the scheduler and the CLI
```

Three ways to run it, all using the same code:

- **Companion process:** `npm run scheduler` sweeps immediately and then every
  `SWEEP_INTERVAL_MINUTES`, logging each key it removes. Run it beside the app (systemd, PM2, a
  second container). Overlapping runs are refused by a transaction-scoped advisory lock, because
  this database is reached through a transaction pooler where session locks do not exclude.
- **From a scheduler:** `POST /api/jobs/sweep-images` with `Authorization: Bearer $CRON_SECRET` and
  `{"delete": true}` — for hosts that provide their own cron.
- **By hand:** `npm run db:sweep-images`, which calls the endpoint on `APP_URL` (default
  `http://127.0.0.1:3210`).

Nothing is removed unless `--delete` (or `"delete": true`) is passed, and objects modified within
the last 24 hours are always kept, so a sweep cannot race an upload being saved.

`job_runs` keeps `JOB_RUNS_RETENTION_DAYS` (default 30) of history; each sweep prunes anything
older, and the row it just wrote is never pruned.

## Link previews

A guest link unfurls in WhatsApp, iMessage and Slack with the event title, the host, the date and
venue, a clipped line of the description, and a 1200×630 picture drawn in the invitation's own
colours (`/i/<id>/opengraph-image`). Set `APP_URL` to the public origin so `og:url` is absolute;
without it the tags still resolve, but that one field is left out. Messaging apps cache a preview
against the URL, so an edit may not refresh a link that was already pasted.

## Plans and checkout

Note is free with one invitation, up to 5 guests and 5 designs. Letter ($24) holds 3 invitations
with up to 80 guests each, and Suite ($79) holds 10 with no guest limit; both open the full design
catalogue and the seating plan. Texting also starts on Letter: Note has none, and the paid plans carry a
monthly allowance of successful guest texts (100 on Letter, 500 on Suite) that the texts route and the
due-reminder sender both enforce. Letter and Suite are bought once from `/app/account` through Polar Checkout: the browser only
names a plan, the server maps it to the Polar product that sells it (`POLAR_PRODUCT_LETTER`,
`POLAR_PRODUCT_SUITE`), and the amount is checked against `PLAN_PRICES` on the way back, so a
repriced product cannot quietly change what a plan costs. The plan rises when Polar calls the
webhook, not when the buyer returns, so a closed tab after paying still upgrades the account.

```bash
POLAR_ACCESS_TOKEN=polar_oat_…    # Settings → General → Organization access tokens
POLAR_ORGANIZATION_ID=…           # the organization that owns both products
POLAR_WEBHOOK_SECRET=…            # the endpoint below, in Settings → Webhooks
POLAR_PRODUCT_LETTER=…            # the product that sells the Letter plan
POLAR_PRODUCT_SUITE=…             # the product that sells the Suite plan
POLAR_SERVER=production           # required: production or sandbox
POLAR_CHECKOUT_ENABLED=1          # required: 0 hides every buy button
APP_URL=https://gatherly.example  # return URLs; falls back to the request's origin
# POLAR_API_BASE must stay unset — any value disables checkout entirely.
```

Add a webhook endpoint in Settings → Webhooks pointing at `POST /api/polar/webhook`, subscribed to
`order.paid` (plus `order.refunded` if you ever want refunds to reach the app). Each product is a
one-time purchase whose amount must equal `PLAN_PRICES`, and every order is recorded once in
`purchases` by its Polar order id (created by `npm run db:migrate`), so a retried delivery cannot
upgrade twice and a late one cannot undo a larger plan. A delivery is only acted on when its
Standard Webhooks signature checks out against `POLAR_WEBHOOK_SECRET`. Unless every variable above is
set, including `POLAR_CHECKOUT_ENABLED=1`, `/app/account` and the home page say checkout is not switched
on, no plan shows a buy button, and `POST /api/checkout` answers 503;
`npm run db:plan -- <email> <plan>` still grants a plan by hand.

## Sending updates

Email and text go out through a provider; this app never runs a mail server.

```bash
# email — Resend, or any JSON gateway
RESEND_API_KEY=…
EMAIL_FROM=Gatherly <hello@example.com>
# or
EMAIL_API_URL=https://…
EMAIL_API_KEY=…
EMAIL_FROM=…

# text — Twilio, or any JSON gateway
TWILIO_ACCOUNT_SID=…
TWILIO_AUTH_TOKEN=…
TWILIO_FROM_NUMBER=+1…
# or
SMS_API_URL=https://…
SMS_API_KEY=…
SMS_FROM=+1…
```

With none of these set the dashboard still composes a message and records the attempt as
`not-configured`, naming the variables it needs; nobody is messaged and the shared link keeps
working.

Texts only reach guests who gave a number **and** ticked consent, and only on Letter and Suite. Note's
composer is replaced by an upgrade link, and the texts route refuses with `403 { reason: "sms" }`.
Letter may send 100 successful guest texts a calendar month, Suite 500; the count is read from the
owner's stored blasts and reminders, and a send that would pass the ceiling is refused (`429`,
`reason: "allowance"`) before the provider is called. The check and the claim are one transaction
on the account row (`reserveTexts()` writes a short-lived `text_reservations` row), so two sends
arriving at once cannot both pass the ceiling; the claim is released once the send is recorded. Keep Twilio's own guards on as well — a
spending limit, alerts and geo permissions in the Twilio console — since those protect the account
if a login is compromised.

RSVP reminders (pending, maybe or all guests) are stored on the invitation and sent when a host
presses “Send due reminders” or “Send now” — opening the dashboard or prefetching it never sends
anything. A reminder is claimed before it is sent, so two tabs cannot message everyone twice; a
crashed send’s claim expires after 15 minutes. Text reminders go through the same plan gate and
allowance, checked at send time, so scheduling one on Note or overspending the month cannot send.
The scheduler below sweeps images only; it does not send reminders.

## Deployment

Step-by-step for a single VPS (Ubuntu, nginx, TLS, both units, migrations, updates):
**[deploy/README.md](./deploy/README.md)**.

The app and the scheduler are separate processes, and both want a supervisor:

```bash
# systemd
sudo cp deploy/gatherly-scheduler.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gatherly-scheduler
journalctl -u gatherly-scheduler -f

# or PM2
pm2 start deploy/ecosystem.config.cjs
pm2 save && pm2 startup
pm2 logs gatherly-scheduler
```

The unit assumes the app lives in `/srv/gatherly` and runs as the `gatherly` user; adjust those to
the host. `.env` must stay mode `0600` — it holds `DATABASE_URL` and `CRON_SECRET` — and the
scheduler reads the same file the app does. It execs `node` directly rather than `npm run`, so the
scheduler is the unit's main process and `systemctl stop` reaches it with SIGTERM.

Before the first start: `npm ci && npm run build && npm run db:migrate`, with `NODE_ENV=production`
so session cookies are marked `secure` (which means the app must be reached over HTTPS).

Point the load balancer at `GET /api/health`: it answers `200 {"status":"ok","database":"up",…}`
when the pool can run a query and `503 {"status":"degraded","database":"down","reason":…}` when it
cannot. `reason` is one of `unset`, `timeout`, `dns`, `auth`, `refused`, `ssl` or `error`, so the
browser alone tells you which layer failed. The response is `no-store`, the probe gives up after four
seconds, and the full error goes to the server log rather than the response body.

## How the card scales

Text sizes are stored in percent of card width and rendered with CSS container query units. The same
invitation therefore looks identical as a 265 px gallery thumbnail, a 392 px editor canvas and a
400 px guest card, and dragging a line stores percentages rather than pixels.

## Before publishing

Read §7–§9 of `REQUIREMENTS.md`. At minimum: point uploads at a real bucket and migrate the images
still inlined as data URLs, move the in-memory rate-limit counters to a shared store, add the
security headers `next.config.mjs` does not set (CSP, `X-Content-Type-Options`, HSTS) at the proxy
or in the Next config, run `npm run check` in CI, and run `npm run db:migrate` as part of every
deploy.

Password resets are emailed when a mail provider is configured (`RESEND_API_KEY` + `EMAIL_FROM`).
With no provider the link is only returned in development — production never hands it back.

## Behind a proxy

Rate limits never trust `X-Forwarded-For` on its own: a client writes that header itself. By default
the key is a browser id this server signs with its session secret, handed out by the limited
endpoints, so an invented cookie is ignored.

Behind a proxy, set `TRUST_PROXY` to **the number of hops in front of the app** — each one appends
the address it saw, so the guess is counted in from the right:

| Setup | `TRUST_PROXY` |
| --- | --- |
| App exposed directly | unset |
| nginx / a load balancer in front | `1` |
| Cloudflare (or any CDN) in front of nginx | `2` |

With `2`, a chain of `client, cdn-edge` resolves to the guest rather than the CDN edge. Make sure the
outermost proxy overwrites, rather than passes through, a client-supplied `X-Forwarded-For`.

Callers with no id yet share one pool. It is a token bucket that refills at the route's own rate —
the full allowance arrives as one burst, then one slot at a time across the window — so a starved
pool recovers on its own without ever letting more through, over time, than the route allows.
A freshly issued id is on probation for its first minute (five requests), so a script cannot farm
ids to dodge the shared pool.
