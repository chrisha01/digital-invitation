-- Index the public visibility and coarse location separately from the complete
-- invitation JSON so nearby search never needs to load guest records.
alter table invitations
  add column if not exists event_visibility text not null default 'link-only',
  add column if not exists discovery_area text,
  add column if not exists discovery_latitude double precision,
  add column if not exists discovery_longitude double precision;

-- Preserve the old link-sharing behavior for every existing invitation. Only
-- explicitly opted-in future documents can appear in discovery.
update invitations
   set event_visibility = case
     when document->'settings'->>'visibility' in ('private', 'public')
       then document->'settings'->>'visibility'
     else 'link-only'
   end
 where document->'settings'->>'visibility' in ('private', 'public');

create index if not exists invitations_nearby_public_idx
  on invitations (discovery_latitude, discovery_longitude, starts_at)
  where event_visibility = 'public'
    and discovery_area is not null
    and discovery_latitude is not null
    and discovery_longitude is not null
    and starts_at is not null;
