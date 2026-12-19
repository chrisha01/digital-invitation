create table if not exists host_push_devices (
  token text primary key,
  user_id text not null references users(id) on delete cascade,
  removal_key_hash text not null,
  updated_at timestamptz not null default now()
);
create index if not exists host_push_devices_user_idx on host_push_devices(user_id);

create table if not exists host_push_queue (
  notification_id text not null references host_notifications(id) on delete cascade,
  token text not null references host_push_devices(token) on delete cascade,
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  primary key (notification_id, token)
);
create index if not exists host_push_queue_available_idx on host_push_queue(available_at);

create table if not exists host_push_receipts (
  receipt_id text primary key,
  token text not null references host_push_devices(token) on delete cascade,
  check_after timestamptz not null default (now() + interval '15 minutes'),
  created_at timestamptz not null default now()
);
create index if not exists host_push_receipts_due_idx on host_push_receipts(check_after);
