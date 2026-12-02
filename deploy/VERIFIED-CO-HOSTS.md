# Verified co-host cutover

Apply `0009_verified_co_hosts.sql` with the other migrations before serving the
new app. Readiness requires that exact filename. Coordinate the migration and
app replacement so older app instances cannot continue writing email-only grants.

The migration clears historical email-only collaborators and removes ACL-like
fields from the invitation document. Former co-hosts lose management access until
the owner sends a new invitation and they accept it; owners and guest RSVP links
are unaffected. Do not restore or import old email lists as access grants. If
owners need a reinvite list, retain the necessary contact records securely before
migration; the migration itself does not retain the lists or send mail.

Configure `APP_URL` as the canonical HTTPS origin and configure outgoing email.
The owner invites one address at a time. The recipient opens the emailed link,
signs in with the invited address, and explicitly accepts. If the recipient needs to reset a password first, they
should reopen the original co-host email after resetting. Each link expires
seven days after issue; only the first acceptance succeeds. For an expired link,
the owner can resend it from email history while the invitation remains pending,
or remove it and invite again. Removing the grant invalidates outstanding links
and removes further management and dashboard access. A replacement account with
the same address does not inherit an accepted grant.

Treat the acceptance URL as a credential: redact URL queries for `/co-host/*`
and auth continuations from request logs and do not copy links into support logs.
