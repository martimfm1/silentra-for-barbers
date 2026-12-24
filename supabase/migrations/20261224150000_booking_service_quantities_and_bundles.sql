begin;

-- Keep one snapshot row per service while recording how many units the customer
-- requested. Existing appointments remain quantity=1 and retain their prices.
alter table public.appointment_service_items
  add column if not exists quantity smallint not null default 1
    check (quantity between 1 and 5),
  add column if not exists unit_price numeric(10,2) not null default 0
    check (unit_price >= 0);

update public.appointment_service_items
set unit_price = service_price
where unit_price = 0 and service_price > 0;

create or replace function private.apply_public_booking_quantities_atomic(
  p_barbershop_id uuid,
  p_appointment_id uuid,
  p_service_quantities jsonb,
  p_buffer_minutes integer,
  p_bundle_service_ids uuid[] default null,
  p_bundle_id uuid default null,
  p_bundle_price numeric default null
) returns public.appointments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments;
  v_quantity_total integer;
  v_item_count integer;
  v_bundle public.service_bundles;
  v_bundle_count integer;
  v_bundle_regular_total numeric(10,2);
  v_bundle_allocated numeric(10,2);
  v_anchor_service_id uuid;
begin
  if p_barbershop_id is null or p_appointment_id is null
    or p_service_quantities is null
    or pg_catalog.jsonb_typeof(p_service_quantities) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_INVALID';
  end if;
  if (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities)) < 1
    or (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities)) > 10 then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_INVALID';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_each(p_service_quantities) entry
    where entry.key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_INVALID';
  end if;

  select coalesce(sum(entry.value::integer), 0)::integer
    into v_quantity_total
  from pg_catalog.jsonb_each_text(p_service_quantities) entry;
  if v_quantity_total < 1 or v_quantity_total > 10 then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_INVALID';
  end if;

  -- Preserve the legacy no-snapshot representation for a single unit. This
  -- keeps existing single-service rescheduling behavior unchanged.
  if (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities)) = 1
    and v_quantity_total = 1 then
    if p_bundle_id is not null or p_bundle_price is not null or p_bundle_service_ids is not null then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_NOT_APPLICABLE';
    end if;
    select * into v_appointment
    from public.appointments appointment
    where appointment.id = p_appointment_id
      and appointment.barbershop_id = p_barbershop_id;
    if not found then
      raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
    end if;
    if v_appointment.service_id is null
      or not (p_service_quantities ? v_appointment.service_id::text) then
      raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_MISMATCH';
    end if;
    return v_appointment;
  end if;

  select count(*)::integer into v_item_count
  from public.appointment_service_items item
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id;

  -- The legacy atomic RPC intentionally leaves a single-service booking without
  -- snapshot rows. Create the row here so quantities use one persistence path.
  if v_item_count = 0 and (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities)) = 1 then
    insert into public.appointment_service_items (
      barbershop_id, appointment_id, service_id, position,
      service_name, service_price, duration_minutes, buffer_minutes
    )
    select
      p_barbershop_id,
      appointment.id,
      service.id,
      1,
      coalesce(service.name, 'Serviço'),
      coalesce(service.price, 0),
      greatest(1, least(coalesce(service.duration, 30), 1440)),
      greatest(0, least(coalesce(service.buffer_minutes, 0), 120))
    from public.appointments appointment
    join public.services service
      on service.id = appointment.service_id
     and service.barbershop_id = p_barbershop_id
     and service.is_active = true
    where appointment.id = p_appointment_id
      and appointment.barbershop_id = p_barbershop_id
      and p_service_quantities ? appointment.service_id::text;
    get diagnostics v_item_count = row_count;
  end if;

  if v_item_count <> (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities))
    or exists (
      select 1
      from public.appointment_service_items item
      where item.barbershop_id = p_barbershop_id
        and item.appointment_id = p_appointment_id
        and not (p_service_quantities ? item.service_id::text)
    )
    or exists (
      select 1
      from pg_catalog.jsonb_each_text(p_service_quantities) entry
      where not exists (
        select 1 from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
          and item.service_id = entry.key::uuid
      )
    ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_MISMATCH';
  end if;

  update public.appointment_service_items item
  set unit_price = case
        when item.unit_price = 0 and item.service_price > 0 then item.service_price
        else item.unit_price
      end,
      quantity = (p_service_quantities ->> item.service_id::text)::smallint,
      service_price = item.service_price *
        (p_service_quantities ->> item.service_id::text)::integer,
      duration_minutes = item.duration_minutes *
        (p_service_quantities ->> item.service_id::text)::integer
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id;

  if p_bundle_id is not null then
    select * into v_bundle
    from public.service_bundles bundle
    where bundle.id = p_bundle_id
      and bundle.barbershop_id = p_barbershop_id
      and bundle.is_active = true
      and bundle.price = p_bundle_price
    for share;
    if not found or p_bundle_price is null then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    if p_bundle_service_ids is null
      or pg_catalog.cardinality(p_bundle_service_ids) <> pg_catalog.cardinality(v_bundle.service_ids)
      or (select array_agg(item order by item) from pg_catalog.unnest(p_bundle_service_ids) item)
        is distinct from (select array_agg(item order by item) from pg_catalog.unnest(v_bundle.service_ids) item) then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    if exists (
      select 1 from pg_catalog.unnest(v_bundle.service_ids) bundle_service(service_id)
      where not (p_service_quantities ? bundle_service.service_id::text)
    ) then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    select min((p_service_quantities ->> bundle_service.service_id::text)::integer),
           coalesce(sum(item.unit_price), 0)::numeric(10,2)
      into v_bundle_count, v_bundle_regular_total
    from pg_catalog.unnest(v_bundle.service_ids) bundle_service(service_id)
    join public.appointment_service_items item
      on item.barbershop_id = p_barbershop_id
     and item.appointment_id = p_appointment_id
     and item.service_id = bundle_service.service_id;

    if v_bundle_count is null or v_bundle_count < 1
      or v_bundle_regular_total <= v_bundle.price then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_NOT_APPLICABLE';
    end if;

    select item.service_id into v_anchor_service_id
    from public.appointment_service_items item
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids)
    order by item.unit_price desc, item.service_id
    limit 1;

    select coalesce(sum(
      pg_catalog.floor(
        (item.unit_price * v_bundle.price * v_bundle_count / v_bundle_regular_total) * 100
      ) / 100
    ), 0)::numeric(10,2)
    into v_bundle_allocated
    from public.appointment_service_items item
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids)
      and item.service_id <> v_anchor_service_id;

    update public.appointment_service_items item
    set service_price =
      (item.quantity - v_bundle_count) * item.unit_price
      + case
          when item.service_id = v_anchor_service_id
            then (v_bundle.price * v_bundle_count) - v_bundle_allocated
          else pg_catalog.floor(
            (item.unit_price * v_bundle.price * v_bundle_count / v_bundle_regular_total) * 100
          ) / 100
        end
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids);
  elsif p_bundle_price is not null or p_bundle_service_ids is not null then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_REQUEST_INVALID';
  end if;

  update public.appointments appointment
  set duration_minutes = (
        select coalesce(sum(item.duration_minutes), 0)::integer
        from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
      ),
      buffer_minutes = greatest(0, least(coalesce(p_buffer_minutes, 0), 120)),
      service_price = (
        select coalesce(sum(item.service_price), 0)::numeric(10,2)
        from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
      )
  where appointment.id = p_appointment_id
    and appointment.barbershop_id = p_barbershop_id
  returning * into v_appointment;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
  end if;
  return v_appointment;
