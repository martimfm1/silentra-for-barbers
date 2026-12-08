-- Atomic, auditable stock transfers between Enterprise locations.
-- Inventory remains stored in inventory_products.stock_quantity; this ledger
-- records both sides of each transfer without introducing a second stock source.

create unique index if not exists locations_tenant_id_uidx
  on public.locations (parent_barbershop_id, id);

create unique index if not exists inventory_products_tenant_id_uidx
  on public.inventory_products (barbershop_id, id);

create unique index if not exists inventory_products_tenant_id_location_uidx
  on public.inventory_products (barbershop_id, id, location_id);

alter table public.inventory_movements
  drop constraint if exists inventory_movements_reason_check;
alter table public.inventory_movements
  add constraint inventory_movements_reason_check
  check (reason in ('purchase', 'sale', 'adjustment', 'return', 'waste', 'transfer'));

create table if not exists public.inventory_stock_transfers (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  source_location_id uuid not null,
  destination_location_id uuid not null,
  source_product_id uuid not null,
  destination_product_id uuid not null,
  sku text not null check (char_length(btrim(sku)) between 1 and 80),
  product_name text not null check (char_length(btrim(product_name)) between 1 and 160),
  quantity numeric(12,3) not null check (quantity > 0),
  reason text not null check (char_length(btrim(reason)) between 3 and 300),
  status text not null default 'completed' check (status = 'completed'),
  idempotency_key uuid not null,
  request_fingerprint text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint inventory_stock_transfers_source_location_fkey
    foreign key (barbershop_id, source_location_id)
    references public.locations(parent_barbershop_id, id) on delete restrict,
  constraint inventory_stock_transfers_destination_location_fkey
    foreign key (barbershop_id, destination_location_id)
    references public.locations(parent_barbershop_id, id) on delete restrict,
  constraint inventory_stock_transfers_source_product_fkey
    foreign key (barbershop_id, source_product_id, source_location_id)
    references public.inventory_products(barbershop_id, id, location_id) on delete restrict,
  constraint inventory_stock_transfers_destination_product_fkey
    foreign key (barbershop_id, destination_product_id, destination_location_id)
    references public.inventory_products(barbershop_id, id, location_id) on delete restrict,
  constraint inventory_stock_transfers_different_locations_check
    check (source_location_id <> destination_location_id),
  constraint inventory_stock_transfers_different_products_check
    check (source_product_id <> destination_product_id),
  constraint inventory_stock_transfers_tenant_id_uidx unique (barbershop_id, id),
  constraint inventory_stock_transfers_idempotency_uidx unique (barbershop_id, idempotency_key)
);

create index if not exists inventory_stock_transfers_tenant_created_idx
  on public.inventory_stock_transfers (barbershop_id, created_at desc, id desc);
create index if not exists inventory_stock_transfers_source_location_idx
  on public.inventory_stock_transfers (barbershop_id, source_location_id, created_at desc);
create index if not exists inventory_stock_transfers_destination_location_idx
  on public.inventory_stock_transfers (barbershop_id, destination_location_id, created_at desc);

alter table public.inventory_stock_transfers enable row level security;
revoke all on table public.inventory_stock_transfers from public, anon, authenticated, service_role;
grant select on table public.inventory_stock_transfers to service_role;

create or replace function public.prevent_inventory_stock_transfer_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception using errcode = '55000',
    message = 'Inventory stock transfer records are immutable';
end;
$$;

drop trigger if exists inventory_stock_transfers_append_only on public.inventory_stock_transfers;
create trigger inventory_stock_transfers_append_only
before update or delete on public.inventory_stock_transfers
for each row execute function public.prevent_inventory_stock_transfer_mutation();

revoke all on function public.prevent_inventory_stock_transfer_mutation()
  from public, anon, authenticated;
grant execute on function public.prevent_inventory_stock_transfer_mutation()
  to service_role;

