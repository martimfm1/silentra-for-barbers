-- Silentra for Barbers — Enterprise multi-location inventory.
-- Additive schema and transactional APIs. The existing inventory_products.stock_quantity
-- remains the single physical on-hand balance; reserved_stock_quantity is a separate hold.

begin;

alter table public.inventory_products
  add column if not exists track_stock boolean not null default true,
  add column if not exists reserved_stock_quantity numeric(12,3) not null default 0,
  add column if not exists cost_price numeric(12,2),
  add column if not exists barcode text,
  add column if not exists parent_product_id uuid,
  add column if not exists variant_label text;

alter table public.inventory_products
  add constraint inventory_products_reserved_stock_check
    check (reserved_stock_quantity >= 0 and reserved_stock_quantity <= stock_quantity),
  add constraint inventory_products_cost_price_check
    check (cost_price is null or cost_price >= 0),
  add constraint inventory_products_barcode_check
    check (barcode is null or char_length(btrim(barcode)) between 1 and 80),
  add constraint inventory_products_variant_label_check
    check (variant_label is null or char_length(btrim(variant_label)) between 1 and 120);

create index if not exists inventory_products_parent_idx
  on public.inventory_products (barbershop_id, parent_product_id)
  where parent_product_id is not null;
create index if not exists inventory_products_barcode_location_idx
  on public.inventory_products (barbershop_id, location_id, lower(barcode))
  where barcode is not null and location_id is not null;
create index if not exists inventory_products_low_stock_location_idx
  on public.inventory_products (barbershop_id, location_id, active)
  where track_stock = true;

alter table public.inventory_products
  add constraint inventory_products_parent_product_fkey
    foreign key (barbershop_id, parent_product_id)
    references public.inventory_products (barbershop_id, id)
    on delete restrict;

alter table public.inventory_movements
  add column if not exists location_id uuid,
  add column if not exists stock_after numeric(12,3),
  add column if not exists unit_cost numeric(12,2),
  add column if not exists notes text,
  add column if not exists idempotency_key uuid,
  add column if not exists request_fingerprint text;

update public.inventory_movements movement
set location_id = product.location_id
from public.inventory_products product
where movement.product_id = product.id
  and movement.barbershop_id = product.barbershop_id
  and movement.location_id is null
  and product.location_id is not null;

alter table public.inventory_movements
  drop constraint if exists inventory_movements_reason_check,
  add constraint inventory_movements_reason_check
    check (reason in ('purchase','sale','adjustment','return','waste','transfer','manual_in','manual_out','damaged')),
  add constraint inventory_movements_unit_cost_check
    check (unit_cost is null or unit_cost >= 0),
  add constraint inventory_movements_notes_check
    check (notes is null or char_length(notes) <= 500),
  add constraint inventory_movements_location_fkey
    foreign key (barbershop_id, location_id)
    references public.locations (parent_barbershop_id, id)
    on delete restrict;

create index if not exists inventory_movements_location_created_idx
  on public.inventory_movements (barbershop_id, location_id, created_at desc, id desc);
create index if not exists inventory_movements_product_reason_idx
  on public.inventory_movements (barbershop_id, product_id, reason, created_at desc);
create unique index if not exists inventory_movements_idempotency_uidx
  on public.inventory_movements (barbershop_id, idempotency_key)
  where idempotency_key is not null;

create or replace function public.set_inventory_movement_location()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_product public.inventory_products;
begin
  select * into v_product from public.inventory_products
  where id = new.product_id and barbershop_id = new.barbershop_id;
  if not found then
    raise exception using errcode = '23503', message = 'Inventory movement product does not belong to this organization';
  end if;
  if new.location_id is null then
    new.location_id := v_product.location_id;
  elsif v_product.location_id is distinct from new.location_id then
    raise exception using errcode = '23514', message = 'Inventory movement location does not match product location';
  end if;
  if new.stock_after is null then new.stock_after := v_product.stock_quantity; end if;
  return new;
end;
$$;

drop trigger if exists inventory_movements_set_location on public.inventory_movements;
create trigger inventory_movements_set_location
before insert on public.inventory_movements
for each row execute function public.set_inventory_movement_location();

create or replace function public.prevent_inventory_movement_mutation()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  raise exception using errcode = '55000',
    message = 'Inventory movement records are immutable; create a reversing movement instead';
end;
$$;

drop trigger if exists inventory_movements_append_only on public.inventory_movements;
create trigger inventory_movements_append_only
before update or delete on public.inventory_movements
for each row execute function public.prevent_inventory_movement_mutation();

create table if not exists public.inventory_suppliers (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  email text,
  phone text,
  tax_number text,
  address text,
  notes text,
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_suppliers_tenant_id_uidx unique (barbershop_id, id)
);
create unique index if not exists inventory_suppliers_name_uidx
  on public.inventory_suppliers (barbershop_id, lower(btrim(name)));
create index if not exists inventory_suppliers_tenant_active_idx
  on public.inventory_suppliers (barbershop_id, active, name);

create table if not exists public.inventory_purchases (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  location_id uuid not null,
  supplier_id uuid not null,
  invoice_reference text,
  status text not null default 'received' check (status in ('received','cancelled')),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  idempotency_key uuid not null,
  request_fingerprint text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint inventory_purchases_tenant_id_uidx unique (barbershop_id, id),
  constraint inventory_purchases_idempotency_uidx unique (barbershop_id, idempotency_key),
  constraint inventory_purchases_location_fkey foreign key (barbershop_id, location_id)
    references public.locations (parent_barbershop_id, id) on delete restrict,
  constraint inventory_purchases_supplier_fkey foreign key (barbershop_id, supplier_id)
    references public.inventory_suppliers (barbershop_id, id) on delete restrict,
  constraint inventory_purchases_invoice_reference_check
    check (invoice_reference is null or char_length(invoice_reference) <= 120)
);

create table if not exists public.inventory_purchase_items (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  purchase_id uuid not null,
  location_id uuid not null,
  product_id uuid not null,
  product_name text not null check (char_length(product_name) between 1 and 200),
  sku text,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  line_total numeric(12,2) generated always as (round(quantity * unit_cost, 2)) stored,
  created_at timestamptz not null default now(),
  constraint inventory_purchase_items_purchase_fkey
    foreign key (barbershop_id, purchase_id)
    references public.inventory_purchases (barbershop_id, id) on delete restrict,
  constraint inventory_purchase_items_location_fkey
    foreign key (barbershop_id, location_id)
    references public.locations (parent_barbershop_id, id) on delete restrict,
  constraint inventory_purchase_items_product_fkey
    foreign key (barbershop_id, product_id, location_id)
    references public.inventory_products (barbershop_id, id, location_id) on delete restrict
);
create index if not exists inventory_purchases_location_received_idx
  on public.inventory_purchases (barbershop_id, location_id, received_at desc);
