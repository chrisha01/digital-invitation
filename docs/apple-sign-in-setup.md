# Apple sign-in setup

The native iOS sign-in flow requires an Apple Developer membership and a signed Gatherly build. It is unavailable in Expo Go because Expo Go has a different bundle identifier.

## Configure

1. Enable Sign in with Apple for the App ID `com.withgatherly.mobile` in the Apple Developer portal and use the same bundle ID in `mobile/app.json`.
2. Create a Sign in with Apple key associated with that App ID. Configure the server-only variables `APPLE_TEAM_ID`, `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY`. The last value is the private PEM key, with literal escaped newlines supported. Never put it in an `EXPO_PUBLIC_` variable or commit it.
3. Configure Apple private email relay for Gatherly's outgoing email domain if you send mail to relay addresses.
4. Back up the database and apply migration `0029_apple_sign_in.sql` through the normal migration process before deploying the updated server. No migration has been run as part of this change.
5. Deploy the server and build a signed iOS development or store build with the Apple capability. Verify first sign-in, returning sign-in, private relay, account deletion and authorization revocation on a real device.

The server exchanges the authorization code with Apple, verifies the identity token and a one-use nonce, and encrypts the refresh token for revocation during deletion. Keep the existing session signing secret stable because it also protects the stored token. Plan a key migration before rotating it.

## Other release work

The iOS plan screen is informational until StoreKit products and server-side purchase verification are implemented and validated. Android billing still requires a signed Google Play test. Review store privacy disclosures and native permission manifests after building.

The AI endpoint now requires explicit consent. Older mobile clients cannot generate AI suggestions until updated to the version that sends consent. Deploy the web UI and API together.
