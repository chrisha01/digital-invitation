-- Preserve unresolved Polar reservations while binding new BayadGate orders.
alter table checkout_intents
  alter column checkout_id type text using checkout_id::text,
  alter column organization_id drop not null,
  alter column product_id drop not null,
  add column if not exists provider text not null default 'polar',
  add column if not exists amount integer,
  add column if not exists currency text,
  add column if not exists merchant_id text,
  add column if not exists checkout_url text;

alter table checkout_intents add constraint checkout_intents_provider_binding_check check (
  (provider = 'polar' and organization_id is not null and product_id is not null)
  or (provider = 'bayadgate' and organization_id is null and product_id is null
      and amount is not null and amount > 0 and currency is not null and currency = 'PHP'
      and merchant_id is not null and checkout_id is not null and checkout_id = id::text)
);

-- Keep the internal order ID after the reservation is removed on fulfillment.
alter table purchases add column if not exists checkout_intent_id uuid;
create unique index if not exists purchases_checkout_intent_idx
  on purchases (checkout_intent_id) where checkout_intent_id is not null;
