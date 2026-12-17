alter table users add column if not exists time_zone text not null default 'UTC';
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'users' and column_name = 'password_enabled') then
    alter table users add column password_enabled boolean not null default true;
    -- Older Google accounts used a random password indistinguishable from a
    -- user-chosen password. Resetting the password enables this setting.
    update users set password_enabled = false where google_sub is not null;
  end if;
end $$;

create table if not exists account_action_tokens (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  purpose text not null check (purpose in ('email_current', 'email_new', 'delete')),
  target_email text,
  expires_at timestamptz not null,
  unique (user_id, purpose)
);
