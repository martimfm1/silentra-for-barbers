begin;

-- Keep the optional customer note in the same database transaction as booking
-- creation. The original RPCs remain available for existing internal callers;
-- these overloads require p_customer_note and delegate to the original atomic
-- functions before updating the row in this transaction.

create or replace function public.create_multi_service_booking_atomic(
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
  p_prepayment_amount numeric default null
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
    p_barbershop_id,
    p_location_id,
    p_service_ids,
    p_primary_service_id,
    p_professional_id,
    p_date_hour,
    p_duration_minutes,
    p_buffer_minutes,
    p_manual_name,
    p_manual_phone,
    p_manual_email,
    p_manual_birth_date,
    p_status,
    p_prepayment_amount
  );

  update public.appointments appointment
  set customer_note = nullif(btrim(p_customer_note), '')
  where appointment.id = v_appointment.id
    and appointment.barbershop_id = p_barbershop_id
  returning appointment.* into v_appointment;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
  end if;

  return v_appointment;
end;
$$;

revoke all on function public.create_multi_service_booking_atomic(
  uuid, uuid, uuid[], uuid, uuid, timestamptz, integer, integer,
  text, text, text, date, text, text, numeric
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_atomic(
  uuid, uuid, uuid[], uuid, uuid, timestamptz, integer, integer,
  text, text, text, date, text, text, numeric
) to service_role;

create or replace function public.create_multi_service_booking_for_integration_atomic(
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
  p_prepayment_amount numeric default null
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
    p_integration_id,
    p_idempotency_key,
    p_request_hash,
    p_barbershop_id,
    p_shop_id,
    p_location_id,
    p_service_ids,
    p_primary_service_id,
    p_professional_id,
    p_date_hour,
    p_duration_minutes,
    p_buffer_minutes,
    p_manual_name,
    p_manual_phone,
    p_manual_email,
    p_manual_birth_date,
    p_status,
    p_prepayment_amount
  );

  v_appointment_id := nullif(v_result #>> '{appointment,id}', '')::uuid;
  if v_appointment_id is null then
    raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
  end if;

  update public.appointments appointment
  set customer_note = nullif(btrim(p_customer_note), '')
  where appointment.id = v_appointment_id
    and appointment.barbershop_id = p_barbershop_id
  returning appointment.* into v_appointment;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
  end if;

  return pg_catalog.jsonb_set(
    v_result,
    '{appointment}',
    pg_catalog.to_jsonb(v_appointment)
  );
end;
$$;

revoke all on function public.create_multi_service_booking_for_integration_atomic(
  uuid, uuid, text, uuid, uuid, uuid, uuid[], uuid, uuid, timestamptz,
  integer, integer, text, text, text, date, text, text, numeric
) from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_for_integration_atomic(
  uuid, uuid, text, uuid, uuid, uuid, uuid[], uuid, uuid, timestamptz,
  integer, integer, text, text, text, date, text, text, numeric
) to service_role;

notify pgrst, 'reload schema';
commit;
