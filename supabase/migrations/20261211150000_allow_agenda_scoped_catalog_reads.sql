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

-- These SECURITY DEFINER helpers validate appointment references without
-- broadening catalog SELECT policies. They avoid subqueries being hidden by
-- the caller's separate catalog RLS while preserving tenant + location checks.
create or replace function private.appointment_service_scope_valid(
  p_barbershop_id uuid,
  p_service_id uuid,
  p_location_id uuid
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
    where service.id = p_service_id
      and service.barbershop_id = p_barbershop_id
  )
  and (
    (p_location_id is null and private.has_barbershop_permission(
      p_barbershop_id, array['agenda','appointments']::text[]
    ))
    or (p_location_id is not null and private.has_location_permission(
      p_location_id, array['agenda','appointments']::text[]
    ))
  )
  and (
    p_location_id is null
    or exists (
      select 1
      from public.location_services as assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.location_id = p_location_id
        and assignment.service_id = p_service_id
        and assignment.active = true
    )
  );
$function$;

create or replace function private.appointment_professional_scope_valid(
  p_barbershop_id uuid,
  p_professional_id uuid,
  p_location_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_professional_id is null
    or (
      exists (
        select 1
        from public.professionals as professional
        where professional.id = p_professional_id
          and professional.barbershop_id = p_barbershop_id
          and professional.active = true
      )
      and (
        p_location_id is null
        or exists (
          select 1
          from public.professional_locations as assignment
          where assignment.barbershop_id = p_barbershop_id
            and assignment.location_id = p_location_id
            and assignment.professional_id = p_professional_id
            and assignment.active = true
        )
      )
    )
    and (
      (p_location_id is null and private.has_barbershop_permission(
        p_barbershop_id, array['agenda','appointments']::text[]
      ))
      or (p_location_id is not null and private.has_location_permission(
        p_location_id, array['agenda','appointments']::text[]
      ))
    );
$function$;

revoke all on function private.appointment_service_scope_valid(uuid, uuid, uuid)
  from public, anon;
grant execute on function private.appointment_service_scope_valid(uuid, uuid, uuid)
  to authenticated, service_role;

revoke all on function private.appointment_professional_scope_valid(uuid, uuid, uuid)
  from public, anon;
grant execute on function private.appointment_professional_scope_valid(uuid, uuid, uuid)
  to authenticated, service_role;

-- Keep catalog reads scoped to the existing team/services permissions or an
-- explicit location membership. Appointment writes use the private helpers
-- above rather than expanding catalog visibility to all agenda users.
drop policy if exists professionals_location_read on public.professionals;
create policy professionals_location_read
on public.professionals for select to authenticated
using (
  private.has_barbershop_permission(
    barbershop_id,
    array['team','manage_professionals','team_management','manage_team','professionals']::text[]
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
    array['services']::text[]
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

-- Appointment reference validation must not depend on catalog SELECT RLS.
drop policy if exists appointments_location_insert on public.appointments;
create policy appointments_location_insert
on public.appointments for insert to authenticated
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and status = any(array['pending'::public.appointment_status, 'scheduled'::public.appointment_status])
  and private.appointment_service_scope_valid(barbershop_id, service_id, location_id)
  and private.appointment_professional_scope_valid(barbershop_id, professional_id, location_id)
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

drop policy if exists appointments_location_update on public.appointments;
create policy appointments_location_update
on public.appointments for update to authenticated
using (
  (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
  or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
)
with check (
  (
    (location_id is null and private.has_barbershop_permission(barbershop_id, array['agenda','appointments']::text[]))
    or (location_id is not null and private.has_location_permission(location_id, array['agenda','appointments']::text[]))
  )
  and private.appointment_service_scope_valid(barbershop_id, service_id, location_id)
  and private.appointment_professional_scope_valid(barbershop_id, professional_id, location_id)
  and (
    client_id is null
    or exists (
      select 1 from public.users as client
      where client.id = appointments.client_id
        and client.barbershop_id = appointments.barbershop_id
        and client.role = 'client'
    )
  )
);

notify pgrst, 'reload schema';

commit;
