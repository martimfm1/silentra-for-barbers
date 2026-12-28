-- Public booking service visibility must not require anon SELECT on
-- internal location tables. Keep the decision in a narrowly scoped helper.
create or replace function private.is_public_booking_service(
  p_service_id uuid,
  p_barbershop_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.services as service
    join public.shops as shop
      on shop.barbershop_id = service.barbershop_id
    where service.id = p_service_id
      and service.barbershop_id = p_barbershop_id
      and service.is_active is true
      and shop.public_profile_enabled is true
      and shop.is_active is true
      and shop.slug is not null
      and (
        not exists (
          select 1
          from public.locations as any_location
          where any_location.parent_barbershop_id = p_barbershop_id
            and any_location.active is true
        )
        or exists (
          select 1
          from public.location_services as assignment
          join public.locations as location
            on location.id = assignment.location_id
           and location.parent_barbershop_id = assignment.barbershop_id
          where assignment.barbershop_id = p_barbershop_id
            and assignment.service_id = p_service_id
            and assignment.active is true
            and location.active is true
            and location.public_visibility is true
            and location.booking_enabled is true
        )
      )
  );
$function$;

grant usage on schema private to anon;
revoke all on function private.is_public_booking_service(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.is_public_booking_service(uuid, uuid)
  to anon;

drop policy if exists services_public_booking_read on public.services;
create policy services_public_booking_read
  on public.services
  for select
  to anon
  using (
    private.is_public_booking_service(id, barbershop_id)
  );

comment on function private.is_public_booking_service(uuid, uuid) is
  'Narrow SECURITY DEFINER predicate for anonymous public booking service visibility; does not expose location rows.';