end;
$$;

create or replace function public.create_multi_service_booking_with_quantities_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_service_ids uuid[],
  p_primary_service_id uuid,
  p_professional_id uuid,
  p_date_hour timestamptz,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text,
  p_customer_note text,
  p_prepayment_amount numeric,
  p_service_quantities jsonb,
  p_bundle_service_ids uuid[],
  p_bundle_price numeric,
  p_bundle_id uuid
) returns public.appointments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments;
begin
  v_appointment := public.create_multi_service_booking_atomic(
    p_barbershop_id, p_location_id, p_service_ids, p_primary_service_id,
    p_professional_id, p_date_hour, p_duration_minutes, p_buffer_minutes,
    p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date,
    p_status, p_customer_note, p_prepayment_amount
  );

  return private.apply_public_booking_quantities_atomic(
    p_barbershop_id, v_appointment.id, p_service_quantities,
    p_buffer_minutes, p_bundle_service_ids, p_bundle_id, p_bundle_price
  );
end;
$$;

create or replace function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  p_integration_id uuid,
  p_idempotency_key uuid,
  p_request_hash text,
  p_barbershop_id uuid,
  p_shop_id uuid,
  p_location_id uuid,
  p_service_ids uuid[],
  p_primary_service_id uuid,
  p_professional_id uuid,
  p_date_hour timestamptz,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text,
  p_customer_note text,
  p_prepayment_amount numeric,
  p_service_quantities jsonb,
  p_bundle_service_ids uuid[],
  p_bundle_price numeric,
  p_bundle_id uuid
) returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_appointment public.appointments;
  v_appointment_id uuid;
