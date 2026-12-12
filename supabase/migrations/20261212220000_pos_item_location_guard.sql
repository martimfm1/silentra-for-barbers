-- Enforce exact location ownership for products attached to POS transactions.
-- This closes direct-RPC/API paths that could otherwise attach an unassigned
-- or another branch's product to a location-scoped sale.

create or replace function public.enforce_pos_transaction_item_location()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_transaction_barbershop_id uuid;
  v_transaction_location_id uuid;
  v_product_barbershop_id uuid;
  v_product_location_id uuid;
begin
  if new.product_id is null and new.service_id is null then
    raise exception using errcode = '22023',
      message = 'A POS line item must reference one product or one service';
  end if;
  if new.product_id is not null and new.service_id is not null then
    raise exception using errcode = '22023',
      message = 'A POS line item cannot reference a product and a service together';
  end if;

  select pos_tx.barbershop_id, pos_tx.location_id
    into v_transaction_barbershop_id, v_transaction_location_id
  from public.pos_transactions pos_tx
  where pos_tx.id = new.transaction_id
  for share;

  if not found then
    raise exception using errcode = '42501',
      message = 'POS transaction does not exist for this sale item';
  end if;

  if new.product_id is not null then
    select product.barbershop_id, product.location_id
      into v_product_barbershop_id, v_product_location_id
    from public.inventory_products product
    where product.id = new.product_id
    for share;

    if not found then
      raise exception using errcode = '42501',
        message = 'POS product does not exist for this sale item';
    end if;

    if v_product_barbershop_id is distinct from v_transaction_barbershop_id then
      raise exception using errcode = '42501',
        message = 'POS product belongs to a different organization';
    end if;

    if v_transaction_location_id is null then
      if v_product_location_id is not null then
        raise exception using errcode = '42501',
          message = 'A location-owned product requires a location-scoped POS sale';
      end if;
    elsif v_product_location_id is distinct from v_transaction_location_id then
      raise exception using errcode = '42501',
        message = 'POS product does not belong to the sale location';
    end if;
  end if;

  if new.service_id is not null then
    if not exists (
      select 1
      from public.services service
      where service.id = new.service_id
        and service.barbershop_id = v_transaction_barbershop_id
        and service.is_active = true
    ) then
      raise exception using errcode = '42501',
        message = 'POS service does not belong to this organization or is inactive';
    end if;

    if v_transaction_location_id is not null and not exists (
      select 1
      from public.location_services assignment
      where assignment.barbershop_id = v_transaction_barbershop_id
        and assignment.location_id = v_transaction_location_id
        and assignment.service_id = new.service_id
        and assignment.active = true
    ) then
      raise exception using errcode = '42501',
        message = 'POS service is not assigned to the sale location';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_pos_transaction_item_location()
  from public, anon, authenticated;
grant execute on function public.enforce_pos_transaction_item_location()
  to service_role;

drop trigger if exists pos_transaction_items_enforce_location
  on public.pos_transaction_items;
create trigger pos_transaction_items_enforce_location
before insert or update of transaction_id, product_id, service_id
on public.pos_transaction_items
for each row
execute function public.enforce_pos_transaction_item_location();
