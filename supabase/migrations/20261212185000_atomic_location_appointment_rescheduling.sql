-- Atomic and location-aware capacity enforcement for staff rescheduling.
-- Appointment and timeline writes share the organization advisory lock.
begin;

create or replace function public.enforce_appointment_schedule_block_capacity()
returns trigger language plpgsql volatile security definer set search_path = ''
as $function$
declare
  v_start timestamptz := new.date_hour;
  v_end timestamptz;
  v_duration integer;
  v_timezone text := 'Europe/Lisbon';
  v_local_start date;
  v_local_end date;
begin
  if new.barbershop_id is null or new.date_hour is null then return new; end if;
  if new.status not in ('pending'::public.appointment_status, 'scheduled'::public.appointment_status) then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.barbershop_id::text, 0));
  if new.location_id is not null then
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = new.location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true
    for share;
    if not found then raise exception using errcode = '22023', message = 'BOOKING_LOCATION_NOT_AVAILABLE'; end if;
  end if;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440)) + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);
  v_local_start := (v_start at time zone v_timezone)::date;
  v_local_end := (v_end at time zone v_timezone)::date;
  if exists (
    select 1 from public.schedule_blocks as block
    where block.barbershop_id = new.barbershop_id
      and (block.location_id is null or block.location_id = new.location_id)
      and block.date between v_local_start and v_local_end
      and (new.professional_id is null or block.professional_id is null or block.professional_id = new.professional_id)
      and v_start < (
        case when block.start_time is null or block.end_time is null
          then ((block.date + 1)::timestamp at time zone v_timezone)
          else ((block.date + block.end_time) at time zone v_timezone) end
      )
      and v_end > (
        case when block.start_time is null or block.end_time is null
          then (block.date::timestamp at time zone v_timezone)
          else ((block.date + block.start_time) at time zone v_timezone) end
      )
  ) then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;
  return new;
end;
$function$;

drop trigger if exists b_enforce_appointment_schedule_block_capacity on public.appointments;
create trigger b_enforce_appointment_schedule_block_capacity
before insert or update of barbershop_id, location_id, professional_id, service_id, date_hour, duration_minutes, buffer_minutes, status
on public.appointments for each row execute function public.enforce_appointment_schedule_block_capacity();

create or replace function public.enforce_schedule_block_no_appointment_overlap()
returns trigger language plpgsql volatile security definer set search_path = ''
as $function$
declare
  v_block_start timestamptz;
  v_block_end timestamptz;
  v_timezone text := 'Europe/Lisbon';
begin
  if new.barbershop_id is null or new.date is null then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.barbershop_id::text, 0));
  if new.location_id is not null then
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = new.location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true
    for share;
    if not found then raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_NOT_AVAILABLE'; end if;
    if new.professional_id is not null and not exists (
      select 1 from public.professional_locations as assignment
      where assignment.barbershop_id = new.barbershop_id
        and assignment.location_id = new.location_id
        and assignment.professional_id = new.professional_id
        and assignment.active = true
    ) then
      raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_PROFESSIONAL_NOT_ASSIGNED';
    end if;
  end if;
  if new.start_time is null or new.end_time is null then
    v_block_start := (new.date::timestamp at time zone v_timezone);
    v_block_end := ((new.date + 1)::timestamp at time zone v_timezone);
  else
    v_block_start := ((new.date + new.start_time) at time zone v_timezone);
    v_block_end := ((new.date + new.end_time) at time zone v_timezone);
  end if;
  if v_block_end <= v_block_start then
    raise exception using errcode = '22023', message = 'INVALID_SCHEDULE_BLOCK_INTERVAL';
  end if;
  if exists (
    select 1 from public.appointments as appointment
    where appointment.barbershop_id = new.barbershop_id
      and appointment.status in ('pending'::public.appointment_status, 'scheduled'::public.appointment_status)
      and (new.location_id is null or appointment.location_id = new.location_id)
      and (new.professional_id is null or appointment.professional_id is null or appointment.professional_id = new.professional_id)
      and appointment.date_hour < v_block_end
      and appointment.date_hour + pg_catalog.make_interval(
        mins => greatest(1, least(coalesce(appointment.duration_minutes, 30), 1440)) + greatest(0, coalesce(appointment.buffer_minutes, 0))
      ) > v_block_start
  ) then
    raise exception using errcode = '23P01', message = 'SCHEDULE_BLOCK_OVERLAPS_APPOINTMENT';
  end if;
  return new;