create index if not exists inventory_purchase_items_product_idx
  on public.inventory_purchase_items (barbershop_id, product_id, created_at desc);

create table if not exists public.inventory_stock_reservations (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete restrict,
  location_id uuid not null,
  product_id uuid not null,
  quantity numeric(12,3) not null check (quantity > 0),
  reference_type text not null default 'manual' check (reference_type in ('manual','order','transfer','booking')),
  reference_id uuid,
  status text not null default 'active' check (status in ('active','consumed','released')),
  idempotency_key uuid not null,
  request_fingerprint text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint inventory_stock_reservations_tenant_id_uidx unique (barbershop_id, id),
  constraint inventory_stock_reservations_idempotency_uidx unique (barbershop_id, idempotency_key),
  constraint inventory_stock_reservations_location_fkey
    foreign key (barbershop_id, location_id)
    references public.locations (parent_barbershop_id, id) on delete restrict,
  constraint inventory_stock_reservations_product_fkey
    foreign key (barbershop_id, product_id, location_id)
    references public.inventory_products (barbershop_id, id, location_id) on delete restrict
);
create index if not exists inventory_stock_reservations_product_status_idx
  on public.inventory_stock_reservations (barbershop_id, product_id, status)
  where status = 'active';

alter table public.inventory_suppliers enable row level security;
alter table public.inventory_purchases enable row level security;
alter table public.inventory_purchase_items enable row level security;
alter table public.inventory_stock_reservations enable row level security;

drop policy if exists inventory_products_staff_read on public.inventory_products;
create policy inventory_products_staff_read
  on public.inventory_products for select to authenticated
  using (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['pos','inventory']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['pos','inventory']::text[]))
  );

drop policy if exists inventory_movements_staff_read on public.inventory_movements;
create policy inventory_movements_staff_read
  on public.inventory_movements for select to authenticated
  using (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['inventory']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['inventory']::text[]))
  );

create policy inventory_suppliers_staff_read
  on public.inventory_suppliers for select to authenticated
  using (
    private.has_barbershop_permission(barbershop_id, array['inventory']::text[])
    or exists (
      select 1 from public.locations location
      where location.parent_barbershop_id = inventory_suppliers.barbershop_id
        and private.has_location_permission(location.id, array['inventory']::text[])
    )
  );
create policy inventory_purchases_staff_read
  on public.inventory_purchases for select to authenticated
  using (private.has_location_permission(location_id, array['inventory']::text[]));
create policy inventory_purchase_items_staff_read
  on public.inventory_purchase_items for select to authenticated
  using (exists (
    select 1 from public.inventory_purchases purchase
    where purchase.id = inventory_purchase_items.purchase_id
      and purchase.barbershop_id = inventory_purchase_items.barbershop_id
      and private.has_location_permission(purchase.location_id, array['inventory']::text[])
  ));

revoke all on table public.inventory_suppliers, public.inventory_purchases,
  public.inventory_purchase_items, public.inventory_stock_reservations
from public, anon, authenticated, service_role;
grant select, insert, update on table public.inventory_suppliers to service_role;
grant select on table public.inventory_purchases, public.inventory_purchase_items,
  public.inventory_stock_reservations to service_role;
grant select on table public.inventory_suppliers, public.inventory_purchases,
  public.inventory_purchase_items to authenticated;

alter table public.inventory_stock_transfers
  drop constraint if exists inventory_stock_transfers_status_check,
  add constraint inventory_stock_transfers_status_check
    check (status in ('completed','pending','shipped','received','cancelled')),
  add column if not exists shipped_at timestamptz,
  add column if not exists received_at timestamptz,
  add column if not exists cancelled_at timestamptz;

create or replace function public.guard_inventory_stock_transfer_update()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '55000', message = 'Inventory stock transfer records cannot be deleted';
  end if;
  if (to_jsonb(new) - array['status','shipped_at','received_at','cancelled_at'])
     is distinct from (to_jsonb(old) - array['status','shipped_at','received_at','cancelled_at']) then
    raise exception using errcode = '55000', message = 'Inventory stock transfer details are immutable';
  end if;
  if not (
    (old.status = 'pending' and new.status in ('shipped','cancelled'))
    or (old.status = 'shipped' and new.status in ('received','cancelled'))
  ) then
    raise exception using errcode = '55000', message = 'Invalid inventory transfer status transition';
  end if;
  if new.status = 'shipped' and new.shipped_at is null then
    raise exception using errcode = '23514', message = 'A shipped transfer requires shipped_at';
  end if;
  if new.status = 'received' and (new.received_at is null or old.shipped_at is null) then
    raise exception using errcode = '23514', message = 'A received transfer must already be shipped';
  end if;
  if new.status = 'cancelled' and new.cancelled_at is null then
    raise exception using errcode = '23514', message = 'A cancelled transfer requires cancelled_at';
  end if;
  return new;
end;
$$;
drop trigger if exists inventory_stock_transfers_append_only on public.inventory_stock_transfers;
drop trigger if exists inventory_stock_transfers_status_guard on public.inventory_stock_transfers;
create trigger inventory_stock_transfers_status_guard
before update or delete on public.inventory_stock_transfers
for each row execute function public.guard_inventory_stock_transfer_update();

