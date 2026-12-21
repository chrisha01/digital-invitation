# Google Play Billing setup

Android uses Google Play one-time, non-consumable products for Letter and Suite. The website continues to use BayadGate. The app shows prices supplied by Google Play for the buyer's storefront. Expo Go cannot load the native billing module. Use a new development build or a Play internal testing release.

## Configure before enabling sales

1. Create the `com.withgatherly.mobile` app in Play Console. Upload a signed build to an internal testing track and configure two one-time products. Activate their purchase options and set the intended local prices. Check that the prices and upgrade economics match the website before publishing.
2. In Google Cloud, enable the Google Play Android Developer API and create a service account. Invite it in Play Console with **View financial data, orders, and cancellation survey responses** and **Manage orders and subscriptions** permissions for this app. Keep its JSON key on the server only.
3. Set these server environment variables in the deployment environment. Never put the JSON key or binding secret in an Expo public variable.

   - `GOOGLE_PLAY_PRODUCT_LETTER` and `GOOGLE_PLAY_PRODUCT_SUITE` hold the distinct Play product IDs.
   - `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` holds the full service-account JSON, including its private key. Store it using the hosting provider's secret environment settings.
   - `GOOGLE_PLAY_ACCOUNT_BINDING_SECRET` holds a stable, randomly generated secret of at least 32 characters. Changing it invalidates existing account bindings and requires a migration.
   - `GOOGLE_PLAY_PUBSUB_AUDIENCE` holds the exact HTTPS push endpoint URL, for example `https://withgatherly.com/api/google-play/notifications`.
   - `GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT` holds the email of the service account configured for authenticated Pub/Sub push.
   - `GOOGLE_PLAY_ALLOW_TEST_PURCHASES=1` permits license-test transactions. Use this only in an isolated test environment. Leave it unset in production.

4. Create a Cloud Pub/Sub topic. Grant `google-play-developer-notifications@system.gserviceaccount.com` the Publisher role on the topic. Configure the topic in Play Console for real-time developer notifications, including one-time products. Create an authenticated push subscription to the HTTPS endpoint above using the designated service account and matching audience. Grant the Pub/Sub service agent permission to mint an OIDC token for that account. Restrict topic publishing and service-account impersonation to trusted identities.
5. Apply migration `0025_google_play_purchases.sql` through the normal migration workflow before deploying the server. The migration adds purchase fingerprints, account bindings and void tombstones. It does not change existing website receipts.
6. Build a new Android binary with `expo-iap` and install it from the internal test track. Configure license testers and verify purchase, cancellation, pending payment, restoration, interruption, refund and cross-account rejection. Send a Play Console test notification and check the push subscription's delivery metrics. Google Play API permissions and product activation must be working for purchases to succeed.

## Operation

The backend verifies the purchase with Google, checks the opaque account binding, grants the plan transactionally and acknowledges it after committing. RTDN recovers purchases when the app closes and processes full voids. A purchase token is stored only as a SHA-256 fingerprint. The first Play purchase records the account's previous plan as a baseline. On a void, the backend considers that baseline, other active Play purchases and existing web receipts. If an administrator manually grants a plan after the first Play purchase, update the baseline to reflect that grant before processing a refund. Monitor Pub/Sub retries and dead letters and reconcile any missed notifications with the Google Play Voided Purchases API.

Google documentation covers [API access](https://developers.google.com/android-publisher/getting_started), [RTDN setup](https://developer.android.com/google/play/billing/getting-ready) and [one-time purchase processing](https://developer.android.com/google/play/billing/lifecycle/one-time).
