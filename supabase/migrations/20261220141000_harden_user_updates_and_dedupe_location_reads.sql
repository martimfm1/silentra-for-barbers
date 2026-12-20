-- Tighten tenant user updates and consolidate equivalent RLS evaluation paths.
-- Client profile writes remain available through users_update_clients_by_location.
-- A user's own profile remains writable without granting tenant-wide client writes.

drop policy if exists users_update_self_or_client_in_tenant on public.users;

create policy users_update_self
  on public.users
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- These location policies are strict subsets of the retained policies:
-- location_members_scoped_read already includes the 'team' permission.
-- locations_member_read allows any active member, including staff.
drop policy if exists location_members_staff_read on public.location_members;
drop policy if exists locations_staff_read on public.locations;

-- Preserve the exact union of all three users SELECT predicates in one policy.
-- This avoids evaluating multiple permissive policies while retaining the
-- self, location-scoped client, tenant-authorized client and team-member paths.
drop policy if exists users_read_clients_by_location on public.users;
drop policy if exists users_read_team_members_by_location on public.users;
drop policy if exists users_read_self_or_authorized_tenant on public.users;

create policy users_read_self_or_authorized_tenant
  on public.users
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or (
      role = 'client'
      and private.client_has_location_permission(
        id,
        barbershop_id,
        array['clients']::text[]
      )
    )
    or (
      (role = 'client'::text)
      and private.has_barbershop_permission(
        barbershop_id,
        array['clients'::text, 'agenda'::text, 'appointments'::text]
      )
    )
    or (
      role = any(array[
        'owner'::text, 'admin'::text, 'manager'::text,
        'barber'::text, 'receptionist'::text, 'staff'::text
      ])
      and private.has_barbershop_permission(
        barbershop_id,
        array['team'::text, 'manage_professionals'::text, 'professionals'::text]
      )
    )
    or (
      role = any(array[
        'owner'::text, 'admin'::text, 'manager'::text,
        'barber'::text, 'receptionist'::text, 'staff'::text
      ])
      and exists (
        select 1
        from public.location_members membership
        where membership.user_id = users.id
          and membership.barbershop_id = users.barbershop_id
          and membership.active = true
          and private.has_location_permission(
            membership.location_id,
            array['team'::text, 'manage_professionals'::text, 'professionals'::text]
          )
      )
    )
  );

-- Keep public booking visibility for anonymous visitors, while combining
-- authenticated staff and booking reads into one authenticated policy.
drop policy if exists services_location_read on public.services;

create policy services_location_read
  on public.services
  for select
  to authenticated
  using (
    private.has_barbershop_permission(barbershop_id, array['services']::text[])
    or exists (
      select 1
      from public.location_services assignment
      where assignment.barbershop_id = services.barbershop_id
        and assignment.service_id = services.id
        and assignment.active = true
        and private.has_location_permission(
          assignment.location_id,
          array['services'::text, 'agenda'::text, 'appointments'::text]
        )
    )
    or (
      is_active = true
      and exists (
        select 1
        from public.shops shop
        where shop.barbershop_id = services.barbershop_id
          and shop.slug is not null
          and (
            not exists (
              select 1
              from public.locations any_location
              where any_location.parent_barbershop_id = services.barbershop_id
                and any_location.active = true
            )
            or exists (
              select 1
              from public.location_services assignment
              join public.locations location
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
    )
  );

drop policy if exists services_public_booking_read on public.services;
create policy services_public_booking_read
  on public.services
  for select
  to anon
  using (
    is_active = true
    and exists (
      select 1
      from public.shops shop
      where shop.barbershop_id = services.barbershop_id
        and shop.slug is not null
        and (
          not exists (
            select 1
            from public.locations any_location
            where any_location.parent_barbershop_id = services.barbershop_id
              and any_location.active = true
          )
          or exists (
            select 1
            from public.location_services assignment
            join public.locations location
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
