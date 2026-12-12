-- Organisation-wide online Marketplace orders do not select a fulfilment branch.
-- Until branch-aware fulfilment exists, public orders may only decrement
-- organisation-level products that are not assigned to a location.

create or replace function public.enforce_marketplace_order_item_global_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_barbershop_id uuid;
  v_product_barbershop_id uuid;
  v_product_location_id uuid;
  v_product_active boolean;
  v_product_marketplace_visible boolean;
begin
  select orders.barbershop_id
    into v_order_barbershop_id
  from public.marketplace_orders orders
  where orders.id = new.order_id
  for share;

  if not found then
    raise exception using errcode = '42501',
      message = 'Marketplace order does not exist';
  end if;

  select product.barbershop_id, product.location_id,
         product.active, product.marketplace_visible
    into v_product_barbershop_id, v_product_location_id,
         v_product_active, v_product_marketplace_visible
  from public.inventory_products product
  where product.id = new.product_id
  for share;

  if not found then
    raise exception using errcode = '42501',
      message = 'Marketplace product does not exist';
  end if;

  if v_product_barbershop_id is distinct from v_order_barbershop_id then
    raise exception using errcode = '42501',
      message = 'Marketplace product belongs to a different organization';
  end if;

  if v_product_location_id is not null then
    raise exception using errcode = '42501',
      message = 'Location-assigned stock requires a branch-specific fulfilment flow and cannot be sold through organisation-wide Marketplace orders';
  end if;

  if v_product_active is distinct from true
    or v_product_marketplace_visible is distinct from true then
    raise exception using errcode = '55000',
      message = 'Marketplace product is inactive or unpublished';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_marketplace_order_item_global_stock()
  from public, anon, authenticated;
grant execute on function public.enforce_marketplace_order_item_global_stock()
  to service_role;

drop trigger if exists marketplace_order_items_enforce_global_stock
  on public.marketplace_order_items;
create trigger marketplace_order_items_enforce_global_stock
before insert or update of order_id, product_id
on public.marketplace_order_items
for each row
execute function public.enforce_marketplace_order_item_global_stock();
