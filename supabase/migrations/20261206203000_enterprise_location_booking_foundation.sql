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
  add column if not exists active boolean not null default true;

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


create table if not exists public.location_member_permissions (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  location_id uuid not null,
  user_id uuid not null,
  permissions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint location_member_permissions_unique
    unique (barbershop_id, location_id, user_id),
  constraint location_member_permissions_json_object_check
    check (pg_catalog.jsonb_typeof(permissions) = 'object'),
  constraint location_member_permissions_location_tenant_fkey
    foreign key (location_id, barbershop_id)
    references public.locations (id, parent_barbershop_id)
    on delete cascade,
  constraint location_member_permissions_user_tenant_fkey
    foreign key (user_id, barbershop_id)
    references public.users (id, barbershop_id)
    on delete cascade
);
create index if not exists location_member_permissions_lookup_idx
  on public.location_member_permissions (barbershop_id, location_id, user_id);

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


create or replace function public.create_location_atomic(
  p_parent_barbershop_id uuid,
  p_payload jsonb
)
returns public.locations
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_location public.locations;
  v_name text;
  v_slug text;
  v_timezone text;
  v_is_default boolean;
  v_weekly_schedule jsonb;
begin
  if p_parent_barbershop_id is null or p_payload is null
    or pg_catalog.jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PAYLOAD';
  end if;

  v_name := pg_catalog.btrim(coalesce(p_payload->>'name', ''));
  v_slug := pg_catalog.lower(pg_catalog.btrim(coalesce(p_payload->>'slug', '')));
  v_timezone := coalesce(nullif(pg_catalog.btrim(p_payload->>'timezone'), ''), 'Europe/Lisbon');
  v_is_default := coalesce((p_payload->>'is_default')::boolean, false);
  v_weekly_schedule := p_payload->'weekly_schedule';

  if pg_catalog.length(v_name) not between 1 and 120
    or v_slug !~ '^[a-z0-9-]{1,120}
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
      and location.id is distinct from new.id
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
before insert or update of active, timezone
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;



create or replace function private.promote_default_location_after_deactivation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.active = true and new.active = false and old.is_default = true then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.parent_barbershop_id::text, 0)
    );

    if not exists (
      select 1
      from public.locations as location
      where location.parent_barbershop_id = new.parent_barbershop_id
        and location.active = true
        and location.is_default = true
    ) then
      update public.locations as location
      set is_default = true,
          updated_at = pg_catalog.now()
      where location.id = (
        select candidate.id
        from public.locations as candidate
        where candidate.parent_barbershop_id = new.parent_barbershop_id
          and candidate.active = true
        order by candidate.created_at asc, candidate.id asc
        limit 1
      );
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists locations_promote_default_after_deactivation on public.locations;
create trigger locations_promote_default_after_deactivation
after update of active
on public.locations
for each row execute function private.promote_default_location_after_deactivation();


create or replace function private.backfill_legacy_schedule_to_default_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.active = true and new.is_default = true then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.parent_barbershop_id::text, 0)
    );

    update public.appointments
    set location_id = new.id
    where barbershop_id = new.parent_barbershop_id
      and location_id is null;

    update public.schedule_blocks
    set location_id = new.id
    where barbershop_id = new.parent_barbershop_id
      and location_id is null;
  end if;
  return new;
end;
$function$;

drop trigger if exists locations_backfill_legacy_schedule on public.locations;
create trigger locations_backfill_legacy_schedule
after insert or update of is_default, active
on public.locations
for each row execute function private.backfill_legacy_schedule_to_default_location();

create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
        or new.professional_id is null
        or a.professional_id is null
        or a.professional_id = new.professional_id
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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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

create or replace function public.update_location_atomic(
  p_parent_barbershop_id uuid,
  p_location_id uuid,
  p_payload jsonb
)
returns public.locations
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_location public.locations;
  v_name text;
  v_slug text;
  v_timezone text;
  v_weekly_schedule jsonb;
  v_active boolean;
  v_is_default boolean;
  v_promote_id uuid;
begin
  if p_parent_barbershop_id is null or p_location_id is null
    or p_payload is null
    or pg_catalog.jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PAYLOAD';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  select * into v_location
  from public.locations as location
  where location.id = p_location_id
    and location.parent_barbershop_id = p_parent_barbershop_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'LOCATION_NOT_FOUND';
  end if;

  v_name := case
    when p_payload ? 'name' then pg_catalog.btrim(coalesce(p_payload->>'name', ''))
    else v_location.name
  end;
  v_slug := case
    when p_payload ? 'slug' then pg_catalog.lower(pg_catalog.btrim(coalesce(p_payload->>'slug', '')))
    else v_location.slug
  end;
  v_timezone := coalesce(
    nullif(pg_catalog.btrim(p_payload->>'timezone'), ''),
    v_location.timezone,
    'Europe/Lisbon'
  );
  v_weekly_schedule := case
    when p_payload ? 'weekly_schedule' then p_payload->'weekly_schedule'
    else v_location.weekly_schedule
  end;
  v_active := coalesce((p_payload->>'active')::boolean, v_location.active);

  if not v_active and v_location.active and (
    select count(*) from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id
      and active_location.active = true
  ) <= 1 then
    raise exception using errcode = '22023', message = 'LAST_ACTIVE_LOCATION_REQUIRED';
  end if;

  if pg_catalog.length(v_name) not between 1 and 120
    or v_slug !~ '^[a-z0-9-]{1,120}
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;


-- Replace all permissive SELECT policies on the catalog tables so no
-- legacy tenant-wide or public USING (true) policy can bypass location scope.
do $policy_cleanup$
declare
  existing_policy record;
begin
  for existing_policy in
    select tablename, policyname
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename in ('professionals', 'services')
      and cmd = 'SELECT'
      and permissive = 'PERMISSIVE'
  loop
    execute pg_catalog.format(
      'drop policy if exists %I on public.%I',
      existing_policy.policyname,
      existing_policy.tablename
    );
  end loop;
end
$policy_cleanup$;

-- Canonical professionals/services remain organization-level entities, but
-- managers only read the identities assigned to locations they can access.
create policy professionals_location_read
on public.professionals for select to authenticated
using (
  private.has_barbershop_permission(
    barbershop_id,
    array['team','manage_professionals','team_management','manage_team','professionals']::text[]
  )
  or exists (
    select 1
    from public.professional_locations as assignment
    where assignment.barbershop_id = professionals.barbershop_id
      and assignment.professional_id = professionals.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['team','manage_professionals','team_management','manage_team','professionals','agenda','appointments']::text[]
      )
  )
);

drop policy if exists "Permitir leitura de serviços da barbearia" on public.services;
drop policy if exists "Serviços públicos visíveis para todos" on public.services;
create policy services_location_read
on public.services for select to authenticated
using (
  private.has_barbershop_permission(barbershop_id, array['services']::text[])
  or exists (
    select 1
    from public.location_services as assignment
    where assignment.barbershop_id = services.barbershop_id
      and assignment.service_id = services.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['services','agenda','appointments']::text[]
      )
  )
);

-- Public booking may read only active services of a live shop with online
-- bookings enabled. When locations exist, a service must be published at an
-- active, public, booking-enabled location; legacy shops without locations
-- retain the old public catalogue behavior.
create policy services_public_booking_read
on public.services for select to public
using (
  services.is_active = true
  and exists (
    select 1
    from public.shops as shop
    where shop.barbershop_id = services.barbershop_id
      and shop.slug is not null
      and (
        not exists (
          select 1 from public.locations as any_location
          where any_location.parent_barbershop_id = services.barbershop_id
            and any_location.active = true
        )
        or exists (
          select 1
          from public.location_services as assignment
          join public.locations as location
            on location.id = assignment.location_id
           and location.parent_barbershop_id = assignment.barbershop_id
          where assignment.barbershop_id = services.barbershop_id
            and assignment.service_id = services.id
            and assignment.active = true
            and location.active = true
            and location.public_visibility = true
            and location.booking_enabled = true
        )
      )
  )
);

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    appointments.location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.service_id = appointments.service_id
        and assignment.active = true
    )
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    appointments.location_id is null
    or appointments.professional_id is null
    or exists (
      select 1
      from public.professional_locations as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.professional_id = appointments.professional_id
        and assignment.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    appointments.location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.service_id = appointments.service_id
        and assignment.active = true
    )
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    appointments.location_id is null
    or appointments.professional_id is null
    or exists (
      select 1
      from public.professional_locations as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.professional_id = appointments.professional_id
        and assignment.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
    not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'phone' and p_payload->>'phone' is not null
    and pg_catalog.length(p_payload->>'phone') > 40 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PHONE';
  end if;

  if p_payload ? 'address' and p_payload->>'address' is not null
    and pg_catalog.length(p_payload->>'address') > 500 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_ADDRESS';
  end if;

  v_plan := pg_catalog.lower(public.get_effective_billing_plan_for_barbershop(p_parent_barbershop_id));
  if v_plan <> 'enterprise' then
    raise exception using errcode = '42501', message = 'ENTERPRISE_LOCATION_PLAN_REQUIRED';
  end if;

  -- Serialize branch creation and default-location changes at organization scope.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  if v_is_default then
    update public.locations
    set is_default = false
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true;
  end if;

  insert into public.locations (
    parent_barbershop_id,
    name,
    slug,
    phone,
    address,
    timezone,
    weekly_schedule,
    opening_time,
    closing_time,
    lunch_start,
    lunch_end,
    closed_days,
    minimum_booking_notice_minutes,
    auto_confirm_bookings,
    auto_confirm_manual_bookings,
    mbway_enabled,
    mbway_phone,
    public_visibility,
    booking_enabled,
    is_default,
    active
  ) values (
    p_parent_barbershop_id,
    v_name,
    v_slug,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), ''),
    v_timezone,
    v_weekly_schedule,
    nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,
    nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),
    v_is_default,
    true
  )
  returning * into v_location;

  return v_location;
end;
$function$;

revoke all on function public.create_location_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb) to service_role;
comment on function public.create_location_atomic(uuid, jsonb) is
  'Enterprise-only tenant-scoped location creation with serialized default handling and catalog assignment triggers.';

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
      and location.id is distinct from new.id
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;