begin
  v_result := public.create_multi_service_booking_for_integration_atomic(
    p_integration_id, p_idempotency_key, p_request_hash, p_barbershop_id,
    p_shop_id, p_location_id, p_service_ids, p_primary_service_id,
    p_professional_id, p_date_hour, p_duration_minutes, p_buffer_minutes,
    p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date,
    p_status, p_customer_note, p_prepayment_amount
  );

  v_appointment_id := (v_result -> 'appointment' ->> 'id')::uuid;
  if coalesce((v_result ->> 'replayed')::boolean, false) = false then
    v_appointment := private.apply_public_booking_quantities_atomic(
      p_barbershop_id, v_appointment_id, p_service_quantities,
      p_buffer_minutes, p_bundle_service_ids, p_bundle_id, p_bundle_price
    );
  else
    select * into v_appointment
    from public.appointments appointment
    where appointment.id = v_appointment_id
      and appointment.barbershop_id = p_barbershop_id;
    if not found then
      raise exception using errcode = '22023', message = 'IDEMPOTENT_BOOKING_NO_LONGER_AVAILABLE';
    end if;
  end if;

  return pg_catalog.jsonb_set(v_result, '{appointment}', pg_catalog.to_jsonb(v_appointment));
end;
$$;

revoke all on function private.apply_public_booking_quantities_atomic(uuid,uuid,jsonb,integer,uuid[],uuid,numeric)
  from public, anon, authenticated;
grant execute on function private.apply_public_booking_quantities_atomic(uuid,uuid,jsonb,integer,uuid[],uuid,numeric)
  to service_role;

revoke all on function public.create_multi_service_booking_with_quantities_atomic(
  uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_with_quantities_atomic(
  uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) to service_role;

revoke all on function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  uuid,uuid,text,uuid,uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  uuid,uuid,text,uuid,uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) to service_role;

