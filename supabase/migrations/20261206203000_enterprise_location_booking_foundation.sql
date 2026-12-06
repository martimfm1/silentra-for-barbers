-- Enterprise multi-location booking foundation.
-- Additive schema + location-aware booking safeguards. Existing tenants without
-- locations retain the legacy tenant-wide booking behavior and Lisbon timezone.

begin;

alter table public.locations
  add column if not exists timezone text not null default 'Europe/Lisbon',
  add column if not exists weekly_schedule jsonb,
  add column if not exists lunch_start time,
  add column if not exists lunch_end time,
  add column if not exists closed_days text,
  add column if not exists auto_confirm_bookings boolean,
  add column if not exists auto_confirm_manual_bookings boolean,
  add column if not exists mbway_enabled boolean,
  add column if not exists mbway_phone text,
  add column if not exists minimum_booking_notice_minutes integer not null default 0,
  add column if not exists is_default boolean not null default false,
  add column if not exists public_visibility boolean not null default true,
  add column if not exists booking_enabled boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'locations_timezone_nonempty_check'
      and conrelid = 'public.locations'::regclass
  ) then
    alter table public.locations
      add constraint locations_timezone_nonempty_check
      check (length(btrim(timezone)) between 1 and 64);
  end if;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'locations_weekly_schedule_object_check'
      and conrelid = 'public.locations'::regclass
  ) then
    alter table public.locations
      add constraint locations_weekly_schedule_object_check
      check (weekly_schedule is null or pg_catalog.jsonb_typeof(weekly_schedule) = 'object');
  end if;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'locations_minimum_booking_notice_check'
      and conrelid = 'public.locations'::regclass
  ) then
    alter table public.locations
      add constraint locations_minimum_booking_notice_check
      check (minimum_booking_notice_minutes between 0 and 43200);
  end if;
end;
$$;

create unique index if not exists locations_id_parent_barbershop_uidx
  on public.locations (id, parent_barbershop_id);
create unique index if not exists locations_one_active_default_per_tenant_uidx
  on public.locations (parent_barbershop_id)
  where active = true and is_default = true;

-- Preserve a default when a tenant has exactly one current location.
with single_locations as (
  select parent_barbershop_id, min(id::text)::uuid as location_id
  from public.locations
  where active = true
  group by parent_barbershop_id
  having count(*) = 1
)
update public.locations as location
set is_default = true
from single_locations as single_location
where location.id = single_location.location_id
  and location.parent_barbershop_id = single_location.parent_barbershop_id
  and location.is_default = false;

create unique index if not exists professionals_id_barbershop_uidx
  on public.professionals (id, barbershop_id);
create unique index if not exists services_id_barbershop_uidx
  on public.services (id, barbershop_id);
create unique index if not exists users_id_barbershop_uidx
  on public.users (id, barbershop_id);

alter table public.location_members
  add column if not exists barbershop_id uuid,
  add column if not exists active boolean not null default true,
  add column if not exists permissions jsonb not null default '{}'::jsonb;

update public.location_members as membership
set barbershop_id = location.parent_barbershop_id
from public.locations as location
where membership.location_id = location.id
  and membership.barbershop_id is null;

alter table public.location_members
  alter column barbershop_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'location_members_user_tenant_fkey'
      and conrelid = 'public.location_members'::regclass
  ) then
    alter table public.location_members
      add constraint location_members_user_tenant_fkey
      foreign key (user_id, barbershop_id)
      references public.users (id, barbershop_id)
      on delete cascade;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'location_members_location_tenant_fkey'
      and conrelid = 'public.location_members'::regclass
  ) then
    alter table public.location_members
      add constraint location_members_location_tenant_fkey
      foreign key (location_id, barbershop_id)
      references public.locations (id, parent_barbershop_id)
      on delete cascade;
  end if;
end;
$$;

create index if not exists location_members_tenant_user_active_idx
  on public.location_members (barbershop_id, user_id, active, location_id);

