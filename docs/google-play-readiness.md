# Google Play release checklist

## Release setup

- Register a Google Play developer account and create the `com.withgatherly.mobile` app. Configure Play App Signing and upload an Android App Bundle.
- In Play Console, create the Letter and Suite one-time products and activate their purchase options in each supported market. Configure the matching server-side product IDs and Google Play Developer API access as described below.
- `mobile/eas.json` contains a production App Bundle profile using `https://withgatherly.com` and an internal preview APK profile. Set `EXPO_PUBLIC_API_URL` explicitly for preview builds. Never put server credentials in `EXPO_PUBLIC_*` variables.
- Expo SDK 58 targets Android API 36 by default. Confirm the target and merged permissions in the actual release bundle. Google currently requires API 36 for new mobile apps and updates. The app blocks broad photo and legacy storage permissions in its Expo configuration. Verify photo selection and uploads on a device.
- Native billing needs a development or release build. Expo Go cannot exercise it. Use a Play internal testing track and license testers to verify actual Play purchases, restoration, cancellation, pending payments and refunds.

## Privacy and safety

- Apply migrations `0025_google_play_purchases.sql` and `0026_content_rule_acceptances.sql` before deploying the web/API and Moments service. Configure email delivery and confirm the public deletion form at `/account/delete` sends an expiring confirmation link. Enter its full HTTPS URL in Play Console.
- Publish and review `/privacy` and `/terms` against actual data flows, processors and retention. Complete Data safety based on the final app and every included SDK. Review account details, contacts, event locations, photos, messages, purchases and diagnostics as applicable.
- Exercise reporting, blocking and moderator actions with test accounts. Assign staff to review reports and remove prohibited content. If the app is classified as Social, complete the child safety declaration and designate a monitored child safety contact.
- Complete the content rating, target audience, ads, app access and other App content declarations. Provide a reusable reviewer account and instructions for paid and private features. Confirm production URLs work without geography restrictions.
- New personal developer accounts created after November 13, 2023 generally require a closed test with at least 12 testers opted in continuously for 14 days before applying for production access.

## Server billing configuration

Set `GOOGLE_PLAY_PRODUCT_LETTER` and `GOOGLE_PLAY_PRODUCT_SUITE` to the distinct one-time product IDs created in Play Console. Set `GOOGLE_PLAY_ACCOUNT_BINDING_SECRET` to a stable, random server-only secret of at least 32 characters. Configure `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` with the authorized service account JSON on the server only. Grant that account access to the app and purchase verification through the Google Play Developer API. Keep the binding secret stable across deployments.

Use a separate test backend for license testing. Enable `GOOGLE_PLAY_ALLOW_TEST_PURCHASES=1` there only. Never enable test purchases on the production backend. Website BayadGate checkout remains separate.

Follow the [Google Play Billing setup guide](./google-play-billing.md) for authenticated purchase notifications, refund reconciliation and operational checks.

## Official references

- [Target API levels](https://support.google.com/googleplay/android-developer/answer/11926878)
- [Payments](https://support.google.com/googleplay/android-developer/answer/9858738)
- [User data and deletion](https://support.google.com/googleplay/android-developer/answer/10144311)
- [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
- [User-generated content](https://support.google.com/googleplay/android-developer/answer/9876937)
- [Child safety standards](https://support.google.com/googleplay/android-developer/answer/14747720)
- [Personal account testing](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Reviewer access](https://support.google.com/googleplay/android-developer/answer/15748846)
