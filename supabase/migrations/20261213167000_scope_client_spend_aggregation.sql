begin;

create or replace function public.get_client_completed_total_spent_scoped(
  p_barbershop_id uuid,
  p_client_id uuid,
  p_location_ids uuid[],
  p_actor_user_id uuid
)
returns numeric
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_scope_id uuid;
  v_scope_type text;
begin
  select member_scope.id,member_scope.scope_type
    into v_scope_id,v_scope_type
  from public.enterprise_member_scopes member_scope
  where member_scope.barbershop_id=p_barbershop_id
    and member_scope.user_id=p_actor_user_id;

  if v_scope_id is null or coalesce(cardinality(p_location_ids),0)=0 then
    raise exception 'location_scope_required' using errcode='42501';
  end if;

  if exists (
    select 1 from unnest(p_location_ids) requested(location_id)
    where not exists (
      select 1 from public.locations location
      where location.id=requested.location_id
        and location.parent_barbershop_id=p_barbershop_id
        and location.active=true
    )
  ) then raise exception 'invalid_location_scope' using errcode='42501'; end if;

  if v_scope_type='locations' and exists (
    select 1 from unnest(p_location_ids) requested(location_id)
    where not exists (
      select 1 from public.enterprise_member_scope_locations assigned
      where assigned.membership_scope_id=v_scope_id
        and assigned.barbershop_id=p_barbershop_id
        and assigned.location_id=requested.location_id
    )
  ) then raise exception 'cannot_access_unassigned_location' using errcode='42501'; end if;

  return (
    select coalesce(sum(coalesce(appointment.service_price,0)+coalesce(appointment.value_products,0)),0)::numeric
    from public.appointments appointment
    where appointment.barbershop_id=p_barbershop_id
      and appointment.client_id=p_client_id
      and appointment.location_id=any(p_location_ids)
      and appointment.status='completed'
  );
end;
$function$;

revoke all on function public.get_client_completed_total_spent_scoped(uuid,uuid,uuid[],uuid)
  from public,anon,authenticated;
grant execute on function public.get_client_completed_total_spent_scoped(uuid,uuid,uuid[],uuid)
  to service_role;

notify pgrst,'reload schema';
commit;