create or replace function public.transfer_inventory_stock_atomic(
  p_barbershop_id uuid,
  p_user_id uuid,
  p_source_location_id uuid,
  p_destination_location_id uuid,
  p_source_product_id uuid,
  p_destination_product_id uuid,
  p_quantity numeric,
  p_idempotency_key uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source_location public.locations;
  v_destination_location public.locations;
  v_source_product public.inventory_products;
  v_destination_product public.inventory_products;
  v_existing public.inventory_stock_transfers;
  v_transfer_id uuid := gen_random_uuid();
  v_fingerprint text;
  v_source_stock numeric(12,3);
  v_destination_stock numeric(12,3);
begin
  if p_barbershop_id is null or p_user_id is null
    or p_source_location_id is null or p_destination_location_id is null
    or p_source_product_id is null or p_destination_product_id is null
    or p_idempotency_key is null or p_quantity is null
    or p_reason is null or char_length(btrim(p_reason)) < 3
    or char_length(btrim(p_reason)) > 300 then
    raise exception using errcode = '22023', message = 'Invalid inventory transfer details';
  end if;

  if p_source_location_id = p_destination_location_id
    or p_source_product_id = p_destination_product_id then
    raise exception using errcode = '22023', message = 'Source and destination must be different';
  end if;

  if p_quantity <= 0 or p_quantity > 100000
    or p_quantity <> round(p_quantity, 3) then
    raise exception using errcode = '22023',
      message = 'Transfer quantity must be positive with at most three decimal places';
  end if;

  v_fingerprint := md5(jsonb_build_object(
    'source_location_id', p_source_location_id,
    'destination_location_id', p_destination_location_id,
    'source_product_id', p_source_product_id,
    'destination_product_id', p_destination_product_id,
    'quantity', p_quantity,
    'reason', btrim(p_reason)
  )::text);

  perform pg_advisory_xact_lock(
    hashtextextended(p_barbershop_id::text || ':inventory-transfer:' || p_idempotency_key::text, 0)
  );

  select * into v_existing
  from public.inventory_stock_transfers
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_fingerprint is distinct from v_fingerprint then
      raise exception using errcode = '22023',
        message = 'Inventory transfer idempotency key was already used for different details';
    end if;
    return jsonb_build_object(
      'transferId', v_existing.id,
      'status', v_existing.status,
      'sourceLocationId', v_existing.source_location_id,
      'destinationLocationId', v_existing.destination_location_id,
      'sourceProductId', v_existing.source_product_id,
      'destinationProductId', v_existing.destination_product_id,
      'sku', v_existing.sku,
      'productName', v_existing.product_name,
      'quantity', v_existing.quantity,
      'createdAt', v_existing.created_at,
      'idempotentReplay', true
    );
  end if;

  select * into v_source_location
  from public.locations
  where id = p_source_location_id
    and parent_barbershop_id = p_barbershop_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Source location does not belong to this barbershop';
  end if;
  if not v_source_location.active then
    raise exception using errcode = '55000', message = 'Source location is inactive';
  end if;

  select * into v_destination_location
  from public.locations
  where id = p_destination_location_id
    and parent_barbershop_id = p_barbershop_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Destination location does not belong to this barbershop';
  end if;
  if not v_destination_location.active then
    raise exception using errcode = '55000', message = 'Destination location is inactive';
  end if;

  -- Lock both product rows in a deterministic order to avoid opposite-direction deadlocks.
  perform product.id
  from public.inventory_products product
  where product.barbershop_id = p_barbershop_id
    and product.id in (p_source_product_id, p_destination_product_id)
  order by product.id
  for update;

  select * into v_source_product
  from public.inventory_products
  where id = p_source_product_id
    and barbershop_id = p_barbershop_id;

  select * into v_destination_product
  from public.inventory_products
  where id = p_destination_product_id
    and barbershop_id = p_barbershop_id;

  if v_source_product.id is null or v_destination_product.id is null then
    raise exception using errcode = '42501', message = 'Transfer product does not belong to this barbershop';
  end if;

  if v_source_product.location_id is distinct from p_source_location_id
    or v_destination_product.location_id is distinct from p_destination_location_id then
    raise exception using errcode = '42501', message = 'Transfer product does not belong to the selected location';
  end if;

  if not v_source_product.active or not v_destination_product.active then
    raise exception using errcode = '55000', message = 'Inactive products cannot be transferred';
  end if;

  if coalesce(nullif(btrim(v_source_product.sku), ''), '') = ''
    or lower(btrim(v_source_product.sku)) <> lower(btrim(v_destination_product.sku)) then
    raise exception using errcode = '22023',
      message = 'Source and destination products must have the same SKU';
  end if;

  if v_source_product.stock_quantity < p_quantity then
    raise exception using errcode = '22023', message = 'Insufficient source stock for this transfer';
  end if;

  insert into public.inventory_stock_transfers (
    id, barbershop_id, source_location_id, destination_location_id,
    source_product_id, destination_product_id, sku, product_name,
    quantity, reason, idempotency_key, request_fingerprint, created_by
  ) values (
    v_transfer_id, p_barbershop_id, p_source_location_id, p_destination_location_id,
    p_source_product_id, p_destination_product_id, btrim(v_source_product.sku),
    v_source_product.name, p_quantity, btrim(p_reason), p_idempotency_key,
    v_fingerprint, p_user_id
  );

  update public.inventory_products
  set stock_quantity = stock_quantity - p_quantity,
      updated_at = now()
  where id = p_source_product_id
    and barbershop_id = p_barbershop_id
  returning stock_quantity into v_source_stock;

  update public.inventory_products
  set stock_quantity = stock_quantity + p_quantity,
      updated_at = now()
  where id = p_destination_product_id
    and barbershop_id = p_barbershop_id
  returning stock_quantity into v_destination_stock;

  insert into public.inventory_movements (
    product_id, barbershop_id, quantity, reason, reference_id, created_by
  ) values (
    p_source_product_id, p_barbershop_id, -p_quantity, 'transfer', v_transfer_id, p_user_id
  ), (
    p_destination_product_id, p_barbershop_id, p_quantity, 'transfer', v_transfer_id, p_user_id
  );

  return jsonb_build_object(
    'transferId', v_transfer_id,
    'status', 'completed',
    'sourceLocationId', p_source_location_id,
    'destinationLocationId', p_destination_location_id,
    'sourceProductId', p_source_product_id,
    'destinationProductId', p_destination_product_id,
    'sku', btrim(v_source_product.sku),
    'productName', v_source_product.name,
    'quantity', p_quantity,
    'sourceStockAfter', v_source_stock,
    'destinationStockAfter', v_destination_stock,
    'createdAt', now(),
    'idempotentReplay', false
  );
end;
$$;

revoke all on function public.transfer_inventory_stock_atomic(uuid, uuid, uuid, uuid, uuid, uuid, numeric, uuid, text)
  from public, anon, authenticated;
grant execute on function public.transfer_inventory_stock_atomic(uuid, uuid, uuid, uuid, uuid, uuid, numeric, uuid, text)
  to service_role;
