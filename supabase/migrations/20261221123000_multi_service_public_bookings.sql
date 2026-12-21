begin;

-- A public booking remains one appointment in the agenda, with an ordered
-- snapshot of every service included in that appointment.
create table if not exists public.appointment_service_items (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null,
  appointment_id uuid not null,
  service_id uuid not null,
  position smallint not null check (position between 1 and 10),
  service_name text not null,
  service_price numeric(10,2) not null check (service_price >= 0),
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  buffer_minutes smallint not null default 0 check (buffer_minutes between 0 and 120),
  created_at timestamptz not null default now(),
  constraint appointment_service_items_appointment_fkey
    foreign key (barbershop_id, appointment_id)
    references public.appointments(barbershop_id, id) on delete cascade,
  constraint appointment_service_items_service_fkey
    foreign key (barbershop_id, service_id)
    references public.services(barbershop_id, id) on delete restrict,
  constraint appointment_service_items_unique_service unique (appointment_id, service_id),
  constraint appointment_service_items_unique_position unique (appointment_id, position)
);

create index if not exists appointment_service_items_tenant_appointment_idx
  on public.appointment_service_items (barbershop_id, appointment_id, position);

create index if not exists appointment_service_items_tenant_service_idx
  on public.appointment_service_items (barbershop_id, service_id);

alter table public.appointment_service_items enable row level security;
revoke all on table public.appointment_service_items from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.appointment_service_items to service_role;
-- Authenticated tenant users need read access for agenda, customer history and
-- appointment detail screens. Writes remain exclusively inside service-role RPCs.
grant select on table public.appointment_service_items to authenticated;
create policy "Tenant members can read appointment service items"
  on public.appointment_service_items
  for select
  to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['agenda', 'appointments']::text[]));

-- Preserve the total booking price on the parent appointment. Legacy
-- single-service appointments continue to use the catalog snapshot as before.
create or replace function public.set_appointment_service_price()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_bundle_price numeric(10,2);
begin
  if new.service_id is null then
    new.service_price := null;
    return new;
  end if;

  select sum(item.service_price)::numeric(10,2)
    into v_bundle_price
  from public.appointment_service_items item
  where item.barbershop_id = new.barbershop_id
    and item.appointment_id = new.id;

  if v_bundle_price is not null then
    new.service_price := v_bundle_price;
  elsif tg_op = 'UPDATE' and new.service_id is distinct from old.service_id then
    select service.price into new.service_price
    from public.services service
    where service.id = new.service_id and service.barbershop_id = new.barbershop_id;
  elsif new.service_price is null then
    select service.price into new.service_price
    from public.services service
    where service.id = new.service_id and service.barbershop_id = new.barbershop_id;
  end if;
  return new;
end;
$$;

create or replace function private.attach_appointment_service_items(
  p_barbershop_id uuid,
  p_appointment_id uuid,
  p_service_ids uuid[],
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_prepayment_amount numeric
) returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments;
begin
  if cardinality(p_service_ids) < 1 or cardinality(p_service_ids) > 10 then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_LIST_INVALID';
  end if;

  if cardinality(p_service_ids) > 1 then
    insert into public.appointment_service_items (
      barbershop_id, appointment_id, service_id, position,
      service_name, service_price, duration_minutes, buffer_minutes
    )
    select
      p_barbershop_id,
      p_appointment_id,
      service.id,
      requested.position::smallint,
      coalesce(service.name, 'Serviço'),
      coalesce(service.price, 0),
      greatest(1, least(coalesce(service.duration, 30), 1440)),
      greatest(0, least(coalesce(service.buffer_minutes, 0), 120))
    from unnest(p_service_ids) with ordinality as requested(service_id, position)
    join public.services service
      on service.id = requested.service_id
     and service.barbershop_id = p_barbershop_id
     and service.is_active = true
    on conflict (appointment_id, service_id) do update
      set position = excluded.position,
          service_name = excluded.service_name,
          service_price = excluded.service_price,
          duration_minutes = excluded.duration_minutes,
          buffer_minutes = excluded.buffer_minutes;

    if (
      select count(*) from public.appointment_service_items item
      where item.barbershop_id = p_barbershop_id
        and item.appointment_id = p_appointment_id
    ) <> cardinality(p_service_ids) then
      raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
    end if;
  else
    delete from public.appointment_service_items item
    where item.barbershop_id = p_barbershop_id
      and item.appointment_id = p_appointment_id;
  end if;

  update public.appointments appointment
  set duration_minutes = greatest(1, least(p_duration_minutes, 1440)),
      buffer_minutes = greatest(0, least(p_buffer_minutes, 120)),
      service_price = (
        select sum(item.service_price)::numeric(10,2)
        from public.appointment_service_items item
        where item.barbershop_id = p_barbershop_id
          and item.appointment_id = p_appointment_id
      ),
      payment_amount = case
        when appointment.payment_status = 'awaiting_review' and p_prepayment_amount is not null
          then p_prepayment_amount
        else appointment.payment_amount
      end
  where appointment.id = p_appointment_id
    and appointment.barbershop_id = p_barbershop_id
  returning * into v_appointment;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_NOT_FOUND';
  end if;
  return v_appointment;
