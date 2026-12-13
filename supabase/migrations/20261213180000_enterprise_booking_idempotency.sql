-- Enterprise external booking idempotency.
-- The idempotency record and appointment are committed in the same transaction.
begin;
create table if not exists public.booking_integration_idempotency (
  integration_id uuid not null references public.booking_integrations(id) on delete cascade,
  idempotency_key uuid not null,
  request_hash text not null,
  barbershop_id uuid not null,
  appointment_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (integration_id, idempotency_key),
  constraint booking_integration_idempotency_hash_check check (request_hash ~ '^[0-9a-f]{64}$'),
  constraint booking_integration_idempotency_appointment_fkey
    foreign key (barbershop_id, appointment_id) references public.appointments(barbershop_id, id) on delete cascade
);
create index if not exists booking_integration_idempotency_created_idx on public.booking_integration_idempotency (created_at);
alter table public.booking_integration_idempotency enable row level security;
revoke all on table public.booking_integration_idempotency from public, anon, authenticated, service_role;
grant select, insert, delete on table public.booking_integration_idempotency to service_role;


create table if not exists public.booking_integration_events (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references public.booking_integrations(id) on delete cascade,
  event_type text not null,
  outcome text not null default 'success',
  error_code text,
  location_id uuid,
  appointment_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint booking_integration_events_type_check check (event_type in ('booking.created','booking.replayed','booking.failed','integration.updated','integration.disabled','integration.enabled','security.rejected')),
  constraint booking_integration_events_outcome_check check (outcome in ('success','warning','error')),
  constraint booking_integration_events_metadata_object check (jsonb_typeof(metadata) = 'object')
);
create index if not exists booking_integration_events_tenant_recent_idx
  on public.booking_integration_events (integration_id, created_at desc);
alter table public.booking_integration_events enable row level security;
revoke all on table public.booking_integration_events from public, anon, authenticated, service_role;
grant select, insert on table public.booking_integration_events to service_role;

create or replace function public.create_booking_for_integration_idempotent_atomic(
  p_integration_id uuid, p_idempotency_key uuid, p_request_hash text,
  p_barbershop_id uuid, p_shop_id uuid, p_location_id uuid, p_service_id uuid,
  p_professional_id uuid, p_date_hour timestamptz, p_duration_minutes integer,
  p_manual_name text, p_manual_phone text, p_manual_email text,
  p_manual_birth_date date, p_status text
)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $function$
declare
  v_integration public.booking_integrations;
  v_existing public.booking_integration_idempotency;
  v_appointment public.appointments;
begin
  if p_integration_id is null or p_idempotency_key is null or p_barbershop_id is null or p_shop_id is null then
    raise exception using errcode = '22023', message = 'BOOKING_IDEMPOTENCY_INPUT_INVALID';
  end if;
  if p_request_hash is null or p_request_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'BOOKING_IDEMPOTENCY_FINGERPRINT_INVALID';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_integration_id::text || ':' || p_idempotency_key::text, 0));
  select * into v_integration from public.booking_integrations
  where id = p_integration_id and barbershop_id = p_barbershop_id and shop_id = p_shop_id and active = true
  for share;
  if not found then raise exception using errcode = '42501', message = 'BOOKING_INTEGRATION_UNAVAILABLE'; end if;

  select * into v_existing from public.booking_integration_idempotency
  where integration_id = p_integration_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.request_hash is distinct from p_request_hash then
      raise exception using errcode = '22023', message = 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST';
    end if;
    select * into v_appointment from public.appointments
    where id = v_existing.appointment_id and barbershop_id = p_barbershop_id;
    if not found then raise exception using errcode = '22023', message = 'IDEMPOTENT_BOOKING_NO_LONGER_AVAILABLE'; end if;
    insert into public.booking_integration_events(integration_id,event_type,outcome,location_id,appointment_id)
    values(p_integration_id,'booking.replayed','success',v_appointment.location_id,v_appointment.id);
    return pg_catalog.jsonb_build_object('appointment', pg_catalog.to_jsonb(v_appointment), 'replayed', true);
  end if;

  if p_location_id is not null then
    select public.create_booking_for_location_atomic(
      p_barbershop_id, p_location_id, p_service_id, p_professional_id, p_date_hour,
      p_duration_minutes, p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date, p_status
    ) into v_appointment;
  else
    select public.create_booking_atomic(
      p_barbershop_id, p_service_id, p_professional_id, p_date_hour, p_duration_minutes,
      p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date, p_status
    ) into v_appointment;
  end if;

  insert into public.booking_integration_idempotency(integration_id,idempotency_key,request_hash,barbershop_id,appointment_id)
  values(p_integration_id,p_idempotency_key,p_request_hash,p_barbershop_id,v_appointment.id);
  insert into public.booking_integration_events(integration_id,event_type,outcome,location_id,appointment_id)
  values(p_integration_id,'booking.created','success',v_appointment.location_id,v_appointment.id);
  return pg_catalog.jsonb_build_object('appointment', pg_catalog.to_jsonb(v_appointment), 'replayed', false);
end;
$function$;

revoke all on function public.create_booking_for_integration_idempotent_atomic(uuid,uuid,text,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,text,text,text,date,text) from public, anon, authenticated;
grant execute on function public.create_booking_for_integration_idempotent_atomic(uuid,uuid,text,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,text,text,text,date,text) to service_role;
comment on function public.create_booking_for_integration_idempotent_atomic(uuid,uuid,text,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,text,text,text,date,text) is 'Creates an external website booking through the shared booking engine and atomically records tenant-scoped idempotency.';
commit;
