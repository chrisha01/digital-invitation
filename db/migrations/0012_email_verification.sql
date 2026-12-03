-- Signing up now requires proving the address, and Google sign-in links the
-- account to a Google subject. Accounts that existed before this migration keep
-- working: they are treated as already confirmed.

alter table users add column if not exists email_verified_at timestamptz;
alter table users add column if not exists google_sub text;
alter table users add column if not exists verify_hash text;
alter table users add column if not exists verify_expires bigint;

update users set email_verified_at = created_at where email_verified_at is null;

create unique index if not exists users_google_sub_unique on users (google_sub) where google_sub is not null;
create index if not exists users_verify_hash_idx on users (verify_hash) where verify_hash is not null;
