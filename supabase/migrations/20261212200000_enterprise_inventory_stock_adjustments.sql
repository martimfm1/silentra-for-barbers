-- Auditable, idempotent stock adjustments for Enterprise location inventory.
-- The existing inventory_products.stock_quantity remains the stock source of truth.

create table if not exists public.inventory_stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  location_id uuid not null,
  product_id uuid not null,
  previous_stock numeric(12,3) not null check (previous_stock >= 0),
  quantity_delta numeric(12,3) not null,
  stock_after numeric(12,3) not null check (stock_after >= 0),
  reason text not null check (char_length(btrim(reason)) between 3 and 300),
  idempotency_key uuid not null,
  request_fingerprint text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint inventory_stock_adjustments_tenant_id_uidx unique (barbershop_id, id),
  constraint inventory_stock_adjustments_idempotency_uidx unique (barbershop_id, idempotency_key),
  constraint inventory_stock_adjustments_location_fkey
    foreign key (barbershop_id, location_id)
    references public.locations(parent_barbershop_id, id) on delete restrict,
  constraint inventory_stock_adjustments_product_fkey
    foreign key (barbershop_id, product_id, location_id)
    references public.inventory_products(barbershop_id, id, location_id) on delete restrict
);

create index if not exists inventory_stock_adjustments_tenant_created_idx
  on public.inventory_stock_adjustments (barbershop_id, created_at desc, id desc);
create index if not exists inventory_stock_adjustments_location_created_idx
  on public.inventory_stock_adjustments (barbershop_id, location_id, created_at desc);

alter table public.inventory_stock_adjustments enable row level security;
revoke all on table public.inventory_stock_adjustments from public, anon, authenticated, service_role;
grant select on table public.inventory_stock_adjustments to service_role;

create or replace function public.prevent_inventory_stock_adjustment_mutation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception using errcode = '55000',
    message = 'Inventory stock adjustment records are immutable';
end;
$$;

drop trigger if exists inventory_stock_adjustments_append_only on public.inventory_stock_adjustments;
create trigger inventory_stock_adjustments_append_only
before update or delete on public.inventory_stock_adjustments
for each row execute function public.prevent_inventory_stock_adjustment_mutation();

revoke all on function public.prevent_inventory_stock_adjustment_mutation()
  from public, anon, authenticated;
grant execute on function public.prevent_inventory_stock_adjustment_mutation()
  to service_role;

drop function if exists public.adjust_inventory_stock_atomic(uuid, uuid, uuid, uuid, numeric, uuid, text);

