-- Optional rollback for 20261212210000_enterprise_multi_location_inventory.
-- This rollback is intentionally blocked when the new tables contain operational
-- history; export and reconcile supplier receipts, reservations and movement rows first.
begin;
do $$
begin
  if exists (select 1 from public.inventory_purchases)
     or exists (select 1 from public.inventory_stock_reservations)
     or exists (select 1 from public.inventory_suppliers)
     or exists (select 1 from public.inventory_stock_transfers where status <> 'completed')
     or exists (select 1 from public.inventory_products where parent_product_id is not null or track_stock = false or reserved_stock_quantity <> 0 or cost_price is not null or barcode is not null)
     or exists (select 1 from public.inventory_movements where location_id is not null or stock_after is not null or unit_cost is not null or notes is not null or idempotency_key is not null) then
    raise exception 'Rollback blocked: inventory suppliers, purchases or reservations contain data. Export and reconcile before rollback.';
  end if;
end;
$$;
drop function if exists public.create_inventory_product_variant_atomic(uuid,uuid,uuid,uuid,text,text,text,text,numeric,numeric,numeric,boolean);
drop function if exists public.receive_inventory_purchase_atomic(uuid,uuid,uuid,uuid,text,uuid,jsonb);
drop function if exists public.record_inventory_stock_movement_atomic(uuid,uuid,uuid,uuid,numeric,text,uuid,text,numeric);
drop function if exists public.update_inventory_stock_reservation_atomic(uuid,uuid,uuid,text);
drop function if exists public.reserve_inventory_stock_atomic(uuid,uuid,uuid,uuid,numeric,text,uuid,uuid);
drop function if exists public.update_inventory_stock_transfer_atomic(uuid,uuid,uuid,text);
drop function if exists public.create_inventory_stock_transfer_atomic(uuid,uuid,uuid,uuid,uuid,uuid,numeric,uuid,text);
-- Keep the compatibility transfer wrapper and restored POS implementation under a
-- follow-up reviewed rollback rather than recreating an obsolete stock RPC blindly.
drop trigger if exists inventory_movements_append_only on public.inventory_movements;
drop trigger if exists inventory_movements_set_location on public.inventory_movements;
drop trigger if exists inventory_stock_transfers_status_guard on public.inventory_stock_transfers;
drop function if exists public.prevent_inventory_movement_mutation();
drop function if exists public.set_inventory_movement_location();
drop function if exists public.guard_inventory_stock_transfer_update();
create trigger inventory_stock_transfers_append_only
before update or delete on public.inventory_stock_transfers
for each row execute function public.prevent_inventory_stock_transfer_mutation();
drop table if exists public.inventory_stock_reservations;
drop table if exists public.inventory_purchase_items;
drop table if exists public.inventory_purchases;
drop table if exists public.inventory_suppliers;
alter table public.inventory_stock_transfers
  drop column if exists shipped_at,
  drop column if exists received_at,
  drop column if exists cancelled_at;
alter table public.inventory_stock_transfers
  drop constraint if exists inventory_stock_transfers_status_check;
alter table public.inventory_stock_transfers
  add constraint inventory_stock_transfers_status_check check (status = 'completed');
alter table public.inventory_movements
  drop constraint if exists inventory_movements_location_fkey,
  drop constraint if exists inventory_movements_reason_check,
  add constraint inventory_movements_reason_check
    check (reason in ('purchase','sale','adjustment','return','waste','transfer')),
  drop constraint if exists inventory_movements_unit_cost_check,
  drop constraint if exists inventory_movements_notes_check,
  drop column if exists location_id,
  drop column if exists stock_after,
  drop column if exists unit_cost,
  drop column if exists notes,
  drop column if exists idempotency_key,
  drop column if exists request_fingerprint;
alter table public.inventory_products
  drop constraint if exists inventory_products_parent_product_fkey,
  drop constraint if exists inventory_products_reserved_stock_check,
  drop constraint if exists inventory_products_cost_price_check,
  drop constraint if exists inventory_products_barcode_check,
  drop constraint if exists inventory_products_variant_label_check,
  drop column if exists track_stock,
  drop column if exists reserved_stock_quantity,
  drop column if exists cost_price,
  drop column if exists barcode,
  drop column if exists parent_product_id,
  drop column if exists variant_label;
drop index if exists public.inventory_products_parent_idx;
drop index if exists public.inventory_products_barcode_location_idx;
drop index if exists public.inventory_products_low_stock_location_idx;
drop index if exists public.inventory_movements_location_created_idx;
drop index if exists public.inventory_movements_product_reason_idx;
drop index if exists public.inventory_movements_idempotency_uidx;

