alter table camera_events
  add column if not exists camera_opens_at timestamptz,
  add column if not exists camera_closes_at timestamptz,
  add column if not exists reveal_at timestamptz;
