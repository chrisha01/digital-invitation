-- RSVP notices are written in the same transaction as the guest response.
create table if not exists host_notifications (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  invitation_id text not null references invitations(id) on delete cascade,
  guest_name text not null,
  status text not null check (status in ('yes', 'no', 'maybe')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists host_notifications_user_created_idx
  on host_notifications (user_id, created_at desc);
create index if not exists host_notifications_user_unread_idx
  on host_notifications (user_id) where read_at is null;