create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer,
      v_location.minimum_booking_notice_minutes, 0) not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'is_default' and coalesce((p_payload->>'is_default')::boolean, false) then
    if not v_active then
      raise exception using errcode = '22023', message = 'INACTIVE_LOCATION_CANNOT_BE_DEFAULT';
    end if;
    update public.locations
    set is_default = false,
        updated_at = pg_catalog.now()
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true
      and id <> p_location_id;
  end if;

  if not v_active and v_location.active and v_location.is_default then
    update public.locations
    set is_default = false
    where id = p_location_id
      and parent_barbershop_id = p_parent_barbershop_id;
  end if;

  update public.locations as location
  set
    name = v_name,
    slug = v_slug,
    phone = case when p_payload ? 'phone' then nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), '') else location.phone end,
    address = case when p_payload ? 'address' then nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), '') else location.address end,
    timezone = v_timezone,
    weekly_schedule = v_weekly_schedule,
    opening_time = case when p_payload ? 'opening_time' then nullif(p_payload->>'opening_time', '')::time else location.opening_time end,
    closing_time = case when p_payload ? 'closing_time' then nullif(p_payload->>'closing_time', '')::time else location.closing_time end,
    lunch_start = case when p_payload ? 'lunch_start' then nullif(p_payload->>'lunch_start', '')::time else location.lunch_start end,
    lunch_end = case when p_payload ? 'lunch_end' then nullif(p_payload->>'lunch_end', '')::time else location.lunch_end end,
    closed_days = case when p_payload ? 'closed_days' then nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), '') else location.closed_days end,
    minimum_booking_notice_minutes = coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, location.minimum_booking_notice_minutes, 0),
    auto_confirm_bookings = case when p_payload ? 'auto_confirm_bookings' then (p_payload->>'auto_confirm_bookings')::boolean else location.auto_confirm_bookings end,
    auto_confirm_manual_bookings = case when p_payload ? 'auto_confirm_manual_bookings' then (p_payload->>'auto_confirm_manual_bookings')::boolean else location.auto_confirm_manual_bookings end,
    mbway_enabled = case when p_payload ? 'mbway_enabled' then (p_payload->>'mbway_enabled')::boolean else location.mbway_enabled end,
    mbway_phone = case when p_payload ? 'mbway_phone' then nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), '') else location.mbway_phone end,
    public_visibility = case when p_payload ? 'public_visibility' then (p_payload->>'public_visibility')::boolean else location.public_visibility end,
    booking_enabled = case when p_payload ? 'booking_enabled' then (p_payload->>'booking_enabled')::boolean else location.booking_enabled end,
    is_default = case when p_payload ? 'is_default' then (p_payload->>'is_default')::boolean else location.is_default end,
    active = v_active,
    updated_at = pg_catalog.now()
  where location.id = p_location_id
    and location.parent_barbershop_id = p_parent_barbershop_id
  returning * into v_location;

  if not exists (
    select 1 from public.locations as location
    where location.parent_barbershop_id = p_parent_barbershop_id
      and location.active = true
      and location.is_default = true
  ) then
    update public.locations as location
    set is_default = true,
        updated_at = pg_catalog.now()
    where location.id = (
      select candidate.id
      from public.locations as candidate
      where candidate.parent_barbershop_id = p_parent_barbershop_id
        and candidate.active = true
      order by candidate.created_at asc, candidate.id asc
      limit 1
    )
    returning * into v_location;
  end if;

  return v_location;
end;
$function$;

revoke all on function public.update_location_atomic(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.update_location_atomic(uuid, uuid, jsonb) to service_role;
comment on function public.update_location_atomic(uuid, uuid, jsonb) is
  'Enterprise location update/archive with serialized default handling; never physically deletes location history.';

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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
    not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'phone' and p_payload->>'phone' is not null
    and pg_catalog.length(p_payload->>'phone') > 40 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PHONE';
  end if;

  if p_payload ? 'address' and p_payload->>'address' is not null
    and pg_catalog.length(p_payload->>'address') > 500 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_ADDRESS';
  end if;

  v_plan := pg_catalog.lower(public.get_effective_billing_plan_for_barbershop(p_parent_barbershop_id));
  if v_plan <> 'enterprise' then
    raise exception using errcode = '42501', message = 'ENTERPRISE_LOCATION_PLAN_REQUIRED';
  end if;

  -- Serialize branch creation and default-location changes at organization scope.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  if v_is_default then
    update public.locations
    set is_default = false
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true;
  end if;

  insert into public.locations (
    parent_barbershop_id,
    name,
    slug,
    phone,
    address,
    timezone,
    weekly_schedule,
    opening_time,
    closing_time,
    lunch_start,
    lunch_end,
    closed_days,
    minimum_booking_notice_minutes,
    auto_confirm_bookings,
    auto_confirm_manual_bookings,
    mbway_enabled,
    mbway_phone,
    public_visibility,
    booking_enabled,
    is_default,
    active
  ) values (
    p_parent_barbershop_id,
    v_name,
    v_slug,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), ''),
    v_timezone,
    v_weekly_schedule,
    nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,
    nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),
    v_is_default,
    true
  )
  returning * into v_location;

  return v_location;
end;
$function$;

revoke all on function public.create_location_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb) to service_role;
comment on function public.create_location_atomic(uuid, jsonb) is
  'Enterprise-only tenant-scoped location creation with serialized default handling and catalog assignment triggers.';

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
      and location.id is distinct from new.id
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;


create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;

    or not exists (select 1 from pg_catalog.pg_timezone_names as timezone where timezone.name = v_timezone) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;
  if v_weekly_schedule is not null and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;
  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0) not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_MINIMUM_BOOKING_NOTICE';
  end if;
  if not exists (select 1 from public.barbershops as barbershop where barbershop.id = p_parent_barbershop_id) then
    raise exception using errcode = 'P0002', message = 'BARBERSHOP_NOT_FOUND';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0));
  if not v_is_default and not exists (
    select 1 from public.locations as location
    where location.parent_barbershop_id = p_parent_barbershop_id and location.active = true and location.is_default = true
  ) then v_is_default := true; end if;
  if v_is_default then
    update public.locations set is_default = false, updated_at = pg_catalog.now()
    where parent_barbershop_id = p_parent_barbershop_id and active = true and is_default = true;
  end if;
  insert into public.locations (
    parent_barbershop_id,name,slug,phone,address,timezone,weekly_schedule,
    opening_time,closing_time,lunch_start,lunch_end,closed_days,
    minimum_booking_notice_minutes,auto_confirm_bookings,auto_confirm_manual_bookings,
    mbway_enabled,mbway_phone,public_visibility,booking_enabled,is_default,active
  ) values (
    p_parent_barbershop_id,v_name,v_slug,
    nullif(pg_catalog.btrim(p_payload->>'phone'), ''),nullif(pg_catalog.btrim(p_payload->>'address'), ''),
    v_timezone,v_weekly_schedule,nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,nullif(p_payload->>'closed_days', ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(p_payload->>'mbway_phone'), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),v_is_default,true
  ) returning * into v_location;
  return v_location;
end;
$function$;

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
      and location.id is distinct from new.id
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
before insert or update of active, timezone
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;



create or replace function private.promote_default_location_after_deactivation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.active = true and new.active = false and old.is_default = true then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.parent_barbershop_id::text, 0)
    );

    if not exists (
      select 1
      from public.locations as location
      where location.parent_barbershop_id = new.parent_barbershop_id
        and location.active = true
        and location.is_default = true
    ) then
      update public.locations as location
      set is_default = true,
          updated_at = pg_catalog.now()
      where location.id = (
        select candidate.id
        from public.locations as candidate
        where candidate.parent_barbershop_id = new.parent_barbershop_id
          and candidate.active = true
        order by candidate.created_at asc, candidate.id asc
        limit 1
      );
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists locations_promote_default_after_deactivation on public.locations;
create trigger locations_promote_default_after_deactivation
after update of active
on public.locations
for each row execute function private.promote_default_location_after_deactivation();


create or replace function private.backfill_legacy_schedule_to_default_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.active = true and new.is_default = true then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.parent_barbershop_id::text, 0)
    );

    update public.appointments
    set location_id = new.id
    where barbershop_id = new.parent_barbershop_id
      and location_id is null;

    update public.schedule_blocks
    set location_id = new.id
    where barbershop_id = new.parent_barbershop_id
      and location_id is null;
  end if;
  return new;
end;
$function$;

drop trigger if exists locations_backfill_legacy_schedule on public.locations;
create trigger locations_backfill_legacy_schedule
after insert or update of is_default, active
on public.locations
for each row execute function private.backfill_legacy_schedule_to_default_location();

create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
        or new.professional_id is null
        or a.professional_id is null
        or a.professional_id = new.professional_id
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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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

create or replace function public.update_location_atomic(
  p_parent_barbershop_id uuid,
  p_location_id uuid,
  p_payload jsonb
)
returns public.locations
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_location public.locations;
  v_name text;
  v_slug text;
  v_timezone text;
  v_weekly_schedule jsonb;
  v_active boolean;
begin
  if p_parent_barbershop_id is null or p_location_id is null
    or p_payload is null
    or pg_catalog.jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PAYLOAD';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  select * into v_location
  from public.locations as location
  where location.id = p_location_id
    and location.parent_barbershop_id = p_parent_barbershop_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'LOCATION_NOT_FOUND';
  end if;

  v_name := case
    when p_payload ? 'name' then pg_catalog.btrim(coalesce(p_payload->>'name', ''))
    else v_location.name
  end;
  v_slug := case
    when p_payload ? 'slug' then pg_catalog.lower(pg_catalog.btrim(coalesce(p_payload->>'slug', '')))
    else v_location.slug
  end;
  v_timezone := coalesce(
    nullif(pg_catalog.btrim(p_payload->>'timezone'), ''),
    v_location.timezone,
    'Europe/Lisbon'
  );
  v_weekly_schedule := case
    when p_payload ? 'weekly_schedule' then p_payload->'weekly_schedule'
    else v_location.weekly_schedule
  end;
  v_active := coalesce((p_payload->>'active')::boolean, v_location.active);

  if not v_active and v_location.active and (
    select count(*) from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id
      and active_location.active = true
  ) <= 1 then
    raise exception using errcode = '22023', message = 'LAST_ACTIVE_LOCATION_REQUIRED';
  end if;

  if pg_catalog.length(v_name) not between 1 and 120
    or v_slug !~ '^[a-z0-9-]{1,120}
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;


-- Replace all permissive SELECT policies on the catalog tables so no
-- legacy tenant-wide or public USING (true) policy can bypass location scope.
do $policy_cleanup$
declare
  existing_policy record;
begin
  for existing_policy in
    select tablename, policyname
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename in ('professionals', 'services')
      and cmd = 'SELECT'
      and permissive = 'PERMISSIVE'
  loop
    execute pg_catalog.format(
      'drop policy if exists %I on public.%I',
      existing_policy.policyname,
      existing_policy.tablename
    );
  end loop;
