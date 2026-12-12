begin;

-- Keep the professional's primary location aligned with the tenant's active
-- default location. Clear the previous primary before setting the new one so
-- the partial unique index is never violated during a default-location switch.
create or replace function private.sync_professional_primary_location_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_default_location_id uuid;
begin
  if new.parent_barbershop_id is null then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.parent_barbershop_id::text, 0)
  );

  select location.id
    into v_default_location_id
  from public.locations as location
  where location.parent_barbershop_id = new.parent_barbershop_id
    and location.active = true
    and location.is_default = true
  order by location.created_at asc, location.id asc
  limit 1;

  update public.professional_locations as assignment
  set is_primary = false
  where assignment.barbershop_id = new.parent_barbershop_id
    and assignment.active = true
    and assignment.is_primary = true
    and (
      v_default_location_id is null
      or assignment.location_id <> v_default_location_id
    );

  if v_default_location_id is not null then
    update public.professional_locations as assignment
    set is_primary = true
    where assignment.barbershop_id = new.parent_barbershop_id
      and assignment.location_id = v_default_location_id
      and assignment.active = true
      and assignment.is_primary is distinct from true;
  end if;

  return new;
end;
$function$;

drop trigger if exists locations_sync_professional_primary_assignments
  on public.locations;

create trigger locations_sync_professional_primary_assignments
after insert or update of is_default, active
on public.locations
for each row
execute function private.sync_professional_primary_location_assignments();

comment on function private.sync_professional_primary_location_assignments() is
  'Keeps active professional primary-location assignments aligned with the active default location.';

-- Reconcile existing rows as part of the forward-only rollout. Updates are
-- deliberately split into two statements to respect the partial unique index.
update public.professional_locations as assignment
set is_primary = false
where assignment.active = true
  and assignment.is_primary = true
  and not exists (
    select 1
    from public.locations as location
    where location.id = assignment.location_id
      and location.parent_barbershop_id = assignment.barbershop_id
      and location.active = true
      and location.is_default = true
  );

update public.professional_locations as assignment
set is_primary = true
from public.locations as location
where location.id = assignment.location_id
  and location.parent_barbershop_id = assignment.barbershop_id
  and location.active = true
  and location.is_default = true
  and assignment.active = true
  and assignment.is_primary is distinct from true;

commit;
