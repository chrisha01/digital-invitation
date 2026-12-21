-- Retain a non-reversible purchase fingerprint to prevent replay after account deletion.
create table if not exists google_play_purchases (
  token_hash text primary key check (length(token_hash) = 64),
  user_id text references users(id) on delete set null,
  product_id text not null,
  plan text not null check (plan in ('letter', 'suite')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists google_play_purchases_user_idx on google_play_purchases(user_id);

-- Maps the opaque identifier supplied to Play back to the signed-in account.
create table if not exists google_play_accounts (
  account_id text primary key,
  user_id text not null unique references users(id) on delete cascade,
  baseline_plan text check (baseline_plan in ('note', 'letter', 'suite'))
);
-- A void may arrive before purchase delivery. Keep a tombstone to prevent a
-- later delivery from restoring a refunded entitlement.
create table if not exists google_play_voids (
  token_hash text primary key check (length(token_hash) = 64),
  created_at timestamptz not null default now()
);
