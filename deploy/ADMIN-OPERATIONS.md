# Gatherly admin: operator checklist

`/admin` is a private, separate workspace for support and operations. Version 1
is read-only for customer data; there is no staff impersonation, manual plan
change, provider replay, guest export, or customer deletion.

## Enable it deliberately

- Apply `0010_admin_access.sql` and `0011_admin_audit.sql` on a disposable
  staging database first. Keep the
  feature disabled in production until the operator team completes the checks
  below. Admin privileges must be assigned by stable account ID, never by an
  email comparison or by a value a customer controls.
- Use a dedicated Gatherly account for each staff member. Assign only approved
  accounts, give each its own authenticator secret, and store enrollment and
  recovery materials in the team's secret manager. Never put real secrets in
  Git, issue trackers, browser screenshots, or chat.
- Set `APP_URL` to the canonical HTTPS origin. Configure `ADMIN_TOTP_SECRETS`
  in a private runtime environment on every app instance: one JSON object
  mapping exact account IDs to unique, uppercase, unpadded Base32 values. Each
  secret must come from at least 20 cryptographically random bytes. Enroll
  privately as a six-digit SHA-1 TOTP authenticator with a 30-second period.
  Unset or invalid configuration keeps the dashboard disabled. A successful
  step-up lasts 15 minutes; five failures block further attempts until the
  five-minute window expires. Use a new authenticator code if the previous
  code was already accepted.
- Remove or rotate an operator's secret on every instance to revoke access.
  Verify that the formerly approved login cannot access `/admin` again. Do not
  restore a retired secret. Avoid shared admin accounts.
- Do not add third-party scripts to the Gatherly origin: they run with that
  origin's privileges even if not loaded on `/admin` itself. The former global
  hackathon verification script is not included in the admin release.

## What the dashboard can establish

- Exact account lookups are sensitive. The service should record the operator,
  time, outcome, and matched internal account ID (when there is one); it does
  not need the original search text, postal invitation links, or guest details.
- Saved receipts and unresolved checkout attempts reflect Gatherly's own
  records. They do not establish a provider's current status. Reconcile an
  unresolved attempt with Polar before treating it as paid, closing it, or
  changing the account's entitlement through a separate authorized workflow.
- Integration configuration indicates readiness to attempt an operation, not
  whether a message delivered or a real payment was fulfilled. Do not treat a
  green configuration indicator as a provider verification.

## Staging checks

1. Before provisioning, verify the admin page and actions disclose no data.
   After provisioning a synthetic operator, verify signed-out requests, a
   regular host, and an approved operator without MFA cannot obtain admin data.
2. Complete MFA in staging. Check account lookup success and misses, the audit
   trail, bounded account overviews, and the local distinction between a saved
   receipt and an unresolved attempt. Verify no customer guest details, account
   secrets or personal links appear in the response.
3. Verify replay and lockout behavior using synthetic fixtures; sign out, revoke
   the test operator, and confirm no access persists. Check the effective edge
   headers for `private`/`no-store`, `no-referrer`, and `noindex`. Do not record
   admin response bodies, submitted lookup terms, cookies, or MFA material in
   proxy/application logs, analytics, or error reports.
4. Review who can query the audit table and set an operator-approved retention
   policy before exposing the panel to live data. Keep production payment or
   messaging changes outside the dashboard.
