-- Text messages are metered, and the meter is claimed before anything is sent.
--
-- The texts route and the due-reminder sender both lock the account's users row,
-- count this month's delivered messages plus the claims still live, and insert a
-- reservation when the send fits. Without the claim two requests arriving
-- together would both read the same remaining count and both pass a ceiling
-- neither would pass alone. A claim left behind by a crashed send expires after
-- fifteen minutes, so it cannot hold the allowance forever.

create table if not exists text_reservations (
  id          text primary key,
  owner_id    text not null references users(id) on delete cascade,
  texts       integer not null check (texts > 0),
  created_at  timestamptz not null default now()
);

create index if not exists text_reservations_owner_idx
  on text_reservations (owner_id, created_at desc);