end;
$function$;

drop trigger if exists b_enforce_schedule_block_no_appointment_overlap on public.schedule_blocks;
create trigger b_enforce_schedule_block_no_appointment_overlap
before insert or update of barbershop_id, location_id, professional_id, date, start_time, end_time
on public.schedule_blocks for each row execute function public.enforce_schedule_block_no_appointment_overlap();

drop function if exists public.reschedule_appointment_for_location_atomic(
  uuid, uuid, timestamptz, uuid, uuid, timestamptz, uuid, uuid, integer, integer, numeric, uuid, text
);

create or replace function public.reschedule_appointment_for_location_atomic(
  p_appointment_id uuid, p_barbershop_id uuid, p_expected_date_hour timestamptz,
  p_expected_location_id uuid, p_location_id uuid, p_date_hour timestamptz,
  p_service_id uuid, p_professional_id uuid, p_duration_minutes integer,
  p_buffer_minutes integer, p_service_price numeric, p_actor_id uuid,
  p_reason text default null, p_actor_type text default 'staff',
  p_actor_name text default null, p_expected_customer_reschedule_count integer default null
)
returns public.appointments
language plpgsql volatile security definer set search_path = ''
as $function$
declare
  v_current public.appointments;
  v_updated public.appointments;
  v_previous_location_name text;
  v_location_name text;
  v_service_name text;
  v_previous_service_name text;
  v_professional_name text;
  v_previous_professional_name text;
  v_previous_timezone text := 'Europe/Lisbon';
  v_target_timezone text := 'Europe/Lisbon';
