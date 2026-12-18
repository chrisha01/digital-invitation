# Gatherly mobile

Native Expo workspace for Gatherly invitations, guests, and public discovery.

## Local development

1. Start the Gatherly web app from the repository root with `npm run dev`.
2. In `mobile/`, run `npm install`.
3. Copy `.env.example` to `.env.local` and replace the host with your computer's LAN IP. Your phone and computer should be on the same network. A phone cannot reach the computer through `localhost`.
4. Run `npm start` and open the QR code with a compatible Expo Go installation. Android emulators can use `http://10.0.2.2:3210`.

The API origin must be HTTPS outside development. Only public configuration belongs in `EXPO_PUBLIC_*` variables. Mobile session tokens are stored in the device's secure storage.

The mobile workspace supports email/password sign-in, invitation lists and
details, private draft creation, quick detail editing, guest management, public
event discovery, a card and envelope design studio, and local sign-out.
The studio supports design selection and envelope and seal settings.
Uploaded photos are retained but are not shown in the native preview.
Full layout editing, publishing controls, Event Pages, messaging, and payments
remain on the web.

If Expo's account service prevents the local manifest from loading, try
`npx expo start --offline`. This uses an anonymous manifest. iOS may still
require Expo account sign-in depending on the Expo Go version.
