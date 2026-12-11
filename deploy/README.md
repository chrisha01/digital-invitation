# Deploying Gatherly on a Spaceship VPS

Ubuntu 24.04, one small VM (Standard 1 is enough). Gatherly, its image-sweep
scheduler, and the separate Gatherly Moments camera companion run as systemd
services behind nginx; Postgres lives on Neon.

Two ways to run this. **Hyperlift** builds the repo's `Dockerfile` from GitHub;
the sections below are the plain-VPS alternative the units and nginx config
serve. Paths for that path are fixed: the app at `/srv/gatherly`, the service
user `gatherly`, the units in `deploy/`. Change all three together if you move
them.

## Hyperlift (container)

When Hyperlift asks for a Dockerfile path, answer `Dockerfile` — it is at the
repo root. It builds the image, then runs it with `APPLICATION_PORT` (default
8080) as the port; the container's CMD reads that variable, so changing the port
in Hyperlift needs no rebuild.

- **Environment variables** live in Hyperlift (limit 20), not in a file: the
  block from step 4 below, with `TRUST_PROXY=1` (Hyperlift terminates TLS and
  proxies to the container). `DATABASE_URL` must be the pooled Neon string.
- **Migrations** do not run in the image. From your machine:
  `npm run db:use:neon && npm run db:migrate`, against the same Neon database.
- **The scheduler has no home here.** Hyperlift runs one container and does not
  give you a second process, so `gatherly-scheduler` stays a VPS thing. The sweep
  only deletes orphaned images; leaving it off costs storage, not correctness.
  If you want it, point an external cron at
  `POST https://<app>/api/jobs/sweep-images` with `Authorization: Bearer $CRON_SECRET`.
- **Updates** ordinarily ship on push once automatic builds are on. Do not use
  that automatic cutover for a migration that revokes or changes permissions.
  For `0009_verified_co_hosts.sql`, disable automatic promotion, gate incoming
  traffic, drain and stop all old instances, migrate once, then gate promotion
  on `schema: current` for the replacement. Do not let the old release write
  email-only grants after migration.

`.dockerignore` keeps `.env`, `.localdb`, `.next` and `node_modules` out of the
build context, so no secret is ever baked into a layer.

## Before you start

- `withgatherly.com` is on Spaceship's nameservers, and you can edit DNS.
- A Neon connection string (`DATABASE_URL`). Use the **pooled** one.
- A verified Resend domain and key, an S3/R2 bucket, and Polar keys if you sell plans.
- Nothing is listening on 80/443 on the VM.

## 1. Point DNS at the VM

In Spaceship → Advanced DNS:

| Type | Host | Value |
| --- | --- | --- |
| A | `@` | the VM's public IPv4 |
| A | `www` | the VM's public IPv4 |
| A | `moments` | the VM's public IPv4 |

Leave the existing SPF (`include:spf.spacemail.com`) and mail records alone — the
mailbox keeps working, and Resend's DKIM/MX live on the `send` and
`resend._domainkey` names, which do not collide.

## 2. Prepare the server

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git nginx certbot curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v            # must be 22.x

sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable
```

## 3. Clone the repo as the service user

```bash
sudo useradd --create-home --shell /bin/bash gatherly
sudo mkdir -p /srv && sudo chown gatherly:gatherly /srv
sudo -u gatherly git clone https://github.com/chrisha01/digital-invitation.git /srv/gatherly
```

## 4. Write `/srv/gatherly/.env`

```bash
sudo -u gatherly nano /srv/gatherly/.env
sudo chmod 600 /srv/gatherly/.env && sudo chown gatherly:gatherly /srv/gatherly/.env
```

Minimum for a working site:

```bash
DATABASE_URL=postgresql://…-pooler.…/gatherly?sslmode=require
APP_URL=https://withgatherly.com
TRUST_PROXY=1
CRON_SECRET=<openssl rand -hex 32>
SWEEP_INTERVAL_MINUTES=1440
RESEND_API_KEY=re_…
EMAIL_FROM=Gatherly <hello@withgatherly.com>
```

Add when you use them: `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`,
`S3_ENDPOINT`, `S3_REGION`; optional legacy `S3_PUBLIC_BASE_URL` (only needed to recognize
older direct-storage image URLs); `CAMERA_PUBLIC_URL`,
`CAMERA_INTEGRATION_SECRET`, `CAMERA_SESSION_SECRET`, `CAMERA_S3_BUCKET`,
`CAMERA_S3_ACCESS_KEY_ID`, `CAMERA_S3_SECRET_ACCESS_KEY`, optional
`CAMERA_S3_ENDPOINT` and `CAMERA_S3_REGION`; `POLAR_ACCESS_TOKEN`,
`POLAR_ORGANIZATION_ID`, `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCT_LETTER`,
`POLAR_PRODUCT_SUITE`, `POLAR_SERVER` (`production` or `sandbox`) and
`POLAR_CHECKOUT_ENABLED=1` (all required before any buy button appears; leave
`POLAR_API_BASE` unset — any value disables checkout); `ADMIN_TOTP_SECRETS` (see
`ADMIN-OPERATIONS.md`) for `/admin`; `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
`TWILIO_FROM_NUMBER`. Do not set `NODE_ENV` here — the units do.