end
$policy_cleanup$;

-- Canonical professionals/services remain organization-level entities, but
-- managers only read the identities assigned to locations they can access.
create policy professionals_location_read
on public.professionals for select to authenticated
using (
  private.has_barbershop_permission(
    barbershop_id,
    array['team','manage_professionals','team_management','manage_team','professionals']::text[]
  )
  or exists (
    select 1
    from public.professional_locations as assignment
    where assignment.barbershop_id = professionals.barbershop_id
      and assignment.professional_id = professionals.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['team','manage_professionals','team_management','manage_team','professionals','agenda','appointments']::text[]
      )
  )
);

drop policy if exists "Permitir leitura de serviços da barbearia" on public.services;
drop policy if exists "Serviços públicos visíveis para todos" on public.services;
create policy services_location_read
on public.services for select to authenticated
using (
  private.has_barbershop_permission(barbershop_id, array['services']::text[])
  or exists (
    select 1
    from public.location_services as assignment
    where assignment.barbershop_id = services.barbershop_id
      and assignment.service_id = services.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['services','agenda','appointments']::text[]
      )
  )
);

-- Public booking may read only active services of a live shop with online
-- bookings enabled. When locations exist, a service must be published at an
-- active, public, booking-enabled location; legacy shops without locations
-- retain the old public catalogue behavior.
create policy services_public_booking_read
on public.services for select to public
using (
  services.is_active = true
  and exists (
    select 1
    from public.shops as shop
    where shop.barbershop_id = services.barbershop_id
      and shop.slug is not null
      and (
        not exists (
          select 1 from public.locations as any_location
          where any_location.parent_barbershop_id = services.barbershop_id
            and any_location.active = true
        )
        or exists (
          select 1
          from public.location_services as assignment
          join public.locations as location
            on location.id = assignment.location_id
           and location.parent_barbershop_id = assignment.barbershop_id
          where assignment.barbershop_id = services.barbershop_id
            and assignment.service_id = services.id
            and assignment.active = true
            and location.active = true
            and location.public_visibility = true
            and location.booking_enabled = true
        )
      )
  )
);

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    appointments.location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.service_id = appointments.service_id
        and assignment.active = true
    )
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    appointments.location_id is null
    or appointments.professional_id is null
    or exists (
      select 1
      from public.professional_locations as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.professional_id = appointments.professional_id
        and assignment.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    appointments.location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.service_id = appointments.service_id
        and assignment.active = true
    )
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    appointments.location_id is null
    or appointments.professional_id is null
    or exists (
      select 1
      from public.professional_locations as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.professional_id = appointments.professional_id
        and assignment.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
    not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'phone' and p_payload->>'phone' is not null
    and pg_catalog.length(p_payload->>'phone') > 40 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PHONE';
  end if;

  if p_payload ? 'address' and p_payload->>'address' is not null
    and pg_catalog.length(p_payload->>'address') > 500 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_ADDRESS';
  end if;

  v_plan := pg_catalog.lower(public.get_effective_billing_plan_for_barbershop(p_parent_barbershop_id));
  if v_plan <> 'enterprise' then
    raise exception using errcode = '42501', message = 'ENTERPRISE_LOCATION_PLAN_REQUIRED';
  end if;

  -- Serialize branch creation and default-location changes at organization scope.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  if v_is_default then
    update public.locations
    set is_default = false
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true;
  end if;

  insert into public.locations (
    parent_barbershop_id,
    name,
    slug,
    phone,
    address,
    timezone,
    weekly_schedule,
    opening_time,
    closing_time,
    lunch_start,
    lunch_end,
    closed_days,
    minimum_booking_notice_minutes,
    auto_confirm_bookings,
    auto_confirm_manual_bookings,
    mbway_enabled,
    mbway_phone,
    public_visibility,
    booking_enabled,
    is_default,
    active
  ) values (
    p_parent_barbershop_id,
    v_name,
    v_slug,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), ''),
    v_timezone,
    v_weekly_schedule,
    nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,
    nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),
    v_is_default,
    true
  )
  returning * into v_location;

  return v_location;
end;
$function$;

revoke all on function public.create_location_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb) to service_role;
comment on function public.create_location_atomic(uuid, jsonb) is
  'Enterprise-only tenant-scoped location creation with serialized default handling and catalog assignment triggers.';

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
      and location.id is distinct from new.id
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;


create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer,
      v_location.minimum_booking_notice_minutes, 0) not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'is_default' and coalesce((p_payload->>'is_default')::boolean, false) then
    if not v_active then
      raise exception using errcode = '22023', message = 'INACTIVE_LOCATION_CANNOT_BE_DEFAULT';
    end if;
    update public.locations
    set is_default = false,
        updated_at = pg_catalog.now()
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true
      and id <> p_location_id;
  end if;

  if not v_active and v_location.active and v_location.is_default then
    update public.locations
    set is_default = false
    where id = p_location_id
      and parent_barbershop_id = p_parent_barbershop_id;
  end if;

  update public.locations as location
  set
    name = v_name,
    slug = v_slug,
    phone = case when p_payload ? 'phone' then nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), '') else location.phone end,
    address = case when p_payload ? 'address' then nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), '') else location.address end,
    timezone = v_timezone,
    weekly_schedule = v_weekly_schedule,
    opening_time = case when p_payload ? 'opening_time' then nullif(p_payload->>'opening_time', '')::time else location.opening_time end,
    closing_time = case when p_payload ? 'closing_time' then nullif(p_payload->>'closing_time', '')::time else location.closing_time end,
    lunch_start = case when p_payload ? 'lunch_start' then nullif(p_payload->>'lunch_start', '')::time else location.lunch_start end,
    lunch_end = case when p_payload ? 'lunch_end' then nullif(p_payload->>'lunch_end', '')::time else location.lunch_end end,
    closed_days = case when p_payload ? 'closed_days' then nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), '') else location.closed_days end,
    minimum_booking_notice_minutes = coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, location.minimum_booking_notice_minutes, 0),
    auto_confirm_bookings = case when p_payload ? 'auto_confirm_bookings' then (p_payload->>'auto_confirm_bookings')::boolean else location.auto_confirm_bookings end,
    auto_confirm_manual_bookings = case when p_payload ? 'auto_confirm_manual_bookings' then (p_payload->>'auto_confirm_manual_bookings')::boolean else location.auto_confirm_manual_bookings end,
    mbway_enabled = case when p_payload ? 'mbway_enabled' then (p_payload->>'mbway_enabled')::boolean else location.mbway_enabled end,
    mbway_phone = case when p_payload ? 'mbway_phone' then nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), '') else location.mbway_phone end,
    public_visibility = case when p_payload ? 'public_visibility' then (p_payload->>'public_visibility')::boolean else location.public_visibility end,
    booking_enabled = case when p_payload ? 'booking_enabled' then (p_payload->>'booking_enabled')::boolean else location.booking_enabled end,
    is_default = case when p_payload ? 'is_default' then (p_payload->>'is_default')::boolean else location.is_default end,
    active = v_active,
    updated_at = pg_catalog.now()
  where location.id = p_location_id
    and location.parent_barbershop_id = p_parent_barbershop_id
  returning * into v_location;

  if not exists (
    select 1 from public.locations as location
    where location.parent_barbershop_id = p_parent_barbershop_id
      and location.active = true
      and location.is_default = true
  ) then
    update public.locations as location
    set is_default = true,
        updated_at = pg_catalog.now()
    where location.id = (
      select candidate.id
      from public.locations as candidate
      where candidate.parent_barbershop_id = p_parent_barbershop_id
        and candidate.active = true
      order by candidate.created_at asc, candidate.id asc
      limit 1
    )
    returning * into v_location;
  end if;

  return v_location;
end;
$function$;

revoke all on function public.update_location_atomic(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.update_location_atomic(uuid, uuid, jsonb) to service_role;
comment on function public.update_location_atomic(uuid, uuid, jsonb) is
  'Enterprise location update/archive with serialized default handling; never physically deletes location history.';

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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
    not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'phone' and p_payload->>'phone' is not null
    and pg_catalog.length(p_payload->>'phone') > 40 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PHONE';
  end if;

  if p_payload ? 'address' and p_payload->>'address' is not null
    and pg_catalog.length(p_payload->>'address') > 500 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_ADDRESS';
  end if;

  v_plan := pg_catalog.lower(public.get_effective_billing_plan_for_barbershop(p_parent_barbershop_id));
  if v_plan <> 'enterprise' then
    raise exception using errcode = '42501', message = 'ENTERPRISE_LOCATION_PLAN_REQUIRED';
  end if;

  -- Serialize branch creation and default-location changes at organization scope.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  if v_is_default then
    update public.locations
    set is_default = false
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true;
  end if;

  insert into public.locations (
    parent_barbershop_id,
    name,
    slug,
    phone,
    address,
    timezone,
    weekly_schedule,
    opening_time,
    closing_time,
    lunch_start,
    lunch_end,
    closed_days,
    minimum_booking_notice_minutes,
    auto_confirm_bookings,
    auto_confirm_manual_bookings,
    mbway_enabled,
    mbway_phone,
    public_visibility,
    booking_enabled,
    is_default,
    active
  ) values (
    p_parent_barbershop_id,
    v_name,
    v_slug,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), ''),
    v_timezone,
    v_weekly_schedule,
    nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,
    nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),
    v_is_default,
    true
  )
  returning * into v_location;

  return v_location;
end;
$function$;

revoke all on function public.create_location_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb) to service_role;
comment on function public.create_location_atomic(uuid, jsonb) is
  'Enterprise-only tenant-scoped location creation with serialized default handling and catalog assignment triggers.';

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
      and location.id is distinct from new.id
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;


