-- Location-scoped public booking availability.
-- Locations inherit the full active catalogue until an owner explicitly enables
-- restrictions; once restricted, only the saved service/professional mappings
-- are bookable at that location.

create unique index if not exists services_tenant_id_uidx
  on public.services (barbershop_id, id);
create unique index if not exists professionals_tenant_id_uidx
  on public.professionals (barbershop_id, id);
create unique index if not exists appointments_tenant_id_uidx
  on public.appointments (barbershop_id, id);
create unique index if not exists locations_tenant_id_uidx
  on public.locations (parent_barbershop_id, id);

alter table public.appointments
  add column if not exists location_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'appointments_location_tenant_fkey'
      and conrelid = 'public.appointments'::regclass
  ) then
    alter table public.appointments
      add constraint appointments_location_tenant_fkey
      foreign key (barbershop_id, location_id)
      references public.locations(parent_barbershop_id, id)
      on delete restrict;
  end if;
end;
$$;

create index if not exists appointments_location_time_idx
  on public.appointments (barbershop_id, location_id, date_hour desc)
  where location_id is not null;

alter table public.booking_waitlist
  add column if not exists location_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'booking_waitlist_location_tenant_fkey'
      and conrelid = 'public.booking_waitlist'::regclass
  ) then
    alter table public.booking_waitlist
      add constraint booking_waitlist_location_tenant_fkey
      foreign key (barbershop_id, location_id)
      references public.locations(parent_barbershop_id, id)
      on delete restrict;
  end if;
end;
$$;

create index if not exists booking_waitlist_location_status_date_idx
  on public.booking_waitlist (barbershop_id, location_id, status, preferred_date)
  where location_id is not null;

