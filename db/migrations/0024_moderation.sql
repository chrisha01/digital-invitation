create table if not exists moderation_reports (
  id uuid primary key,
  reporter_key text not null,
  subject_key text not null,
  target_type text not null check (target_type in ('event','comment','photo','moment')),
  invitation_id text not null,
  target_id text not null,
  reason text not null check (reason in ('spam','harassment','sexual','privacy','other')),
  details text not null default '',
  status text not null default 'pending' check (status in ('pending','dismissed','actioned')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewer_id text,
  unique (reporter_key, target_type, invitation_id, target_id)
);
create index if not exists moderation_reports_queue on moderation_reports (status, created_at desc);
create index if not exists moderation_reports_hidden on moderation_reports (target_type, invitation_id, target_id) where status = 'actioned';
create table if not exists moderation_blocks (
  id uuid primary key,
  blocker_key text not null,
  subject_key text not null,
  label text not null,
  created_at timestamptz not null default now(),
  unique (blocker_key, subject_key)
);