create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;

    or not exists (select 1 from pg_catalog.pg_timezone_names as timezone where timezone.name = v_timezone) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;
  if v_weekly_schedule is not null and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;
  if p_payload ? 'minimum_booking_notice_minutes'
    and coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0) not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_MINIMUM_BOOKING_NOTICE';
  end if;
  if not v_active and v_location.active and (
    select count(*) from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id and active_location.active = true
  ) <= 1 then
    raise exception using errcode = '22023', message = 'LAST_ACTIVE_LOCATION_REQUIRED';
  end if;
  v_is_default := coalesce((p_payload->>'is_default')::boolean, v_location.is_default);
  if not v_active and v_is_default then
    select active_location.id into v_promote_id from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id
      and active_location.active = true and active_location.id <> p_location_id
    order by active_location.created_at asc, active_location.id asc limit 1;
    v_is_default := false;
    if v_promote_id is not null then
      update public.locations set is_default = true, updated_at = pg_catalog.now()
      where id = v_promote_id and parent_barbershop_id = p_parent_barbershop_id;
    end if;
  elsif v_active and v_is_default then
    update public.locations set is_default = false, updated_at = pg_catalog.now()
    where parent_barbershop_id = p_parent_barbershop_id and id <> p_location_id and active = true and is_default = true;
  elsif v_active and not exists (
    select 1 from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id
      and active_location.active = true and active_location.is_default = true and active_location.id <> p_location_id
  ) then
    v_is_default := true;
  end if;
  update public.locations set
    name = v_name, slug = v_slug,
    phone = case when p_payload ? 'phone' then nullif(pg_catalog.btrim(p_payload->>'phone'), '') else v_location.phone end,
    address = case when p_payload ? 'address' then nullif(pg_catalog.btrim(p_payload->>'address'), '') else v_location.address end,
    timezone = v_timezone, weekly_schedule = v_weekly_schedule,
    opening_time = case when p_payload ? 'opening_time' then nullif(p_payload->>'opening_time', '')::time else v_location.opening_time end,
    closing_time = case when p_payload ? 'closing_time' then nullif(p_payload->>'closing_time', '')::time else v_location.closing_time end,
    lunch_start = case when p_payload ? 'lunch_start' then nullif(p_payload->>'lunch_start', '')::time else v_location.lunch_start end,
    lunch_end = case when p_payload ? 'lunch_end' then nullif(p_payload->>'lunch_end', '')::time else v_location.lunch_end end,
    closed_days = case when p_payload ? 'closed_days' then nullif(p_payload->>'closed_days', '') else v_location.closed_days end,
    minimum_booking_notice_minutes = case when p_payload ? 'minimum_booking_notice_minutes' then coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0) else v_location.minimum_booking_notice_minutes end,
    auto_confirm_bookings = case when p_payload ? 'auto_confirm_bookings' then (p_payload->>'auto_confirm_bookings')::boolean else v_location.auto_confirm_bookings end,
    auto_confirm_manual_bookings = case when p_payload ? 'auto_confirm_manual_bookings' then (p_payload->>'auto_confirm_manual_bookings')::boolean else v_location.auto_confirm_manual_bookings end,
    mbway_enabled = case when p_payload ? 'mbway_enabled' then (p_payload->>'mbway_enabled')::boolean else v_location.mbway_enabled end,
    mbway_phone = case when p_payload ? 'mbway_phone' then nullif(pg_catalog.btrim(p_payload->>'mbway_phone'), '') else v_location.mbway_phone end,
    public_visibility = case when p_payload ? 'public_visibility' then (p_payload->>'public_visibility')::boolean else v_location.public_visibility end,
    booking_enabled = case when p_payload ? 'booking_enabled' then (p_payload->>'booking_enabled')::boolean else v_location.booking_enabled end,
    is_default = v_is_default, active = v_active, updated_at = pg_catalog.now()
  where id = p_location_id and parent_barbershop_id = p_parent_barbershop_id
  returning * into v_location;
  return v_location;
end;
$function$;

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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;


-- Replace all permissive SELECT policies on the catalog tables so no
-- legacy tenant-wide or public USING (true) policy can bypass location scope.
do $policy_cleanup$
declare
  existing_policy record;
begin
  for existing_policy in
    select tablename, policyname
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename in ('professionals', 'services')
      and cmd = 'SELECT'
      and permissive = 'PERMISSIVE'
  loop
    execute pg_catalog.format(
      'drop policy if exists %I on public.%I',
      existing_policy.policyname,
      existing_policy.tablename
    );
  end loop;
end
$policy_cleanup$;

-- Canonical professionals/services remain organization-level entities, but
-- managers only read the identities assigned to locations they can access.
create policy professionals_location_read
on public.professionals for select to authenticated
using (
  private.has_barbershop_permission(
    barbershop_id,
    array['team','manage_professionals','team_management','manage_team','professionals']::text[]
  )
  or exists (
    select 1
    from public.professional_locations as assignment
    where assignment.barbershop_id = professionals.barbershop_id
      and assignment.professional_id = professionals.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['team','manage_professionals','team_management','manage_team','professionals','agenda','appointments']::text[]
      )
  )
);

drop policy if exists "Permitir leitura de serviços da barbearia" on public.services;
drop policy if exists "Serviços públicos visíveis para todos" on public.services;
create policy services_location_read
on public.services for select to authenticated
using (
  private.has_barbershop_permission(barbershop_id, array['services']::text[])
  or exists (
    select 1
    from public.location_services as assignment
    where assignment.barbershop_id = services.barbershop_id
      and assignment.service_id = services.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['services','agenda','appointments']::text[]
      )
  )
);

-- Public booking may read only active services of a live shop with online
-- bookings enabled. When locations exist, a service must be published at an
-- active, public, booking-enabled location; legacy shops without locations
-- retain the old public catalogue behavior.
create policy services_public_booking_read
on public.services for select to public
using (
  services.is_active = true
  and exists (
    select 1
    from public.shops as shop
    where shop.barbershop_id = services.barbershop_id
      and shop.slug is not null
      and (
        not exists (
          select 1 from public.locations as any_location
          where any_location.parent_barbershop_id = services.barbershop_id
            and any_location.active = true
        )
        or exists (
          select 1
          from public.location_services as assignment
          join public.locations as location
            on location.id = assignment.location_id
           and location.parent_barbershop_id = assignment.barbershop_id
          where assignment.barbershop_id = services.barbershop_id
            and assignment.service_id = services.id
            and assignment.active = true
            and location.active = true
            and location.public_visibility = true
            and location.booking_enabled = true
        )
      )
  )
);

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    appointments.location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.service_id = appointments.service_id
        and assignment.active = true
    )
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    appointments.location_id is null
    or appointments.professional_id is null
    or exists (
      select 1
      from public.professional_locations as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.professional_id = appointments.professional_id
        and assignment.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    appointments.location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.service_id = appointments.service_id
        and assignment.active = true
    )
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    appointments.location_id is null
    or appointments.professional_id is null
    or exists (
      select 1
      from public.professional_locations as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.professional_id = appointments.professional_id
        and assignment.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
    not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'phone' and p_payload->>'phone' is not null
    and pg_catalog.length(p_payload->>'phone') > 40 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PHONE';
  end if;

  if p_payload ? 'address' and p_payload->>'address' is not null
    and pg_catalog.length(p_payload->>'address') > 500 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_ADDRESS';
  end if;

  v_plan := pg_catalog.lower(public.get_effective_billing_plan_for_barbershop(p_parent_barbershop_id));
  if v_plan <> 'enterprise' then
    raise exception using errcode = '42501', message = 'ENTERPRISE_LOCATION_PLAN_REQUIRED';
  end if;

  -- Serialize branch creation and default-location changes at organization scope.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  if v_is_default then
    update public.locations
    set is_default = false
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true;
  end if;

  insert into public.locations (
    parent_barbershop_id,
    name,
    slug,
    phone,
    address,
    timezone,
    weekly_schedule,
    opening_time,
    closing_time,
    lunch_start,
    lunch_end,
    closed_days,
    minimum_booking_notice_minutes,
    auto_confirm_bookings,
    auto_confirm_manual_bookings,
    mbway_enabled,
    mbway_phone,
    public_visibility,
    booking_enabled,
    is_default,
    active
  ) values (
    p_parent_barbershop_id,
    v_name,
    v_slug,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), ''),
    v_timezone,
    v_weekly_schedule,
    nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,
    nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),
    v_is_default,
    true
  )
  returning * into v_location;

  return v_location;
end;
$function$;

revoke all on function public.create_location_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb) to service_role;
comment on function public.create_location_atomic(uuid, jsonb) is
  'Enterprise-only tenant-scoped location creation with serialized default handling and catalog assignment triggers.';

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
      and location.id is distinct from new.id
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;


create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer,
      v_location.minimum_booking_notice_minutes, 0) not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'is_default' and coalesce((p_payload->>'is_default')::boolean, false) then
    if not v_active then
      raise exception using errcode = '22023', message = 'INACTIVE_LOCATION_CANNOT_BE_DEFAULT';
    end if;
    update public.locations
    set is_default = false,
        updated_at = pg_catalog.now()
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true
      and id <> p_location_id;
  end if;

  if not v_active and v_location.active and v_location.is_default then
    update public.locations
    set is_default = false
    where id = p_location_id
      and parent_barbershop_id = p_parent_barbershop_id;
  end if;

  update public.locations as location
  set
    name = v_name,
    slug = v_slug,
    phone = case when p_payload ? 'phone' then nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), '') else location.phone end,
    address = case when p_payload ? 'address' then nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), '') else location.address end,
    timezone = v_timezone,
    weekly_schedule = v_weekly_schedule,
    opening_time = case when p_payload ? 'opening_time' then nullif(p_payload->>'opening_time', '')::time else location.opening_time end,
    closing_time = case when p_payload ? 'closing_time' then nullif(p_payload->>'closing_time', '')::time else location.closing_time end,
    lunch_start = case when p_payload ? 'lunch_start' then nullif(p_payload->>'lunch_start', '')::time else location.lunch_start end,
    lunch_end = case when p_payload ? 'lunch_end' then nullif(p_payload->>'lunch_end', '')::time else location.lunch_end end,
    closed_days = case when p_payload ? 'closed_days' then nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), '') else location.closed_days end,
    minimum_booking_notice_minutes = coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, location.minimum_booking_notice_minutes, 0),
    auto_confirm_bookings = case when p_payload ? 'auto_confirm_bookings' then (p_payload->>'auto_confirm_bookings')::boolean else location.auto_confirm_bookings end,
    auto_confirm_manual_bookings = case when p_payload ? 'auto_confirm_manual_bookings' then (p_payload->>'auto_confirm_manual_bookings')::boolean else location.auto_confirm_manual_bookings end,
    mbway_enabled = case when p_payload ? 'mbway_enabled' then (p_payload->>'mbway_enabled')::boolean else location.mbway_enabled end,
    mbway_phone = case when p_payload ? 'mbway_phone' then nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), '') else location.mbway_phone end,
    public_visibility = case when p_payload ? 'public_visibility' then (p_payload->>'public_visibility')::boolean else location.public_visibility end,
    booking_enabled = case when p_payload ? 'booking_enabled' then (p_payload->>'booking_enabled')::boolean else location.booking_enabled end,
    is_default = case when p_payload ? 'is_default' then (p_payload->>'is_default')::boolean else location.is_default end,
    active = v_active,
    updated_at = pg_catalog.now()
  where location.id = p_location_id
    and location.parent_barbershop_id = p_parent_barbershop_id
  returning * into v_location;

  if not exists (
    select 1 from public.locations as location
    where location.parent_barbershop_id = p_parent_barbershop_id
      and location.active = true
      and location.is_default = true
  ) then
    update public.locations as location
    set is_default = true,
        updated_at = pg_catalog.now()
    where location.id = (
      select candidate.id
      from public.locations as candidate
      where candidate.parent_barbershop_id = p_parent_barbershop_id
        and candidate.active = true
      order by candidate.created_at asc, candidate.id asc
      limit 1
    )
    returning * into v_location;
  end if;

  return v_location;
