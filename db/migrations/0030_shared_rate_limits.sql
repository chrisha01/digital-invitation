create table if not exists shared_rate_limits (
  key_hash text primary key,
  value double precision not null,
  allowed boolean not null default true,
  updated_at timestamptz not null,
  expires_at timestamptz not null
);
create index if not exists shared_rate_limits_expiry_idx on shared_rate_limits(expires_at);