`TRUST_PROXY=1` is not optional: nginx is one hop, and without it rate limiting
ignores real client addresses behind it.

## 5. Build and migrate

```bash
sudo -u gatherly bash -lc 'cd /srv/gatherly && npm ci && npm run build && npm run db:migrate'
```

Re-run `npm run db:migrate` on every deploy — it is idempotent and applies new
SQL in `db/migrations/`. This creates the companion camera tables too.

## 6. Install both services

```bash
sudo cp /srv/gatherly/deploy/gatherly-app.service /etc/systemd/system/
sudo cp /srv/gatherly/deploy/gatherly-scheduler.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gatherly-app gatherly-scheduler
systemctl status gatherly-app --no-pager
curl -s http://127.0.0.1:3210/api/health
```

Health must answer `{"status":"ok","database":"up"}` before nginx is involved. If
it does not, `journalctl -u gatherly-app -n 50` shows why (usually `.env`).

## 7. Certificates, then nginx

Issue the certificate while the stock nginx site is still serving port 80, so
certbot can answer the challenge from `/var/www/html`:

```bash
sudo certbot certonly --webroot -w /var/www/html \
  -d withgatherly.com -d www.withgatherly.com \
  --agree-tos -m hello@withgatherly.com --no-eff-email
```

Then put the real site in place. The repo config keeps serving
`/.well-known/acme-challenge/` from that same webroot, which is what the renewal
timer will use:

```bash
sudo cp /srv/gatherly/deploy/nginx/withgatherly.conf /etc/nginx/sites-available/withgatherly.conf
sudo ln -sf ../sites-available/withgatherly.conf /etc/nginx/sites-enabled/withgatherly.conf
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --dry-run
```

## 8. Verify

```bash
curl -sI https://withgatherly.com | head -3          # 200, HSTS present
curl -s https://withgatherly.com/api/health          # database up
curl -sI http://withgatherly.com | head -3           # 301 to https
```

Then in a browser: sign in, create an invitation, open its guest page, and send
one email to your own address — that last one exercises `EMAIL_FROM` and the
verified sender. Watch `journalctl -u gatherly-app -f` while you do it.

## Gatherly Moments companion

Moments is a separate Node service at `moments.withgatherly.com`. It uses the
same database, but a separate private S3-compatible bucket for guest photos.
Set the `CAMERA_*` variables in `/srv/gatherly/.env`; the integration secret
must match in both services, while the session secret is Moments-only. Keep
both secrets random and at least 32 characters. Restart Gatherly after adding
the camera settings so its handoff and image-sweep processes pick them up.

The root Gatherly nginx site must already be serving the ACME challenge path.
Then install the companion:

```bash
sudo -u gatherly bash -lc 'cd /srv/gatherly/camera-service && npm ci'
sudo systemctl restart gatherly-app gatherly-scheduler
sudo certbot certonly --webroot -w /var/www/html -d moments.withgatherly.com \
  --agree-tos -m hello@withgatherly.com --no-eff-email
sudo cp /srv/gatherly/deploy/gatherly-camera.service /etc/systemd/system/
sudo cp /srv/gatherly/deploy/nginx/camera.conf /etc/nginx/sites-available/gatherly-camera.conf
sudo ln -sf ../sites-available/gatherly-camera.conf /etc/nginx/sites-enabled/gatherly-camera.conf
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl daemon-reload
sudo systemctl enable --now gatherly-camera
curl -s http://127.0.0.1:3220/healthz
```

