# Gatherly mobile development

The Expo workspace lives in `mobile/`. It connects to the existing Gatherly
Next.js API. It covers email/password access, invitation lists and details,
private draft creation, editing, guest management, design editing and opening
previews, Event Page editing and publishing, guest email, and public discovery.

## Run on a phone

1. Start the web API with an isolated development database configured in the
   web app environment. From the repository root, run `npm run dev`.
   To use Gatherly Moments, also run `npm run dev:camera` in a second terminal.
   The camera service must use the same development database and integration
   secret as Gatherly. Its local health endpoint is `http://127.0.0.1:3220/healthz`.
2. Find the computer's LAN IPv4 address with `ipconfig` on Windows. The phone
   and computer must be on the same reachable Wi-Fi network.
3. In `mobile/`, set `EXPO_PUBLIC_API_URL` to the web server's LAN address,
   for example `http://192.168.1.20:3210`. This value is public app configuration.
   Never put database URLs or other secrets in the mobile workspace.
4. From `mobile/`, run `npm install`, then `npx expo start --lan`.
5. Scan the QR code with Expo Go. On iOS, sign into the same Expo account in
   Expo Go and the CLI if prompted.

The phone cannot reach the computer through `localhost`. If the app cannot
connect, check the LAN address, Wi-Fi isolation and Windows firewall access
for the development servers. Restart Expo after changing its environment.

## Security and scope

Mobile sign-in uses a separately signed, 24-hour bearer token stored in
SecureStore. Signing out removes it from the device. Password changes
invalidate previously issued tokens. Use HTTPS for any non-local API origin.
Do not point local development at production data.

Google sign-in, native Moments capture, in-app
payments, and store distribution remain future milestones. Expo Go is for the
initial development loop. Native builds and store submission require a
development build and platform-specific setup.

## Guest response notifications

Hosts and accepted co-hosts can see new replies and changes of RSVP status in
the notification inbox. The inbox works without phone permissions. Repeating
the same status does not create another notification.

For phone alerts, link the mobile project to EAS and configure its project ID
through the Expo project configuration or `EXPO_PUBLIC_EAS_PROJECT_ID`.
Configure APNs and FCM credentials for the corresponding platform, then build
and install a new development or store build. Expo Go cannot be used for this
feature. Open Notifications and select **Enable phone alerts** to grant permission.
See [Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/).

Deploy migrations 0027 and 0028 before starting the updated server. The server
attempts delivery after each new response. Schedule `npm run push:dispatch`
from the application root periodically using hosting cron to retry temporary
failures. Set `APP_URL` and `CRON_SECRET` in the server environment. If Expo
push security is enabled, set `EXPO_PUSH_ACCESS_TOKEN` on the server only.
Phone alerts contain generic text to protect guest details on the lock screen.
