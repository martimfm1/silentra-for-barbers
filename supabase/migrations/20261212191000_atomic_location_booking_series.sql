-- Creates every occurrence of a staff-created location booking series in
-- one transaction. Each occurrence reuses the established location-aware
-- create_booking_for_location_atomic contract (schedule, holidays, breaks,
-- service/staff assignments, timezone and capacity are checked there).
begin;

create or replace function public.create_booking_series_for_location_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_service_id uuid,
  p_professional_id uuid,
  p_date_hours timestamptz[],
  p_duration_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text default 'scheduled',
  p_recurrence_series_id uuid default null
)
returns setof public.appointments
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_date_hour timestamptz;
  v_appointment public.appointments;
  v_count integer;
  v_distinct_count integer;
begin
  if p_barbershop_id is null
    or p_location_id is null
    or p_service_id is null
    or p_date_hours is null
    or p_duration_minutes is null
    or p_duration_minutes not between 1 and 1440
    or pg_catalog.array_length(p_date_hours, 1) is null
    or pg_catalog.array_length(p_date_hours, 1) not between 1 and 52
    or exists (
      select 1 from pg_catalog.unnest(p_date_hours) as candidate(value)
      where candidate.value is null
    )
  then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_BOOKING_SERIES';
  end if;

  select pg_catalog.count(*), pg_catalog.count(distinct candidate.value)
    into v_count, v_distinct_count
  from pg_catalog.unnest(p_date_hours) as candidate(value);

  if v_count <> v_distinct_count then
    raise exception using errcode = '22023', message = 'DUPLICATE_LOCATION_BOOKING_OCCURRENCE';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  foreach v_date_hour in array p_date_hours loop
    v_appointment := public.create_booking_for_location_atomic(
      p_barbershop_id,
      p_location_id,
      p_service_id,
      p_professional_id,
      v_date_hour,
      p_duration_minutes,
      p_manual_name,
      p_manual_phone,
      p_manual_email,
      p_manual_birth_date,
      p_status
    );
    if p_recurrence_series_id is not null then
      update public.appointments
      set recurrence_series_id = p_recurrence_series_id
      where id = v_appointment.id
        and barbershop_id = p_barbershop_id
      returning * into v_appointment;
    end if;
    return next v_appointment;
  end loop;

  return;
end;
$function$;

revoke all on function public.create_booking_series_for_location_atomic(
  uuid, uuid, uuid, uuid, timestamptz[], integer, text, text, text, date, text, uuid
) from public, anon, authenticated;
grant execute on function public.create_booking_series_for_location_atomic(
  uuid, uuid, uuid, uuid, timestamptz[], integer, text, text, text, date, text, uuid
) to service_role;

comment on function public.create_booking_series_for_location_atomic(
  uuid, uuid, uuid, uuid, timestamptz[], integer, text, text, text, date, text, uuid
) is 'Creates a recurring appointment series for one location atomically, reusing the location-aware appointment creation contract for every occurrence.';

notify pgrst, 'reload schema';
commit;