create table if not exists public.professional_locations (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  professional_id uuid not null,
  location_id uuid not null,
  active boolean not null default true,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint professional_locations_unique_assignment
    unique (barbershop_id, professional_id, location_id),
  constraint professional_locations_location_tenant_fkey
    foreign key (location_id, barbershop_id)
    references public.locations (id, parent_barbershop_id)
    on delete cascade,
  constraint professional_locations_professional_tenant_fkey
    foreign key (professional_id, barbershop_id)
    references public.professionals (id, barbershop_id)
    on delete cascade
);

create unique index if not exists professional_locations_one_primary_uidx
  on public.professional_locations (barbershop_id, professional_id)
  where active = true and is_primary = true;
create index if not exists professional_locations_location_active_idx
  on public.professional_locations (barbershop_id, location_id, active, professional_id);

create table if not exists public.location_services (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  service_id uuid not null,
  location_id uuid not null,
  active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint location_services_unique_assignment
    unique (barbershop_id, service_id, location_id),
  constraint location_services_location_tenant_fkey
    foreign key (location_id, barbershop_id)
    references public.locations (id, parent_barbershop_id)
    on delete cascade,
  constraint location_services_service_tenant_fkey
    foreign key (service_id, barbershop_id)
    references public.services (id, barbershop_id)
    on delete cascade,
  constraint location_services_display_order_check
    check (display_order between 0 and 10000)
);
create index if not exists location_services_location_active_idx
  on public.location_services (barbershop_id, location_id, active, display_order, service_id);

-- Legacy catalogues were organization-wide. Initially expose each existing active
-- professional and service at every active location; administrators can narrow
-- assignments once the location management UI is rolled out.
insert into public.professional_locations (
  barbershop_id, professional_id, location_id, active, is_primary
)
select
  location.parent_barbershop_id,
  professional.id,
  location.id,
  true,
  location.is_default
from public.locations as location
join public.professionals as professional
  on professional.barbershop_id = location.parent_barbershop_id
where location.active = true
  and coalesce(professional.active, true) = true
on conflict (barbershop_id, professional_id, location_id) do nothing;

insert into public.location_services (
  barbershop_id, service_id, location_id, active, display_order
)
select
  location.parent_barbershop_id,
  service.id,
  location.id,
  true,
  0
from public.locations as location
join public.services as service
  on service.barbershop_id = location.parent_barbershop_id
where location.active = true
  and service.is_active = true
on conflict (barbershop_id, service_id, location_id) do nothing;

alter table public.appointments
  add column if not exists location_id uuid;

alter table public.schedule_blocks
  add column if not exists location_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'appointments_location_tenant_fkey'
      and conrelid = 'public.appointments'::regclass
  ) then
    alter table public.appointments
      add constraint appointments_location_tenant_fkey
      foreign key (location_id, barbershop_id)
      references public.locations (id, parent_barbershop_id)
      on delete restrict;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'schedule_blocks_location_tenant_fkey'
      and conrelid = 'public.schedule_blocks'::regclass
  ) then
    alter table public.schedule_blocks
      add constraint schedule_blocks_location_tenant_fkey
      foreign key (location_id, barbershop_id)
      references public.locations (id, parent_barbershop_id)
      on delete restrict;
  end if;
end;
$$;

create index if not exists appointments_tenant_location_date_idx
  on public.appointments (barbershop_id, location_id, date_hour desc);
create index if not exists appointments_tenant_location_professional_date_idx
  on public.appointments (barbershop_id, location_id, professional_id, date_hour);
create index if not exists schedule_blocks_tenant_location_date_idx
  on public.schedule_blocks (barbershop_id, location_id, date);

-- New locations default to the first active location. Existing tenants with more
-- than one location and no explicit default are left unchanged until configured.
create or replace function private.set_first_location_as_default()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.active = true and new.is_default = false and not exists (
    select 1
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true
      and location.is_default = true
  ) then
    new.is_default := true;
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = new.timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_set_first_default on public.locations;
create trigger locations_set_first_default
before insert or update of is_default, active, timezone
on public.locations
for each row execute function private.set_first_location_as_default();

