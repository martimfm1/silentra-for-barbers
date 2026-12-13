begin;

create or replace function public.remove_barbershop_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
  v_actor uuid:=auth.uid();
  v_shop uuid;
  v_actor_role text;
  v_target_role text;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;

  select u.barbershop_id,lower(coalesce(u.role::text,''))
    into v_shop,v_actor_role
  from public.users u where u.id=v_actor;

  if v_shop is null or v_actor_role<>'owner' then
    raise exception 'team_permission_required' using errcode='42501';
  end if;

  select lower(coalesce(u.role::text,''))
    into v_target_role
  from public.users u
  where u.id=p_user_id and u.barbershop_id=v_shop
  for update;

  if v_target_role is null then raise exception 'member_not_found' using errcode='22023'; end if;
  if v_target_role='owner' then raise exception 'owner_role_is_immutable' using errcode='42501'; end if;
  if v_target_role='client' then raise exception 'clients_are_not_team_members' using errcode='22023'; end if;

  insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,operation,details)
  values(v_shop,v_actor,p_user_id,'member.removed',jsonb_build_object('target_role',v_target_role));

  update public.professionals p set active=false
   where p.barbershop_id=v_shop and p.user_id=p_user_id;

  update public.users u set barbershop_id=null,role='client'
   where u.id=p_user_id and u.barbershop_id=v_shop;

  delete from public.barbershop_member_permissions permissions
   where permissions.user_id=p_user_id and permissions.barbershop_id=v_shop;
end;
$$;

revoke all on function public.remove_barbershop_member(uuid) from public,anon,authenticated;
grant execute on function public.remove_barbershop_member(uuid) to authenticated,service_role;

notify pgrst,'reload schema';
commit;
