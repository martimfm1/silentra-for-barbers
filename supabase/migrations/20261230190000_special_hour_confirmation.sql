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

  v_duration := greatest(1, least(coalesce(v_service.duration, 30), 1440));
  v_buffer := greatest(0, least(coalesce(v_professional.buffer_minutes, v_service.buffer_minutes, 0), 120));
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
      and appointment.status in ('pending', 'scheduled', 'confirmed')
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

  if v_request.location_id is not null then
    v_appointment := public.create_booking_for_location_atomic(
      v_request.barbershop_id,
      v_request.location_id,
      v_request.service_id,
      v_request.professional_id,
      v_request.requested_at,
      v_duration,
      v_request.customer_name,
      v_request.customer_phone,
      v_request.customer_email,
      null,
      'scheduled'
    );
  else
    v_appointment := public.create_booking_atomic(
      v_request.barbershop_id,
      v_request.service_id,
      v_request.professional_id,
      v_request.requested_at,
      v_duration,
      v_request.customer_name,
      v_request.customer_phone,
      v_request.customer_email,
      null,
      'scheduled'
    );
  end if;

  update public.appointments
  set buffer_minutes = v_buffer
  where id = v_appointment.id
    and barbershop_id = v_request.barbershop_id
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