create or replace function private.seed_location_catalog_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.active = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.parent_barbershop_id, professional.id, new.id, true, new.is_default
    from public.professionals as professional
    where professional.barbershop_id = new.parent_barbershop_id
      and coalesce(professional.active, true) = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;

    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.parent_barbershop_id, service.id, new.id, true, 0
    from public.services as service
    where service.barbershop_id = new.parent_barbershop_id
      and service.is_active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_catalog_assignments on public.locations;
create trigger locations_seed_catalog_assignments
after insert or update of active
on public.locations
for each row execute function private.seed_location_catalog_assignments();

create or replace function private.apply_appointment_location_context()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(
    nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid,
    new.location_id
  );

  if v_location_id is null then
    select location.id, location.timezone
      into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
      and location.is_default = true
    limit 1;

    if not found then
      select count(*)::integer
        into v_location_count
      from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id
        and location.active = true;

      if v_location_count = 1 then
        select location.id, location.timezone
          into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id
          and location.active = true
        limit 1;
      end if;
    end if;
  end if;

  if v_location_id is not null then
    select location.timezone
      into v_timezone
    from public.locations as location
    where location.id = v_location_id
      and location.parent_barbershop_id = new.barbershop_id
      and location.active = true;

    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;

    new.location_id := v_location_id;
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  else
    new.location_id := null;
    perform pg_catalog.set_config('app.booking_location_id', '', true);
    perform pg_catalog.set_config('app.booking_timezone', 'Europe/Lisbon', true);
  end if;

  return new;
end;
$function$;

drop trigger if exists aa_apply_appointment_location_context on public.appointments;
create trigger aa_apply_appointment_location_context
before insert or update of location_id
on public.appointments
for each row execute function private.apply_appointment_location_context();

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.enforce_appointment_capacity_overlap()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status not in (
    'pending'::public.appointment_status,
    'scheduled'::public.appointment_status
  ) or (
    new.payment_status = 'awaiting_review'
    and new.payment_expires_at is not null
    and new.payment_expires_at <= pg_catalog.now()
  ) then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  if exists (
    select 1
    from public.appointments a
    where a.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or a.location_id is null
        or a.location_id = new.location_id
        or (new.professional_id is not null and a.professional_id = new.professional_id)
      )
      and a.id is distinct from new.id
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= pg_catalog.now()
      )
      and a.date_hour < new.date_hour + pg_catalog.make_interval(
        mins => greatest(1, least(coalesce(new.duration_minutes, 30), 1440)) + greatest(0, coalesce(new.buffer_minutes, 0))
      )
      and a.date_hour + pg_catalog.make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > new.date_hour
      and (
        new.professional_id is null
        or a.professional_id is null
        or a.professional_id = new.professional_id
      )
  ) then
    raise exception using
      errcode = '23P01',
      message = 'BOOKING_CONFLICT';
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_appointment_schedule_block_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_start timestamp without time zone;
  v_end timestamp without time zone;
  v_duration integer;
  v_timezone text := 'Europe/Lisbon';
begin
  if new.barbershop_id is null or new.date_hour is null then
    return new;
  end if;

  if new.status not in (
    'pending'::public.appointment_status,
    'scheduled'::public.appointment_status
  ) then
    return new;
  end if;

  -- Serialize appointment and block writes with the same tenant lock used by
  -- create_booking_atomic and the cross-lane capacity guard.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  if new.location_id is not null then
    select location.timezone
      into v_timezone
    from public.locations as location
    where location.id = new.location_id
      and location.parent_barbershop_id = new.barbershop_id
      and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  v_start := new.date_hour at time zone v_timezone;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440)) + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or (new.professional_id is not null and block.professional_id = new.professional_id)
      )
      and block.date between v_start::date and v_end::date
      -- An unassigned booking reserves capacity across the entire shop.
      -- An assigned booking only conflicts with its own professional's block.
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and block.date::timestamp < v_end
          and (block.date + 1)::timestamp > v_start
        )
        or (
          block.start_time is not null
          and block.end_time is not null
          and (block.date + block.start_time) < v_end
          and (block.date + block.end_time) > v_start
        )
      )
  ) then
    raise exception using
      errcode = '23P01',
      message = 'BOOKING_CONFLICT';
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_schedule_block_no_appointment_overlap()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_block_start timestamp without time zone;
  v_block_end timestamp without time zone;
  v_timezone text := 'Europe/Lisbon';
