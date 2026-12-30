begin;

alter table public.special_hour_requests
  drop constraint if exists special_hour_requests_status_check;

alter table public.special_hour_requests
  add constraint special_hour_requests_status_check
  check (status in ('pending', 'accepted', 'declined', 'expired', 'confirmed'));

alter table public.special_hour_requests
  add column if not exists confirmation_token_hash text,
  add column if not exists confirmation_expires_at timestamptz,
  add column if not exists confirmed_at timestamptz,
  add column if not exists appointment_id uuid;

create unique index if not exists special_hour_requests_confirmation_token_hash_uidx
  on public.special_hour_requests (confirmation_token_hash)
  where confirmation_token_hash is not null;

create index if not exists special_hour_requests_confirmation_expiry_idx
  on public.special_hour_requests (confirmation_expires_at)
  where status = 'accepted';

alter table public.special_hour_requests
  add constraint special_hour_requests_appointment_fkey
  foreign key (barbershop_id, appointment_id)
  references public.appointments(barbershop_id, id)
  on delete set null (appointment_id);

create or replace function public.confirm_special_hour_request_atomic(
  p_token_hash text
)
returns public.appointments
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_request public.special_hour_requests;
  v_service public.services;
  v_professional public.professionals;
  v_appointment public.appointments;
  v_client_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_phone_digits text;
  v_phone text;
  v_duration integer;
  v_buffer integer;
  v_start timestamptz;
  v_end timestamptz;
  v_conflict boolean;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode = '22023', message = 'SPECIAL_HOUR_CONFIRMATION_INVALID';
  end if;

  select request.*
    into v_request
  from public.special_hour_requests request
  where request.confirmation_token_hash = p_token_hash;

  if not found then
    raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_request.barbershop_id::text, 0)
  );

  select request.*
    into v_request
  from public.special_hour_requests request
  where request.id = v_request.id
  for update;

  if v_request.status <> 'accepted'
    or v_request.confirmation_expires_at is null
    or v_request.confirmation_expires_at <= pg_catalog.now() then
    raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_EXPIRED';
  end if;

  select service.*
    into v_service
  from public.services service
  where service.id = v_request.service_id
    and service.barbershop_id = v_request.barbershop_id
    and service.is_active = true;

  if not found then
    raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_UNAVAILABLE';
  end if;

  select professional.*
    into v_professional
  from public.professionals professional
  where professional.id = v_request.professional_id
    and professional.barbershop_id = v_request.barbershop_id
    and professional.active = true;

  if not found then
    raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_UNAVAILABLE';
  end if;

  if exists (
    select 1
    from public.professional_service_assignments assignment
    where assignment.barbershop_id = v_request.barbershop_id
      and assignment.professional_id = v_request.professional_id
  ) and not exists (
    select 1
    from public.professional_service_assignments assignment
    where assignment.barbershop_id = v_request.barbershop_id
      and assignment.professional_id = v_request.professional_id
      and assignment.service_id = v_request.service_id
  ) then
    raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_UNAVAILABLE';
  end if;

  if v_request.location_id is not null and not exists (
    select 1 from public.locations location
    where location.id = v_request.location_id
      and location.parent_barbershop_id = v_request.barbershop_id
      and location.active = true
      and location.booking_enabled = true
  ) then
    raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_UNAVAILABLE';
  end if;

  if v_request.location_id is not null and not exists (
    select 1 from public.location_services assignment
    where assignment.barbershop_id = v_request.barbershop_id
      and assignment.location_id = v_request.location_id
      and assignment.service_id = v_request.service_id
      and assignment.active = true
  ) then
    raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_UNAVAILABLE';
  end if;

  if v_request.location_id is not null then
    select location.timezone
      into v_timezone
    from public.locations location
    where location.id = v_request.location_id
      and location.parent_barbershop_id = v_request.barbershop_id
      and location.active = true
      and location.booking_enabled = true
    for share;
    if not found then
      raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_UNAVAILABLE';
    end if;
    if not exists (
      select 1 from public.professional_locations assignment
      where assignment.barbershop_id = v_request.barbershop_id
        and assignment.location_id = v_request.location_id
        and assignment.professional_id = v_request.professional_id
        and assignment.active = true
    ) then
      raise exception using errcode = 'P0001', message = 'SPECIAL_HOUR_CONFIRMATION_UNAVAILABLE';
    end if;
  end if;

  v_duration := greatest(1, least(coalesce(v_service.duration, 30), 1440));
  -- Match the accepted-request reservation calculation: the stricter of the service and professional buffers must remain on the confirmed appointment.
  v_buffer := greatest(0, least(greatest(coalesce(v_professional.buffer_minutes, 0), coalesce(v_service.buffer_minutes, 0)), 120));
  v_start := v_request.requested_at;
  v_end := v_start + pg_catalog.make_interval(mins => v_duration + v_buffer);

  select exists (
    select 1
    from public.appointments appointment
    left join public.services appointment_service
      on appointment_service.id = appointment.service_id
     and appointment_service.barbershop_id = appointment.barbershop_id
    where appointment.barbershop_id = v_request.barbershop_id
      and appointment.professional_id = v_request.professional_id
      and appointment.status in ('pending', 'scheduled')
      and appointment.date_hour < v_end
      and appointment.date_hour + pg_catalog.make_interval(
        mins => greatest(1, least(coalesce(appointment.duration_minutes, appointment_service.duration, 30), 1440))
          + greatest(0, least(coalesce(appointment.buffer_minutes, appointment_service.buffer_minutes, 0), 120))
      ) > v_start
  ) into v_conflict;

  if v_conflict then
    raise exception using errcode = '23P01', message = 'SPECIAL_HOUR_CONFIRMATION_CONFLICT';
  end if;

  -- Release this accepted reservation inside the same transaction before
  -- inserting its appointment; the shared lock keeps other writers serialized.
  update public.special_hour_requests
  set status = 'confirmed',
      confirmed_at = pg_catalog.now(),
      confirmation_token_hash = null,
      updated_at = pg_catalog.now()
  where id = v_request.id;

  -- Do not call create_booking_atomic here: that RPC deliberately enforces
  -- normal opening hours. This approved request is the explicit exception.
  -- Keep the same tenant lock, location context, buffer snapshot and database
  -- triggers (including schedule-block and overlap guards).
  if v_request.location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_request.location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone_digits := pg_catalog.regexp_replace(coalesce(v_request.customer_phone, ''), '[^0-9]', '', 'g');
  v_phone := case
    when pg_catalog.left(v_phone_digits, 2) = '00' then pg_catalog.substr(v_phone_digits, 3)
    when pg_catalog.left(v_phone_digits, 3) = '351' and pg_catalog.length(v_phone_digits) = 12 then pg_catalog.substr(v_phone_digits, 4)
    else v_phone_digits
  end;

  if nullif(pg_catalog.btrim(coalesce(v_request.customer_email, '')), '') is not null
    and pg_catalog.length(v_phone) >= 7 then
    select client.id
      into v_client_id
    from public.users client
    where client.barbershop_id = v_request.barbershop_id
      and client.role = 'client'
      and pg_catalog.lower(pg_catalog.btrim(coalesce(client.email, ''))) = pg_catalog.lower(pg_catalog.btrim(v_request.customer_email))
      and (
        case
          when pg_catalog.left(pg_catalog.regexp_replace(coalesce(client.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then pg_catalog.substr(pg_catalog.regexp_replace(coalesce(client.num_phone, ''), '[^0-9]', '', 'g'), 3)
          when pg_catalog.left(pg_catalog.regexp_replace(coalesce(client.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
            and pg_catalog.length(pg_catalog.regexp_replace(coalesce(client.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then pg_catalog.substr(pg_catalog.regexp_replace(coalesce(client.num_phone, ''), '[^0-9]', '', 'g'), 4)
          else pg_catalog.regexp_replace(coalesce(client.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by client.created_at asc
    limit 1;
  end if;

  insert into public.appointments (
    barbershop_id, location_id, client_id, service_id, professional_id,
    date_hour, status, manual_name, manual_phone, manual_email,
    duration_minutes, buffer_minutes
  )
  values (
    v_request.barbershop_id, v_request.location_id, v_client_id,
    v_request.service_id, v_request.professional_id, v_request.requested_at,
    'scheduled'::public.appointment_status,
    nullif(pg_catalog.left(pg_catalog.btrim(v_request.customer_name), 120), ''),
    nullif(pg_catalog.left(pg_catalog.btrim(v_request.customer_phone), 40), ''),
    pg_catalog.lower(nullif(pg_catalog.left(pg_catalog.btrim(v_request.customer_email), 254), '')),
    v_duration, v_buffer
  )
  returning * into v_appointment;

  update public.special_hour_requests
  set appointment_id = v_appointment.id,
      confirmed_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  where id = v_request.id;

  return v_appointment;
end;
$function$;

revoke all on function public.confirm_special_hour_request_atomic(text)
  from public, anon, authenticated;
grant execute on function public.confirm_special_hour_request_atomic(text)
  to service_role;

comment on function public.confirm_special_hour_request_atomic(text) is
  'Confirms an accepted special-hour request once, creates the appointment and consumes the token atomically.';

notify pgrst, 'reload schema';
commit;
