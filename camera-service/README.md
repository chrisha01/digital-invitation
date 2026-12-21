# Gatherly Moments

Gatherly Moments is a separate Node service for an event's shared guest camera
and photo album. It has its own origin and deployment, but shares Gatherly's
Postgres database. Hosts enter it through a short-lived signed handoff from
Gatherly; the companion keeps its own host and guest cookies.

## What works

- Hosts create an event camera from a Gatherly invitation and choose 3, 5, 8,
  or 10 shots per guest (the database accepts 1–20).
- Guests open a QR or link in their phone browser. No app or account is needed.
- A browser gets a signed, event-scoped guest identity; the server enforces the
  shot cap and does not provide retakes or deletion.
- Photos stay in a private S3-compatible bucket. Hosts can review and remove
  shots before revealing the album. Reveal is irreversible and closes uploads.
- Hosts can schedule the guest camera to open and close, plus set a shared
  album reveal time. Photos remain private until that reveal time.
- Hosts can reveal or hide a revealed album from their dashboard at any time.
- Before reveal, guests see tiny, blurred teaser images; original photos stay
  private for the host until the album opens.
- Guest camera links use a compact `/e/` code; previously printed `/event/` QR
  links continue to work.
- Hosts can print either a single invitation-styled poster or an A4 sheet of
  four invitation-styled QR table cards.
- Gatherly invitation pages show the guest camera link once the host has set it
  up. Gatherly's scheduled image sweep removes orphaned camera objects after
  their grace period.

The current guest identity is per browser/device, not a verified RSVP identity.
Clearing browser data or switching devices creates a new camera identity; use
the event's QR for normal guest participation.

## Database

The service uses the same `DATABASE_URL` as Gatherly. Run the normal migration
from the repository root before starting either app:

```powershell
npm run db:migrate
```

Migration `0013_camera_service.sql` adds the event, guest-shot, photo, and
single-use-handoff tables. Migration `0014_camera_schedule.sql` adds camera
opening, closing, and shared reveal times. Migration `0015_camera_blurred_teasers.sql`
stores privacy-safe, low-resolution guest album teasers. The event row is deleted with its Gatherly
invitation; the image sweep cleans the now-unreferenced private objects.
Migration `0016_manual_album_visibility.sql` lets hosts hide a revealed album
again without its scheduled reveal immediately publishing it again.
Migration `0017_short_shared_links.sql` adds compact personal guest links and
short camera-link codes while preserving previously shared URLs.

The cPanel upload archive includes the camera migrations under `migrations/`;
apply any migration your database has not run before starting the updated service.

## Environment

The service and Gatherly app need the same `CAMERA_PUBLIC_URL` and
`CAMERA_INTEGRATION_SECRET`. Generate a random secret of at least 32 characters
and configure the same value in both services. The companion also needs a
different `CAMERA_SESSION_SECRET` (at least 32 characters), plus:

```text
CAMERA_PUBLIC_URL=https://moments.withgatherly.com
GATHERLY_PUBLIC_URL=https://withgatherly.com
CAMERA_INTEGRATION_SECRET=<same random secret in Gatherly and Moments>
CAMERA_SESSION_SECRET=<different random secret used only by Moments>
CAMERA_PORT=3220
CAMERA_S3_BUCKET=<private camera bucket>
CAMERA_S3_ACCESS_KEY_ID=<bucket access key>
CAMERA_S3_SECRET_ACCESS_KEY=<bucket secret>
CAMERA_S3_ENDPOINT=<optional S3-compatible endpoint>
CAMERA_S3_REGION=<optional region; defaults to auto for custom endpoints>
```

Use a private bucket with public access blocked. Do not reuse the public
invitation-art bucket. The Gatherly app also needs the camera bucket settings
so its existing daily image sweep can clean up deleted-event photos.

Optional upload safeguards can be configured per service process.

```text
CAMERA_MAX_EVENT_PHOTOS=10000
CAMERA_MAX_ACTIVE_UPLOADS=24
CAMERA_UPLOADS_PER_MINUTE=600
```

The photo cap counts all photo records for the event, including removed photos,
and is enforced under the event database lock across workers. The active upload
and request limits are per process. The request window uses the socket peer and
event, so a reverse proxy can cause multiple guests to share one window. Set
appropriate limits at the trusted edge for client-level protection and tune the
service values for expected traffic. Failed or interrupted uploads can leave
unreferenced objects, particularly if a database commit has an unknown outcome.
Use the existing object sweep to remove unreferenced objects.

## Run locally

From the repository root, install the service dependencies once, start Gatherly with `npm run dev`,
then start Moments in another terminal:

```powershell
npm install --prefix camera-service
npm run dev:camera
```

The local environment binds it to loopback on port 3220, shares Gatherly's isolated local database,
and stores photos under `.localdb/camera-storage` instead of the private production bucket. Check
`http://127.0.0.1:3220/healthz` for database readiness.

## Deploy separately

Use `deploy/gatherly-camera.service` as a separate systemd unit and
`deploy/nginx/camera.conf` as a separate HTTPS virtual host. Point
`moments.withgatherly.com` to the same VPS (or to a separate host running this
service), configure the environment in the service manager, and proxy only to
the companion process. Keep the camera secrets out of browser code and request
logs. See [the VPS deployment guide](../deploy/README.md) for the matching
Gatherly configuration.
