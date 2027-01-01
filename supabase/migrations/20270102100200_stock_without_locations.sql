-- Stock entries, purchases and variants for a barbershop without locations, as
-- on Equipa. With locations, the location stays required.

alter table public.inventory_purchases alter column location_id drop not null;
alter table public.inventory_purchase_items alter column location_id drop not null;

drop policy if exists inventory_purchases_staff_read on public.inventory_purchases;
create policy inventory_purchases_staff_read on public.inventory_purchases
  for select to authenticated
  using (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['inventory'::text]))
    or (location_id is not null and private.has_location_permission(location_id, array['inventory'::text]))
  );

drop policy if exists inventory_purchase_items_staff_read on public.inventory_purchase_items;
create policy inventory_purchase_items_staff_read on public.inventory_purchase_items
  for select to authenticated
  using (
    exists (
      select 1 from public.inventory_purchases purchase
      where purchase.id = inventory_purchase_items.purchase_id
        and purchase.barbershop_id = inventory_purchase_items.barbershop_id
        and (
          (purchase.location_id is null and private.has_barbershop_permission(purchase.barbershop_id, array['inventory'::text]))
          or (purchase.location_id is not null and private.has_location_permission(purchase.location_id, array['inventory'::text]))
        )
    )
  );

CREATE OR REPLACE FUNCTION public.record_inventory_stock_movement_atomic(p_barbershop_id uuid, p_user_id uuid, p_location_id uuid, p_product_id uuid, p_quantity numeric, p_reason text, p_idempotency_key uuid, p_notes text DEFAULT NULL::text, p_unit_cost numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_product public.inventory_products;
  v_existing public.inventory_movements;
  v_fingerprint text;
  v_delta numeric(12,3);
  v_stock_after numeric(12,3);
  v_movement_id uuid := gen_random_uuid();
begin
  if p_barbershop_id is null or p_user_id is null or p_product_id is null
    or p_quantity is null or p_quantity <= 0 or p_quantity > 100000 or p_quantity <> round(p_quantity,3)
    or p_idempotency_key is null
    or p_reason not in ('manual_in','manual_out','purchase','return','waste','damaged')
    or char_length(coalesce(p_notes,'')) > 500 or (p_unit_cost is not null and p_unit_cost < 0) then
    raise exception using errcode = '22023', message = 'Invalid inventory movement details';
  end if;
  if p_location_id is null and exists (
    select 1 from public.locations where parent_barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'This barbershop has locations: the stock location is not active';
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
  where id = p_product_id and barbershop_id = p_barbershop_id and location_id is not distinct from p_location_id for update;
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
$function$;

CREATE OR REPLACE FUNCTION public.receive_inventory_purchase_atomic(p_barbershop_id uuid, p_user_id uuid, p_location_id uuid, p_supplier_id uuid, p_invoice_reference text, p_idempotency_key uuid, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  if p_barbershop_id is null or p_user_id is null or p_supplier_id is null
    or p_idempotency_key is null or p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100
    or char_length(coalesce(p_invoice_reference,'')) > 120 then
    raise exception using errcode = '22023', message = 'Invalid inventory purchase details';
  end if;
  if p_location_id is null and exists (
    select 1 from public.locations where parent_barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'This barbershop has locations: the stock location is not active';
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
  if p_location_id is not null then
    select * into v_location from public.locations
    where id = p_location_id and parent_barbershop_id = p_barbershop_id and active = true for share;
    if not found then raise exception using errcode = '42501', message = 'Purchase location is not active'; end if;
  end if;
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
$function$;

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
  if p_barbershop_id is null or p_user_id is null or p_parent_product_id is null
    or char_length(btrim(coalesce(p_name,''))) < 1 or char_length(btrim(p_name)) > 160
    or char_length(btrim(coalesce(p_variant_label,''))) < 1 or char_length(btrim(p_variant_label)) > 120
    or p_unit_price is null or p_unit_price < 0
    or (p_cost_price is not null and p_cost_price < 0)
    or p_low_stock_threshold is null or p_low_stock_threshold < 0
    or p_track_stock is null then
    raise exception using errcode = '22023', message = 'Invalid product variant details';
  end if;
  if p_location_id is null and exists (
    select 1 from public.locations where parent_barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '42501', message = 'This barbershop has locations: the stock location is not active';
  end if;
  if p_location_id is not null then
    perform 1 from public.locations where id = p_location_id
      and parent_barbershop_id = p_barbershop_id and active = true;
    if not found then raise exception using errcode = '42501', message = 'Variant location is not active'; end if;
  end if;
  select * into v_parent from public.inventory_products
  where id = p_parent_product_id and barbershop_id = p_barbershop_id
    and location_id is not distinct from p_location_id and active = true for update;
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