notify pgrst, 'reload schema';
commit;

      or pg_catalog.jsonb_typeof(entry.value) <> 'number'
      or entry.value::text !~ '^[1-5]
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_INVALID';
  end if;

  select coalesce(sum(entry.value::integer), 0)::integer
    into v_quantity_total
  from pg_catalog.jsonb_each_text(p_service_quantities) entry;
  if v_quantity_total < 1 or v_quantity_total > 10 then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_INVALID';
  end if;

  select count(*)::integer into v_item_count
  from public.appointment_service_items item
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id;

  -- The legacy atomic RPC intentionally leaves a single-service booking without
  -- snapshot rows. Create the row here so quantities use one persistence path.
  if v_item_count = 0 and (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities)) = 1 then
    insert into public.appointment_service_items (
      barbershop_id, appointment_id, service_id, position,
      service_name, service_price, duration_minutes, buffer_minutes
    )
    select
      p_barbershop_id,
      appointment.id,
      service.id,
      1,
      coalesce(service.name, 'Serviço'),
      coalesce(service.price, 0),
      greatest(1, least(coalesce(service.duration, 30), 1440)),
      greatest(0, least(coalesce(service.buffer_minutes, 0), 120))
    from public.appointments appointment
    join public.services service
      on service.id = appointment.service_id
     and service.barbershop_id = p_barbershop_id
     and service.is_active = true
    where appointment.id = p_appointment_id
      and appointment.barbershop_id = p_barbershop_id
      and p_service_quantities ? appointment.service_id::text;
    get diagnostics v_item_count = row_count;
  end if;

  if v_item_count <> (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities))
    or exists (
      select 1
      from public.appointment_service_items item
      where item.barbershop_id = p_barbershop_id
        and item.appointment_id = p_appointment_id
        and not (p_service_quantities ? item.service_id::text)
    )
    or exists (
      select 1
      from pg_catalog.jsonb_each_text(p_service_quantities) entry
      where not exists (
        select 1 from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
          and item.service_id = entry.key::uuid
      )
    ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_MISMATCH';
  end if;

  update public.appointment_service_items item
  set unit_price = case
        when item.unit_price = 0 and item.service_price > 0 then item.service_price
        else item.unit_price
      end,
      quantity = (p_service_quantities ->> item.service_id::text)::smallint,
      service_price = item.service_price *
        (p_service_quantities ->> item.service_id::text)::integer,
      duration_minutes = item.duration_minutes *
        (p_service_quantities ->> item.service_id::text)::integer
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id;

  if p_bundle_id is not null then
    select * into v_bundle
    from public.service_bundles bundle
    where bundle.id = p_bundle_id
      and bundle.barbershop_id = p_barbershop_id
      and bundle.is_active = true
      and bundle.price = p_bundle_price
    for share;
    if not found or p_bundle_price is null then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    if p_bundle_service_ids is null
      or pg_catalog.cardinality(p_bundle_service_ids) <> pg_catalog.cardinality(v_bundle.service_ids)
      or (select array_agg(item order by item) from pg_catalog.unnest(p_bundle_service_ids) item)
        is distinct from (select array_agg(item order by item) from pg_catalog.unnest(v_bundle.service_ids) item) then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    if exists (
      select 1 from pg_catalog.unnest(v_bundle.service_ids) bundle_service(service_id)
      where not (p_service_quantities ? bundle_service.service_id::text)
    ) then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    select min((p_service_quantities ->> bundle_service.service_id::text)::integer),
           coalesce(sum(item.unit_price), 0)::numeric(10,2)
      into v_bundle_count, v_bundle_regular_total
    from pg_catalog.unnest(v_bundle.service_ids) bundle_service(service_id)
    join public.appointment_service_items item
      on item.barbershop_id = p_barbershop_id
     and item.appointment_id = p_appointment_id
     and item.service_id = bundle_service.service_id;

    if v_bundle_count is null or v_bundle_count < 1
      or v_bundle_regular_total <= v_bundle.price then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_NOT_APPLICABLE';
    end if;

    select item.service_id into v_anchor_service_id
    from public.appointment_service_items item
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids)
    order by item.unit_price desc, item.service_id
    limit 1;

    select coalesce(sum(
      pg_catalog.floor(
        (item.unit_price * v_bundle.price * v_bundle_count / v_bundle_regular_total) * 100
      ) / 100
    ), 0)::numeric(10,2)
    into v_bundle_allocated
    from public.appointment_service_items item
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids)
      and item.service_id <> v_anchor_service_id;

    update public.appointment_service_items item
    set service_price =
      (item.quantity - v_bundle_count) * item.unit_price
      + case
          when item.service_id = v_anchor_service_id
            then (v_bundle.price * v_bundle_count) - v_bundle_allocated
          else pg_catalog.floor(
            (item.unit_price * v_bundle.price * v_bundle_count / v_bundle_regular_total) * 100
          ) / 100
        end
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids);
  elsif p_bundle_price is not null or p_bundle_service_ids is not null then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_REQUEST_INVALID';
  end if;

  update public.appointments appointment
  set duration_minutes = (
        select coalesce(sum(item.duration_minutes), 0)::integer
        from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
      ),
      buffer_minutes = greatest(0, least(coalesce(p_buffer_minutes, 0), 120)),
      service_price = (
        select coalesce(sum(item.service_price), 0)::numeric(10,2)
        from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
      )
  where appointment.id = p_appointment_id
    and appointment.barbershop_id = p_barbershop_id
  returning * into v_appointment;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
  end if;
  return v_appointment;
end;
$$;

