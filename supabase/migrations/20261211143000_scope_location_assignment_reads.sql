begin;

-- Assignment rows are needed by location-aware RLS checks and by authorized
-- staff who manage the service/professional catalogue. Keep browser reads
-- permission-scoped; all mutations remain server-side/service-role only.
drop policy if exists professional_locations_member_read on public.professional_locations;
create policy professional_locations_member_read
on public.professional_locations
for select to authenticated
using (
  private.has_location_permission(
    location_id,
    array['team', 'manage_professionals', 'agenda', 'appointments']::text[]
  )
);

drop policy if exists location_services_member_read on public.location_services;
create policy location_services_member_read
on public.location_services
for select to authenticated
using (
  private.has_location_permission(
    location_id,
    array['services', 'agenda', 'appointments']::text[]
  )
  or private.has_barbershop_permission(
    barbershop_id,
    array['services']::text[]
  )
);

grant select on table
  public.professional_locations,
  public.location_services
to authenticated;

-- These tables remain immutable from browser/API client roles.
revoke insert, update, delete, truncate, references, trigger
on table public.professional_locations, public.location_services
from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