Run the Gatherly database migration before enabling the companion. Its scheduled
image sweep includes the private camera bucket and removes objects whose event
was deleted. When Moments is hosted separately, give the Gatherly service the
same private-bucket credentials so cleanup still works.

Polar: add a webhook endpoint pointing at `https://withgatherly.com/api/polar/webhook`
(`order.paid`) in Settings → Webhooks, and put the endpoint's signing secret in
`.env` as `POLAR_WEBHOOK_SECRET`.

## Updating

For an ordinary update or for `0009_verified_co_hosts.sql`, stage and test the
new build first. Before the co-host migration, take a verified database backup,
securely retain any former co-host addresses needed for re-invites, and complete
any outstanding legacy Polar checkout reconciliation before changing webhook
handlers. Use `deploy/VERIFIED-CO-HOSTS.md` for role and rollback expectations.

Install and validate the updated nginx site configuration before enabling the
maintenance gate. In staging, verify there is just one `Referrer-Policy` and
that it is `no-referrer` on sign-in, reset, guest, and co-host pages. The nginx
site access log intentionally omits URLs and referrers. Its per-request error
log is disabled; use HTTP status and upstream status for monitoring, along with
sanitized application logs. Check CDN, global/default proxy and hosting logs,
application logs, error reporting and support tooling separately; do not record
URLs or referrers that can carry invitation or recovery credentials. Verify the
actual staging logs using a synthetic non-secret marker before promotion.

On the VPS, gate traffic and stop all old writers before the production
migration. Keep the gate in place if any step fails. The following applies to
this single-node systemd layout; drain every replica and worker in other setups.

```bash
(
  set -euo pipefail
  sudo touch /etc/nginx/gatherly-maintenance
  [ "$(curl --max-time 15 -sS -o /dev/null -w '%{http_code}' https://withgatherly.com/)" = 503 ]
  sudo systemctl stop gatherly-scheduler gatherly-app
  if systemctl is-active --quiet gatherly-app || systemctl is-active --quiet gatherly-scheduler; then
    printf 'Old Gatherly services are still active; stop before migrating.\n' >&2
    exit 1
  fi
  sudo -u gatherly bash -lc 'cd /srv/gatherly && git pull --ff-only && npm ci && npm run build && npm run db:migrate'
  sudo systemctl start gatherly-app
  curl --fail --silent --show-error --max-time 7 --retry 10 --retry-connrefused --retry-delay 2 --retry-max-time 45 \
    http://127.0.0.1:3210/api/health | node -e 'let raw = ""; process.stdin.on("data", chunk => raw += chunk); process.stdin.on("end", () => { const body = JSON.parse(raw); if (body.status !== "ok" || body.schema !== "current") process.exit(1); });'
  sudo systemctl start gatherly-scheduler
  systemctl is-active --quiet gatherly-scheduler
  sudo rm /etc/nginx/gatherly-maintenance
)
```

Verify the public health endpoint again after reopening. Do not restart older
code after cutover unless the release and data are known compatible; otherwise
restore the reviewed backup under the gate before restoring service.

## If something is wrong

| Symptom | Look at |
| --- | --- |
| 502 from nginx | `systemctl status gatherly-app`, `journalctl -u gatherly-app -n 50` |
| `database:"down"` in health | `reason` in the 503 body: `unset` → `DATABASE_URL` missing or named wrong; `dns`/`refused`/`timeout` → egress to 5432 blocked on the host; `auth` → rotate the password; `ssl` → keep `?sslmode=require` |
| Signed out on every request | `APP_URL` must be `https://withgatherly.com`; cookies are `secure` under `NODE_ENV=production` |
| Guests share one rate-limit bucket | `TRUST_PROXY` unset, or nginx is not setting `X-Forwarded-For` |
| Emails fail with 403 | Domain not verified in Resend, or `EMAIL_FROM` is not on it |
| Sweeps never run | `journalctl -u gatherly-scheduler`, and `CRON_SECRET` in both places |