begin
  if p_appointment_id is null or p_barbershop_id is null or p_expected_date_hour is null
    or p_date_hour is null or p_service_id is null
    or p_duration_minutes is null or p_duration_minutes not between 1 and 1440
    or p_buffer_minutes is null or p_buffer_minutes not between 0 and 120
    or p_service_price is null or p_service_price < 0
    or coalesce(p_actor_type, '') not in ('staff', 'customer')
  then raise exception using errcode = '22023', message = 'INVALID_RESCHEDULE_INPUT'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_barbershop_id::text, 0));
  select appointment.* into v_current
  from public.appointments as appointment
  where appointment.id = p_appointment_id and appointment.barbershop_id = p_barbershop_id
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'APPOINTMENT_NOT_FOUND'; end if;
  if v_current.date_hour is distinct from p_expected_date_hour
    or v_current.location_id is distinct from p_expected_location_id
    or (
      p_actor_type = 'customer'
      and coalesce(v_current.customer_reschedule_count, 0)
        is distinct from p_expected_customer_reschedule_count
    )
  then raise exception using errcode = '40001', message = 'APPOINTMENT_CHANGED'; end if;
  if v_current.status not in ('pending'::public.appointment_status, 'scheduled'::public.appointment_status)
  then raise exception using errcode = '22023', message = 'APPOINTMENT_NOT_RESCHEDULABLE'; end if;

  if not exists (
    select 1 from public.services as service
    where service.id = p_service_id and service.barbershop_id = p_barbershop_id and service.is_active = true
  ) then raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE'; end if;

  if p_professional_id is not null and not exists (
    select 1 from public.professionals as professional
    where professional.id = p_professional_id and professional.barbershop_id = p_barbershop_id and professional.active = true
  ) then raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE'; end if;

  if p_location_id is not null then
    select location.name, location.timezone
      into v_location_name, v_target_timezone
    from public.locations as location
    where location.id = p_location_id and location.parent_barbershop_id = p_barbershop_id
      and location.active = true and coalesce(location.booking_enabled, true) = true
    for share;
    if not found then raise exception using errcode = '22023', message = 'BOOKING_LOCATION_NOT_AVAILABLE'; end if;
    if not exists (
      select 1 from public.location_services as assignment
      where assignment.barbershop_id = p_barbershop_id and assignment.location_id = p_location_id
        and assignment.service_id = p_service_id and assignment.active = true
    ) then raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION'; end if;
    if p_professional_id is not null and not exists (
      select 1 from public.professional_locations as assignment
      where assignment.barbershop_id = p_barbershop_id and assignment.location_id = p_location_id
        and assignment.professional_id = p_professional_id and assignment.active = true
    ) then raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION'; end if;
  end if;

  if v_current.location_id is not null then
    select location.name, location.timezone
      into v_previous_location_name, v_previous_timezone
    from public.locations as location
    where location.id = v_current.location_id and location.parent_barbershop_id = p_barbershop_id;
  end if;
  select service.name into v_service_name from public.services as service
  where service.id = p_service_id and service.barbershop_id = p_barbershop_id;
  if v_current.service_id is not null then
    select service.name into v_previous_service_name
    from public.services as service
    where service.id = v_current.service_id and service.barbershop_id = p_barbershop_id;
  end if;
  if v_current.professional_id is not null then
    select professional.name into v_previous_professional_name
    from public.professionals as professional
    where professional.id = v_current.professional_id and professional.barbershop_id = p_barbershop_id;
  end if;
  if p_professional_id is not null then
    select professional.name into v_professional_name from public.professionals as professional
    where professional.id = p_professional_id and professional.barbershop_id = p_barbershop_id;
  end if;

  update public.appointments set
    location_id = p_location_id, date_hour = p_date_hour, service_id = p_service_id,
    professional_id = p_professional_id, duration_minutes = p_duration_minutes,
    buffer_minutes = p_buffer_minutes, service_price = p_service_price,
    customer_reschedule_count = case
      when p_actor_type = 'customer'
        then coalesce(v_current.customer_reschedule_count, 0) + 1
      else v_current.customer_reschedule_count
    end
  where id = p_appointment_id and barbershop_id = p_barbershop_id
  returning * into v_updated;

  insert into public.audit_logs (
    action, entity_type, entity_id, barbershop_id, actor_id, actor_type, actor_name, metadata
  ) values (
    'appointment.rescheduled', 'appointment', p_appointment_id::text, p_barbershop_id,
    p_actor_id, p_actor_type,
    nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_actor_name, '')), 120), ''),
    pg_catalog.jsonb_build_object(
      'from', v_current.date_hour, 'to', p_date_hour,
      'previousLocationId', v_current.location_id, 'locationId', p_location_id,
      'previousLocationName', v_previous_location_name, 'locationName', v_location_name,
      'previousTimeZone', v_previous_timezone, 'timeZone', v_target_timezone,
      'previousServiceId', v_current.service_id, 'previousServiceName', v_previous_service_name,
      'serviceId', p_service_id, 'serviceName', v_service_name,
      'previousProfessionalId', v_current.professional_id,
      'previousProfessionalName', v_previous_professional_name,
      'professionalId', p_professional_id, 'professionalName', v_professional_name,
      'reason', nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_reason, '')), 500), '')
    )
  );
  return v_updated;
end;
$function$;

revoke all on function public.reschedule_appointment_for_location_atomic(
 uuid, uuid, timestamptz, uuid, uuid, timestamptz, uuid, uuid, integer, integer, numeric, uuid, text, text, text, integer
) from public, anon, authenticated;
grant execute on function public.reschedule_appointment_for_location_atomic(
 uuid, uuid, timestamptz, uuid, uuid, timestamptz, uuid, uuid, integer, integer, numeric, uuid, text, text, text, integer
) to service_role;
comment on function public.reschedule_appointment_for_location_atomic(
 uuid, uuid, timestamptz, uuid, uuid, timestamptz, uuid, uuid, integer, integer, numeric, uuid, text, text, text, integer
) is 'Serializes location-aware staff rescheduling with booking capacity and records its timeline event atomically.';
notify pgrst, 'reload schema';
commit;
