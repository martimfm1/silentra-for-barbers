begin;

-- Public booking's services policy reads location assignment metadata. Keep
-- that read path column-scoped and let RLS expose only active public locations
-- and their active service assignments. No SECURITY DEFINER bypass is needed.
revoke select on table public.locations from public, anon;
revoke select on table public.location_services from public, anon;

grant select (
  id,
  parent_barbershop_id,
  active,
  public_visibility,
  booking_enabled
) on table public.locations to anon;

grant select (
  barbershop_id,
  service_id,
  location_id,
  active
) on table public.location_services to anon;

drop policy if exists locations_public_booking_read on public.locations;
create policy locations_public_booking_read
  on public.locations
  for select
  to anon
  using (
    active is true
    and public_visibility is true
    and booking_enabled is true
    and exists (
      select 1
      from public.shops as shop
      where shop.barbershop_id = locations.parent_barbershop_id
        and shop.public_profile_enabled is true
        and shop.is_active is true
        and shop.slug is not null
    )
  );

drop policy if exists location_services_public_booking_read on public.location_services;
create policy location_services_public_booking_read
  on public.location_services
  for select
  to anon
  using (
    active is true
    and exists (
      select 1
      from public.locations as location
      where location.id = location_services.location_id
        and location.parent_barbershop_id = location_services.barbershop_id
        and location.active is true
        and location.public_visibility is true
        and location.booking_enabled is true
    )
  );


drop policy if exists services_public_booking_read on public.services;
create policy services_public_booking_read
  on public.services
  for select
  to anon
  using (
    services.is_active is true
    and exists (
      select 1
      from public.shops as shop
      where shop.barbershop_id = services.barbershop_id
        and shop.public_profile_enabled is true
        and shop.is_active is true
        and shop.slug is not null
    )
    and (
      not exists (
        select 1
        from public.locations as any_location
        where any_location.parent_barbershop_id = services.barbershop_id
          and any_location.active is true
      )
      or exists (
        select 1
        from public.location_services as assignment
        join public.locations as location
          on location.id = assignment.location_id
         and location.parent_barbershop_id = assignment.barbershop_id
        where assignment.barbershop_id = services.barbershop_id
          and assignment.service_id = services.id
          and assignment.active is true
          and location.active is true
          and location.public_visibility is true
          and location.booking_enabled is true
      )
    )
  );

-- The direct policy now uses the allowlisted columns under each location
-- table's own RLS policy, so the anonymous SECURITY DEFINER helper is obsolete.
drop function if exists private.is_public_booking_service(uuid, uuid);

notify pgrst, 'reload schema';

commit;
