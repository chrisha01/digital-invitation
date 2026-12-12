-- Anonymous drafts can only be edited or claimed with a secret issued for that
-- exact invitation. Keep the verifier outside the invitation document so it
-- can never be serialized to guests or editor clients.
create table if not exists invitation_draft_claims (
  invitation_id text primary key references invitations(id) on delete cascade,
  secret_hash   char(64) not null,
  expires_at    timestamptz not null,
  created_at    timestamptz not null default now()
);

create index if not exists invitation_draft_claims_expiry_idx
  on invitation_draft_claims (expires_at);
