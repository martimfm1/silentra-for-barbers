-- Optional rollback for 20261212210000_enterprise_multi_location_inventory.
-- This rollback is intentionally blocked when the new tables contain operational
-- history; export and reconcile supplier receipts, reservations and movement rows first.
begin;
do $$
begin
  if exists (select 1 from public.inventory_purchases)
     or exists (select 1 from public.inventory_stock_reservations)
     or exists (select 1 from public.inventory_suppliers) then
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
commit;