end;
$function$;

revoke all on function public.update_location_atomic(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.update_location_atomic(uuid, uuid, jsonb) to service_role;
comment on function public.update_location_atomic(uuid, uuid, jsonb) is
  'Enterprise location update/archive with serialized default handling; never physically deletes location history.';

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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
    not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'phone' and p_payload->>'phone' is not null
    and pg_catalog.length(p_payload->>'phone') > 40 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PHONE';
  end if;

  if p_payload ? 'address' and p_payload->>'address' is not null
    and pg_catalog.length(p_payload->>'address') > 500 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_ADDRESS';
  end if;

  v_plan := pg_catalog.lower(public.get_effective_billing_plan_for_barbershop(p_parent_barbershop_id));
  if v_plan <> 'enterprise' then
    raise exception using errcode = '42501', message = 'ENTERPRISE_LOCATION_PLAN_REQUIRED';
  end if;

  -- Serialize branch creation and default-location changes at organization scope.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  if v_is_default then
    update public.locations
    set is_default = false
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true;
  end if;

  insert into public.locations (
    parent_barbershop_id,
    name,
    slug,
    phone,
    address,
    timezone,
    weekly_schedule,
    opening_time,
    closing_time,
    lunch_start,
    lunch_end,
    closed_days,
    minimum_booking_notice_minutes,
    auto_confirm_bookings,
    auto_confirm_manual_bookings,
    mbway_enabled,
    mbway_phone,
    public_visibility,
    booking_enabled,
    is_default,
    active
  ) values (
    p_parent_barbershop_id,
    v_name,
    v_slug,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), ''),
    v_timezone,
    v_weekly_schedule,
    nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,
    nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),
    v_is_default,
    true
  )
  returning * into v_location;

  return v_location;
end;
$function$;

revoke all on function public.create_location_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb) to service_role;
comment on function public.create_location_atomic(uuid, jsonb) is
  'Enterprise-only tenant-scoped location creation with serialized default handling and catalog assignment triggers.';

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
      and location.id is distinct from new.id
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;


create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;

    or not exists (select 1 from pg_catalog.pg_timezone_names as timezone where timezone.name = v_timezone) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;
  if v_weekly_schedule is not null and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;
  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0) not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_MINIMUM_BOOKING_NOTICE';
  end if;
  if not exists (select 1 from public.barbershops as barbershop where barbershop.id = p_parent_barbershop_id) then
    raise exception using errcode = 'P0002', message = 'BARBERSHOP_NOT_FOUND';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0));
  if not v_is_default and not exists (
    select 1 from public.locations as location
    where location.parent_barbershop_id = p_parent_barbershop_id and location.active = true and location.is_default = true
  ) then v_is_default := true; end if;
  if v_is_default then
    update public.locations set is_default = false, updated_at = pg_catalog.now()
    where parent_barbershop_id = p_parent_barbershop_id and active = true and is_default = true;
  end if;
  insert into public.locations (
    parent_barbershop_id,name,slug,phone,address,timezone,weekly_schedule,
    opening_time,closing_time,lunch_start,lunch_end,closed_days,
    minimum_booking_notice_minutes,auto_confirm_bookings,auto_confirm_manual_bookings,
    mbway_enabled,mbway_phone,public_visibility,booking_enabled,is_default,active
  ) values (
    p_parent_barbershop_id,v_name,v_slug,
    nullif(pg_catalog.btrim(p_payload->>'phone'), ''),nullif(pg_catalog.btrim(p_payload->>'address'), ''),
    v_timezone,v_weekly_schedule,nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,nullif(p_payload->>'closed_days', ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(p_payload->>'mbway_phone'), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),v_is_default,true
  ) returning * into v_location;
  return v_location;
end;
$function$;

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
      and location.id is distinct from new.id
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
before insert or update of active, timezone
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;



create or replace function private.promote_default_location_after_deactivation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.active = true and new.active = false and old.is_default = true then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.parent_barbershop_id::text, 0)
    );

    if not exists (
      select 1
      from public.locations as location
      where location.parent_barbershop_id = new.parent_barbershop_id
        and location.active = true
        and location.is_default = true
    ) then
      update public.locations as location
      set is_default = true,
          updated_at = pg_catalog.now()
      where location.id = (
        select candidate.id
        from public.locations as candidate
        where candidate.parent_barbershop_id = new.parent_barbershop_id
          and candidate.active = true
        order by candidate.created_at asc, candidate.id asc
        limit 1
      );
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists locations_promote_default_after_deactivation on public.locations;
create trigger locations_promote_default_after_deactivation
after update of active
on public.locations
for each row execute function private.promote_default_location_after_deactivation();


create or replace function private.backfill_legacy_schedule_to_default_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.active = true and new.is_default = true then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.parent_barbershop_id::text, 0)
    );

    update public.appointments
    set location_id = new.id
    where barbershop_id = new.parent_barbershop_id
      and location_id is null;

    update public.schedule_blocks
    set location_id = new.id
    where barbershop_id = new.parent_barbershop_id
      and location_id is null;
  end if;
  return new;
end;
$function$;

drop trigger if exists locations_backfill_legacy_schedule on public.locations;
create trigger locations_backfill_legacy_schedule
after insert or update of is_default, active
on public.locations
for each row execute function private.backfill_legacy_schedule_to_default_location();

create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
        or new.professional_id is null
        or a.professional_id is null
        or a.professional_id = new.professional_id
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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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

create or replace function public.update_location_atomic(
  p_parent_barbershop_id uuid,
  p_location_id uuid,
  p_payload jsonb
)
returns public.locations
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_location public.locations;
  v_name text;
  v_slug text;
  v_timezone text;
  v_weekly_schedule jsonb;
  v_active boolean;
begin
  if p_parent_barbershop_id is null or p_location_id is null
    or p_payload is null
    or pg_catalog.jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PAYLOAD';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  select * into v_location
  from public.locations as location
  where location.id = p_location_id
    and location.parent_barbershop_id = p_parent_barbershop_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'LOCATION_NOT_FOUND';
  end if;

  v_name := case
    when p_payload ? 'name' then pg_catalog.btrim(coalesce(p_payload->>'name', ''))
    else v_location.name
  end;
  v_slug := case
    when p_payload ? 'slug' then pg_catalog.lower(pg_catalog.btrim(coalesce(p_payload->>'slug', '')))
    else v_location.slug
  end;
  v_timezone := coalesce(
    nullif(pg_catalog.btrim(p_payload->>'timezone'), ''),
    v_location.timezone,
    'Europe/Lisbon'
  );
  v_weekly_schedule := case
    when p_payload ? 'weekly_schedule' then p_payload->'weekly_schedule'
    else v_location.weekly_schedule
  end;
  v_active := coalesce((p_payload->>'active')::boolean, v_location.active);

  if not v_active and v_location.active and (
    select count(*) from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id
      and active_location.active = true
  ) <= 1 then
    raise exception using errcode = '22023', message = 'LAST_ACTIVE_LOCATION_REQUIRED';
  end if;

  if pg_catalog.length(v_name) not between 1 and 120
    or v_slug !~ '^[a-z0-9-]{1,120}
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;


-- Replace all permissive SELECT policies on the catalog tables so no
-- legacy tenant-wide or public USING (true) policy can bypass location scope.
do $policy_cleanup$
declare
  existing_policy record;
begin
  for existing_policy in
    select tablename, policyname
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename in ('professionals', 'services')
      and cmd = 'SELECT'
      and permissive = 'PERMISSIVE'
  loop
    execute pg_catalog.format(
      'drop policy if exists %I on public.%I',
      existing_policy.policyname,
      existing_policy.tablename
    );
  end loop;
end
$policy_cleanup$;

-- Canonical professionals/services remain organization-level entities, but
-- managers only read the identities assigned to locations they can access.
create policy professionals_location_read
on public.professionals for select to authenticated
using (
  private.has_barbershop_permission(
    barbershop_id,
    array['team','manage_professionals','team_management','manage_team','professionals']::text[]
  )
  or exists (
    select 1
    from public.professional_locations as assignment
    where assignment.barbershop_id = professionals.barbershop_id
      and assignment.professional_id = professionals.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['team','manage_professionals','team_management','manage_team','professionals','agenda','appointments']::text[]
      )
  )
);

drop policy if exists "Permitir leitura de serviços da barbearia" on public.services;
drop policy if exists "Serviços públicos visíveis para todos" on public.services;
create policy services_location_read
on public.services for select to authenticated
using (
  private.has_barbershop_permission(barbershop_id, array['services']::text[])
  or exists (
    select 1
    from public.location_services as assignment
    where assignment.barbershop_id = services.barbershop_id
      and assignment.service_id = services.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['services','agenda','appointments']::text[]
      )
  )
);

