begin;

create or replace function public.apply_service_bundle_to_appointment_atomic(
  p_barbershop_id uuid,
  p_appointment_id uuid,
  p_bundle_id uuid,
  p_service_ids uuid[]
) returns numeric
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_bundle public.service_bundles;
  v_requested_ids uuid[];
  v_item_ids uuid[];
  v_item_count integer;
  v_regular_total numeric(10,2);
  v_allocated_total numeric(10,2);
  v_anchor_id uuid;
begin
  if p_barbershop_id is null or p_appointment_id is null or p_bundle_id is null
    or cardinality(p_service_ids) < 2 or cardinality(p_service_ids) > 10 then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_REQUEST_INVALID';
  end if;

  select array_agg(item order by item) into v_requested_ids
  from unnest(p_service_ids) item;
  if cardinality(v_requested_ids) <> (select count(distinct item) from unnest(v_requested_ids) item) then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_REQUEST_INVALID';
  end if;

  select * into v_bundle
  from public.service_bundles bundle
  where bundle.id = p_bundle_id
    and bundle.barbershop_id = p_barbershop_id
    and bundle.is_active = true
  for share;
  if not found or v_bundle.service_ids is distinct from v_requested_ids then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_NOT_AVAILABLE';
  end if;

  perform 1 from public.appointments appointment
  where appointment.id = p_appointment_id
    and appointment.barbershop_id = p_barbershop_id
  for update;
  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
  end if;

  select array_agg(item.service_id order by item.service_id),
         count(*)::integer,
         coalesce(sum(item.service_price), 0)::numeric(10,2),
         (array_agg(item.id order by item.service_price desc, item.position))[1]
    into v_item_ids, v_item_count, v_regular_total, v_anchor_id
  from public.appointment_service_items item
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id;

  if v_item_count <> cardinality(v_requested_ids) or v_item_ids is distinct from v_requested_ids then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_APPOINTMENT_MISMATCH';
  end if;
  if v_bundle.price > v_regular_total then
    raise exception using errcode = '23514', message = 'SERVICE_BUNDLE_PRICE_ABOVE_REGULAR_TOTAL';
  end if;

  -- Floor every non-anchor allocation to cents. The highest-priced item
  -- receives the exact remainder, preventing negative prices from rounding
  -- when a bundle contains many low-priced services.
  update public.appointment_service_items item
  set service_price = case
    when item.id = v_anchor_id or v_regular_total = 0 then 0
    else floor((item.service_price * v_bundle.price / v_regular_total) * 100) / 100
  end
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id;

  select coalesce(sum(item.service_price), 0)::numeric(10,2)
    into v_allocated_total
  from public.appointment_service_items item
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id
    and item.id <> v_anchor_id;

  update public.appointment_service_items
  set service_price = v_bundle.price - v_allocated_total
  where id = v_anchor_id
    and barbershop_id = p_barbershop_id
    and appointment_id = p_appointment_id;

  update public.appointments
  set service_price = v_bundle.price
  where id = p_appointment_id and barbershop_id = p_barbershop_id;

  return v_bundle.price;
end;
$$;

revoke all on function public.apply_service_bundle_to_appointment_atomic(uuid,uuid,uuid,uuid[])
  from public, anon, authenticated;
grant execute on function public.apply_service_bundle_to_appointment_atomic(uuid,uuid,uuid,uuid[])
  to service_role;

commit;
