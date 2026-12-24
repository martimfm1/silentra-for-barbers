begin;

-- Keep appointment creation, service-item snapshots and bundle allocation in
-- one PostgreSQL transaction. If bundle validation fails, the appointment
-- creation is rolled back rather than leaving a partially-created booking.
create or replace function public.create_multi_service_booking_with_bundle_atomic(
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
  p_prepayment_amount numeric,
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
  perform 1
  from public.service_bundles bundle
  where bundle.id = p_bundle_id
    and bundle.barbershop_id = p_barbershop_id
    and bundle.is_active = true
    and bundle.price = p_bundle_price
    and bundle.service_ids = (
      select array_agg(item order by item) from unnest(p_service_ids) item
    )
  for share;
  if not found then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
  end if;

  v_appointment := public.create_multi_service_booking_atomic(
    p_barbershop_id, p_location_id, p_service_ids, p_primary_service_id,
    p_professional_id, p_date_hour, p_duration_minutes, p_buffer_minutes,
    p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date,
    p_status, p_prepayment_amount
  );

  perform public.apply_service_bundle_to_appointment_atomic(
    p_barbershop_id, v_appointment.id, p_bundle_id, p_service_ids
  );

  select * into v_appointment
  from public.appointments appointment
  where appointment.id = v_appointment.id
    and appointment.barbershop_id = p_barbershop_id;

  return v_appointment;
end;
$$;

create or replace function public.create_multi_service_booking_for_integration_with_bundle_atomic(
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
  p_prepayment_amount numeric,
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
    p_status, p_prepayment_amount
  );

  if coalesce((v_result ->> 'replayed')::boolean, false) = true then
    -- The base idempotency RPC caches its response before this wrapper applies
    -- the bundle discount. On replay, return the persisted appointment row so
    -- the response reflects the discounted total rather than the stale cache.
    v_appointment_id := (v_result -> 'appointment' ->> 'id')::uuid;
    select * into v_appointment
    from public.appointments appointment
    where appointment.id = v_appointment_id
      and appointment.barbershop_id = p_barbershop_id;
    if not found then
      raise exception using errcode = '22023', message = 'IDEMPOTENT_BOOKING_NO_LONGER_AVAILABLE';
    end if;
    v_result := pg_catalog.jsonb_set(
      v_result,
      '{appointment}',
      pg_catalog.to_jsonb(v_appointment)
    );
  else
    perform 1
    from public.service_bundles bundle
    where bundle.id = p_bundle_id
      and bundle.barbershop_id = p_barbershop_id
      and bundle.is_active = true
      and bundle.price = p_bundle_price
      and bundle.service_ids = (
        select array_agg(item order by item) from unnest(p_service_ids) item
      )
    for share;
    if not found then
      raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_CHANGED';
    end if;

    v_appointment_id := (v_result -> 'appointment' ->> 'id')::uuid;
    perform public.apply_service_bundle_to_appointment_atomic(
      p_barbershop_id, v_appointment_id, p_bundle_id, p_service_ids
    );

    select * into v_appointment
    from public.appointments appointment
    where appointment.id = v_appointment_id
      and appointment.barbershop_id = p_barbershop_id;

    v_result := pg_catalog.jsonb_set(
      v_result,
      '{appointment}',
      pg_catalog.to_jsonb(v_appointment)
    );
  end if;

  return v_result;
end;
$$;

revoke all on function public.create_multi_service_booking_with_bundle_atomic(
  uuid, uuid, uuid[], uuid, uuid, timestamptz, integer, integer,
  text, text, text, date, text, numeric, numeric, uuid
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_with_bundle_atomic(
  uuid, uuid, uuid[], uuid, uuid, timestamptz, integer, integer,
  text, text, text, date, text, numeric, numeric, uuid
) to service_role;

revoke all on function public.create_multi_service_booking_for_integration_with_bundle_atomic(
  uuid, uuid, text, uuid, uuid, uuid, uuid[], uuid, uuid, timestamptz,
  integer, integer, text, text, text, date, text, numeric, numeric, uuid
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_for_integration_with_bundle_atomic(
  uuid, uuid, text, uuid, uuid, uuid, uuid[], uuid, uuid, timestamptz,
  integer, integer, text, text, text, date, text, numeric, numeric, uuid
) to service_role;

notify pgrst, 'reload schema';
commit;
