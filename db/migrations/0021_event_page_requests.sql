-- Public Event Page requests never contain invitation links or guest tokens.
create table if not exists event_page_requests (
  id text primary key,
  invitation_id text not null references invitations(id) on delete cascade,
  name text not null,
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  guest_id text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (invitation_id, email)
);
create index if not exists event_page_requests_review_idx
  on event_page_requests (invitation_id, status, created_at);
