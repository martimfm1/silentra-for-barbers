begin;

-- Location lifecycle RPCs are SECURITY DEFINER and must never be callable
-- directly by browser roles. Application routes authorize Enterprise access
-- and quotas before invoking them with the server-side service_role client.
revoke all on function public.create_location_atomic(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_location_atomic(uuid, jsonb)
  to service_role;

revoke all on function public.update_location_atomic(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.update_location_atomic(uuid, uuid, jsonb)
  to service_role;

-- Agenda-authorized staff must be able to resolve the service and professional
-- references used by the appointment RLS checks. Location-scoped staff remain
-- restricted to assignments at locations for which they hold permission.
-- This also preserves legacy tenants that have no location rows yet.
drop policy if exists professionals_location_read on public.professionals;
create policy professionals_location_read
on public.professionals for select to authenticated
using (
  private.has_barbershop_permission(
    barbershop_id,
    array[
      'team','manage_professionals','team_management','manage_team',
      'professionals','agenda','appointments'
    ]::text[]
  )
  or exists (
    select 1
    from public.professional_locations as assignment
    where assignment.barbershop_id = professionals.barbershop_id
      and assignment.professional_id = professionals.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array[
          'team','manage_professionals','team_management','manage_team',
          'professionals','agenda','appointments'
        ]::text[]
      )
  )
);

drop policy if exists services_location_read on public.services;
create policy services_location_read
on public.services for select to authenticated
using (
  private.has_barbershop_permission(
    barbershop_id,
    array['services','agenda','appointments']::text[]
  )
  or exists (
    select 1
    from public.location_services as assignment
    where assignment.barbershop_id = services.barbershop_id
      and assignment.service_id = services.id
      and assignment.active = true
      and private.has_location_permission(
        assignment.location_id,
        array['services','agenda','appointments']::text[]
      )
  )
);

notify pgrst, 'reload schema';

commit;