create or replace function public.create_multi_service_booking_with_quantities_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_service_ids uuid[],
  p_primary_service_id uuid,
  p_professional_id uuid,
  p_date_hour timestamptz,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text,
  p_customer_note text,
  p_prepayment_amount numeric,
  p_service_quantities jsonb,
  p_bundle_service_ids uuid[],
  p_bundle_price numeric,
  p_bundle_id uuid
) returns public.appointments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments;
begin
  v_appointment := public.create_multi_service_booking_atomic(
    p_barbershop_id, p_location_id, p_service_ids, p_primary_service_id,
    p_professional_id, p_date_hour, p_duration_minutes, p_buffer_minutes,
    p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date,
    p_status, p_customer_note, p_prepayment_amount
  );

  return private.apply_public_booking_quantities_atomic(
    p_barbershop_id, v_appointment.id, p_service_quantities,
    p_buffer_minutes, p_bundle_service_ids, p_bundle_id, p_bundle_price
  );
end;
$$;

create or replace function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  p_integration_id uuid,
  p_idempotency_key uuid,
  p_request_hash text,
  p_barbershop_id uuid,
  p_shop_id uuid,
  p_location_id uuid,
  p_service_ids uuid[],
  p_primary_service_id uuid,
  p_professional_id uuid,
  p_date_hour timestamptz,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text,
  p_customer_note text,
  p_prepayment_amount numeric,
  p_service_quantities jsonb,
  p_bundle_service_ids uuid[],
  p_bundle_price numeric,
  p_bundle_id uuid
) returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_appointment public.appointments;
  v_appointment_id uuid;
begin
  v_result := public.create_multi_service_booking_for_integration_atomic(
    p_integration_id, p_idempotency_key, p_request_hash, p_barbershop_id,
    p_shop_id, p_location_id, p_service_ids, p_primary_service_id,
    p_professional_id, p_date_hour, p_duration_minutes, p_buffer_minutes,
    p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date,
    p_status, p_customer_note, p_prepayment_amount
  );

  v_appointment_id := (v_result -> 'appointment' ->> 'id')::uuid;
  if coalesce((v_result ->> 'replayed')::boolean, false) = false then
    v_appointment := private.apply_public_booking_quantities_atomic(
      p_barbershop_id, v_appointment_id, p_service_quantities,
      p_buffer_minutes, p_bundle_service_ids, p_bundle_id, p_bundle_price
    );
  else
    select * into v_appointment
    from public.appointments appointment
    where appointment.id = v_appointment_id
      and appointment.barbershop_id = p_barbershop_id;
    if not found then
      raise exception using errcode = '22023', message = 'IDEMPOTENT_BOOKING_NO_LONGER_AVAILABLE';
    end if;
  end if;

  return pg_catalog.jsonb_set(v_result, '{appointment}', pg_catalog.to_jsonb(v_appointment));
end;
$$;

revoke all on function private.apply_public_booking_quantities_atomic(uuid,uuid,jsonb,integer,uuid[],uuid,numeric)
  from public, anon, authenticated;
grant execute on function private.apply_public_booking_quantities_atomic(uuid,uuid,jsonb,integer,uuid[],uuid,numeric)
  to service_role;

revoke all on function public.create_multi_service_booking_with_quantities_atomic(
  uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_with_quantities_atomic(
  uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) to service_role;

revoke all on function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  uuid,uuid,text,uuid,uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  uuid,uuid,text,uuid,uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) to service_role;

