create table if not exists content_rule_acceptances (
  actor_key text not null,
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (actor_key, version)
);