drop policy if exists inventory_suppliers_staff_read on public.inventory_suppliers;
drop policy if exists inventory_purchases_staff_read on public.inventory_purchases;
drop policy if exists inventory_purchase_items_staff_read on public.inventory_purchase_items;
drop policy if exists inventory_products_staff_read on public.inventory_products;
create policy inventory_products_staff_read on public.inventory_products for select to authenticated
using (private.has_barbershop_permission(barbershop_id, array['pos','inventory']::text[]));
drop policy if exists inventory_movements_staff_read on public.inventory_movements;
create policy inventory_movements_staff_read on public.inventory_movements for select to authenticated
using (private.has_barbershop_permission(barbershop_id, array['inventory']::text[]));


-- Restore original RPC bodies only when the guard above confirms no new data would be lost.
create or replace function public.create_pos_transaction_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_client_id uuid,
  p_appointment_id uuid,
  p_payment_method text,
  p_discount numeric,
  p_created_by uuid,
  p_items jsonb
)
returns public.pos_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.pos_transactions;
  v_item jsonb;
  v_product public.inventory_products;
  v_service public.services;
  v_product_id uuid;
  v_service_id uuid;
  v_quantity numeric;
  v_unit_price numeric;
  v_expected_price numeric;
  v_description text;
  v_subtotal numeric := 0;
  v_discount numeric := greatest(coalesce(p_discount, 0), 0);
  v_total numeric;
