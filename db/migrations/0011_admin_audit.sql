-- Keep audit history even if the actor or matched account is later deleted.
-- A null account_id is a valid lookup that did not match. Do not store search terms.
create table if not exists admin_lookup_audit (
  id         bigint generated always as identity primary key,
  actor_id   text not null check (actor_id <> ''),
  account_id text,
  created_at timestamptz not null default now()
);
