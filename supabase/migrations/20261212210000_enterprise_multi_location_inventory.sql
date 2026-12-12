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

notify pgrst, 'reload schema';
commit;
