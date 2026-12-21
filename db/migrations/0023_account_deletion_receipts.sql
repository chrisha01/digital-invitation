-- Retain payment receipts and provider idempotency keys after account deletion.
-- No account identifier remains on a deleted account's receipt.
alter table purchases
  drop constraint if exists purchases_user_id_fkey,
  alter column user_id drop not null;

alter table purchases add constraint purchases_user_id_fkey
  foreign key (user_id) references users(id) on delete set null;
