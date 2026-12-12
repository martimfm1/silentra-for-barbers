begin;

-- Keep location memberships in sync when a staff profile joins a tenant after
-- its first/default location already exists. In a single-location tenant every
-- non-client staff member inherits that sole location; multi-location tenants
-- still require explicit location membership.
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
    delete from public.location_members as membership
    where membership.user_id = new.id;
    return new;
  end if;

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

drop trigger if exists users_seed_location_memberships on public.users;
create trigger users_seed_location_memberships
after insert or update of barbershop_id, role
on public.users
for each row execute function private.seed_user_location_memberships();

-- When a multi-location tenant archives down to one active default location,
-- retain the familiar single-location access model for its existing staff.
create or replace function private.seed_location_owner_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_location_count integer;
begin
  select count(*)::integer
    into v_active_location_count
  from public.locations as location
  where location.parent_barbershop_id = new.parent_barbershop_id
    and location.active = true;

  insert into public.location_members (
    location_id, user_id, role, barbershop_id, active
  )
  select
    location.id,
    actor.id,
    case
      when pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner' then 'owner'
      when pg_catalog.lower(coalesce(actor.role::text, '')) in ('admin', 'manager') then 'manager'
      else 'staff'
    end,
    new.parent_barbershop_id,
    true
  from public.locations as location
  join public.users as actor
    on actor.barbershop_id = location.parent_barbershop_id
  where location.parent_barbershop_id = new.parent_barbershop_id
    and location.active = true
    and pg_catalog.lower(coalesce(actor.role::text, '')) <> 'client'
    and (
      pg_catalog.lower(coalesce(actor.role::text, '')) = 'owner'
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

revoke all on function private.seed_location_owner_memberships()
  from public, anon, authenticated;
grant execute on function private.seed_location_owner_memberships()
  to service_role;

notify pgrst, 'reload schema';

commit;
