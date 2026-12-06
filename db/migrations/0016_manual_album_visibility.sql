alter table camera_events
  add column if not exists manual_hidden_at timestamptz;