end;
$$;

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
  p_prepayment_amount numeric default null
) returns public.appointments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments;
  v_service_count integer;
  v_total_duration integer;
  v_primary_buffer integer := 0;
  v_rpc_duration integer;
begin
  if p_barbershop_id is null or p_primary_service_id is null
    or p_date_hour is null or cardinality(p_service_ids) < 1
    or cardinality(p_service_ids) > 10
    or not (p_primary_service_id = any(p_service_ids)) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_LIST_INVALID';
  end if;
  if cardinality(p_service_ids) <> (
    select count(distinct selected.service_id)
    from unnest(p_service_ids) as selected(service_id)
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_LIST_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select count(*)::integer,
         coalesce(sum(greatest(1, least(coalesce(service.duration, 30), 1440))), 0)::integer
    into v_service_count, v_total_duration
  from public.services service
  where service.barbershop_id = p_barbershop_id
    and service.id = any(p_service_ids)
    and service.is_active = true;
  if v_service_count <> cardinality(p_service_ids) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;

  select greatest(0, least(coalesce(professional.buffer_minutes, service.buffer_minutes, 0), 120))
    into v_primary_buffer
  from public.services service
  left join public.professionals professional
    on professional.id = p_professional_id
   and professional.barbershop_id = p_barbershop_id
  where service.id = p_primary_service_id
    and service.barbershop_id = p_barbershop_id;

  if p_professional_id is not null and exists (
    select 1 from public.professional_service_assignments assignment
    where assignment.barbershop_id = p_barbershop_id
      and assignment.professional_id = p_professional_id
  ) and exists (
    select 1 from unnest(p_service_ids) selected(service_id)
    where not exists (
      select 1 from public.professional_service_assignments assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.professional_id = p_professional_id
        and assignment.service_id = selected.service_id
    )
  ) then
    raise exception using errcode = '23514', message = 'PROFESSIONAL_SERVICE_NOT_ASSIGNED';
  end if;

  if p_location_id is not null and exists (
    select 1 from unnest(p_service_ids) selected(service_id)
    where not exists (
      select 1 from public.location_services assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.location_id = p_location_id
        and assignment.service_id = selected.service_id
        and assignment.active = true
    )
  ) then
    raise exception using errcode = '23514', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_rpc_duration := greatest(1, least(
    v_total_duration + greatest(0, least(p_buffer_minutes, 120)) - v_primary_buffer,
    1440
  ));

  if p_location_id is not null then
    v_appointment := public.create_booking_for_location_atomic(
      p_barbershop_id, p_location_id, p_primary_service_id, p_professional_id,
      p_date_hour, v_rpc_duration, p_manual_name, p_manual_phone,
      p_manual_email, p_manual_birth_date, p_status
    );
  else
    v_appointment := public.create_booking_atomic(
      p_barbershop_id, p_primary_service_id, p_professional_id,
      p_date_hour, v_rpc_duration, p_manual_name, p_manual_phone,
      p_manual_email, p_manual_birth_date, p_status
    );
  end if;

  return private.attach_appointment_service_items(
    p_barbershop_id, v_appointment.id, p_service_ids,
    v_total_duration,
    p_buffer_minutes, p_prepayment_amount
  );
end;
$$;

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
  v_service_count integer;
  v_total_duration integer;
  v_primary_buffer integer := 0;
  v_rpc_duration integer;
begin
  if cardinality(p_service_ids) < 1 or cardinality(p_service_ids) > 10
    or not (p_primary_service_id = any(p_service_ids))
    or cardinality(p_service_ids) <> (
      select count(distinct selected.service_id)
      from unnest(p_service_ids) as selected(service_id)
    ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_LIST_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );
  select count(*)::integer,
         coalesce(sum(greatest(1, least(coalesce(service.duration, 30), 1440))), 0)::integer
    into v_service_count, v_total_duration
  from public.services service
  where service.barbershop_id = p_barbershop_id
    and service.id = any(p_service_ids)
    and service.is_active = true;
  if v_service_count <> cardinality(p_service_ids) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;

  select greatest(0, least(coalesce(professional.buffer_minutes, service.buffer_minutes, 0), 120))
    into v_primary_buffer
  from public.services service
  left join public.professionals professional
    on professional.id = p_professional_id
   and professional.barbershop_id = p_barbershop_id
  where service.id = p_primary_service_id
    and service.barbershop_id = p_barbershop_id;

  if p_professional_id is not null and exists (
    select 1 from public.professional_service_assignments assignment
    where assignment.barbershop_id = p_barbershop_id
      and assignment.professional_id = p_professional_id
  ) and exists (
    select 1 from unnest(p_service_ids) selected(service_id)
    where not exists (
      select 1 from public.professional_service_assignments assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.professional_id = p_professional_id
        and assignment.service_id = selected.service_id
    )
  ) then
    raise exception using errcode = '23514', message = 'PROFESSIONAL_SERVICE_NOT_ASSIGNED';
  end if;

  if p_location_id is not null and exists (
    select 1 from unnest(p_service_ids) selected(service_id)
    where not exists (
      select 1 from public.location_services assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.location_id = p_location_id
        and assignment.service_id = selected.service_id
        and assignment.active = true
    )
  ) then
    raise exception using errcode = '23514', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_rpc_duration := greatest(1, least(
    v_total_duration + greatest(0, least(p_buffer_minutes, 120)) - v_primary_buffer,
    1440
  ));

  v_result := public.create_booking_for_integration_idempotent_atomic(
    p_integration_id, p_idempotency_key, p_request_hash,
    p_barbershop_id, p_shop_id, p_location_id,
    p_primary_service_id, p_professional_id, p_date_hour, v_rpc_duration,
    p_manual_name, p_manual_phone, p_manual_email, p_manual_birth_date, p_status
  );

  v_appointment := pg_catalog.jsonb_populate_record(
    null::public.appointments, v_result -> 'appointment'
  );
  if coalesce((v_result ->> 'replayed')::boolean, false) = false then
    v_appointment := private.attach_appointment_service_items(
      p_barbershop_id, v_appointment.id, p_service_ids,
      v_total_duration,
      p_buffer_minutes, p_prepayment_amount
    );
    v_result := pg_catalog.jsonb_set(v_result, '{appointment}', pg_catalog.to_jsonb(v_appointment));
  end if;
  return v_result;
end;
$$;

revoke all on function private.attach_appointment_service_items(uuid,uuid,uuid[],integer,integer,numeric)
  from public, anon, authenticated;
grant execute on function private.attach_appointment_service_items(uuid,uuid,uuid[],integer,integer,numeric)
  to service_role;

revoke all on function public.create_multi_service_booking_atomic(uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,numeric)
  from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_atomic(uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,numeric)
  to service_role;

revoke all on function public.create_multi_service_booking_for_integration_atomic(uuid,uuid,text,uuid,uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,numeric)
  from public, anon, authenticated;
grant execute on function public.create_multi_service_booking_for_integration_atomic(uuid,uuid,text,uuid,uuid,uuid,uuid[],uuid,uuid,timestamptz,integer,integer,text,text,text,date,text,numeric)
  to service_role;

notify pgrst, 'reload schema';
commit;
