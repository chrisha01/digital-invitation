-- Give guest-specific RSVP links a compact bearer code while keeping the
-- signed, longer destination URLs valid for links that have already been sent.
create table if not exists guest_link_aliases (
  code          text primary key check (code ~ '^[A-Za-z0-9_-]{12}$'),
  invitation_id text not null references invitations(id) on delete cascade,
  guest_id      text not null,
  created_at    timestamptz not null default now(),
  unique (invitation_id, guest_id)
);

create index if not exists guest_link_aliases_invitation_idx
  on guest_link_aliases (invitation_id);

-- Camera links have always used a random 24-character slug. Keep it for
-- existing QR codes and add a separate short path for new shares.
alter table camera_events add column if not exists short_code text;

with numbered as (
  select id, substring(md5(id) from 1 for 12) as base_code,
         row_number() over (partition by substring(md5(id) from 1 for 12) order by id) as collision
  from camera_events
  where short_code is null
)
update camera_events event
   set short_code = case when numbered.collision = 1 then numbered.base_code
                         else substring(md5(event.id || ':' || numbered.collision) from 1 for 12) end
  from numbered
 where numbered.id = event.id;

alter table camera_events alter column short_code set not null;
create unique index if not exists camera_events_short_code_idx on camera_events (short_code);
