-- A receipt's idempotency key is the payment provider's own id for the
-- transaction: a Stripe Checkout session before, a Polar order id now. The
-- column is named for what it holds rather than for one provider.
--
-- Guarded rather than a bare rename so re-running the migrations is safe: the
-- rename happens only while the old column is still there and the new one is
-- not.

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_name = 'purchases' and column_name = 'session_id'
  ) and not exists (
    select 1 from information_schema.columns
    where table_name = 'purchases' and column_name = 'external_id'
  ) then
    alter table purchases rename column session_id to external_id;
  end if;
end $$;

-- Rows written from now on come from Polar.
alter table purchases alter column provider set default 'polar';
