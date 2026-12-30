begin;

create or replace function public.decide_special_hour_request_atomic(
  p_request_id uuid,
  p_barbershop_id uuid,
  p_responded_by uuid,
  p_decision text
)
returns public.special_hour_requests
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_request public.special_hour_requests;
  v_service_duration integer;
  v_service_buffer integer;
  v_professional_buffer integer;
  v_start timestamptz;
  v_end timestamptz;
  v_timezone text := 'Europe/Lisbon';
  v_conflict boolean;
begin
  if p_request_id is null or p_barbershop_id is null or p_responded_by is null
    or p_decision not in ('accepted', 'declined') then
    raise exception using errcode = '22023', message = 'SPECIAL_HOUR_REQUEST_INVALID';
  end if;

  -- Use the same tenant lock as normal booking creation so a normal booking
  -- cannot race an accepted special-hour request.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select request.*
    into v_request
  from public.special_hour_requests request
  where request.id = p_request_id
    and request.barbershop_id = p_barbershop_id
  for update;

  if not found or v_request.status <> 'pending'
    or v_request.expires_at <= pg_catalog.now() then
    -- Leave expired pending rows for the scheduled expiry worker so it can
    -- notify the customer before changing the status.
    raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_REQUEST_NOT_PENDING';
  end if;

  if p_decision = 'accepted' then
    select
      greatest(1, least(coalesce(service.duration, 30), 1440)),
      greatest(0, least(coalesce(service.buffer_minutes, 0), 120)),
      greatest(0, least(coalesce(professional.buffer_minutes, service.buffer_minutes, 0), 120))
    into v_service_duration, v_service_buffer, v_professional_buffer
    from public.services service
    join public.professionals professional
      on professional.id = v_request.professional_id
     and professional.barbershop_id = p_barbershop_id
     and professional.active = true
    where service.id = v_request.service_id
      and service.barbershop_id = p_barbershop_id
      and service.is_active = true;

    if not found then
      raise exception using errcode = '23503', message = 'SPECIAL_HOUR_REQUEST_RESOURCE_UNAVAILABLE';
    end if;

    if exists (
      select 1 from public.professional_service_assignments assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.professional_id = v_request.professional_id
    ) and not exists (
      select 1 from public.professional_service_assignments assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.professional_id = v_request.professional_id
        and assignment.service_id = v_request.service_id
    ) then
      raise exception using errcode = '23503', message = 'SPECIAL_HOUR_REQUEST_RESOURCE_UNAVAILABLE';
    end if;

    if v_request.location_id is not null and (
      not exists (
        select 1 from public.locations location
        where location.id = v_request.location_id
          and location.parent_barbershop_id = p_barbershop_id
          and location.active = true
          and location.booking_enabled = true
      )
      or not exists (
        select 1 from public.location_services assignment
        where assignment.barbershop_id = p_barbershop_id
          and assignment.location_id = v_request.location_id
          and assignment.service_id = v_request.service_id
          and assignment.active = true
      )
      or not exists (
        select 1 from public.professional_locations assignment
        where assignment.barbershop_id = p_barbershop_id
          and assignment.location_id = v_request.location_id
          and assignment.professional_id = v_request.professional_id
          and assignment.active = true
      )
    ) then
      raise exception using errcode = '23503', message = 'SPECIAL_HOUR_REQUEST_RESOURCE_UNAVAILABLE';
    end if;

    if v_request.location_id is not null then
      select location.timezone
        into v_timezone
      from public.locations location
      where location.id = v_request.location_id
        and location.parent_barbershop_id = p_barbershop_id
        and location.active = true
        and location.booking_enabled = true
      for share;
      if not found then
        raise exception using errcode = '23503', message = 'SPECIAL_HOUR_REQUEST_RESOURCE_UNAVAILABLE';
      end if;
    end if;

    v_start := v_request.requested_at;
    v_end := v_start + pg_catalog.make_interval(
      mins => v_service_duration + greatest(v_service_buffer, v_professional_buffer)
    );

    select exists (
      select 1
      from public.schedule_blocks block
      where block.barbershop_id = p_barbershop_id
        and (block.location_id is null or block.location_id = v_request.location_id)
        and block.date between
          (v_start at time zone v_timezone)::date
          and (v_end at time zone v_timezone)::date
        and (v_request.professional_id is null or block.professional_id is null or block.professional_id = v_request.professional_id)
        and v_start < (
          case
            when block.start_time is null or block.end_time is null
              then ((block.date + 1)::timestamp at time zone v_timezone)
            else ((block.date + block.end_time) at time zone v_timezone)
          end
        )
        and v_end > (
          case
            when block.start_time is null or block.end_time is null
              then (block.date::timestamp at time zone v_timezone)
            else ((block.date + block.start_time) at time zone v_timezone)
          end
        )
    ) into v_conflict;

    if v_conflict then
      raise exception using errcode = '23P01', message = 'SPECIAL_HOUR_REQUEST_CONFLICT';
    end if;

    select exists (
      select 1
      from public.appointments appointment
      left join public.services appointment_service
        on appointment_service.id = appointment.service_id
       and appointment_service.barbershop_id = appointment.barbershop_id
      where appointment.barbershop_id = p_barbershop_id
        and appointment.professional_id = v_request.professional_id
        and appointment.status in ('pending', 'scheduled')
        and appointment.date_hour < v_end
        and appointment.date_hour + pg_catalog.make_interval(
          mins => greatest(1, least(coalesce(appointment.duration_minutes, appointment_service.duration, 30), 1440))
            + greatest(0, least(coalesce(appointment.buffer_minutes, appointment_service.buffer_minutes, 0), 120))
        ) > v_start
    ) into v_conflict;

    if v_conflict then
      raise exception using errcode = '23P01', message = 'SPECIAL_HOUR_REQUEST_CONFLICT';
    end if;

    select exists (
      select 1
      from public.special_hour_requests other_request
      join public.services other_service
        on other_service.id = other_request.service_id
       and other_service.barbershop_id = p_barbershop_id
      left join public.professionals other_professional
        on other_professional.id = other_request.professional_id
       and other_professional.barbershop_id = p_barbershop_id
      where other_request.barbershop_id = p_barbershop_id
        and other_request.professional_id = v_request.professional_id
        and other_request.status = 'accepted'
        and other_request.id <> p_request_id
        and other_request.requested_at < v_end
        and other_request.requested_at + pg_catalog.make_interval(
          mins => greatest(1, least(coalesce(other_service.duration, 30), 1440))
            + greatest(0, least(greatest(coalesce(other_professional.buffer_minutes, 0), coalesce(other_service.buffer_minutes, 0)), 120))
        ) > v_start
    ) into v_conflict;

    if v_conflict then
      raise exception using errcode = '23P01', message = 'SPECIAL_HOUR_REQUEST_CONFLICT';
    end if;
  end if;

  update public.special_hour_requests
  set status = p_decision,
      responded_by = p_responded_by,
      responded_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  where id = p_request_id
    and barbershop_id = p_barbershop_id
  returning * into v_request;

  return v_request;
end;
$function$;

revoke all on function public.decide_special_hour_request_atomic(uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.decide_special_hour_request_atomic(uuid, uuid, uuid, text)
  to service_role;

comment on function public.decide_special_hour_request_atomic(uuid, uuid, uuid, text) is
  'Atomically accepts or declines a special-hour request under the same tenant advisory lock used by appointment creation.';

notify pgrst, 'reload schema';
commit;
