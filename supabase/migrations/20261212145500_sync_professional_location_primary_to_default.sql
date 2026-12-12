-- Keep the professional's primary location aligned with the organisation default.
-- Location promotion/demotion is transactional, just like the location lifecycle RPCs.
begin;

create or replace function private.sync_professional_location_primary_to_default()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.parent_barbershop_id::text, 0)
  );

  if new.active = true and new.is_default = true then
    -- Clear any previous primary assignments before promoting the new default.
    update public.professional_locations as assignment
    set is_primary = false,
        updated_at = pg_catalog.now()
    where assignment.barbershop_id = new.parent_barbershop_id
      and assignment.active = true
      and assignment.is_primary = true
      and assignment.location_id <> new.id;

    -- Promote only assignments that are already active. A deliberately inactive
    -- professional/location assignment must stay inactive.
    update public.professional_locations as assignment
    set is_primary = true,
        updated_at = pg_catalog.now()
    where assignment.barbershop_id = new.parent_barbershop_id
      and assignment.location_id = new.id
      and assignment.active = true
      and assignment.is_primary = false;

    -- Keep newly-created professionals covered if their assignment row has not
    -- yet been seeded for this location.
    insert into public.professional_locations (
      barbershop_id,
      professional_id,
      location_id,
      active,
      is_primary
    )
    select
      new.parent_barbershop_id,
      professional.id,
      new.id,
      true,
      true
    from public.professionals as professional
    where professional.barbershop_id = new.parent_barbershop_id
      and coalesce(professional.active, true) = true
      and not exists (
        select 1
        from public.professional_locations as assignment
        where assignment.barbershop_id = new.parent_barbershop_id
          and assignment.professional_id = professional.id
          and assignment.location_id = new.id
      )
    on conflict (barbershop_id, professional_id, location_id) do nothing;
  else
    -- The old default is being replaced or deactivated. Its professionals must
    -- no longer retain the unique primary flag.
    update public.professional_locations as assignment
    set is_primary = false,
        updated_at = pg_catalog.now()
    where assignment.barbershop_id = new.parent_barbershop_id
      and assignment.location_id = new.id
      and assignment.active = true
      and assignment.is_primary = true;
  end if;

  return new;
end;
$function$;

revoke all on function private.sync_professional_location_primary_to_default()
  from public, anon, authenticated, service_role;

drop trigger if exists locations_sync_professional_primary_to_default
  on public.locations;
create trigger locations_sync_professional_primary_to_default
after update of is_default on public.locations
for each row
when (old.is_default is distinct from new.is_default)
execute function private.sync_professional_location_primary_to_default();

commit;
