begin;

-- A companion booking is a logical group of two independent appointments.
-- The membership table preserves the existing appointment model and keeps
-- each person's services, customer record and agenda entry independent.
create table if not exists public.appointment_groups (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  created_at timestamptz not null default now(),
  idempotency_key uuid,
  request_hash text,
  constraint appointment_groups_tenant_id_unique unique (barbershop_id, id),
  constraint appointment_groups_idempotency_unique unique (barbershop_id, idempotency_key)
);

create table if not exists public.appointment_group_members (
  barbershop_id uuid not null,
  group_id uuid not null,
  appointment_id uuid not null,
  member_order smallint not null check (member_order between 1 and 2),
  created_at timestamptz not null default now(),
  primary key (barbershop_id, group_id, appointment_id),
  constraint appointment_group_members_group_fkey
    foreign key (barbershop_id, group_id)
    references public.appointment_groups(barbershop_id, id) on delete cascade,
  constraint appointment_group_members_appointment_fkey
    foreign key (barbershop_id, appointment_id)
    references public.appointments(barbershop_id, id) on delete cascade,
  constraint appointment_group_members_order_unique unique (group_id, member_order),
  constraint appointment_group_members_appointment_unique unique (appointment_id)
);

create index if not exists appointment_group_members_tenant_group_idx
  on public.appointment_group_members(barbershop_id, group_id);

alter table public.appointment_groups enable row level security;
alter table public.appointment_group_members enable row level security;
revoke all on public.appointment_groups, public.appointment_group_members
  from public, anon, authenticated, service_role;
grant select on public.appointment_groups, public.appointment_group_members to authenticated;
grant select, insert, update, delete on public.appointment_groups, public.appointment_group_members to service_role;

drop policy if exists "Tenant members can read appointment groups" on public.appointment_groups;
create policy "Tenant members can read appointment groups"
  on public.appointment_groups for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['agenda', 'appointments']::text[]));

drop policy if exists "Tenant members can read appointment group members" on public.appointment_group_members;
create policy "Tenant members can read appointment group members"
  on public.appointment_group_members for select to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['agenda', 'appointments']::text[]));

-- Both appointments are created in one PostgreSQL transaction. Any validation,
-- capacity or conflict failure rolls back the first appointment as well.
create or replace function public.create_group_booking_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_bookings jsonb,
  p_idempotency_key uuid,
  p_request_hash text
) returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_booking jsonb;
  v_order integer;
  v_service_ids uuid[];
  v_primary_service_id uuid;
  v_professional_id uuid;
  v_date_hour timestamptz;
  v_duration_minutes integer;
  v_buffer_minutes integer;
  v_appointment public.appointments;
  v_group_id uuid;
  v_existing_hash text;
  v_appointments jsonb := '[]'::jsonb;