begin
  if new.barbershop_id is null or new.date is null then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  if new.location_id is not null then
    select location.timezone
      into v_timezone
    from public.locations as location
    where location.id = new.location_id
      and location.parent_barbershop_id = new.barbershop_id
      and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if new.start_time is null or new.end_time is null then
    v_block_start := new.date::timestamp;
    v_block_end := (new.date + 1)::timestamp;
  else
    v_block_start := new.date + new.start_time;
    v_block_end := new.date + new.end_time;
  end if;

  if v_block_end <= v_block_start then
    raise exception using
      errcode = '22023',
      message = 'INVALID_SCHEDULE_BLOCK_INTERVAL';
  end if;

  if exists (
    select 1
    from public.appointments as appointment
    where appointment.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or appointment.location_id is null
        or appointment.location_id = new.location_id
        or (new.professional_id is not null and appointment.professional_id = new.professional_id)
      )
      and appointment.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An unassigned appointment reserves every professional's capacity.
      and (
        new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
      )
      and appointment.date_hour < (v_block_end at time zone v_timezone)
      and (
        appointment.date_hour
        + pg_catalog.make_interval(
            mins => greatest(1, least(coalesce(appointment.duration_minutes, 30), 1440)) + greatest(0, coalesce(appointment.buffer_minutes, 0))
          )
      ) > (v_block_start at time zone v_timezone)
  ) then
    raise exception using
      errcode = '23P01',
      message = 'SCHEDULE_BLOCK_OVERLAPS_APPOINTMENT';
  end if;

  return new;
end;
$function$
;

alter table public.appointments
  drop constraint if exists appointments_active_professional_overlap_excl;

alter table public.appointments
  add constraint appointments_active_professional_overlap_excl
  exclude using gist (
    barbershop_id with =,
    (coalesce(location_id, '00000000-0000-0000-0000-000000000000'::uuid)) with =,
    (coalesce(professional_id, '00000000-0000-0000-0000-000000000000'::uuid)) with =,
    tsrange(
      (date_hour at time zone 'UTC'::text),
      ((date_hour at time zone 'UTC'::text) + pg_catalog.make_interval(
        mins => duration_minutes
      )),
      '[)'
    ) with &&
  )
  where (status = any (array[
    'pending'::public.appointment_status,
    'scheduled'::public.appointment_status
  ]));

-- The original public RPC remains backward compatible. Its location context is
-- set transaction-locally by this narrow Enterprise entry point.
create or replace function public.create_booking_for_location_atomic(
  p_barbershop_id uuid,
  p_location_id uuid,
  p_service_id uuid,
  p_professional_id uuid,
  p_date_hour timestamptz,
  p_duration_minutes integer,
  p_manual_name text,
  p_manual_phone text,
  p_manual_email text,
  p_manual_birth_date date,
  p_status text default 'scheduled'
)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_timezone text;
  v_appointment public.appointments;
begin
  select location.timezone
    into v_timezone
  from public.locations as location
  where location.id = p_location_id
    and location.parent_barbershop_id = p_barbershop_id
    and location.active = true
    and location.booking_enabled = true;

  if not found then
    raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
  end if;

  perform pg_catalog.set_config('app.booking_location_id', p_location_id::text, true);
  perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);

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

  return v_appointment;
end;
$function$;

revoke all on function public.create_booking_for_location_atomic(
  uuid, uuid, uuid, uuid, timestamptz, integer, text, text, text, date, text
) from public, anon, authenticated;
grant execute on function public.create_booking_for_location_atomic(
  uuid, uuid, uuid, uuid, timestamptz, integer, text, text, text, date, text
) to service_role;

alter table public.professional_locations enable row level security;
alter table public.location_services enable row level security;

revoke all on table public.professional_locations from public, anon, authenticated;
revoke all on table public.location_services from public, anon, authenticated;
grant all on table public.professional_locations to service_role;
grant all on table public.location_services to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