create or replace function public.create_inventory_stock_transfer_atomic(
  p_barbershop_id uuid,p_user_id uuid,p_source_location_id uuid,p_destination_location_id uuid,
  p_source_product_id uuid,p_destination_product_id uuid,p_quantity numeric,
  p_idempotency_key uuid,p_reason text
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_source_location public.locations;
  v_destination_location public.locations;
  v_source_product public.inventory_products;
  v_destination_product public.inventory_products;
  v_existing public.inventory_stock_transfers;
  v_transfer_id uuid := gen_random_uuid();
  v_fingerprint text;
  v_available numeric(12,3);
begin
  if p_barbershop_id is null or p_user_id is null or p_source_location_id is null
    or p_destination_location_id is null or p_source_product_id is null
    or p_destination_product_id is null or p_idempotency_key is null
    or p_quantity is null or p_reason is null or char_length(btrim(p_reason)) < 3
    or char_length(btrim(p_reason)) > 300 then
    raise exception using errcode = '22023', message = 'Invalid inventory transfer details';
  end if;
  if p_source_location_id = p_destination_location_id or p_source_product_id = p_destination_product_id then
    raise exception using errcode = '22023', message = 'Source and destination must be different';
  end if;
  if p_quantity <= 0 or p_quantity > 100000 or p_quantity <> round(p_quantity,3) then
    raise exception using errcode = '22023', message = 'Transfer quantity must be positive with at most three decimal places';
  end if;
  v_fingerprint := md5(jsonb_build_object(
    'source_location_id',p_source_location_id,'destination_location_id',p_destination_location_id,
    'source_product_id',p_source_product_id,'destination_product_id',p_destination_product_id,
    'quantity',p_quantity,'reason',btrim(p_reason)
  )::text);
  perform pg_advisory_xact_lock(hashtextextended(p_barbershop_id::text || ':inventory-transfer:' || p_idempotency_key::text,0));
  select * into v_existing from public.inventory_stock_transfers
  where barbershop_id = p_barbershop_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.request_fingerprint is distinct from v_fingerprint then
      raise exception using errcode = '22023', message = 'Inventory transfer idempotency key was already used for different details';
    end if;
    return jsonb_build_object('transferId',v_existing.id,'status',v_existing.status,
      'sourceLocationId',v_existing.source_location_id,'destinationLocationId',v_existing.destination_location_id,
      'sourceProductId',v_existing.source_product_id,'destinationProductId',v_existing.destination_product_id,
      'sku',v_existing.sku,'productName',v_existing.product_name,'quantity',v_existing.quantity,
      'createdAt',v_existing.created_at,'idempotentReplay',true);
  end if;
  select * into v_source_location from public.locations
  where id = p_source_location_id and parent_barbershop_id = p_barbershop_id for share;
  if not found or not v_source_location.active then
    raise exception using errcode = '42501', message = 'Source location is not active or does not belong to this organization';
  end if;
  select * into v_destination_location from public.locations
  where id = p_destination_location_id and parent_barbershop_id = p_barbershop_id for share;
  if not found or not v_destination_location.active then
    raise exception using errcode = '42501', message = 'Destination location is not active or does not belong to this organization';
  end if;
  perform product.id from public.inventory_products product
  where product.barbershop_id = p_barbershop_id
    and product.id in (p_source_product_id,p_destination_product_id)
  order by product.id for update;
  select * into v_source_product from public.inventory_products
  where id = p_source_product_id and barbershop_id = p_barbershop_id;
  select * into v_destination_product from public.inventory_products
  where id = p_destination_product_id and barbershop_id = p_barbershop_id;
  if v_source_product.id is null or v_destination_product.id is null
    or v_source_product.location_id is distinct from p_source_location_id
    or v_destination_product.location_id is distinct from p_destination_location_id then
    raise exception using errcode = '42501', message = 'Transfer products do not belong to the selected locations';
  end if;
  if not v_source_product.active or not v_destination_product.active
    or not v_source_product.track_stock or not v_destination_product.track_stock then
    raise exception using errcode = '55000', message = 'Only active stock-tracked products can be transferred';
  end if;
  if coalesce(nullif(btrim(v_source_product.sku),''),'') = ''
    or lower(btrim(v_source_product.sku)) <> lower(btrim(v_destination_product.sku)) then
    raise exception using errcode = '22023', message = 'Source and destination products must have the same SKU';
  end if;
  v_available := v_source_product.stock_quantity - v_source_product.reserved_stock_quantity;
  if v_available < p_quantity then
    raise exception using errcode = 'P0001', message = 'Insufficient available source stock for this transfer';
  end if;
  update public.inventory_products
  set reserved_stock_quantity = reserved_stock_quantity + p_quantity, updated_at = now()
  where id = p_source_product_id and barbershop_id = p_barbershop_id;
  insert into public.inventory_stock_transfers (
    id,barbershop_id,source_location_id,destination_location_id,source_product_id,
    destination_product_id,sku,product_name,quantity,reason,status,idempotency_key,
    request_fingerprint,created_by
  ) values (
    v_transfer_id,p_barbershop_id,p_source_location_id,p_destination_location_id,
    p_source_product_id,p_destination_product_id,btrim(v_source_product.sku),
    v_source_product.name,p_quantity,btrim(p_reason),'pending',p_idempotency_key,
    v_fingerprint,p_user_id
  );
  return jsonb_build_object('transferId',v_transfer_id,'status','pending',
    'sourceLocationId',p_source_location_id,'destinationLocationId',p_destination_location_id,
    'sourceProductId',p_source_product_id,'destinationProductId',p_destination_product_id,
    'sku',btrim(v_source_product.sku),'productName',v_source_product.name,'quantity',p_quantity,
    'availableStockAfterReservation',v_available-p_quantity,'createdAt',now(),'idempotentReplay',false);
end;
$$;

create or replace function public.transfer_inventory_stock_atomic(
  p_barbershop_id uuid,p_user_id uuid,p_source_location_id uuid,p_destination_location_id uuid,
  p_source_product_id uuid,p_destination_product_id uuid,p_quantity numeric,
  p_idempotency_key uuid,p_reason text
)
returns jsonb language sql security definer
set search_path = public, pg_temp
as $$
  select public.create_inventory_stock_transfer_atomic(
    p_barbershop_id,p_user_id,p_source_location_id,p_destination_location_id,
    p_source_product_id,p_destination_product_id,p_quantity,p_idempotency_key,p_reason
  );
$$;

create or replace function public.update_inventory_stock_transfer_atomic(
  p_barbershop_id uuid,p_user_id uuid,p_transfer_id uuid,p_action text
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_transfer public.inventory_stock_transfers;
  v_source_product public.inventory_products;
  v_next_status text;
  v_now timestamptz := now();
begin
  if p_barbershop_id is null or p_user_id is null or p_transfer_id is null
    or p_action not in ('ship','receive','cancel') then
    raise exception using errcode = '22023', message = 'Invalid inventory transfer action';
  end if;
  select * into v_transfer from public.inventory_stock_transfers
  where id = p_transfer_id and barbershop_id = p_barbershop_id for update;
  if not found then raise exception using errcode = '42501', message = 'Inventory transfer does not belong to this organization'; end if;
  if v_transfer.status = 'completed' then
    raise exception using errcode = '55000', message = 'Legacy completed transfers cannot be changed';
  end if;
  perform product.id from public.inventory_products product
  where product.barbershop_id = p_barbershop_id
    and product.id in (v_transfer.source_product_id,v_transfer.destination_product_id)
  order by product.id for update;
  select * into v_source_product from public.inventory_products
  where id = v_transfer.source_product_id and barbershop_id = p_barbershop_id;
  if p_action = 'ship' then
    if v_transfer.status <> 'pending' then raise exception using errcode = '55000', message = 'Only pending transfers can be shipped'; end if;
    if v_source_product.reserved_stock_quantity < v_transfer.quantity or v_source_product.stock_quantity < v_transfer.quantity then
      raise exception using errcode = '23514', message = 'Reserved source stock is no longer available';
    end if;
    update public.inventory_products
    set stock_quantity = stock_quantity - v_transfer.quantity,
        reserved_stock_quantity = reserved_stock_quantity - v_transfer.quantity, updated_at = v_now
    where id = v_transfer.source_product_id and barbershop_id = p_barbershop_id;
    insert into public.inventory_movements (product_id,barbershop_id,location_id,quantity,reason,reference_id,notes,created_by)
    values (v_transfer.source_product_id,p_barbershop_id,v_transfer.source_location_id,
      -v_transfer.quantity,'transfer',v_transfer.id,'Transfer dispatched',p_user_id);
    v_next_status := 'shipped';
    update public.inventory_stock_transfers set status = v_next_status, shipped_at = v_now
    where id = v_transfer.id and barbershop_id = p_barbershop_id;
  elsif p_action = 'receive' then
    if v_transfer.status <> 'shipped' then raise exception using errcode = '55000', message = 'Only shipped transfers can be received'; end if;
    update public.inventory_products
    set stock_quantity = stock_quantity + v_transfer.quantity, updated_at = v_now
    where id = v_transfer.destination_product_id and barbershop_id = p_barbershop_id;
    insert into public.inventory_movements (product_id,barbershop_id,location_id,quantity,reason,reference_id,notes,created_by)
    values (v_transfer.destination_product_id,p_barbershop_id,v_transfer.destination_location_id,
      v_transfer.quantity,'transfer',v_transfer.id,'Transfer received',p_user_id);
    v_next_status := 'received';
    update public.inventory_stock_transfers set status = v_next_status, received_at = v_now
    where id = v_transfer.id and barbershop_id = p_barbershop_id;
  else
    if v_transfer.status = 'pending' then
      update public.inventory_products
      set reserved_stock_quantity = reserved_stock_quantity - v_transfer.quantity, updated_at = v_now
      where id = v_transfer.source_product_id and barbershop_id = p_barbershop_id;
    elsif v_transfer.status = 'shipped' then
      update public.inventory_products
      set stock_quantity = stock_quantity + v_transfer.quantity, updated_at = v_now
      where id = v_transfer.source_product_id and barbershop_id = p_barbershop_id;
      insert into public.inventory_movements (product_id,barbershop_id,location_id,quantity,reason,reference_id,notes,created_by)
      values (v_transfer.source_product_id,p_barbershop_id,v_transfer.source_location_id,
        v_transfer.quantity,'transfer',v_transfer.id,'Dispatched transfer returned to source',p_user_id);
    else
      raise exception using errcode = '55000', message = 'Only pending or shipped transfers can be cancelled';
    end if;
    v_next_status := 'cancelled';
    update public.inventory_stock_transfers set status = v_next_status, cancelled_at = v_now
    where id = v_transfer.id and barbershop_id = p_barbershop_id;
  end if;
  return jsonb_build_object('transferId',v_transfer.id,'status',v_next_status,
    'sourceLocationId',v_transfer.source_location_id,'destinationLocationId',v_transfer.destination_location_id,
    'quantity',v_transfer.quantity,'updatedAt',v_now);
end;
$$;

create or replace function public.reserve_inventory_stock_atomic(
  p_barbershop_id uuid,p_user_id uuid,p_location_id uuid,p_product_id uuid,
  p_quantity numeric,p_reference_type text,p_reference_id uuid,p_idempotency_key uuid
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_product public.inventory_products;
  v_existing public.inventory_stock_reservations;
  v_reservation_id uuid := gen_random_uuid();
  v_fingerprint text;
  v_available numeric(12,3);
begin
  if p_barbershop_id is null or p_user_id is null or p_location_id is null or p_product_id is null
    or p_quantity is null or p_quantity <= 0 or p_quantity > 100000 or p_quantity <> round(p_quantity,3)
    or p_idempotency_key is null or p_reference_type not in ('manual','order','transfer','booking') then
    raise exception using errcode = '22023', message = 'Invalid stock reservation details';
  end if;
  v_fingerprint := md5(jsonb_build_object('location_id',p_location_id,'product_id',p_product_id,
    'quantity',p_quantity,'reference_type',p_reference_type,'reference_id',p_reference_id)::text);
  perform pg_advisory_xact_lock(hashtextextended(p_barbershop_id::text || ':inventory-reservation:' || p_idempotency_key::text,0));
  select * into v_existing from public.inventory_stock_reservations
  where barbershop_id = p_barbershop_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.request_fingerprint is distinct from v_fingerprint then raise exception using errcode = '22023', message = 'Reservation idempotency key was reused with different details'; end if;
    return jsonb_build_object('reservationId',v_existing.id,'status',v_existing.status,'idempotentReplay',true);
  end if;
  select * into v_product from public.inventory_products
  where id = p_product_id and barbershop_id = p_barbershop_id and location_id = p_location_id for update;
  if not found or not v_product.active then raise exception using errcode = '42501', message = 'Reservation product does not belong to the selected location'; end if;
  if not v_product.track_stock then raise exception using errcode = '22023', message = 'Stock reservation is disabled for this product'; end if;
  v_available := v_product.stock_quantity - v_product.reserved_stock_quantity;
  if v_available < p_quantity then raise exception using errcode = 'P0001', message = 'Insufficient available stock to reserve'; end if;
  update public.inventory_products set reserved_stock_quantity = reserved_stock_quantity + p_quantity, updated_at = now()
  where id = p_product_id and barbershop_id = p_barbershop_id;
  insert into public.inventory_stock_reservations (
    id,barbershop_id,location_id,product_id,quantity,reference_type,reference_id,
    status,idempotency_key,request_fingerprint,created_by
  ) values (v_reservation_id,p_barbershop_id,p_location_id,p_product_id,p_quantity,
    p_reference_type,p_reference_id,'active',p_idempotency_key,v_fingerprint,p_user_id);
  return jsonb_build_object('reservationId',v_reservation_id,'status','active',
    'availableStockAfter',v_available-p_quantity,'idempotentReplay',false);
end;
$$;

create or replace function public.update_inventory_stock_reservation_atomic(
  p_barbershop_id uuid,p_user_id uuid,p_reservation_id uuid,p_action text
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_reservation public.inventory_stock_reservations;
  v_product public.inventory_products;
  v_next_status text;
  v_now timestamptz := now();
begin
  if p_barbershop_id is null or p_user_id is null or p_reservation_id is null or p_action not in ('consume','release') then
    raise exception using errcode = '22023', message = 'Invalid stock reservation action';
  end if;
  select * into v_reservation from public.inventory_stock_reservations
  where id = p_reservation_id and barbershop_id = p_barbershop_id for update;
  if not found then raise exception using errcode = '42501', message = 'Reservation does not belong to this organization'; end if;
  if v_reservation.status <> 'active' then
    return jsonb_build_object('reservationId',v_reservation.id,'status',v_reservation.status,'idempotentReplay',true);
  end if;
  select * into v_product from public.inventory_products
  where id = v_reservation.product_id and barbershop_id = p_barbershop_id for update;
  if not found or v_product.reserved_stock_quantity < v_reservation.quantity then
    raise exception using errcode = '23514', message = 'Reserved stock balance is inconsistent';
  end if;
  if p_action = 'consume' then
    update public.inventory_products
    set stock_quantity = stock_quantity - v_reservation.quantity,
        reserved_stock_quantity = reserved_stock_quantity - v_reservation.quantity,
        updated_at = v_now
    where id = v_product.id and barbershop_id = p_barbershop_id;
    insert into public.inventory_movements (product_id,barbershop_id,location_id,quantity,reason,reference_id,notes,created_by)
    values (v_product.id,p_barbershop_id,v_reservation.location_id,-v_reservation.quantity,
      'sale',v_reservation.reference_id,'Reserved stock consumed',p_user_id);
    v_next_status := 'consumed';
  else
    update public.inventory_products set reserved_stock_quantity = reserved_stock_quantity - v_reservation.quantity, updated_at = v_now
    where id = v_product.id and barbershop_id = p_barbershop_id;
    v_next_status := 'released';
  end if;
  update public.inventory_stock_reservations set status = v_next_status, completed_at = v_now
  where id = v_reservation.id and barbershop_id = p_barbershop_id;
  return jsonb_build_object('reservationId',v_reservation.id,'status',v_next_status,'idempotentReplay',false);
end;
$$;

create or replace function public.record_inventory_stock_movement_atomic(
  p_barbershop_id uuid,p_user_id uuid,p_location_id uuid,p_product_id uuid,
  p_quantity numeric,p_reason text,p_idempotency_key uuid,p_notes text default null,
  p_unit_cost numeric default null
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_product public.inventory_products;
  v_existing public.inventory_movements;
  v_fingerprint text;
  v_delta numeric(12,3);
  v_stock_after numeric(12,3);
  v_movement_id uuid := gen_random_uuid();
begin
  if p_barbershop_id is null or p_user_id is null or p_location_id is null or p_product_id is null
    or p_quantity is null or p_quantity <= 0 or p_quantity > 100000 or p_quantity <> round(p_quantity,3)
    or p_idempotency_key is null
    or p_reason not in ('manual_in','manual_out','purchase','return','waste','damaged')
    or char_length(coalesce(p_notes,'')) > 500 or (p_unit_cost is not null and p_unit_cost < 0) then
    raise exception using errcode = '22023', message = 'Invalid inventory movement details';
  end if;
  v_delta := case when p_reason in ('manual_in','purchase','return') then p_quantity else -p_quantity end;
  v_fingerprint := md5(jsonb_build_object('location_id',p_location_id,'product_id',p_product_id,
    'quantity',p_quantity,'reason',p_reason,'notes',p_notes,'unit_cost',p_unit_cost)::text);
  perform pg_advisory_xact_lock(hashtextextended(p_barbershop_id::text || ':inventory-movement:' || p_idempotency_key::text,0));
  select * into v_existing from public.inventory_movements
  where barbershop_id = p_barbershop_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.request_fingerprint is distinct from v_fingerprint then
      raise exception using errcode = '22023', message = 'Movement idempotency key was already used for different details';
    end if;
    return jsonb_build_object('movementId',v_existing.id,'stockAfter',v_existing.stock_after,'idempotentReplay',true);
  end if;
  select * into v_product from public.inventory_products
  where id = p_product_id and barbershop_id = p_barbershop_id and location_id = p_location_id for update;
  if not found or not v_product.active then raise exception using errcode = '42501', message = 'Movement product does not belong to the selected location'; end if;
  if not v_product.track_stock then raise exception using errcode = '22023', message = 'Stock movements are disabled for this product'; end if;
  if v_delta < 0 and v_product.stock_quantity-v_product.reserved_stock_quantity < abs(v_delta) then
    raise exception using errcode = 'P0001', message = 'Insufficient available stock for this movement';
  end if;
  v_stock_after := v_product.stock_quantity+v_delta;
  update public.inventory_products set stock_quantity = v_stock_after,
    cost_price = case when p_unit_cost is not null then p_unit_cost else cost_price end,
    updated_at = now()
  where id = p_product_id and barbershop_id = p_barbershop_id;
  insert into public.inventory_movements (
    id,product_id,barbershop_id,location_id,quantity,reason,reference_id,created_by,
    stock_after,unit_cost,notes,idempotency_key,request_fingerprint
  ) values (
    v_movement_id,p_product_id,p_barbershop_id,p_location_id,v_delta,p_reason,null,p_user_id,
    v_stock_after,p_unit_cost,nullif(btrim(p_notes),''),p_idempotency_key,v_fingerprint
  );
  return jsonb_build_object('movementId',v_movement_id,'stockAfter',v_stock_after,'quantityDelta',v_delta,'idempotentReplay',false);
end;
$$;

create or replace function public.receive_inventory_purchase_atomic(
  p_barbershop_id uuid,p_user_id uuid,p_location_id uuid,p_supplier_id uuid,
  p_invoice_reference text,p_idempotency_key uuid,p_items jsonb
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_location public.locations;
  v_supplier public.inventory_suppliers;
  v_existing public.inventory_purchases;
  v_purchase_id uuid := gen_random_uuid();
  v_item jsonb;
  v_product public.inventory_products;
  v_product_id uuid;
  v_quantity numeric(12,3);
  v_unit_cost numeric(12,2);
  v_total numeric(12,2) := 0;
  v_fingerprint text;
  v_results jsonb := '[]'::jsonb;
begin
  if p_barbershop_id is null or p_user_id is null or p_location_id is null or p_supplier_id is null
    or p_idempotency_key is null or p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100
    or char_length(coalesce(p_invoice_reference,'')) > 120 then
    raise exception using errcode = '22023', message = 'Invalid inventory purchase details';
  end if;
  v_fingerprint := md5(jsonb_build_object('location_id',p_location_id,'supplier_id',p_supplier_id,
    'invoice_reference',p_invoice_reference,'items',p_items)::text);
  perform pg_advisory_xact_lock(hashtextextended(p_barbershop_id::text || ':inventory-purchase:' || p_idempotency_key::text,0));
  select * into v_existing from public.inventory_purchases
  where barbershop_id = p_barbershop_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.request_fingerprint is distinct from v_fingerprint then raise exception using errcode = '22023', message = 'Purchase idempotency key was already used for different details'; end if;
    return jsonb_build_object('purchaseId',v_existing.id,'status',v_existing.status,'subtotal',v_existing.subtotal,'idempotentReplay',true);
  end if;
  select * into v_location from public.locations
  where id = p_location_id and parent_barbershop_id = p_barbershop_id and active = true for share;
  if not found then raise exception using errcode = '42501', message = 'Purchase location is not active'; end if;
  select * into v_supplier from public.inventory_suppliers
  where id = p_supplier_id and barbershop_id = p_barbershop_id and active = true for share;
  if not found then raise exception using errcode = '42501', message = 'Supplier does not belong to this organization'; end if;
  perform product.id from public.inventory_products product
  where product.barbershop_id = p_barbershop_id
    and product.id in (select (line->>'productId')::uuid from jsonb_array_elements(p_items) as submitted(line))
  order by product.id for update;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := nullif(v_item->>'productId','')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_cost := (v_item->>'unitCost')::numeric;
    if v_product_id is null or v_quantity is null or v_quantity <= 0 or v_quantity > 100000
      or v_quantity <> round(v_quantity,3) or v_unit_cost is null or v_unit_cost < 0 then
      raise exception using errcode = '22023', message = 'Purchase item needs a product, positive quantity and valid unit cost';
    end if;
    select * into v_product from public.inventory_products
    where id = v_product_id and barbershop_id = p_barbershop_id;
    if not found or not v_product.active or v_product.location_id is distinct from p_location_id then
      raise exception using errcode = '42501', message = 'Purchase product does not belong to the selected location';
    end if;
    if not v_product.track_stock then raise exception using errcode = '22023', message = 'Purchases cannot add stock to an untracked product'; end if;
    v_total := v_total + round(v_quantity*v_unit_cost,2);
  end loop;
  insert into public.inventory_purchases (
    id,barbershop_id,location_id,supplier_id,invoice_reference,status,subtotal,
    idempotency_key,request_fingerprint,created_by
  ) values (
    v_purchase_id,p_barbershop_id,p_location_id,p_supplier_id,nullif(btrim(p_invoice_reference),''),
    'received',round(v_total,2),p_idempotency_key,v_fingerprint,p_user_id
  );
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := (v_item->>'productId')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_cost := (v_item->>'unitCost')::numeric;
    update public.inventory_products set stock_quantity = stock_quantity+v_quantity,
      cost_price = v_unit_cost, updated_at = now()
    where id = v_product_id and barbershop_id = p_barbershop_id
    returning * into v_product;
    insert into public.inventory_purchase_items (
      barbershop_id,purchase_id,location_id,product_id,product_name,sku,quantity,unit_cost
    ) values (p_barbershop_id,v_purchase_id,p_location_id,v_product_id,v_product.name,v_product.sku,v_quantity,v_unit_cost);
    insert into public.inventory_movements (
      product_id,barbershop_id,location_id,quantity,reason,reference_id,created_by,stock_after,unit_cost,notes
    ) values (
      v_product_id,p_barbershop_id,p_location_id,v_quantity,'purchase',v_purchase_id,
      p_user_id,v_product.stock_quantity,v_unit_cost,
      case when nullif(btrim(p_invoice_reference),'') is null then 'Supplier purchase received' else 'Supplier invoice '||btrim(p_invoice_reference) end
    );
    v_results := v_results || jsonb_build_array(jsonb_build_object('productId',v_product_id,
      'quantity',v_quantity,'unitCost',v_unit_cost,'stockAfter',v_product.stock_quantity));
  end loop;
  return jsonb_build_object('purchaseId',v_purchase_id,'status','received','subtotal',round(v_total,2),
    'items',v_results,'idempotentReplay',false);
end;
$$;

create or replace function public.create_inventory_product_variant_atomic(
  p_barbershop_id uuid,p_user_id uuid,p_location_id uuid,p_parent_product_id uuid,
  p_name text,p_variant_label text,p_sku text,p_barcode text,p_unit_price numeric,
  p_cost_price numeric,p_low_stock_threshold numeric,p_track_stock boolean
)
returns public.inventory_products language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_parent public.inventory_products; v_variant public.inventory_products;
begin
  if p_barbershop_id is null or p_user_id is null or p_location_id is null or p_parent_product_id is null
    or char_length(btrim(coalesce(p_name,''))) < 1 or char_length(btrim(p_name)) > 160
    or char_length(btrim(coalesce(p_variant_label,''))) < 1 or char_length(btrim(p_variant_label)) > 120
    or p_unit_price is null or p_unit_price < 0
    or (p_cost_price is not null and p_cost_price < 0)
    or p_low_stock_threshold is null or p_low_stock_threshold < 0
    or p_track_stock is null then
    raise exception using errcode = '22023', message = 'Invalid product variant details';
  end if;
  perform 1 from public.locations where id = p_location_id
    and parent_barbershop_id = p_barbershop_id and active = true;
  if not found then raise exception using errcode = '42501', message = 'Variant location is not active'; end if;
  select * into v_parent from public.inventory_products
  where id = p_parent_product_id and barbershop_id = p_barbershop_id
    and location_id = p_location_id and active = true for update;
  if not found then raise exception using errcode = '42501', message = 'Parent product does not belong to this location'; end if;
  if v_parent.stock_quantity <> 0 or v_parent.reserved_stock_quantity <> 0 then
    raise exception using errcode = '55000', message = 'Set the parent product stock to zero before adding variants';
  end if;
  update public.inventory_products set track_stock = false, updated_at = now()
  where id = p_parent_product_id and barbershop_id = p_barbershop_id;
  insert into public.inventory_products (
    barbershop_id,location_id,name,sku,unit_price,stock_quantity,low_stock_threshold,
    active,track_stock,reserved_stock_quantity,cost_price,barcode,parent_product_id,variant_label
  ) values (
    p_barbershop_id,p_location_id,btrim(p_name),nullif(btrim(p_sku),''),p_unit_price,0,
    p_low_stock_threshold,true,p_track_stock,0,p_cost_price,nullif(btrim(p_barcode),''),
    p_parent_product_id,btrim(p_variant_label)
  ) returning * into v_variant;
  return v_variant;
end;
$$;

create or replace function public.create_pos_transaction_atomic(
  p_barbershop_id uuid,p_location_id uuid,p_client_id uuid,p_appointment_id uuid,
  p_payment_method text,p_discount numeric,p_created_by uuid,p_items jsonb
)
returns public.pos_transactions language plpgsql security definer
set search_path = public, pg_temp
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
  v_available numeric;
  v_subtotal numeric := 0;
  v_discount numeric := greatest(coalesce(p_discount,0),0);
  v_total numeric;
begin
  if p_payment_method not in ('cash','card','transfer','other','split') then raise exception using errcode = '22023', message = 'Invalid payment method'; end if;
  if p_created_by is null then raise exception using errcode = '22023', message = 'Created by is required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception using errcode = '22023', message = 'At least one POS item is required';
  end if;
  if p_location_id is not null and not exists (
    select 1 from public.locations l where l.id = p_location_id and l.parent_barbershop_id = p_barbershop_id and l.active = true
  ) then raise exception using errcode = '42501', message = 'Location does not belong to this barbershop'; end if;
  if p_client_id is not null and not exists (
    select 1 from public.users u where u.id = p_client_id and u.barbershop_id = p_barbershop_id
  ) then raise exception using errcode = '42501', message = 'Client does not belong to this barbershop'; end if;
  if p_appointment_id is not null and not exists (
    select 1 from public.appointments a where a.id = p_appointment_id and a.barbershop_id = p_barbershop_id
  ) then raise exception using errcode = '42501', message = 'Appointment does not belong to this barbershop'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := nullif(v_item->>'productId','')::uuid;
    v_service_id := nullif(v_item->>'serviceId','')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unitPrice')::numeric;
    v_description := left(trim(coalesce(v_item->>'description','')),200);
    if (v_product_id is null and v_service_id is null) or (v_product_id is not null and v_service_id is not null) then
      raise exception using errcode = '22023', message = 'Each POS item must reference exactly one product or service';
    end if;
    if v_quantity is null or v_quantity <= 0 or v_quantity > 100000 then raise exception using errcode = '22023', message = 'Invalid item quantity'; end if;
    if v_unit_price is null or v_unit_price < 0 then raise exception using errcode = '22023', message = 'Invalid item price'; end if;
    if v_description = '' then raise exception using errcode = '22023', message = 'Item description is required'; end if;

    if v_product_id is not null then
      select * into v_product from public.inventory_products
      where id = v_product_id and barbershop_id = p_barbershop_id and active = true for update;
      if not found then raise exception using errcode = '42501', message = 'Product does not belong to this barbershop'; end if;
      if v_product.location_id is not null and v_product.location_id is distinct from p_location_id then
        raise exception using errcode = '42501', message = 'Product stock does not match the sale location';
      end if;
      v_expected_price := v_product.unit_price;
      if round(v_unit_price,2) <> round(v_expected_price,2) then raise exception using errcode = '22023', message = 'Product price changed; refresh the POS'; end if;
      if v_product.track_stock then
        select coalesce(sum((line->>'quantity')::numeric),0) into v_quantity
        from jsonb_array_elements(p_items) as submitted(line)
        where nullif(line->>'productId','')::uuid = v_product_id;
        v_available := v_product.stock_quantity-v_product.reserved_stock_quantity;
        if v_available < v_quantity then raise exception using errcode = 'P0001', message = format('Insufficient available stock for product %s',v_product.name); end if;
        v_quantity := (v_item->>'quantity')::numeric;
      end if;
    else
      select s.* into v_service from public.services s where s.id = v_service_id and s.barbershop_id = p_barbershop_id;
      if not found then raise exception using errcode = '42501', message = 'Service does not belong to this barbershop'; end if;
      v_expected_price := v_service.price;
      if round(v_unit_price,2) <> round(v_expected_price,2) then raise exception using errcode = '22023', message = 'Service price changed; refresh the POS'; end if;
    end if;
    v_subtotal := v_subtotal+round(v_quantity*v_expected_price,2);
  end loop;

  v_subtotal := round(v_subtotal,2);
  v_discount := least(v_discount,v_subtotal);
  v_total := round(v_subtotal-v_discount,2);
  insert into public.pos_transactions (
    barbershop_id,location_id,client_id,appointment_id,subtotal,discount,total,payment_method,status,created_by
  ) values (p_barbershop_id,p_location_id,p_client_id,p_appointment_id,v_subtotal,v_discount,v_total,p_payment_method,'completed',p_created_by)
  returning * into v_transaction;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := nullif(v_item->>'productId','')::uuid;
    v_service_id := nullif(v_item->>'serviceId','')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unitPrice')::numeric;
    v_description := left(trim(coalesce(v_item->>'description','')),200);
    insert into public.pos_transaction_items (transaction_id,product_id,service_id,description,quantity,unit_price)
    values (v_transaction.id,v_product_id,v_service_id,v_description,v_quantity,v_unit_price);
    if v_product_id is not null then
      select * into v_product from public.inventory_products
      where id = v_product_id and barbershop_id = p_barbershop_id for update;
      if v_product.track_stock then
        update public.inventory_products set stock_quantity = stock_quantity-v_quantity, updated_at = now()
        where id = v_product_id and barbershop_id = p_barbershop_id;
        insert into public.inventory_movements (product_id,barbershop_id,location_id,quantity,reason,reference_id,created_by)
        values (v_product_id,p_barbershop_id,v_product.location_id,-v_quantity,'sale',v_transaction.id,p_created_by);
      end if;
    end if;
  end loop;
  return v_transaction;
end;
$$;

revoke all on function public.set_inventory_movement_location() from public, anon, authenticated;
grant execute on function public.set_inventory_movement_location() to service_role;
revoke all on function public.prevent_inventory_movement_mutation() from public, anon, authenticated;
grant execute on function public.prevent_inventory_movement_mutation() to service_role;
revoke all on function public.guard_inventory_stock_transfer_update() from public, anon, authenticated;
grant execute on function public.guard_inventory_stock_transfer_update() to service_role;

revoke all on function public.create_inventory_stock_transfer_atomic(uuid,uuid,uuid,uuid,uuid,uuid,numeric,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.create_inventory_stock_transfer_atomic(uuid,uuid,uuid,uuid,uuid,uuid,numeric,uuid,text) to service_role;
revoke all on function public.transfer_inventory_stock_atomic(uuid,uuid,uuid,uuid,uuid,uuid,numeric,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.transfer_inventory_stock_atomic(uuid,uuid,uuid,uuid,uuid,uuid,numeric,uuid,text) to service_role;
revoke all on function public.update_inventory_stock_transfer_atomic(uuid,uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.update_inventory_stock_transfer_atomic(uuid,uuid,uuid,text) to service_role;

revoke all on function public.reserve_inventory_stock_atomic(uuid,uuid,uuid,uuid,numeric,text,uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.reserve_inventory_stock_atomic(uuid,uuid,uuid,uuid,numeric,text,uuid,uuid) to service_role;
revoke all on function public.update_inventory_stock_reservation_atomic(uuid,uuid,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.update_inventory_stock_reservation_atomic(uuid,uuid,uuid,text) to service_role;
revoke all on function public.record_inventory_stock_movement_atomic(uuid,uuid,uuid,uuid,numeric,text,uuid,text,numeric) from public, anon, authenticated, service_role;
grant execute on function public.record_inventory_stock_movement_atomic(uuid,uuid,uuid,uuid,numeric,text,uuid,text,numeric) to service_role;
revoke all on function public.receive_inventory_purchase_atomic(uuid,uuid,uuid,uuid,text,uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.receive_inventory_purchase_atomic(uuid,uuid,uuid,uuid,text,uuid,jsonb) to service_role;
revoke all on function public.create_inventory_product_variant_atomic(uuid,uuid,uuid,uuid,text,text,text,text,numeric,numeric,numeric,boolean) from public, anon, authenticated, service_role;
grant execute on function public.create_inventory_product_variant_atomic(uuid,uuid,uuid,uuid,text,text,text,text,numeric,numeric,numeric,boolean) to service_role;
revoke all on function public.create_pos_transaction_atomic(uuid,uuid,uuid,uuid,text,numeric,uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.create_pos_transaction_atomic(uuid,uuid,uuid,uuid,text,numeric,uuid,jsonb) to service_role;


-- Ensure all channels which share the inventory catalogue honour stock tracking.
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
      and (not track_stock or stock_quantity - reserved_stock_quantity >= v_quantity)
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

    if v_product.track_stock then
      update public.inventory_products
      set stock_quantity = stock_quantity - v_quantity, updated_at = now()
      where id = v_product.id;
      if v_created_by is not null then
        insert into public.inventory_movements (
          product_id, barbershop_id, quantity, reason, reference_id, created_by
        ) values (v_product.id, p_barbershop_id, -v_quantity, 'sale', v_order.id, v_created_by);
      end if;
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
revoke all on function public.create_marketplace_order_atomic(uuid,text,text,text,text,jsonb,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.create_marketplace_order_atomic(uuid,text,text,text,text,jsonb,text,text,text,text,text)
  to service_role;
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
  v_product public.inventory_products;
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
    select * into v_product from public.inventory_products
    where id = v_item.product_id and barbershop_id = p_barbershop_id for update;
    if not found then
      raise exception using errcode = '42501', message = 'Marketplace order product does not belong to this organization';
    end if;
    if v_product.track_stock then
      update public.inventory_products
      set stock_quantity = stock_quantity + v_item.quantity, updated_at = now()
      where id = v_item.product_id and barbershop_id = p_barbershop_id;
      if v_created_by is not null then
        insert into public.inventory_movements (
          product_id, barbershop_id, quantity, reason, reference_id, created_by
        ) values (v_item.product_id, p_barbershop_id, v_item.quantity, 'return', p_order_id, v_created_by);
      end if;
    end if;
  end loop;

  update public.marketplace_orders
  set status = 'cancelled', updated_at = now()
  where id = p_order_id
  returning * into v_order;

  return v_order;
end;
$$;
revoke all on function public.cancel_marketplace_order_atomic(uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.cancel_marketplace_order_atomic(uuid,uuid)
  to service_role;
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

    if v_product.track_stock then
      update public.inventory_products
      set stock_quantity = stock_quantity + v_item.quantity, updated_at = now()
      where id = v_item.product_id and barbershop_id = p_barbershop_id;
      insert into public.inventory_movements (
        product_id, barbershop_id, quantity, reason, reference_id, created_by
      ) values (v_item.product_id, p_barbershop_id, v_item.quantity, 'return', v_transaction.id, p_user_id);
    end if;
  end loop;

  v_target_status := case when p_mode = 'void' then 'void' else 'refunded' end;

  update public.pos_transactions
  set status = v_target_status
  where id = v_transaction.id
  returning * into v_transaction;

  return v_transaction;
end;
$$;
revoke all on function public.refund_pos_transaction_atomic(uuid,uuid,uuid,text)
  from public, anon, authenticated;
grant execute on function public.refund_pos_transaction_atomic(uuid,uuid,uuid,text)
  to service_role;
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
      select * into v_product from public.inventory_products
      where id = v_product_id and barbershop_id = p_barbershop_id for update;
      if not found then
        raise exception using errcode = '42501', message = 'Returned product does not belong to this barbershop';
      end if;
      if v_product.track_stock then
        update public.inventory_products
        set stock_quantity = stock_quantity + (v_submission->>'quantity')::numeric, updated_at = now()
        where id = v_product_id and barbershop_id = p_barbershop_id;
        insert into public.inventory_movements (
          product_id, barbershop_id, quantity, reason, reference_id, created_by
        ) values (v_product_id, p_barbershop_id, (v_submission->>'quantity')::numeric, 'return', v_refund_id, p_user_id);
      end if;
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
revoke all on function public.refund_pos_transaction_items_atomic(uuid,uuid,uuid,uuid,uuid,text,jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.refund_pos_transaction_items_atomic(uuid,uuid,uuid,uuid,uuid,text,jsonb,jsonb)
  to service_role;

notify pgrst, 'reload schema';
commit;