-- Location is part of the waitlist identity: the same customer may request
-- the same service/date at another branch without colliding with this entry.
drop index if exists public.booking_waitlist_active_duplicate_uidx;
create unique index booking_waitlist_active_duplicate_uidx
  on public.booking_waitlist (
    shop_id,
    lower(customer_email),
    preferred_date,
    service_id,
    coalesce(location_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(professional_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  where status in ('waiting', 'offered');

create table if not exists public.location_booking_settings (
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  location_id uuid not null,
  restrict_services boolean not null default false,
  restrict_professionals boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (barbershop_id, location_id),
  constraint location_booking_settings_location_fkey
    foreign key (barbershop_id, location_id)
    references public.locations(parent_barbershop_id, id) on delete restrict
);

create table if not exists public.location_booking_services (
  barbershop_id uuid not null,
  location_id uuid not null,
  service_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (barbershop_id, location_id, service_id),
  constraint location_booking_services_location_fkey
    foreign key (barbershop_id, location_id)
    references public.locations(parent_barbershop_id, id) on delete cascade,
  constraint location_booking_services_service_fkey
    foreign key (barbershop_id, service_id)
    references public.services(barbershop_id, id) on delete cascade
);

create table if not exists public.location_booking_professionals (
  barbershop_id uuid not null,
  location_id uuid not null,
  professional_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (barbershop_id, location_id, professional_id),
  constraint location_booking_professionals_location_fkey
    foreign key (barbershop_id, location_id)
    references public.locations(parent_barbershop_id, id) on delete cascade,
  constraint location_booking_professionals_professional_fkey
    foreign key (barbershop_id, professional_id)
    references public.professionals(barbershop_id, id) on delete cascade
);

create index if not exists location_booking_services_location_idx
  on public.location_booking_services (barbershop_id, location_id);
create index if not exists location_booking_professionals_location_idx
  on public.location_booking_professionals (barbershop_id, location_id);

alter table public.location_booking_settings enable row level security;
alter table public.location_booking_services enable row level security;
alter table public.location_booking_professionals enable row level security;

revoke all on table public.location_booking_settings,
  public.location_booking_services,
  public.location_booking_professionals
  from public, anon, authenticated, service_role;
grant select on table public.location_booking_settings,
  public.location_booking_services,
  public.location_booking_professionals
  to service_role;

create or replace function public.update_location_booking_availability_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_user_id uuid,
  p_restrict_services boolean,
  p_service_ids uuid[],
  p_restrict_professionals boolean,
  p_professional_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_service_ids uuid[] := coalesce(p_service_ids, '{}'::uuid[]);
  v_professional_ids uuid[] := coalesce(p_professional_ids, '{}'::uuid[]);
  v_service_count integer := 0;
  v_professional_count integer := 0;
  v_location public.locations;
begin
  if p_barbershop_id is null or p_location_id is null or p_user_id is null
    or p_restrict_services is null or p_restrict_professionals is null then
    raise exception using errcode = '22023', message = 'Invalid location booking settings';
  end if;

  if cardinality(v_service_ids) > 500 or cardinality(v_professional_ids) > 500 then
    raise exception using errcode = '22023', message = 'Too many service or professional assignments';
  end if;

  if cardinality(v_service_ids) <> (
    select count(distinct item_id) from unnest(v_service_ids) as item(item_id)
  ) or cardinality(v_professional_ids) <> (
    select count(distinct item_id) from unnest(v_professional_ids) as item(item_id)
  ) then
    raise exception using errcode = '22023', message = 'Duplicate service or professional assignments are not allowed';
  end if;

  select * into v_location
  from public.locations
  where id = p_location_id
    and parent_barbershop_id = p_barbershop_id
  for update;

  if not found or not v_location.active then
    raise exception using errcode = '42501', message = 'Location is not active or does not belong to this barbershop';
  end if;

  if cardinality(v_service_ids) > 0 then
    select count(*) into v_service_count
    from public.services service
    where service.barbershop_id = p_barbershop_id
      and service.id = any(v_service_ids)
      and service.is_active = true;
    if v_service_count <> cardinality(v_service_ids) then
      raise exception using errcode = '22023', message = 'One or more selected services are inactive or belong to another barbershop';
    end if;
  end if;

  if cardinality(v_professional_ids) > 0 then
    select count(*) into v_professional_count
    from public.professionals professional
    where professional.barbershop_id = p_barbershop_id
      and professional.id = any(v_professional_ids)
      and professional.active = true;
    if v_professional_count <> cardinality(v_professional_ids) then
      raise exception using errcode = '22023', message = 'One or more selected professionals are inactive or belong to another barbershop';
    end if;
  end if;

  insert into public.location_booking_settings (
    barbershop_id, location_id, restrict_services,
    restrict_professionals, updated_by, updated_at
  ) values (
    p_barbershop_id, p_location_id, p_restrict_services,
    p_restrict_professionals, p_user_id, now()
  )
  on conflict (barbershop_id, location_id) do update
  set restrict_services = excluded.restrict_services,
      restrict_professionals = excluded.restrict_professionals,
      updated_by = excluded.updated_by,
      updated_at = now();

  delete from public.location_booking_services
  where barbershop_id = p_barbershop_id
    and location_id = p_location_id;
  if cardinality(v_service_ids) > 0 then
    insert into public.location_booking_services (
      barbershop_id, location_id, service_id
    )
    select p_barbershop_id, p_location_id, selected_id
    from unnest(v_service_ids) as selected(selected_id);
  end if;

  delete from public.location_booking_professionals
  where barbershop_id = p_barbershop_id
    and location_id = p_location_id;
  if cardinality(v_professional_ids) > 0 then
    insert into public.location_booking_professionals (
      barbershop_id, location_id, professional_id
    )
    select p_barbershop_id, p_location_id, selected_id
    from unnest(v_professional_ids) as selected(selected_id);
  end if;

  return jsonb_build_object(
    'locationId', p_location_id,
    'restrictServices', p_restrict_services,
    'restrictProfessionals', p_restrict_professionals,
    'serviceIds', to_jsonb(v_service_ids),
    'professionalIds', to_jsonb(v_professional_ids),
    'updatedAt', now()
  );
end;
$$;

revoke all on function public.update_location_booking_availability_atomic(uuid, uuid, uuid, boolean, uuid[], boolean, uuid[])
  from public, anon, authenticated;
grant execute on function public.update_location_booking_availability_atomic(uuid, uuid, uuid, boolean, uuid[], boolean, uuid[])
  to service_role;

create or replace function public.create_booking_atomic_for_location(
  p_barbershop_id uuid,
  p_service_id uuid,
  p_professional_id uuid,
  p_date_hour timestamptz,
  p_duration_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text,
  p_location_id uuid
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_location public.locations;
  v_settings public.location_booking_settings;
  v_appointment public.appointments;
  v_has_settings boolean := false;
begin
  if p_location_id is not null then
    select * into v_location
    from public.locations
    where id = p_location_id
      and parent_barbershop_id = p_barbershop_id
      and active = true
    for share;

    if not found then
      raise exception using errcode = '22023', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;

    select * into v_settings
    from public.location_booking_settings
    where barbershop_id = p_barbershop_id
      and location_id = p_location_id
    for share;
    v_has_settings := found;

    if v_has_settings and v_settings.restrict_services and not exists (
      select 1
      from public.location_booking_services assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.location_id = p_location_id
        and assignment.service_id = p_service_id
    ) then
      raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
    end if;

    if v_has_settings and v_settings.restrict_professionals then
      if p_professional_id is not null then
        if not exists (
          select 1
          from public.location_booking_professionals assignment
          where assignment.barbershop_id = p_barbershop_id
            and assignment.location_id = p_location_id
            and assignment.professional_id = p_professional_id
        ) then
          raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
        end if;
      elsif not exists (
        select 1
        from public.location_booking_professionals assignment
        where assignment.barbershop_id = p_barbershop_id
          and assignment.location_id = p_location_id
      ) then
        raise exception using errcode = '22023', message = 'BOOKING_NO_PROFESSIONALS_AT_LOCATION';
      end if;
    end if;
  end if;

  v_appointment := public.create_booking_atomic(
    p_barbershop_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    p_duration_minutes,
    p_manual_name,
    p_manual_phone,
    p_manual_email,
    p_manual_birth_date,
    p_status
  );

  update public.appointments
  set location_id = p_location_id
  where id = v_appointment.id
    and barbershop_id = p_barbershop_id
  returning * into v_appointment;

  return v_appointment;
end;
$$;

revoke all on function public.create_booking_atomic_for_location(uuid, uuid, uuid, timestamptz, integer, text, text, text, date, text, uuid)
  from public, anon, authenticated;
grant execute on function public.create_booking_atomic_for_location(uuid, uuid, uuid, timestamptz, integer, text, text, text, date, text, uuid)
  to service_role;

notify pgrst, 'reload schema';