create function public.adjust_inventory_stock_atomic(
  p_barbershop_id uuid,
  p_user_id uuid,
  p_location_id uuid,
  p_product_id uuid,
  p_target_stock numeric,
  p_idempotency_key uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_location public.locations;
  v_product public.inventory_products;
  v_existing public.inventory_stock_adjustments;
  v_adjustment_id uuid := gen_random_uuid();
  v_fingerprint text;
  v_stock_delta numeric(12,3);
  v_stock_after numeric(12,3);
  v_assigning_location boolean := false;
begin
  if p_barbershop_id is null or p_user_id is null
    or p_location_id is null or p_product_id is null
    or p_idempotency_key is null or p_target_stock is null
    or p_reason is null or char_length(btrim(p_reason)) < 3
    or char_length(btrim(p_reason)) > 300 then
    raise exception using errcode = '22023', message = 'Invalid inventory adjustment details';
  end if;

  if p_target_stock < 0 or p_target_stock > 100000
    or p_target_stock <> round(p_target_stock, 3) then
    raise exception using errcode = '22023',
      message = 'Target stock must be within limits and have at most three decimal places';
  end if;

  v_fingerprint := md5(jsonb_build_object(
    'location_id', p_location_id,
    'product_id', p_product_id,
    'target_stock', p_target_stock,
    'reason', btrim(p_reason)
  )::text);

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_barbershop_id::text || ':inventory-adjustment:' || p_idempotency_key::text,
      0
    )
  );

  select * into v_existing
  from public.inventory_stock_adjustments
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_fingerprint is distinct from v_fingerprint then
      raise exception using errcode = '22023',
        message = 'Inventory adjustment idempotency key was already used for different details';
    end if;
    return jsonb_build_object(
      'adjustmentId', v_existing.id,
      'locationId', v_existing.location_id,
      'productId', v_existing.product_id,
      'previousStock', v_existing.previous_stock,
      'quantityDelta', v_existing.quantity_delta,
      'stockAfter', v_existing.stock_after,
      'reason', v_existing.reason,
      'createdAt', v_existing.created_at,
      'idempotentReplay', true,
      'unchanged', false
    );
  end if;

  select * into v_location
  from public.locations
  where id = p_location_id
    and parent_barbershop_id = p_barbershop_id
  for share;

  if not found or not v_location.active then
    raise exception using errcode = '42501',
      message = 'Inventory adjustment location is not active or does not belong to this organization';
  end if;

  select * into v_product
  from public.inventory_products
  where id = p_product_id
    and barbershop_id = p_barbershop_id
    and (location_id = p_location_id or location_id is null)
  for update;

  if not found then
    raise exception using errcode = '42501',
      message = 'Inventory adjustment product does not belong to the selected location';
  end if;
  v_assigning_location := v_product.location_id is null;
  if not v_product.active then
    raise exception using errcode = '55000', message = 'Inactive products cannot be adjusted';
  end if;

  v_stock_after := p_target_stock;
  v_stock_delta := v_stock_after - v_product.stock_quantity;
  if v_stock_delta = 0 and not v_assigning_location then
    return jsonb_build_object(
      'adjustmentId', null,
      'locationId', p_location_id,
      'productId', p_product_id,
      'previousStock', v_product.stock_quantity,
      'quantityDelta', 0,
      'stockAfter', v_stock_after,
      'reason', btrim(p_reason),
      'createdAt', now(),
      'idempotentReplay', false,
      'unchanged', true
    );
  end if;

  update public.inventory_products
  set location_id = p_location_id,
      stock_quantity = v_stock_after,
      updated_at = now()
  where id = p_product_id
    and barbershop_id = p_barbershop_id
    and (location_id = p_location_id or location_id is null);

  insert into public.inventory_stock_adjustments (
    id, barbershop_id, location_id, product_id,
    previous_stock, quantity_delta, stock_after,
    reason, idempotency_key, request_fingerprint, created_by
  ) values (
    v_adjustment_id, p_barbershop_id, p_location_id, p_product_id,
    v_product.stock_quantity, v_stock_delta, v_stock_after,
    btrim(p_reason), p_idempotency_key, v_fingerprint, p_user_id
  );

  if v_stock_delta <> 0 then
    insert into public.inventory_movements (
      product_id, barbershop_id, quantity, reason, reference_id, created_by
    ) values (
      p_product_id, p_barbershop_id, v_stock_delta,
      'adjustment', v_adjustment_id, p_user_id
    );
  end if;

  return jsonb_build_object(
    'adjustmentId', v_adjustment_id,
    'locationId', p_location_id,
    'productId', p_product_id,
    'previousStock', v_product.stock_quantity,
    'quantityDelta', v_stock_delta,
    'stockAfter', v_stock_after,
    'reason', btrim(p_reason),
    'createdAt', now(),
    'idempotentReplay', false,
    'unchanged', false,
    'locationAssigned', v_assigning_location
  );
end;
$$;

revoke all on function public.adjust_inventory_stock_atomic(uuid, uuid, uuid, uuid, numeric, uuid, text)
  from public, anon, authenticated;
grant execute on function public.adjust_inventory_stock_atomic(uuid, uuid, uuid, uuid, numeric, uuid, text)
  to service_role;