notify pgrst, 'reload schema';
commit;

  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_INVALID';
  end if;

  select coalesce(sum(entry.value::integer), 0)::integer
    into v_quantity_total
  from pg_catalog.jsonb_each_text(p_service_quantities) entry;
  if v_quantity_total < 1 or v_quantity_total > 10 then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_INVALID';
  end if;

  select count(*)::integer into v_item_count
  from public.appointment_service_items item
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id;

  -- The legacy atomic RPC intentionally leaves a single-service booking without
  -- snapshot rows. Create the row here so quantities use one persistence path.
  if v_item_count = 0 and (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities)) = 1 then
    insert into public.appointment_service_items (
      barbershop_id, appointment_id, service_id, position,
      service_name, service_price, duration_minutes, buffer_minutes
    )
    select
      p_barbershop_id,
      appointment.id,
      service.id,
      1,
      coalesce(service.name, 'Serviço'),
      coalesce(service.price, 0),
      greatest(1, least(coalesce(service.duration, 30), 1440)),
      greatest(0, least(coalesce(service.buffer_minutes, 0), 120))
    from public.appointments appointment
    join public.services service
      on service.id = appointment.service_id
     and service.barbershop_id = p_barbershop_id
     and service.is_active = true
    where appointment.id = p_appointment_id
      and appointment.barbershop_id = p_barbershop_id
      and p_service_quantities ? appointment.service_id::text;
    get diagnostics v_item_count = row_count;
  end if;

  if v_item_count <> (select count(*) from pg_catalog.jsonb_object_keys(p_service_quantities))
    or exists (
      select 1
      from public.appointment_service_items item
      where item.barbershop_id = p_barbershop_id
        and item.appointment_id = p_appointment_id
        and not (p_service_quantities ? item.service_id::text)
    )
    or exists (
      select 1
      from pg_catalog.jsonb_each_text(p_service_quantities) entry
      where not exists (
        select 1 from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
          and item.service_id = entry.key::uuid
      )
    ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_QUANTITIES_MISMATCH';
  end if;

  update public.appointment_service_items item
  set unit_price = case
        when item.unit_price = 0 and item.service_price > 0 then item.service_price
        else item.unit_price
      end,
      quantity = (p_service_quantities ->> item.service_id::text)::smallint,
      service_price = item.service_price *
        (p_service_quantities ->> item.service_id::text)::integer,
      duration_minutes = item.duration_minutes *
        (p_service_quantities ->> item.service_id::text)::integer
  where item.barbershop_id = p_barbershop_id
    and item.appointment_id = p_appointment_id;

  if p_bundle_id is not null then
    select * into v_bundle
    from public.service_bundles bundle
    where bundle.id = p_bundle_id
      and bundle.barbershop_id = p_barbershop_id
      and bundle.is_active = true
      and bundle.price = p_bundle_price
    for share;
    if not found or p_bundle_price is null then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    if p_bundle_service_ids is null
      or pg_catalog.cardinality(p_bundle_service_ids) <> pg_catalog.cardinality(v_bundle.service_ids)
      or (select array_agg(item order by item) from pg_catalog.unnest(p_bundle_service_ids) item)
        is distinct from (select array_agg(item order by item) from pg_catalog.unnest(v_bundle.service_ids) item) then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    if exists (
      select 1 from pg_catalog.unnest(v_bundle.service_ids) bundle_service(service_id)
      where not (p_service_quantities ? bundle_service.service_id::text)
    ) then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    select min((p_service_quantities ->> bundle_service.service_id::text)::integer),
           coalesce(sum(item.unit_price), 0)::numeric(10,2)
      into v_bundle_count, v_bundle_regular_total
    from pg_catalog.unnest(v_bundle.service_ids) bundle_service(service_id)
    join public.appointment_service_items item
      on item.barbershop_id = p_barbershop_id
     and item.appointment_id = p_appointment_id
     and item.service_id = bundle_service.service_id;

    if v_bundle_count is null or v_bundle_count < 1
      or v_bundle_regular_total <= v_bundle.price then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_NOT_APPLICABLE';
    end if;

    select item.service_id into v_anchor_service_id
    from public.appointment_service_items item
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids)
    order by item.unit_price desc, item.service_id
    limit 1;

    select coalesce(sum(
      pg_catalog.floor(
        (item.unit_price * v_bundle.price * v_bundle_count / v_bundle_regular_total) * 100
      ) / 100
    ), 0)::numeric(10,2)
    into v_bundle_allocated
    from public.appointment_service_items item
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids)
      and item.service_id <> v_anchor_service_id;

    update public.appointment_service_items item
    set service_price =
      (item.quantity - v_bundle_count) * item.unit_price
      + case
          when item.service_id = v_anchor_service_id
            then (v_bundle.price * v_bundle_count) - v_bundle_allocated
          else pg_catalog.floor(
            (item.unit_price * v_bundle.price * v_bundle_count / v_bundle_regular_total) * 100
          ) / 100
        end
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id
      and item.service_id = any(v_bundle.service_ids);
  elsif p_bundle_price is not null or p_bundle_service_ids is not null then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_REQUEST_INVALID';
  end if;

  update public.appointments appointment
  set duration_minutes = (
        select coalesce(sum(item.duration_minutes), 0)::integer
        from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
      ),
      buffer_minutes = greatest(0, least(coalesce(p_buffer_minutes, 0), 120)),
      service_price = (
        select coalesce(sum(item.service_price), 0)::numeric(10,2)
        from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
      )
  where appointment.id = p_appointment_id
    and appointment.barbershop_id = p_barbershop_id
  returning * into v_appointment;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
  end if;
  return v_appointment;