begin
  if p_barbershop_id is null
    or p_bookings is null
    or jsonb_typeof(p_bookings) is distinct from 'array'
    or jsonb_array_length(p_bookings) <> 2 then
    raise exception using errcode = '22023', message = 'GROUP_BOOKING_PAYLOAD_INVALID';
  end if;

  if p_idempotency_key is null or p_request_hash is null or length(p_request_hash) <> 64 then
    raise exception using errcode = '22023', message = 'GROUP_BOOKING_IDEMPOTENCY_REQUIRED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select id, request_hash into v_group_id, v_existing_hash
  from public.appointment_groups
  where barbershop_id = p_barbershop_id
    and idempotency_key = p_idempotency_key;
  if v_group_id is not null then
    if v_existing_hash is distinct from p_request_hash then
      raise exception using errcode = '23505', message = 'GROUP_BOOKING_IDEMPOTENCY_CONFLICT';
    end if;
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', appointment.id,
          'status', appointment.status,
          'date_hour', appointment.date_hour,
          'professional_id', appointment.professional_id,
          'service_id', appointment.service_id,
          'service_price', appointment.service_price
        ) order by member.member_order
      ), '[]'::jsonb
    ) into v_appointments
    from public.appointment_group_members member
    join public.appointments appointment
      on appointment.id = member.appointment_id
     and appointment.barbershop_id = member.barbershop_id
    where member.barbershop_id = p_barbershop_id
      and member.group_id = v_group_id;
    return pg_catalog.jsonb_build_object('groupId', v_group_id, 'appointments', v_appointments, 'replayed', true);
  end if;

  for v_booking, v_order in
    select item.value, item.ordinality::integer
    from pg_catalog.jsonb_array_elements(p_bookings) with ordinality as item(value, ordinality)
    order by item.ordinality
  loop
    if jsonb_typeof(v_booking) is distinct from 'object'
      or v_booking->'serviceIds' is null
      or jsonb_typeof(v_booking->'serviceIds') is distinct from 'array'
      or coalesce(jsonb_array_length(v_booking->'serviceIds'), 0) < 1
      or coalesce(jsonb_array_length(v_booking->'serviceIds'), 0) > 10
      or coalesce(v_booking->>'dateHour', '') = ''
      or coalesce(v_booking->>'primaryServiceId', '') = ''
      or coalesce(v_booking->>'customerName', '') = ''
      or coalesce(v_booking->>'customerPhone', '') = ''
      or coalesce(v_booking->>'customerEmail', '') = '' then
      raise exception using errcode = '22023', message = 'GROUP_BOOKING_MEMBER_INVALID';
    end if;

    select array_agg(value::uuid order by ordinality)
      into v_service_ids
    from pg_catalog.jsonb_array_elements_text(v_booking->'serviceIds') with ordinality;

    v_primary_service_id := (v_booking->>'primaryServiceId')::uuid;
    v_professional_id := nullif(v_booking->>'professionalId', '')::uuid;
    v_date_hour := (v_booking->>'dateHour')::timestamptz;
    v_duration_minutes := greatest(1, least(coalesce((v_booking->>'durationMinutes')::integer, 30), 1440));
    v_buffer_minutes := greatest(0, least(coalesce((v_booking->>'bufferMinutes')::integer, 0), 120));

    v_appointment := public.create_multi_service_booking_atomic(
      p_barbershop_id,
      p_location_id,
      v_service_ids,
      v_primary_service_id,
      v_professional_id,
      v_date_hour,
      v_duration_minutes,
      v_buffer_minutes,
      left(v_booking->>'customerName', 120),
      left(v_booking->>'customerPhone', 30),
      left(v_booking->>'customerEmail', 254),
      nullif(v_booking->>'customerBirthDate', '')::date,
      'pending',
      null
    );

    v_appointments := v_appointments || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'id', v_appointment.id,
        'status', v_appointment.status,
        'date_hour', v_appointment.date_hour,
        'professional_id', v_appointment.professional_id,
        'service_id', v_appointment.service_id,
        'service_price', v_appointment.service_price
      )
    );
  end loop;

  insert into public.appointment_groups(barbershop_id, idempotency_key, request_hash)
  values (p_barbershop_id, p_idempotency_key, p_request_hash)
  returning id into v_group_id;

  insert into public.appointment_group_members(
    barbershop_id, group_id, appointment_id, member_order
  )
  select
    p_barbershop_id,
    v_group_id,
    (member.value->>'id')::uuid,
    member.ordinality::smallint
  from pg_catalog.jsonb_array_elements(v_appointments) with ordinality as member(value, ordinality);

  return pg_catalog.jsonb_build_object(
    'groupId', v_group_id,
    'appointments', v_appointments,
    'replayed', false
  );
end;
$$;

revoke all on function public.create_group_booking_atomic(uuid, uuid, jsonb, uuid, text)
  from public, anon, authenticated;
grant execute on function public.create_group_booking_atomic(uuid, uuid, jsonb, uuid, text)
  to service_role;

notify pgrst, 'reload schema';
commit;
