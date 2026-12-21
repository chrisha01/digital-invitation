alter table users add column if not exists apple_sub text;
alter table users add column if not exists apple_refresh_token text;
create unique index if not exists users_apple_sub_unique on users (apple_sub) where apple_sub is not null;

create table if not exists apple_sign_in_nonces (
  nonce_hash text primary key,
  expires_at timestamptz not null
);
create index if not exists apple_sign_in_nonces_expiry on apple_sign_in_nonces(expires_at);