begin
  if p_payment_method not in ('cash', 'card', 'transfer', 'other', 'split') then
    raise exception using errcode = '22023', message = 'Invalid payment method';
  end if;

  if p_created_by is null then
    raise exception using errcode = '22023', message = 'Created by is required';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception using errcode = '22023', message = 'At least one POS item is required';
  end if;

  if p_location_id is not null and not exists (
    select 1 from public.locations l
    where l.id = p_location_id and l.parent_barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'Location does not belong to this barbershop';
  end if;

  if p_client_id is not null and not exists (
    select 1 from public.users u
    where u.id = p_client_id and u.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'Client does not belong to this barbershop';
  end if;

  if p_appointment_id is not null and not exists (
    select 1 from public.appointments a
    where a.id = p_appointment_id and a.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'Appointment does not belong to this barbershop';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item->>'productId', '')::uuid;
    v_service_id := nullif(v_item->>'serviceId', '')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unitPrice')::numeric;
    v_description := left(trim(coalesce(v_item->>'description', '')), 200);

    if (v_product_id is null and v_service_id is null) or (v_product_id is not null and v_service_id is not null) then
      raise exception using errcode = '22023', message = 'Each POS item must reference exactly one product or service';
    end if;

    if v_quantity is null or v_quantity <= 0 or v_quantity > 100000 then
      raise exception using errcode = '22023', message = 'Invalid item quantity';
    end if;

    if v_unit_price is null or v_unit_price < 0 then
      raise exception using errcode = '22023', message = 'Invalid item price';
    end if;

    if v_description = '' then
      raise exception using errcode = '22023', message = 'Item description is required';
    end if;

    if v_product_id is not null then
      select * into v_product
      from public.inventory_products
      where id = v_product_id and barbershop_id = p_barbershop_id and active = true
      for update;

      if not found then
        raise exception using errcode = '42501', message = 'Product does not belong to this barbershop';
      end if;

      v_expected_price := v_product.unit_price;

      if round(v_unit_price, 2) <> round(v_expected_price, 2) then
        raise exception using errcode = '22023', message = 'Product price changed; refresh the POS';
      end if;

      if v_product.stock_quantity < v_quantity then
        raise exception using errcode = 'P0001', message = format('Insufficient stock for product %s', v_product.name);
      end if;
    else
      select s.* into v_service
      from public.services s
      where s.id = v_service_id and s.barbershop_id = p_barbershop_id;

      if not found then
        raise exception using errcode = '42501', message = 'Service does not belong to this barbershop';
      end if;

      v_expected_price := v_service.price;

      if round(v_unit_price, 2) <> round(v_expected_price, 2) then
        raise exception using errcode = '22023', message = 'Service price changed; refresh the POS';
      end if;
    end if;

    v_subtotal := v_subtotal + round(v_quantity * v_expected_price, 2);
  end loop;

  v_subtotal := round(v_subtotal, 2);
  v_discount := least(v_discount, v_subtotal);
  v_total := round(v_subtotal - v_discount, 2);

  insert into public.pos_transactions (
    barbershop_id, location_id, client_id, appointment_id,
    subtotal, discount, total, payment_method, status, created_by
  ) values (
    p_barbershop_id, p_location_id, p_client_id, p_appointment_id,
    v_subtotal, v_discount, v_total, p_payment_method, 'completed', p_created_by
  ) returning * into v_transaction;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item->>'productId', '')::uuid;
    v_service_id := nullif(v_item->>'serviceId', '')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unitPrice')::numeric;
    v_description := left(trim(coalesce(v_item->>'description', '')), 200);

    insert into public.pos_transaction_items (
      transaction_id, product_id, service_id, description, quantity, unit_price
    ) values (
      v_transaction.id, v_product_id, v_service_id, v_description, v_quantity, v_unit_price
    );

    if v_product_id is not null then
      update public.inventory_products
      set stock_quantity = stock_quantity - v_quantity,
          updated_at = now()
      where id = v_product_id and barbershop_id = p_barbershop_id;

      insert into public.inventory_movements (
        product_id, barbershop_id, quantity, reason, reference_id, created_by
      ) values (
        v_product_id, p_barbershop_id, -v_quantity, 'sale', v_transaction.id, p_created_by
      );
    end if;
  end loop;

  return v_transaction;
end;
$$;
revoke all on function public.create_pos_transaction_atomic(uuid,uuid,uuid,uuid,text,numeric,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.create_pos_transaction_atomic(uuid,uuid,uuid,uuid,text,numeric,uuid,jsonb) to service_role;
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
revoke all on function public.transfer_inventory_stock_atomic(uuid,uuid,uuid,uuid,uuid,uuid,numeric,uuid,text) from public, anon, authenticated;
grant execute on function public.transfer_inventory_stock_atomic(uuid,uuid,uuid,uuid,uuid,uuid,numeric,uuid,text) to service_role;
create or replace function public.create_marketplace_order_atomic(
  p_barbershop_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_notes text,
  p_items jsonb,
  p_fulfillment_method text default 'pickup',
  p_shipping_address text default null,
  p_shipping_city text default null,
  p_shipping_postal_code text default null,
  p_shipping_country text default 'PT'
) returns public.marketplace_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.marketplace_orders;
  v_item jsonb;
  v_product public.inventory_products;
  v_product_id uuid;
  v_quantity numeric;
  v_subtotal numeric(12,2) := 0;
  v_item_total numeric(12,2);
  v_created_by uuid;
  v_sales_mode text;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one product is required';
  end if;

  select marketplace_sales_mode, created_by
    into v_sales_mode, v_created_by
  from public.barbershops
  where id = p_barbershop_id
    and is_public_in_directory is not false;

  if not found then
    raise exception 'Marketplace unavailable';
  end if;

  if v_sales_mode <> 'physical_and_online' then
    raise exception 'Online marketplace sales are disabled for this barbershop';
  end if;

  if p_fulfillment_method not in ('pickup', 'delivery') then
    raise exception 'Invalid fulfillment method';
  end if;

  if p_fulfillment_method = 'delivery' then
    if nullif(trim(coalesce(p_shipping_address, '')), '') is null
      or nullif(trim(coalesce(p_shipping_city, '')), '') is null
      or nullif(trim(coalesce(p_shipping_postal_code, '')), '') is null then
      raise exception 'Shipping address is required';
    end if;
  end if;

  insert into public.marketplace_orders (
    barbershop_id,
    customer_name,
    customer_email,
    customer_phone,
    notes,
    fulfillment_method,
    shipping_address,
    shipping_city,
    shipping_postal_code,
    shipping_country
  ) values (
    p_barbershop_id,
    left(trim(p_customer_name), 160),
    lower(left(trim(p_customer_email), 320)),
    left(trim(p_customer_phone), 40),
    nullif(left(trim(coalesce(p_notes, '')), 1000), ''),
    p_fulfillment_method,
    case when p_fulfillment_method = 'delivery' then nullif(left(trim(coalesce(p_shipping_address, '')), 300), '') else null end,
    case when p_fulfillment_method = 'delivery' then nullif(left(trim(coalesce(p_shipping_city, '')), 120), '') else null end,
    case when p_fulfillment_method = 'delivery' then nullif(left(trim(coalesce(p_shipping_postal_code, '')), 30), '') else null end,
    case when p_fulfillment_method = 'delivery' then left(trim(coalesce(p_shipping_country, 'PT')), 80) else null end
  ) returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_product_id := (v_item->>'productId')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;

    if v_quantity is null or v_quantity <= 0 or v_quantity > 50 then
      raise exception 'Invalid product quantity';
    end if;

    select * into v_product
    from public.inventory_products
    where id = v_product_id
      and barbershop_id = p_barbershop_id
      and active = true
      and marketplace_visible = true
      and stock_quantity >= v_quantity
    for update;

    if not found then
      raise exception 'Product unavailable or insufficient stock';
    end if;

    v_item_total := round(v_product.unit_price * v_quantity, 2);
    v_subtotal := v_subtotal + v_item_total;

    insert into public.marketplace_order_items (
      order_id, product_id, product_name, unit_price, quantity
    ) values (
      v_order.id, v_product.id, v_product.name, v_product.unit_price, v_quantity
    );

    update public.inventory_products
    set stock_quantity = stock_quantity - v_quantity,
        updated_at = now()
    where id = v_product.id;

    if v_created_by is not null then
      insert into public.inventory_movements (
        product_id, barbershop_id, quantity, reason, reference_id, created_by
      ) values (
        v_product.id, p_barbershop_id, -v_quantity, 'sale', v_order.id, v_created_by
      );
    end if;
  end loop;

  update public.marketplace_orders
  set subtotal = v_subtotal,
      total = v_subtotal,
      updated_at = now()
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;
revoke all on function public.create_marketplace_order_atomic(uuid,text,text,text,text,jsonb,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.create_marketplace_order_atomic(uuid,text,text,text,text,jsonb,text,text,text,text,text) to service_role;
create or replace function public.cancel_marketplace_order_atomic(
  p_order_id uuid,
  p_barbershop_id uuid
) returns public.marketplace_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.marketplace_orders;
  v_item record;
  v_created_by uuid;
begin
  select * into v_order
  from public.marketplace_orders
  where id = p_order_id and barbershop_id = p_barbershop_id
  for update;

  if not found then raise exception 'Order not found'; end if;
  if v_order.status = 'cancelled' then return v_order; end if;
  if v_order.status = 'completed' then raise exception 'Completed order cannot be cancelled'; end if;

  select created_by into v_created_by from public.barbershops where id = p_barbershop_id;

  for v_item in
    select product_id, quantity from public.marketplace_order_items where order_id = p_order_id
  loop
    update public.inventory_products
    set stock_quantity = stock_quantity + v_item.quantity,
        updated_at = now()
    where id = v_item.product_id and barbershop_id = p_barbershop_id;

    if v_created_by is not null then
      insert into public.inventory_movements (
        product_id, barbershop_id, quantity, reason, reference_id, created_by
      ) values (
        v_item.product_id, p_barbershop_id, v_item.quantity, 'return', p_order_id, v_created_by
      );
    end if;
  end loop;

  update public.marketplace_orders
  set status = 'cancelled', updated_at = now()
  where id = p_order_id
  returning * into v_order;

  return v_order;
end;
$$;
revoke all on function public.cancel_marketplace_order_atomic(uuid,uuid) from public, anon, authenticated;
grant execute on function public.cancel_marketplace_order_atomic(uuid,uuid) to service_role;
create or replace function public.refund_pos_transaction_atomic(
  p_transaction_id uuid,
  p_barbershop_id uuid,
  p_user_id uuid,
  p_mode text default 'refund'
)
returns public.pos_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.pos_transactions;
  v_item record;
  v_product public.inventory_products;
  v_target_status text;
begin
  if p_transaction_id is null or p_barbershop_id is null or p_user_id is null then
    raise exception using errcode = '22023', message = 'Transaction, barbershop and user are required';
  end if;

  if p_mode not in ('refund', 'void') then
    raise exception using errcode = '22023', message = 'Invalid POS reversal mode';
  end if;

  select * into v_transaction
  from public.pos_transactions
  where id = p_transaction_id
    and barbershop_id = p_barbershop_id
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Transaction does not belong to this barbershop';
  end if;

  if exists (
    select 1
    from public.pos_transaction_refunds refund
    where refund.barbershop_id = p_barbershop_id
      and refund.transaction_id = p_transaction_id
  ) then
    raise exception using errcode = '40902',
      message = 'Transaction has item-level refunds; use the item refund workflow';
  end if;

  if v_transaction.status <> 'completed' then
    raise exception using errcode = '40901', message = 'Only completed transactions can be refunded or voided';
  end if;

  for v_item in
    select i.*
    from public.pos_transaction_items i
    where i.transaction_id = v_transaction.id
      and i.product_id is not null
    order by i.product_id
  loop
    select * into v_product
    from public.inventory_products
    where id = v_item.product_id
      and barbershop_id = p_barbershop_id
    for update;

    if not found then
      raise exception using errcode = '42501', message = 'POS product does not belong to this barbershop';
    end if;

    update public.inventory_products
    set stock_quantity = stock_quantity + v_item.quantity,
        updated_at = now()
    where id = v_item.product_id
      and barbershop_id = p_barbershop_id;

    insert into public.inventory_movements (
      product_id, barbershop_id, quantity, reason, reference_id, created_by
    ) values (
      v_item.product_id, p_barbershop_id, v_item.quantity, 'return', v_transaction.id, p_user_id
    );
  end loop;

  v_target_status := case when p_mode = 'void' then 'void' else 'refunded' end;

  update public.pos_transactions
  set status = v_target_status
  where id = v_transaction.id
  returning * into v_transaction;

  return v_transaction;
end;
$$;
revoke all on function public.refund_pos_transaction_atomic(uuid,uuid,uuid,text) from public, anon, authenticated, service_role;
create or replace function public.refund_pos_transaction_items_atomic(
  p_transaction_id uuid,
  p_barbershop_id uuid,
  p_user_id uuid,
  p_cash_session_id uuid,
  p_idempotency_key uuid,
  p_reason text,
  p_items jsonb,
  p_payments jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.pos_transactions;
  v_session public.pos_cash_sessions;
  v_item public.pos_transaction_items;
  v_product_id uuid;
  v_product record;
  v_submission jsonb;
  v_payment jsonb;
  v_refund_id uuid := gen_random_uuid();
  v_refund_total_cents bigint := 0;
  v_cash_refund_cents bigint := 0;
  v_payment_total_cents bigint := 0;
  v_paid_cents bigint;
  v_already_refunded_cents bigint;
  v_amount_cents bigint;
  v_subtotal_cents bigint;
  v_discount_cents bigint;
  v_gross_before_cents bigint;
  v_gross_line_cents bigint;
  v_discount_before_cents bigint;
  v_discount_after_cents bigint;
  v_net_line_cents bigint;
  v_returned_quantity numeric(12,3);
  v_next_returned_quantity numeric(12,3);
  v_previous_amount_cents bigint;
  v_target_amount_cents bigint;
  v_line_refund_cents bigint;
  v_expected_cash numeric(12,2);
  v_cash_refund_amount numeric(12,2);
  v_request_fingerprint text;
  v_canonical_items jsonb;
  v_canonical_payments jsonb;
  v_computed_items jsonb := '[]'::jsonb;
  v_existing public.pos_transaction_refunds;
  v_seen_items uuid[] := array[]::uuid[];
  v_seen_methods text[] := array[]::text[];
  v_method text;
  v_status text;
  v_all_items_returned boolean;
begin
  if p_transaction_id is null or p_barbershop_id is null
    or p_user_id is null or p_cash_session_id is null
    or p_idempotency_key is null
    or p_reason is null or char_length(trim(p_reason)) < 3
    or char_length(trim(p_reason)) > 300 then
    raise exception using errcode = '22023', message = 'Invalid item refund details';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Refund items must be an array';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100 then
    raise exception using errcode = '22023', message = 'A refund must contain between 1 and 100 items';
  end if;
  if jsonb_typeof(p_payments) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Refund payments must be an array';
  end if;
  if jsonb_array_length(p_payments) > 4 then
    raise exception using errcode = '22023', message = 'Refund payments must contain at most four methods';
  end if;

  -- Validate and canonicalize item-return inputs before fingerprinting.
  for v_submission in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_submission) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Refund item must be an object';
    end if;
    if exists (
      select 1 from jsonb_object_keys(v_submission) as input_key(key)
      where key not in ('transactionItemId', 'quantity')
    ) then
      raise exception using errcode = '22023', message = 'Refund item contains unsupported fields';
    end if;
    if coalesce(v_submission->>'transactionItemId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception using errcode = '22023', message = 'Refund item identifier must be a UUID';
    end if;
    if (v_submission->>'quantity')::numeric <= 0
      or (v_submission->>'quantity')::numeric > 100000
      or (v_submission->>'quantity')::numeric <> round((v_submission->>'quantity')::numeric, 3) then
      raise exception using errcode = '22023', message = 'Refund quantity must be positive with at most three decimal places';
    end if;
    if (v_submission->>'transactionItemId')::uuid = any(v_seen_items) then
      raise exception using errcode = '22023', message = 'A transaction item can only appear once per refund';
    end if;
    v_seen_items := array_append(v_seen_items, (v_submission->>'transactionItemId')::uuid);
  end loop;

  for v_payment in select value from jsonb_array_elements(p_payments) loop
    if jsonb_typeof(v_payment) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Refund payment must be an object';
    end if;
    if exists (
      select 1 from jsonb_object_keys(v_payment) as input_key(key)
      where key not in ('method', 'amount')
    ) then
      raise exception using errcode = '22023', message = 'Refund payment contains unsupported fields';
    end if;
    v_method := v_payment->>'method';
    if v_method is null or v_method not in ('cash', 'card', 'transfer', 'other') then
      raise exception using errcode = '22023', message = 'Invalid refund payment method';
    end if;
    if v_method = any(v_seen_methods) then
      raise exception using errcode = '22023', message = 'Refund payment methods must be distinct';
    end if;
    if jsonb_typeof(v_payment->'amount') is distinct from 'number' then
      raise exception using errcode = '22023', message = 'Refund payment amount must be a JSON number';
    end if;
    if (v_payment->>'amount')::numeric <= 0
      or (v_payment->>'amount')::numeric >= 10000000000
      or (v_payment->>'amount')::numeric <> round((v_payment->>'amount')::numeric, 2) then
      raise exception using errcode = '22023', message = 'Refund payment amount must be positive and have at most two decimal places';
    end if;
    v_seen_methods := array_append(v_seen_methods, v_method);
  end loop;

  select jsonb_agg(
    jsonb_build_object(
      'transactionItemId', (entry->>'transactionItemId')::uuid,
      'quantity', (entry->>'quantity')::numeric
    ) order by (entry->>'transactionItemId')::uuid
  ) into v_canonical_items
  from jsonb_array_elements(p_items) as submitted(entry);

  select jsonb_agg(
    jsonb_build_object(
      'method', entry->>'method',
      'amount', (entry->>'amount')::numeric
    ) order by entry->>'method'
  ) into v_canonical_payments
  from jsonb_array_elements(p_payments) as submitted(entry);

  v_request_fingerprint := md5(jsonb_build_object(
    'transaction_id', p_transaction_id,
    'cash_session_id', p_cash_session_id,
    'user_id', p_user_id,
    'reason', trim(p_reason),
    'items', coalesce(v_canonical_items, '[]'::jsonb),
    'payments', coalesce(v_canonical_payments, '[]'::jsonb)
  )::text);

  -- Serialize retries for the same tenant/idempotency key.
  perform pg_advisory_xact_lock(
    hashtextextended(p_barbershop_id::text || ':item-refund:' || p_idempotency_key::text, 0)
  );

  select * into v_existing
  from public.pos_transaction_refunds
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.transaction_id is distinct from p_transaction_id
      or v_existing.cash_session_id is distinct from p_cash_session_id
      or v_existing.request_fingerprint is distinct from v_request_fingerprint then
      raise exception using errcode = '22023', message = 'Refund idempotency key was already used for a different return';
    end if;
    return jsonb_build_object(
      'refundId', v_existing.id,
      'transactionId', v_existing.transaction_id,
      'amount', v_existing.refund_total,
      'status', v_existing.status,
      'createdAt', v_existing.created_at,
      'idempotentReplay', true
    );
  end if;

  select * into v_transaction
  from public.pos_transactions
  where id = p_transaction_id
    and barbershop_id = p_barbershop_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Transaction does not belong to this barbershop';
  end if;
  if v_transaction.status <> 'completed' then
    raise exception using errcode = '40901', message = 'Only completed transactions can receive item refunds';
  end if;

  select * into v_session
  from public.pos_cash_sessions
  where id = p_cash_session_id
    and barbershop_id = p_barbershop_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Cash session does not belong to this barbershop';
  end if;
  if v_session.status <> 'open' then
    raise exception using errcode = '55000', message = 'Cash session is already closed';
  end if;
  if v_session.location_id is distinct from v_transaction.location_id then
    raise exception using errcode = '42501', message = 'Cash session location does not match the transaction location';
  end if;

  v_subtotal_cents := round(v_transaction.subtotal * 100)::bigint;
  v_discount_cents := round(v_transaction.discount * 100)::bigint;

  -- Lock original sale lines and compute the exact net amount returned per
  -- item. Discount is apportioned proportionally using cumulative rounding,
  -- so allocations add up to the exact sale discount with no lost cents.
  for v_submission in
    select value from jsonb_array_elements(v_canonical_items)
    order by (value->>'transactionItemId')::uuid
  loop
    select * into v_item
    from public.pos_transaction_items
    where id = (v_submission->>'transactionItemId')::uuid
      and transaction_id = p_transaction_id
    for update;
    if not found then
      raise exception using errcode = '42501', message = 'Refund item does not belong to this transaction';
    end if;

    v_returned_quantity := coalesce((
      select sum(refund_item.quantity)
      from public.pos_transaction_refund_items refund_item
      join public.pos_transaction_refunds refund
        on refund.id = refund_item.refund_id
       and refund.barbershop_id = refund_item.barbershop_id
      where refund_item.transaction_item_id = v_item.id
        and refund.barbershop_id = p_barbershop_id
    ), 0);
    v_next_returned_quantity := v_returned_quantity + (v_submission->>'quantity')::numeric;
    if v_next_returned_quantity > v_item.quantity then
      raise exception using errcode = '22023', message = 'Refund quantity exceeds the remaining sold quantity';
    end if;

    v_previous_amount_cents := round(coalesce((
      select sum(refund_item.amount)
      from public.pos_transaction_refund_items refund_item
      join public.pos_transaction_refunds refund
        on refund.id = refund_item.refund_id
       and refund.barbershop_id = refund_item.barbershop_id
      where refund_item.transaction_item_id = v_item.id
        and refund.barbershop_id = p_barbershop_id
    ), 0) * 100)::bigint;

    v_gross_before_cents := round(coalesce((
      select sum(round(other_item.total * 100))
      from public.pos_transaction_items other_item
      where other_item.transaction_id = p_transaction_id
        and other_item.id < v_item.id
    ), 0))::bigint;
    v_gross_line_cents := round(v_item.total * 100)::bigint;

    if v_subtotal_cents > 0 then
      v_discount_before_cents := round(
        v_discount_cents::numeric * v_gross_before_cents / v_subtotal_cents,
        0
      )::bigint;
      v_discount_after_cents := round(
        v_discount_cents::numeric * (v_gross_before_cents + v_gross_line_cents) / v_subtotal_cents,
        0
      )::bigint;
    else
      v_discount_before_cents := 0;
      v_discount_after_cents := 0;
    end if;

    v_net_line_cents := v_gross_line_cents
      - (v_discount_after_cents - v_discount_before_cents);
    v_target_amount_cents := round(
      v_net_line_cents::numeric * v_next_returned_quantity / v_item.quantity,
      0
    )::bigint;
    v_line_refund_cents := v_target_amount_cents - v_previous_amount_cents;
    if v_line_refund_cents < 0 then
      raise exception using errcode = '22023', message = 'Refund calculation cannot be negative';
    end if;

    v_refund_total_cents := v_refund_total_cents + v_line_refund_cents;
    v_computed_items := v_computed_items || jsonb_build_array(jsonb_build_object(
      'transactionItemId', v_item.id,
      'quantity', (v_submission->>'quantity')::numeric,
      'amountCents', v_line_refund_cents
    ));
  end loop;

  -- A refund can only be paid back using the methods present on the original
  -- sale, and cumulative refunds for each method cannot exceed the amount paid.
  for v_payment in select value from jsonb_array_elements(v_canonical_payments) loop
    v_method := v_payment->>'method';
    v_amount_cents := round((v_payment->>'amount')::numeric * 100)::bigint;

    select round(payment.amount * 100)::bigint into v_paid_cents
    from public.pos_transaction_payments payment
    where payment.barbershop_id = p_barbershop_id
      and payment.transaction_id = p_transaction_id
      and payment.payment_method = v_method;
    if not found then
      raise exception using errcode = '22023', message = 'Refund method was not used for the original sale';
    end if;

    v_already_refunded_cents := round(coalesce((
      select sum(refund_payment.amount)
      from public.pos_transaction_refund_payments refund_payment
      join public.pos_transaction_refunds refund
        on refund.id = refund_payment.refund_id
       and refund.barbershop_id = refund_payment.barbershop_id
      where refund.barbershop_id = p_barbershop_id
        and refund.transaction_id = p_transaction_id
        and refund_payment.payment_method = v_method
    ), 0) * 100)::bigint;

    if v_amount_cents > v_paid_cents - v_already_refunded_cents then
      raise exception using errcode = '22023', message = 'Refund exceeds the remaining amount paid by this method';
    end if;

    v_payment_total_cents := v_payment_total_cents + v_amount_cents;
    if v_method = 'cash' then v_cash_refund_cents := v_cash_refund_cents + v_amount_cents; end if;
  end loop;

  if v_payment_total_cents <> v_refund_total_cents then
    raise exception using errcode = '22023', message = 'Refund payment allocations must exactly match the calculated item return amount';
  end if;

  v_cash_refund_amount := v_cash_refund_cents / 100.0;
  if v_cash_refund_amount > 0 then
    select
      v_session.opening_float
      + coalesce(sum(
          case
            when movement_type in ('cash_sale', 'cash_in') then amount
            when movement_type in ('cash_out', 'cash_refund') then -amount
            else 0
          end
        ), 0)
    into v_expected_cash
    from public.pos_cash_movements
    where cash_session_id = p_cash_session_id;

    if v_expected_cash < v_cash_refund_amount then
      raise exception using errcode = '22023', message = 'Cash refund exceeds the expected drawer balance';
    end if;
  end if;

  insert into public.pos_transaction_refunds (
    id, barbershop_id, transaction_id, cash_session_id,
    idempotency_key, request_fingerprint, reason,
    refund_total, created_by
  ) values (
    v_refund_id, p_barbershop_id, p_transaction_id, p_cash_session_id,
    p_idempotency_key, v_request_fingerprint, trim(p_reason),
    v_refund_total_cents / 100.0, p_user_id
  );

  -- Lock product rows in a stable order before updating stock.
  for v_product in
    select distinct product.id
    from public.inventory_products product
    join public.pos_transaction_items sale_item
      on sale_item.product_id = product.id
    join jsonb_array_elements(v_computed_items) returned(value)
      on returned.value->>'transactionItemId' = sale_item.id::text
    where sale_item.transaction_id = p_transaction_id
    order by product.id
  loop
    perform 1 from public.inventory_products
    where id = v_product.id and barbershop_id = p_barbershop_id
    for update;
    if not found then
      raise exception using errcode = '42501', message = 'Returned product does not belong to this barbershop';
    end if;
  end loop;

  for v_submission in select value from jsonb_array_elements(v_computed_items) loop
    insert into public.pos_transaction_refund_items (
      barbershop_id, refund_id, transaction_id,
      transaction_item_id, quantity, amount
    ) values (
      p_barbershop_id, v_refund_id, p_transaction_id,
      (v_submission->>'transactionItemId')::uuid,
      (v_submission->>'quantity')::numeric,
      (v_submission->>'amountCents')::bigint / 100.0
    );

    select product_id into v_product_id
    from public.pos_transaction_items
    where id = (v_submission->>'transactionItemId')::uuid
      and transaction_id = p_transaction_id;

    if v_product_id is not null then
      update public.inventory_products
      set stock_quantity = stock_quantity + (v_submission->>'quantity')::numeric,
          updated_at = now()
      where id = v_product_id and barbershop_id = p_barbershop_id;

      if not found then
        raise exception using errcode = '42501', message = 'Returned product does not belong to this barbershop';
      end if;

      insert into public.inventory_movements (
        product_id, barbershop_id, quantity, reason, reference_id, created_by
      ) values (
        v_product_id, p_barbershop_id,
        (v_submission->>'quantity')::numeric,
        'return', v_refund_id, p_user_id
      );
    end if;
  end loop;

  for v_payment in select value from jsonb_array_elements(v_canonical_payments) loop
    insert into public.pos_transaction_refund_payments (
      barbershop_id, refund_id, transaction_id,
      payment_method, amount, created_by
    ) values (
      p_barbershop_id, v_refund_id, p_transaction_id,
      v_payment->>'method', (v_payment->>'amount')::numeric, p_user_id
    );
  end loop;

  if v_cash_refund_amount > 0 then
    insert into public.pos_cash_movements (
      barbershop_id, cash_session_id, movement_type, amount,
      reason, pos_transaction_id, created_by, idempotency_key
    ) values (
      p_barbershop_id, p_cash_session_id, 'cash_refund',
      v_cash_refund_amount, trim(p_reason),
      p_transaction_id, p_user_id, p_idempotency_key
    );
  end if;

  select not exists (
    select 1
    from public.pos_transaction_items sale_item
    where sale_item.transaction_id = p_transaction_id
      and sale_item.quantity > coalesce((
        select sum(refund_item.quantity)
        from public.pos_transaction_refund_items refund_item
        join public.pos_transaction_refunds refund
          on refund.id = refund_item.refund_id
         and refund.barbershop_id = refund_item.barbershop_id
        where refund.barbershop_id = p_barbershop_id
          and refund.transaction_id = p_transaction_id
          and refund_item.transaction_item_id = sale_item.id
      ), 0)
  ) into v_all_items_returned;

  if v_all_items_returned
    and coalesce((
      select sum(refund.refund_total)
      from public.pos_transaction_refunds refund
      where refund.barbershop_id = p_barbershop_id
        and refund.transaction_id = p_transaction_id
    ), 0) >= v_transaction.total then
    update public.pos_transactions
    set status = 'refunded'
    where id = p_transaction_id and barbershop_id = p_barbershop_id;
    v_status := 'refunded';
  else
    v_status := 'completed';
  end if;

  return jsonb_build_object(
    'refundId', v_refund_id,
    'transactionId', p_transaction_id,
    'amount', v_refund_total_cents / 100.0,
    'cashRefund', v_cash_refund_amount,
    'status', v_status,
    'createdAt', now(),
    'idempotentReplay', false,
    'items', v_computed_items,
    'payments', coalesce(v_canonical_payments, '[]'::jsonb)
  );
end;
$$;
revoke all on function public.refund_pos_transaction_items_atomic(uuid,uuid,uuid,uuid,uuid,text,jsonb,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.refund_pos_transaction_items_atomic(uuid,uuid,uuid,uuid,uuid,text,jsonb,jsonb) to service_role;

commit;