-- Public booking may read only active services of a live shop with online
-- bookings enabled. When locations exist, a service must be published at an
-- active, public, booking-enabled location; legacy shops without locations
-- retain the old public catalogue behavior.
create policy services_public_booking_read
on public.services for select to public
using (
  services.is_active = true
  and exists (
    select 1
    from public.shops as shop
    where shop.barbershop_id = services.barbershop_id
      and shop.slug is not null
      and (
        not exists (
          select 1 from public.locations as any_location
          where any_location.parent_barbershop_id = services.barbershop_id
            and any_location.active = true
        )
        or exists (
          select 1
          from public.location_services as assignment
          join public.locations as location
            on location.id = assignment.location_id
           and location.parent_barbershop_id = assignment.barbershop_id
          where assignment.barbershop_id = services.barbershop_id
            and assignment.service_id = services.id
            and assignment.active = true
            and location.active = true
            and location.public_visibility = true
            and location.booking_enabled = true
        )
      )
  )
);

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    appointments.location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.service_id = appointments.service_id
        and assignment.active = true
    )
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    appointments.location_id is null
    or appointments.professional_id is null
    or exists (
      select 1
      from public.professional_locations as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.professional_id = appointments.professional_id
        and assignment.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    appointments.location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.service_id = appointments.service_id
        and assignment.active = true
    )
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    appointments.location_id is null
    or appointments.professional_id is null
    or exists (
      select 1
      from public.professional_locations as assignment
      where assignment.barbershop_id = appointments.barbershop_id
        and assignment.location_id = appointments.location_id
        and assignment.professional_id = appointments.professional_id
        and assignment.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
    not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'phone' and p_payload->>'phone' is not null
    and pg_catalog.length(p_payload->>'phone') > 40 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PHONE';
  end if;

  if p_payload ? 'address' and p_payload->>'address' is not null
    and pg_catalog.length(p_payload->>'address') > 500 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_ADDRESS';
  end if;

  v_plan := pg_catalog.lower(public.get_effective_billing_plan_for_barbershop(p_parent_barbershop_id));
  if v_plan <> 'enterprise' then
    raise exception using errcode = '42501', message = 'ENTERPRISE_LOCATION_PLAN_REQUIRED';
  end if;

  -- Serialize branch creation and default-location changes at organization scope.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  if v_is_default then
    update public.locations
    set is_default = false
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true;
  end if;

  insert into public.locations (
    parent_barbershop_id,
    name,
    slug,
    phone,
    address,
    timezone,
    weekly_schedule,
    opening_time,
    closing_time,
    lunch_start,
    lunch_end,
    closed_days,
    minimum_booking_notice_minutes,
    auto_confirm_bookings,
    auto_confirm_manual_bookings,
    mbway_enabled,
    mbway_phone,
    public_visibility,
    booking_enabled,
    is_default,
    active
  ) values (
    p_parent_barbershop_id,
    v_name,
    v_slug,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), ''),
    v_timezone,
    v_weekly_schedule,
    nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,
    nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),
    v_is_default,
    true
  )
  returning * into v_location;

  return v_location;
end;
$function$;

revoke all on function public.create_location_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb) to service_role;
comment on function public.create_location_atomic(uuid, jsonb) is
  'Enterprise-only tenant-scoped location creation with serialized default handling and catalog assignment triggers.';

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
      and location.id is distinct from new.id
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;


create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer,
      v_location.minimum_booking_notice_minutes, 0) not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'is_default' and coalesce((p_payload->>'is_default')::boolean, false) then
    if not v_active then
      raise exception using errcode = '22023', message = 'INACTIVE_LOCATION_CANNOT_BE_DEFAULT';
    end if;
    update public.locations
    set is_default = false,
        updated_at = pg_catalog.now()
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true
      and id <> p_location_id;
  end if;

  if not v_active and v_location.active and v_location.is_default then
    update public.locations
    set is_default = false
    where id = p_location_id
      and parent_barbershop_id = p_parent_barbershop_id;
  end if;

  update public.locations as location
  set
    name = v_name,
    slug = v_slug,
    phone = case when p_payload ? 'phone' then nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), '') else location.phone end,
    address = case when p_payload ? 'address' then nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), '') else location.address end,
    timezone = v_timezone,
    weekly_schedule = v_weekly_schedule,
    opening_time = case when p_payload ? 'opening_time' then nullif(p_payload->>'opening_time', '')::time else location.opening_time end,
    closing_time = case when p_payload ? 'closing_time' then nullif(p_payload->>'closing_time', '')::time else location.closing_time end,
    lunch_start = case when p_payload ? 'lunch_start' then nullif(p_payload->>'lunch_start', '')::time else location.lunch_start end,
    lunch_end = case when p_payload ? 'lunch_end' then nullif(p_payload->>'lunch_end', '')::time else location.lunch_end end,
    closed_days = case when p_payload ? 'closed_days' then nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), '') else location.closed_days end,
    minimum_booking_notice_minutes = coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, location.minimum_booking_notice_minutes, 0),
    auto_confirm_bookings = case when p_payload ? 'auto_confirm_bookings' then (p_payload->>'auto_confirm_bookings')::boolean else location.auto_confirm_bookings end,
    auto_confirm_manual_bookings = case when p_payload ? 'auto_confirm_manual_bookings' then (p_payload->>'auto_confirm_manual_bookings')::boolean else location.auto_confirm_manual_bookings end,
    mbway_enabled = case when p_payload ? 'mbway_enabled' then (p_payload->>'mbway_enabled')::boolean else location.mbway_enabled end,
    mbway_phone = case when p_payload ? 'mbway_phone' then nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), '') else location.mbway_phone end,
    public_visibility = case when p_payload ? 'public_visibility' then (p_payload->>'public_visibility')::boolean else location.public_visibility end,
    booking_enabled = case when p_payload ? 'booking_enabled' then (p_payload->>'booking_enabled')::boolean else location.booking_enabled end,
    is_default = case when p_payload ? 'is_default' then (p_payload->>'is_default')::boolean else location.is_default end,
    active = v_active,
    updated_at = pg_catalog.now()
  where location.id = p_location_id
    and location.parent_barbershop_id = p_parent_barbershop_id
  returning * into v_location;

  if not exists (
    select 1 from public.locations as location
    where location.parent_barbershop_id = p_parent_barbershop_id
      and location.active = true
      and location.is_default = true
  ) then
    update public.locations as location
    set is_default = true,
        updated_at = pg_catalog.now()
    where location.id = (
      select candidate.id
      from public.locations as candidate
      where candidate.parent_barbershop_id = p_parent_barbershop_id
        and candidate.active = true
      order by candidate.created_at asc, candidate.id asc
      limit 1
    )
    returning * into v_location;
  end if;

  return v_location;
end;
$function$;

revoke all on function public.update_location_atomic(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.update_location_atomic(uuid, uuid, jsonb) to service_role;
comment on function public.update_location_atomic(uuid, uuid, jsonb) is
  'Enterprise location update/archive with serialized default handling; never physically deletes location history.';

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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as timezone
    where timezone.name = v_timezone
  ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TIMEZONE';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
    not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_MINIMUM_NOTICE';
  end if;

  if p_payload ? 'phone' and p_payload->>'phone' is not null
    and pg_catalog.length(p_payload->>'phone') > 40 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PHONE';
  end if;

  if p_payload ? 'address' and p_payload->>'address' is not null
    and pg_catalog.length(p_payload->>'address') > 500 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_ADDRESS';
  end if;

  v_plan := pg_catalog.lower(public.get_effective_billing_plan_for_barbershop(p_parent_barbershop_id));
  if v_plan <> 'enterprise' then
    raise exception using errcode = '42501', message = 'ENTERPRISE_LOCATION_PLAN_REQUIRED';
  end if;

  -- Serialize branch creation and default-location changes at organization scope.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  if v_is_default then
    update public.locations
    set is_default = false
    where parent_barbershop_id = p_parent_barbershop_id
      and active = true
      and is_default = true;
  end if;

  insert into public.locations (
    parent_barbershop_id,
    name,
    slug,
    phone,
    address,
    timezone,
    weekly_schedule,
    opening_time,
    closing_time,
    lunch_start,
    lunch_end,
    closed_days,
    minimum_booking_notice_minutes,
    auto_confirm_bookings,
    auto_confirm_manual_bookings,
    mbway_enabled,
    mbway_phone,
    public_visibility,
    booking_enabled,
    is_default,
    active
  ) values (
    p_parent_barbershop_id,
    v_name,
    v_slug,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'phone', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'address', '')), ''),
    v_timezone,
    v_weekly_schedule,
    nullif(p_payload->>'opening_time', '')::time,
    nullif(p_payload->>'closing_time', '')::time,
    nullif(p_payload->>'lunch_start', '')::time,
    nullif(p_payload->>'lunch_end', '')::time,
    nullif(pg_catalog.btrim(coalesce(p_payload->>'closed_days', '')), ''),
    coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0),
    coalesce((p_payload->>'auto_confirm_bookings')::boolean, false),
    coalesce((p_payload->>'auto_confirm_manual_bookings')::boolean, true),
    coalesce((p_payload->>'mbway_enabled')::boolean, false),
    nullif(pg_catalog.btrim(coalesce(p_payload->>'mbway_phone', '')), ''),
    coalesce((p_payload->>'public_visibility')::boolean, true),
    coalesce((p_payload->>'booking_enabled')::boolean, true),
    v_is_default,
    true
  )
  returning * into v_location;

  return v_location;
end;
$function$;

revoke all on function public.create_location_atomic(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb) to service_role;
comment on function public.create_location_atomic(uuid, jsonb) is
  'Enterprise-only tenant-scoped location creation with serialized default handling and catalog assignment triggers.';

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
      and location.id is distinct from new.id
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


-- Preserve the existing single-location team experience. New extra locations
-- receive owners only; additional staff must be assigned explicitly by an owner.
insert into public.location_members (location_id, user_id, role, barbershop_id, active)
select
  location.id,
  actor.id,
  case
    when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end,
  location.parent_barbershop_id,
  true
from public.locations as location
join public.users as actor
  on actor.barbershop_id = location.parent_barbershop_id
where location.active = true
  and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
  and (
    pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
    or location.is_default = true
  )
on conflict (location_id, user_id) do nothing;


