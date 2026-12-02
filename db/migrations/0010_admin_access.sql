-- One row per operator serializes TOTP attempts independently of app processes.
-- Configuration and OTPs never enter the database. Only hashed bindings do.
create table admin_access_state (
  user_id text primary key references users (id) on delete cascade,
  attempt_window_at timestamptz,
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  last_totp_step bigint check (last_totp_step >= 0),
  grant_digest bytea unique,
  grant_secret_tag bytea,
  grant_expires_at timestamptz,
  check ((grant_digest is null) = (grant_secret_tag is null)
    and (grant_digest is null) = (grant_expires_at is null))
);
