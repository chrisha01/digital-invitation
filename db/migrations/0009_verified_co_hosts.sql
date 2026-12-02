-- New grants are independent of the editor document. Each is pending until
-- its emailed link is accepted by an authenticated account with that address.
alter table invitations add column if not exists co_host_grants jsonb not null default '[]'::jsonb;
create index if not exists invitations_co_host_grants_idx
  on invitations using gin (co_host_grants jsonb_path_ops);

-- Legacy email-only entries never established mailbox ownership. The owner
-- needs to invite those people again; none are migrated as accepted grants.
update invitations
   set collaborators = '{}', document = document - 'collaborators' - 'pendingCollaborators' - 'collaboratorAccountIds'
 where cardinality(collaborators) > 0 or document ?| array['collaborators', 'pendingCollaborators', 'collaboratorAccountIds'];
