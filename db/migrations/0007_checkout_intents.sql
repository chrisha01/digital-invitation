-- One unresolved Polar checkout attempt per account (not per plan).
-- A NULL checkout_id is a durable reservation; remote creation is uncertain.
-- Do not clear it by local timeout. Reconcile against Polar before release.
create table if not exists checkout_intents (
  user_id         text primary key references users(id) on delete cascade,
  id              uuid not null unique,
  plan            text not null check (plan in ('letter', 'suite')),
  environment     text not null check (environment in ('sandbox', 'production')),
  organization_id uuid not null,
  product_id      uuid not null,
  checkout_id     uuid unique,
  created_at      timestamptz not null default now()
);
