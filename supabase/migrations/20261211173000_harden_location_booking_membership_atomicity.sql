begin;

-- Serialize the complete location-aware booking transaction with location
-- create/update/archive. The inner legacy RPC takes the same transaction lock
-- again; acquiring it here ensures the timezone and location state are read
-- only after any concurrent lifecycle operation has committed.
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
  if p_barbershop_id is null or p_location_id is null
    or p_service_id is null or p_date_hour is null then
    raise exception using errcode = '22023', message = 'BOOKING_REQUIRED_FIELDS';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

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

-- A user transferred to another barbershop must not retain membership or
-- location-specific grants in the previous tenant. Keep membership and its
-- private permission rows in sync within the same users-row transaction.
create or replace function private.seed_user_location_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
  v_location_role text;
begin
  if new.barbershop_id is null
    or pg_catalog.lower(coalesce(new.role::text, '')) = 'client' then
    delete from public.location_member_permissions as local_permissions
    where local_permissions.user_id = new.id;

    delete from public.location_members as membership
    where membership.user_id = new.id;
    return new;
  end if;

  delete from public.location_member_permissions as local_permissions
  where local_permissions.user_id = new.id
    and local_permissions.barbershop_id is distinct from new.barbershop_id;

  delete from public.location_members as membership
  where membership.user_id = new.id
    and membership.barbershop_id is distinct from new.barbershop_id;

  v_location_role := case
    when pg_catalog.lower(coalesce(new.role::text, '')) = 'owner' then 'owner'
    when pg_catalog.lower(coalesce(new.role::text, '')) in ('admin', 'manager') then 'manager'
    else 'staff'
  end;

  update public.location_members as membership
  set role = v_location_role
  where membership.user_id = new.id
    and membership.barbershop_id = new.barbershop_id
    and membership.active = true;

  select count(*)::integer
    into v_active_location_count
  from public.locations as location
  where location.parent_barbershop_id = new.barbershop_id
    and location.active = true;

  insert into public.location_members (
    location_id, user_id, role, barbershop_id, active
  )
  select
    location.id,
    new.id,
    v_location_role,
    new.barbershop_id,
    true
  from public.locations as location
  where location.parent_barbershop_id = new.barbershop_id
    and location.active = true
    and (
      v_location_role = 'owner'
      or (v_active_location_count = 1 and location.is_default = true)
    )
  on conflict (location_id, user_id) do update
    set role = excluded.role,
        barbershop_id = excluded.barbershop_id,
        active = true;

  return new;
end;
$function$;

revoke all on function private.seed_user_location_memberships()
  from public, anon, authenticated;
grant execute on function private.seed_user_location_memberships()
  to service_role;

notify pgrst, 'reload schema';


-- Keep every location write on the strict seven-day schedule contract. The
-- schedule contains local wall-clock intervals; timezone conversion is used
-- when resolving dates/weekdays, not by rewriting the stored interval values.
create or replace function private.validate_location_weekly_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.weekly_schedule is not null
    and not public.is_valid_weekly_schedule(new.weekly_schedule) then
    raise exception using errcode = '22023',
      message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;
  return new;
end;
$function$;

revoke all on function private.validate_location_weekly_schedule()
  from public, anon, authenticated;
grant execute on function private.validate_location_weekly_schedule()
  to service_role;

drop trigger if exists locations_validate_weekly_schedule on public.locations;
create trigger locations_validate_weekly_schedule
before insert or update of weekly_schedule
on public.locations
for each row execute function private.validate_location_weekly_schedule();


-- Composite tenant foreign keys reject a users.barbershop_id change while
-- child memberships still reference the old (user_id, barbershop_id) pair.
-- Remove those children in a BEFORE trigger; the AFTER trigger above can then
-- safely seed the user's new single-location membership in the destination.
create or replace function private.cleanup_user_location_memberships_before_transfer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.barbershop_id is distinct from new.barbershop_id then
    delete from public.location_member_permissions as local_permissions
    where local_permissions.user_id = old.id
      and local_permissions.barbershop_id = old.barbershop_id;

    delete from public.location_members as membership
    where membership.user_id = old.id
      and membership.barbershop_id = old.barbershop_id;
  end if;
  return new;
end;
$function$;

revoke all on function private.cleanup_user_location_memberships_before_transfer()
  from public, anon, authenticated;
grant execute on function private.cleanup_user_location_memberships_before_transfer()
  to service_role;

drop trigger if exists users_cleanup_location_memberships_before_transfer on public.users;
create trigger users_cleanup_location_memberships_before_transfer
before update of barbershop_id
on public.users
for each row execute function private.cleanup_user_location_memberships_before_transfer();

commit;