create or replace function private.seed_professional_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.active, true) = true then
    insert into public.professional_locations (
      barbershop_id, professional_id, location_id, active, is_primary
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists professionals_seed_location_assignments on public.professionals;
create trigger professionals_seed_location_assignments
after insert on public.professionals
for each row execute function private.seed_professional_location_assignments();

create or replace function private.seed_service_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true then
    insert into public.location_services (
      barbershop_id, service_id, location_id, active, display_order
    )
    select
      new.barbershop_id,
      new.id,
      location.id,
      true,
      0
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id
      and location.active = true
    on conflict (barbershop_id, service_id, location_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists services_seed_location_assignments on public.services;
create trigger services_seed_location_assignments
after insert on public.services
for each row execute function private.seed_service_location_assignments();

create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  if new.active = true then
    select count(*)::integer
      into v_active_location_count
    from public.locations as location
    where location.parent_barbershop_id = new.parent_barbershop_id
      and location.active = true;

    insert into public.location_members (
      location_id, user_id, role, barbershop_id, active
    )
    select
      new.id,
      actor.id,
      case
        when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
        when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
        else 'staff'
      end,
      new.parent_barbershop_id,
      true
    from public.users as actor
    where actor.barbershop_id = new.parent_barbershop_id
      and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or (v_active_location_count = 1 and new.is_default = true)
      )
    on conflict (location_id, user_id) do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_seed_owner_memberships on public.locations;
create trigger locations_seed_owner_memberships
after insert or update of active
on public.locations
for each row execute function private.seed_location_owner_memberships();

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
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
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


create or replace function private.apply_schedule_block_location_context()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_location_id uuid;
  v_timezone text := 'Europe/Lisbon';
  v_location_count integer := 0;
begin
  v_location_id := coalesce(nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid, new.location_id);
  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = new.barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_location_count from public.locations as location
      where location.parent_barbershop_id = new.barbershop_id and location.active = true;
      if v_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = new.barbershop_id and location.active = true limit 1;
      elsif v_location_count > 1 then
        raise exception using errcode = '22023', message = 'SCHEDULE_BLOCK_LOCATION_REQUIRED';
      end if;
    end if;
  end if;
  if v_location_id is not null then
    select location.timezone into v_timezone from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = new.barbershop_id and location.active = true;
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

drop trigger if exists aa_apply_schedule_block_location_context on public.schedule_blocks;
create trigger aa_apply_schedule_block_location_context
before insert or update of location_id
on public.schedule_blocks
for each row execute function private.apply_schedule_block_location_context();


create or replace function private.has_location_permission(
  p_location_id uuid,
  p_permission_aliases text[] default array[]::text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.locations as location
    join public.users as actor
      on actor.barbershop_id = location.parent_barbershop_id
     and actor.id = (select auth.uid())
    left join public.location_members as membership
      on membership.location_id = location.id
     and membership.barbershop_id = location.parent_barbershop_id
     and membership.user_id = actor.id
     and membership.active = true
    left join public.location_member_permissions as local_permissions
      on local_permissions.location_id = location.id
     and local_permissions.barbershop_id = location.parent_barbershop_id
     and local_permissions.user_id = actor.id
    where location.id = p_location_id
      and location.active = true
      and (
        pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
        or membership.role = 'owner'
        or (
          membership.id is not null
          and (
            coalesce(pg_catalog.cardinality(p_permission_aliases), 0) = 0
            or (
              local_permissions.id is not null
              and exists (
                select 1
                from pg_catalog.unnest(
                  coalesce(p_permission_aliases, array[]::text[])
                ) as requested(permission_key)
                where local_permissions.permissions ->> requested.permission_key = 'true'
              )
            )
            or (
              local_permissions.id is null
              and private.has_barbershop_permission(
                location.parent_barbershop_id,
                p_permission_aliases
              )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.has_location_permission(uuid, text[]) from public, anon;
grant execute on function private.has_location_permission(uuid, text[]) to authenticated, service_role;

-- Replace only the tenant-wide overlap scope with location-aware capacity. A
-- legacy appointment/block with no location remains conservative and global;
-- the same professional still cannot be booked at two locations at once.
CREATE OR REPLACE FUNCTION public.create_booking_atomic(p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text DEFAULT 'scheduled'::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_appointment public.appointments;
  v_location_id uuid := nullif(pg_catalog.current_setting('app.booking_location_id', true), '')::uuid;
  v_timezone text := 'Europe/Lisbon';
  v_active_location_count integer := 0;
  v_existing boolean;
  v_client_id uuid;
  v_duration integer := greatest(1, least(coalesce(p_duration_minutes, 30), 1440));
  v_buffer integer := 0;
  v_status public.appointment_status := case
    when lower(trim(coalesce(p_status, 'scheduled'))) in ('pending', 'prepayment_pending')
      then 'pending'::public.appointment_status
    else 'scheduled'::public.appointment_status
  end;
  v_email text := lower(nullif(trim(coalesce(p_manual_email, '')), ''));
  v_phone_digits text := regexp_replace(coalesce(p_manual_phone, ''), '[^0-9]', '', 'g');
  v_phone text;
  v_weekday integer;
  v_day_key text;
  v_weekly_schedule jsonb;
  v_day_schedule jsonb;
  v_closed boolean := false;
  v_closed_days text;
  v_open_time time;
  v_close_time time;
  v_lunch_start time;
  v_lunch_end time;
  v_requested_start integer;
  v_requested_end integer;
  v_within_work_period boolean := false;
  v_overlaps_break boolean := false;
  v_auto_confirm boolean := false;
  v_auto_confirm_manual boolean := true;
  v_is_prepayment boolean :=
    lower(trim(coalesce(p_status, 'scheduled'))) = 'prepayment_pending';
  v_mbway_enabled boolean := false;
  v_prepayment_enabled boolean := false;
  v_prepayment_scope text := 'all';
  v_prepayment_amount_type text := 'full';
  v_prepayment_configured_amount numeric(12,2) := 0;
  v_service_price numeric(12,2) := 0;
  v_payment_amount numeric(12,2) := 0;
  v_has_completed_history boolean := false;
  v_prepayment_required boolean := false;
  v_effective_plan text;
begin
  if p_barbershop_id is null or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  if v_location_id is null then
    select location.id, location.timezone into v_location_id, v_timezone
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id and location.active = true and location.is_default = true
    limit 1;
    if not found then
      select count(*)::integer into v_active_location_count
      from public.locations as location
      where location.parent_barbershop_id = p_barbershop_id and location.active = true;
      if v_active_location_count = 1 then
        select location.id, location.timezone into v_location_id, v_timezone
        from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id and location.active = true
        limit 1;
      elsif v_active_location_count > 1 then
        raise exception using errcode = '22023', message = 'BOOKING_LOCATION_REQUIRED';
      end if;
    end if;
  else
    select location.timezone into v_timezone
    from public.locations as location
    where location.id = v_location_id and location.parent_barbershop_id = p_barbershop_id and location.active = true;
    if not found then
      raise exception using errcode = '42501', message = 'BOOKING_LOCATION_NOT_AVAILABLE';
    end if;
  end if;

  if v_location_id is not null then
    perform pg_catalog.set_config('app.booking_location_id', v_location_id::text, true);
    perform pg_catalog.set_config('app.booking_timezone', v_timezone, true);
  end if;

  v_phone := case
    when left(v_phone_digits, 2) = '00' then substring(v_phone_digits from 3)
    when left(v_phone_digits, 3) = '351' and length(v_phone_digits) = 12 then substring(v_phone_digits from 4)
    else v_phone_digits
  end;

  select
    coalesce(p.weekly_schedule, l.weekly_schedule, b.weekly_schedule),
    coalesce(l.opening_time, b.opening_time),
    coalesce(l.closing_time, b.closing_time),
    coalesce(l.lunch_start, b.lunch_start),
    coalesce(l.lunch_end, b.lunch_end),
    coalesce(l.closed_days, b.closed_days, ''),
    coalesce(l.auto_confirm_bookings, b.auto_confirm_bookings, false),
    coalesce(l.auto_confirm_manual_bookings, b.auto_confirm_manual_bookings, true),
    coalesce(l.mbway_enabled, b.mbway_enabled, false)
  into
    v_weekly_schedule,
    v_open_time,
    v_close_time,
    v_lunch_start,
    v_lunch_end,
    v_closed_days,
    v_auto_confirm,
    v_auto_confirm_manual,
    v_mbway_enabled
  from public.barbershops b
  left join public.professionals p
    on p.id = p_professional_id
    and p.barbershop_id = b.id
  left join public.locations l
    on l.id = v_location_id
    and l.parent_barbershop_id = b.id
    and l.active = true
  where b.id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_BARBERSHOP_NOT_FOUND';
  end if;

  v_weekday := extract(dow from (p_date_hour at time zone v_timezone))::integer;
  v_day_key := case v_weekday
    when 0 then 'sunday'
    when 1 then 'monday'
    when 2 then 'tuesday'
    when 3 then 'wednesday'
    when 4 then 'thursday'
    when 5 then 'friday'
    else 'saturday'
  end;
  v_day_schedule := v_weekly_schedule -> v_day_key;

  -- New shops created after this migration may not have been backfilled yet.
  -- For those, retain the current legacy settings as a safe fallback.
  if v_day_schedule is null then
    select exists (
      select 1
      from unnest(string_to_array(lower(coalesce(v_closed_days, '')), ',')) as d(value)
      where trim(d.value) = any (
        case v_weekday
          when 0 then array['0','sunday','domingo','domingo-feira']
          when 1 then array['1','monday','segunda','segunda-feira']
          when 2 then array['2','tuesday','terca','terça','terca-feira','terça-feira']
          when 3 then array['3','wednesday','quarta','quarta-feira']
          when 4 then array['4','thursday','quinta','quinta-feira']
          when 5 then array['5','friday','sexta','sexta-feira']
          when 6 then array['6','saturday','sabado','sábado','sábado-feira']
        end
      )
    ) into v_closed;

    if v_closed then
      v_day_schedule := jsonb_build_object(
        'day_off', true,
        'work_intervals', '[]'::jsonb,
        'break_intervals', '[]'::jsonb
      );
    else
      v_open_time := coalesce(v_open_time, time '09:00');
      v_close_time := coalesce(v_close_time, time '19:00');
      v_day_schedule := jsonb_build_object(
        'day_off', false,
        'work_intervals',
          case when v_open_time < v_close_time then
            jsonb_build_array(jsonb_build_object(
              'start', left(v_open_time::text, 5),
              'end', left(v_close_time::text, 5)
            ))
          else '[]'::jsonb end,
        'break_intervals',
          case
            when v_lunch_start is not null
              and v_lunch_end is not null
              and v_lunch_start < v_lunch_end
              and v_lunch_start >= v_open_time
              and v_lunch_end <= v_close_time
            then jsonb_build_array(jsonb_build_object(
              'start', left(v_lunch_start::text, 5),
              'end', left(v_lunch_end::text, 5)
            ))
            else '[]'::jsonb
          end
      );
    end if;
  end if;

  if coalesce((v_day_schedule ->> 'day_off')::boolean, false) then
    raise exception using errcode = 'P0001',
      message = case when p_professional_id is null
        then 'BARBERSHOP_CLOSED_DAY'
        else 'PROFESSIONAL_DAY_OFF'
      end;
  end if;

  -- Lock the tenant before reading service buffer settings so a concurrent
  -- service-buffer edit cannot race with a new booking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select
    coalesce(s.price, 0)::numeric(12,2),
    greatest(0, least(coalesce(professional.buffer_minutes, s.buffer_minutes, 0), 120)),
    coalesce(s.prepayment_enabled, false),
    coalesce(s.prepayment_scope, 'all'),
    coalesce(s.prepayment_amount_type, 'full'),
    coalesce(s.prepayment_amount, 0)::numeric(12,2)
    into
      v_service_price,
      v_buffer,
      v_prepayment_enabled,
      v_prepayment_scope,
      v_prepayment_amount_type,
      v_prepayment_configured_amount
  from public.services s
  left join public.professionals as professional
    on professional.id = p_professional_id
    and professional.barbershop_id = p_barbershop_id
  where s.id = p_service_id
    and s.barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and not exists (
    select 1 from public.location_services ls
    where ls.barbershop_id = p_barbershop_id and ls.location_id = v_location_id
      and ls.service_id = p_service_id and ls.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION';
  end if;

  v_requested_start :=
    extract(hour from (p_date_hour at time zone v_timezone))::integer * 60
    + extract(minute from (p_date_hour at time zone v_timezone))::integer;
  v_requested_end := v_requested_start + v_duration + v_buffer;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'work_intervals', '[]'::jsonb)
    ) as work_period(value)
    where
      v_requested_start >=
        split_part(work_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'start', ':', 2)::integer
      and v_requested_end <=
        split_part(work_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_period.value ->> 'end', ':', 2)::integer
  ) into v_within_work_period;

  if not v_within_work_period then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OUTSIDE_WORKING_HOURS';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(
      coalesce(v_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as break_period(value)
    where
      v_requested_start <
        split_part(break_period.value ->> 'end', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'end', ':', 2)::integer
      and v_requested_end >
        split_part(break_period.value ->> 'start', ':', 1)::integer * 60
        + split_part(break_period.value ->> 'start', ':', 2)::integer
  ) into v_overlaps_break;

  if v_overlaps_break then
    raise exception using errcode = 'P0001',
      message = 'BOOKING_OVERLAPS_BREAK';
  end if;

  -- Internal manual bookings retain their own confirmation setting.
  -- Public requests still respect auto-confirm, except MB WAY prepayments:
  -- those must always remain pending until the barber reviews the payment.
  if lower(trim(coalesce(p_status, 'scheduled'))) = 'manual' then
    v_status := case
      when v_auto_confirm_manual then 'scheduled'::public.appointment_status
      else 'pending'::public.appointment_status
    end;
  elsif v_auto_confirm and not v_is_prepayment then
    v_status := 'scheduled'::public.appointment_status;
  end if;


  if p_professional_id is not null and not exists (
    select 1
    from public.professionals p
    where p.id = p_professional_id
      and p.barbershop_id = p_barbershop_id
      and p.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE';
  end if;
  if v_location_id is not null and p_professional_id is not null and not exists (
    select 1 from public.professional_locations pl
    where pl.barbershop_id = p_barbershop_id and pl.location_id = v_location_id
      and pl.professional_id = p_professional_id and pl.active = true
  ) then
    raise exception using errcode = '22023', message = 'BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.barbershop_id = p_barbershop_id
      and (
        v_location_id is null or a.location_id is null
        or a.location_id = v_location_id
        or p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      -- An expired MB WAY hold no longer owns the slot, even if the expiry
      -- worker has not yet run and changed its status to cancelled.
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_expires_at is not null
        and a.payment_expires_at <= now()
      )
      and a.date_hour < p_date_hour + make_interval(mins => v_duration + v_buffer)
      and a.date_hour + make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440)) + greatest(0, coalesce(a.buffer_minutes, 0))
      ) > p_date_hour
      and (
        p_professional_id is null
        or a.professional_id is null
        or a.professional_id = p_professional_id
      )
  ) into v_existing;

  if v_existing then
    raise exception using errcode = '23P01', message = 'BOOKING_CONFLICT';
  end if;

  if v_email is not null and length(v_phone) >= 7 then
    select u.id
      into v_client_id
    from public.users u
    where u.barbershop_id = p_barbershop_id
      and u.role = 'client'
      and lower(trim(coalesce(u.email, ''))) = v_email
      and (
        case
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 2) = '00'
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 3)
          when left(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g'), 3) = '351'
               and length(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')) = 12
            then substring(regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g') from 4)
          else regexp_replace(coalesce(u.num_phone, ''), '[^0-9]', '', 'g')
        end
      ) = v_phone
    order by u.created_at asc
    limit 1;
  end if;

  -- A returning customer is identified only through the tenant-scoped client
  -- profile linked by the matching email + normalized phone, then by at least
  -- one completed appointment. Pending/cancelled bookings do not qualify.
  if v_client_id is not null then
    select exists (
      select 1
      from public.appointments a
      where a.barbershop_id = p_barbershop_id
        and a.client_id = v_client_id
        and a.status = 'completed'::public.appointment_status
    ) into v_has_completed_history;
  end if;

  v_prepayment_required := v_prepayment_enabled and (
    v_prepayment_scope = 'all'
    or (v_prepayment_scope = 'new_clients' and not v_has_completed_history)
    or (v_prepayment_scope = 'returning_clients' and v_has_completed_history)
  );

  if v_prepayment_required and not v_is_prepayment then
    raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_REQUIRED';
  end if;

  v_payment_amount := v_service_price;
  if v_is_prepayment then
    if not v_mbway_enabled then
      raise exception using errcode = 'P0001', message = 'BOOKING_PREPAYMENT_NOT_CONFIGURED';
    end if;

    if v_prepayment_required then
      case v_prepayment_amount_type
        when 'full' then
          v_payment_amount := v_service_price;
        when 'percentage' then
          v_payment_amount := round(
            v_service_price * v_prepayment_configured_amount / 100,
            2
          );
        when 'fixed' then
          v_payment_amount := v_prepayment_configured_amount;
        else
          raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_CONFIGURATION_INVALID';
      end case;
    end if;

    if v_payment_amount <= 0 or v_payment_amount > v_service_price then
      raise exception using errcode = '22023', message = 'BOOKING_PREPAYMENT_AMOUNT_INVALID';
    end if;

    v_effective_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
    if coalesce(v_effective_plan, 'free') not in ('pro', 'enterprise') then
      raise exception using errcode = '42501', message = 'BOOKING_PREPAYMENT_PRO_REQUIRED';
    end if;
  end if;

  insert into public.appointments (
    barbershop_id,
    location_id,
    client_id,
    service_id,
    professional_id,
    date_hour,
    status,
    manual_name,
    manual_phone,
    manual_email,
    manual_birth_date,
    duration_minutes,
    buffer_minutes,
    payment_method,
    payment_status,
    payment_amount,
    payment_expires_at
  )
  values (
    p_barbershop_id,
    v_location_id,
    v_client_id,
    p_service_id,
    p_professional_id,
    p_date_hour,
    v_status,
    nullif(left(trim(coalesce(p_manual_name, '')), 120), ''),
    nullif(left(trim(coalesce(p_manual_phone, '')), 40), ''),
    v_email,
    p_manual_birth_date,
    v_duration,
    v_buffer,
    case when v_is_prepayment then 'mbway' else null end,
    case when v_is_prepayment then 'awaiting_review' else null end,
    case when v_is_prepayment then v_payment_amount else null end,
    case when v_is_prepayment then now() + interval '15 minutes' else null end
  )
  returning * into v_appointment;

  return v_appointment;
end;
$function$
;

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
  v_start timestamptz;
  v_end timestamptz;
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

  v_start := new.date_hour;
  v_duration := greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
    + greatest(0, coalesce(new.buffer_minutes, 0));
  v_end := v_start + pg_catalog.make_interval(mins => v_duration);

  if exists (
    select 1
    from public.schedule_blocks as block
    left join public.locations as block_location
      on block_location.id = block.location_id
      and block_location.parent_barbershop_id = block.barbershop_id
    where block.barbershop_id = new.barbershop_id
      and (
        new.location_id is null
        or block.location_id is null
        or block.location_id = new.location_id
        or new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        new.professional_id is null
        or block.professional_id is null
        or block.professional_id = new.professional_id
      )
      and (
        (
          (block.start_time is null or block.end_time is null)
          and
          ((block.date::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + 1)::timestamp at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
        )
        or
        (
          block.start_time is not null
          and block.end_time is not null
          and
          (((block.date + block.start_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) < v_end)
          and
          (((block.date + block.end_time) at time zone coalesce(block_location.timezone, 'Europe/Lisbon')) > v_start)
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
        or new.professional_id is null
        or appointment.professional_id is null
        or appointment.professional_id = new.professional_id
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


-- Replace organization-wide policies with location-aware authorization.
-- Restrictive MFA policies remain in force.

drop policy if exists appointments_staff_delete_tenant on public.appointments;
drop policy if exists appointments_staff_insert_tenant on public.appointments;
drop policy if exists appointments_staff_read_tenant on public.appointments;
drop policy if exists appointments_staff_update_tenant on public.appointments;

create policy appointments_location_read
on public.appointments for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and exists (
    select 1 from public.services as service
    where service.id = appointments.service_id
      and service.barbershop_id = appointments.barbershop_id
  )
  and (
    professional_id is null
    or exists (
      select 1 from public.professionals as professional
      where professional.id = appointments.professional_id
        and professional.barbershop_id = appointments.barbershop_id
        and professional.active = true
    )
  )
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

create policy appointments_location_delete
on public.appointments for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

drop policy if exists locations_staff_read on public.locations;
create policy locations_member_read
on public.locations for select to authenticated
using (private.has_location_permission(id, array[]::text[]));

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_scoped_read
on public.location_members for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_location_permission(location_id, array['team','manage_professionals']::text[])
);

drop policy if exists "Permitir delete de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir escrita de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir leitura de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists "Permitir update de bloqueios da barbearia" on public.schedule_blocks;
drop policy if exists member_permission_guard_delete on public.schedule_blocks;
drop policy if exists member_permission_guard_insert on public.schedule_blocks;
drop policy if exists member_permission_guard_update on public.schedule_blocks;

create policy schedule_blocks_location_read
on public.schedule_blocks for select to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_insert
on public.schedule_blocks for insert to authenticated
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_update
on public.schedule_blocks for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);
create policy schedule_blocks_location_delete
on public.schedule_blocks for delete to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
);

alter table public.location_member_permissions enable row level security;
revoke all on table public.location_member_permissions from public, anon, authenticated;
grant all on table public.location_member_permissions to service_role;

comment on column public.locations.timezone is 'IANA timezone used for local schedules, public booking and reminders.';
comment on column public.locations.is_default is 'Default location used by legacy single-location booking URLs.';
comment on column public.appointments.location_id is 'Physical location for the appointment; NULL is retained for legacy tenant-wide records.';
comment on table public.professional_locations is 'Canonical assignment of organization-level professional identities to one or more locations.';
comment on table public.location_services is 'Services enabled for each location; pricing remains organization-wide until an explicit location price model is introduced.';

commit;