end;
$$;

create or replace function public.create_multi_service_booking_with_quantities_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_service_ids uuid[],
  p_primary_service_id uuid,
  p_professional_id uuid,
  p_date_hour timestamptz,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text,
  p_customer_note text,
  p_prepayment_amount numeric,
  p_service_quantities jsonb,
  p_bundle_service_ids uuid[],
  p_bundle_price numeric,
  p_bundle_id uuid
) returns public.appointments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments;
begin
  v_appointment := public.create_multi_service_booking_atomic(
    p_barbershop_id, p_location_id, p_service_ids, p_primary_service_id,
    p_professional_id, p_date_hour, p_duration_minutes, p_buffer_minutes,
    p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date,
    p_status, p_customer_note, p_prepayment_amount
  );

  return private.apply_public_booking_quantities_atomic(
    p_barbershop_id, v_appointment.id, p_service_quantities,
    p_buffer_minutes, p_bundle_service_ids, p_bundle_id, p_bundle_price
  );
end;
$$;

create or replace function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  p_integration_id uuid,
  p_idempotency_key uuid,
  p_request_hash text,
  p_barbershop_id uuid,
  p_shop_id uuid,
  p_location_id uuid,
  p_service_ids uuid[],
  p_primary_service_id uuid,
  p_professional_id uuid,
  p_date_hour timestamptz,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text,
  p_customer_note text,
  p_prepayment_amount numeric,
  p_service_quantities jsonb,
  p_bundle_service_ids uuid[],
  p_bundle_price numeric,
  p_bundle_id uuid
) returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_appointment public.appointments;
  v_appointment_id uuid;
begin
  v_result := public.create_multi_service_booking_for_integration_atomic(
    p_integration_id, p_idempotency_key, p_request_hash, p_barbershop_id,
    p_shop_id, p_location_id, p_service_ids, p_primary_service_id,
    p_professional_id, p_date_hour, p_duration_minutes, p_buffer_minutes,
    p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date,
    p_status, p_customer_note, p_prepayment_amount
  );

  v_appointment_id := (v_result -> 'appointment' ->> 'id')::uuid;
  if coalesce((v_result ->> 'replayed')::boolean, false) = false then
    v_appointment := private.apply_public_booking_quantities_atomic(
      p_barbershop_id, v_appointment_id, p_service_quantities,
      p_buffer_minutes, p_bundle_service_ids, p_bundle_id, p_bundle_price
    );
  else
    select * into v_appointment
    from public.appointments appointment
    where appointment.id = v_appointment_id
      and appointment.barbershop_id = p_barbershop_id;
    if not found then
      raise exception using errcode = '22023', message = 'IDEMPOTENT_BOOKING_NO_LONGER_AVAILABLE';
    end if;
  end if;

  return pg_catalog.jsonb_set(v_result, '{appointment}', pg_catalog.to_jsonb(v_appointment));
end;
$$;

revoke all on function private.apply_public_booking_quantities_atomic(uuid,uuid,jsonb,integer,uuid[],uuid,numeric)
  from public, anon, authenticated;
grant execute on function private.apply_public_booking_quantities_atomic(uuid,uuid,jsonb,integer,uuid[],uuid,numeric)
  to service_role;

revoke all on function public.create_multi_service_booking_with_quantities_atomic(
  uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_with_quantities_atomic(
  uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) to service_role;

revoke all on function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  uuid,uuid,text,uuid,uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_for_integration_with_quantities_atomic(
  uuid,uuid,text,uuid,uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,text,numeric,jsonb,uuid[],numeric,uuid
) to service_role;

notify pgrst, 'reload schema';
commit;
