begin;

-- Location directories and membership maps must not be readable by every
-- tenant member who happens to have the organization-wide "team" permission.
-- Require active membership in the specific location, with the existing
-- location permission helper applying local overrides and owner semantics.
drop policy if exists locations_staff_read on public.locations;
create policy locations_staff_read
  on public.locations
  for select to authenticated
  using (
    private.has_location_permission(
      id,
      array['team']::text[]
    )
  );

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_staff_read
  on public.location_members
  for select to authenticated
  using (
    private.has_location_permission(
      location_id,
      array['team']::text[]
    )
  );

notify pgrst, 'reload schema';

commit;
