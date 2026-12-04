create table if not exists camera_events (
  id            text primary key,
  invitation_id text not null unique references invitations(id) on delete cascade,
  slug          text not null unique,
  title         text not null,
  starts_at     timestamptz,
  shot_limit    integer not null default 5 check (shot_limit between 1 and 20),
  status        text not null default 'collecting'
                  check (status in ('collecting', 'closed', 'revealed')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists camera_handoff_nonces (
  nonce      text primary key,
  expires_at timestamptz not null
);

create table if not exists camera_guests (
  event_id    text not null references camera_events(id) on delete cascade,
  guest_id    text not null,
  shots_used  integer not null default 0 check (shots_used >= 0),
  created_at  timestamptz not null default now(),
  primary key (event_id, guest_id)
);

create table if not exists camera_photos (
  id           text primary key,
  event_id     text not null references camera_events(id) on delete cascade,
  guest_id     text not null,
  object_key   text unique,
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size    integer not null check (byte_size > 0),
  captured_at  timestamptz not null default now(),
  removed_at   timestamptz,
  foreign key (event_id, guest_id) references camera_guests(event_id, guest_id)
    on delete cascade
);

create index if not exists camera_photos_event_captured_idx
  on camera_photos (event_id, captured_at desc);

create index if not exists camera_photos_guest_idx
  on camera_photos (event_id, guest_id);
