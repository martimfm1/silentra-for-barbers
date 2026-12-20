-- Tighten tenant user updates and remove two provably redundant read policies.
-- Client profile writes remain available through users_update_clients_by_location.
-- A user's own profile remains writable without granting tenant-wide client writes.

drop policy if exists users_update_self_or_client_in_tenant on public.users;

create policy users_update_self
  on public.users
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- These policies are strict subsets of the retained policies:
-- location_members_scoped_read already includes the 'team' permission.
-- locations_member_read allows active members and therefore includes staff.
drop policy if exists location_members_staff_read on public.location_members;
drop policy if exists locations_staff_read on public.locations;
