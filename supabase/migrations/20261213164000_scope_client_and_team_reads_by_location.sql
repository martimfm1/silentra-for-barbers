begin;

create or replace function private.client_has_location_permission(
  p_client_id uuid,
  p_barbershop_id uuid,
  p_permission_aliases text[]
)
returns boolean
language sql
stable
security definer
set search_path=''
as $function$
  select exists (
    select 1
    from public.appointments appointment
    where appointment.client_id=p_client_id
      and appointment.barbershop_id=p_barbershop_id
      and appointment.location_id is not null
      and private.has_location_permission(appointment.location_id,p_permission_aliases)
  );
$function$;
revoke all on function private.client_has_location_permission(uuid,uuid,text[]) from public,anon;
grant execute on function private.client_has_location_permission(uuid,uuid,text[]) to authenticated,service_role;

drop policy if exists users_read_clients_by_location on public.users;
create policy users_read_clients_by_location
on public.users for select to authenticated
using (
  role='client'
  and private.client_has_location_permission(id,barbershop_id,array['clients']::text[])
);

drop policy if exists users_update_clients_by_location on public.users;
create policy users_update_clients_by_location
on public.users for update to authenticated
using (
  role='client'
  and private.client_has_location_permission(id,barbershop_id,array['clients.manage']::text[])
)
with check (
  role='client'
  and private.client_has_location_permission(id,barbershop_id,array['clients.manage']::text[])
);

drop policy if exists users_read_team_members_by_location on public.users;
create policy users_read_team_members_by_location
on public.users for select to authenticated
using (
  role in ('owner','admin','manager','barber','receptionist','staff')
  and exists (
    select 1
    from public.location_members membership
    where membership.user_id=users.id
      and membership.barbershop_id=users.barbershop_id
      and membership.active=true
      and private.has_location_permission(
        membership.location_id,
        array['team','manage_professionals','professionals']::text[]
      )
  )
);

notify pgrst,'reload schema';
commit;
