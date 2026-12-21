# App Store readiness

## Implemented safeguards

Gatherly provides public privacy, terms and support pages, account deletion by emailed confirmation, and a moderation queue at `/admin/moderation`. Authorized administrators can dismiss reports or hide reported content. Account settings also provides access to account blocking controls.

On iOS, the app hides Google sign-in and web checkout entry points for digital plans. Existing users can set a password through the password-reset flow. Website checkout remains available under the existing BayadGate integration.

## Before deployment

- Review the privacy and terms text against actual business practices, processors, retention periods and support contact details. Publish accurate App Store privacy disclosures when enrolling.
- Back up the database and apply migrations `0023_account_deletion_receipts.sql` and `0024_moderation.sql` through the normal migration process before deploying the web app and Moments service. Review the migration plan in the intended environment first.
- Configure email delivery and the public application origin for deletion confirmation links. Confirm the administrator access and MFA configuration, and establish a routine for reviewing reports.
- Verify deletion, payment reconciliation, reporting, visibility and blocking against an isolated database and on real devices. Camera guest sessions use event-scoped identities, so personal account blocks do not automatically carry into separate camera guest sessions. Operator removal applies to the shared media.

## Remaining Apple work

An Apple Developer membership is required for distribution and the App Store setup. Before submitting, configure Sign in with Apple and account linking if offering third-party social sign-in on iOS. Decide how digital plan entitlements will be sold through StoreKit and validated on the server, including restoration and reconciliation. The iOS app currently has no in-app purchase implementation.

Review the current [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and test the final signed build, including moderation, deletion, support links and access to existing purchases. These changes alone do not guarantee approval.
