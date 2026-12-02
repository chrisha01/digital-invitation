-- The ledger belongs to the account, not the invitation or its capped history.
-- Each reserved slot costs one allowance unit until definitely rejected. In-flight
-- and ambiguous slots are never auto-released within their UTC accounting month.
create table sms_dispatch_slots (
  reservation_id text not null,
  slot           integer not null check (slot > 0),
  owner_id       text not null references users(id) on delete cascade,
  month_start    date not null,
  outcome        text not null default 'held' check (outcome in ('held', 'accepted', 'rejected', 'unknown')),
  provider       text check (provider in ('twilio', 'webhook')),
  provider_id    text,
  created_at     timestamptz not null default now(),
  settled_at     timestamptz,
  primary key (reservation_id, slot),
  check ((outcome = 'held') = (settled_at is null)),
  check ((outcome = 'held') = (provider is null)),
  check (provider_id is null or outcome = 'accepted')
);

create index sms_dispatch_slots_meter_idx on sms_dispatch_slots (owner_id, month_start)
  where outcome <> 'rejected';

-- Old history is capped and deletable, so even a zero count is not proof that
-- an account has unused quota. Hold all pre-cutover accounts for the remainder
-- of this UTC month, including accounts that could upgrade back to a paid plan.
-- This hold is separate from recorded use and ages out at the next UTC month.
create table sms_cutover_holds (
  owner_id    text not null references users(id) on delete cascade,
  month_start date not null,
  primary key (owner_id, month_start)
);

lock table users in share mode;
insert into sms_cutover_holds (owner_id, month_start)
select id, date_trunc('month', now() at time zone 'UTC')::date from users;
