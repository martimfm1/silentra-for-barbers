begin;

create or replace function public.enterprise_set_member_access(
  p_user_id uuid,p_role_id uuid,p_scope_type text,p_location_ids uuid[] default '{}'
) returns uuid language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=auth.uid(); v_shop uuid; v_actor_role text; v_target_role text;
  v_role_key text; v_scope_id uuid; v_actor_scope_id uuid;
  v_actor_permissions jsonb; v_target_permissions jsonb; v_actor_scope_type text;
  v_target_scope_id uuid; v_target_scope_type text; v_target_enterprise_role text;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id,lower(coalesce(u.role::text,'')) into v_shop,v_actor_role from public.users u where u.id=v_actor;
  if v_shop is null then raise exception 'team_management_required' using errcode='42501'; end if;
  if v_actor_role<>'owner' then
    select s.id,s.scope_type,r.role_key,r.permissions into v_actor_scope_id,v_actor_scope_type,v_actor_role,v_actor_permissions
      from public.enterprise_member_scopes s join public.enterprise_roles r
        on r.id=s.role_id and r.barbershop_id=s.barbershop_id
     where s.barbershop_id=v_shop and s.user_id=v_actor;
  end if;
  if v_actor_role<>'owner'
    and coalesce(
      (
        select permission_override.allowed
        from public.enterprise_permission_overrides permission_override
        where permission_override.barbershop_id=v_shop
          and permission_override.user_id=v_actor
          and permission_override.location_id is null
          and permission_override.permission='team.manage'
        limit 1
      ),
      (v_actor_permissions->>'team.manage')::boolean,
      false
    ) is not true then
    raise exception 'team_management_required' using errcode='42501';
  end if;
  select lower(coalesce(u.role::text,'')) into v_target_role from public.users u
   where u.id=p_user_id and u.barbershop_id=v_shop for update;
  if v_target_role is null or v_target_role='owner' then raise exception 'invalid_target_member' using errcode='42501'; end if;
  select s.id,s.scope_type,r.role_key into v_target_scope_id,v_target_scope_type,v_target_enterprise_role
    from public.enterprise_member_scopes s join public.enterprise_roles r
      on r.id=s.role_id and r.barbershop_id=s.barbershop_id
   where s.barbershop_id=v_shop and s.user_id=p_user_id;
  if v_actor_role<>'owner' and (v_target_scope_type='global' or v_target_enterprise_role='admin' or v_target_role='admin') then
    raise exception 'cannot_manage_global_member' using errcode='42501';
  end if;
  if v_actor_role<>'owner' and v_actor_scope_type<>'global' and exists(
    select 1 from public.enterprise_member_scope_locations target_location
    where target_location.membership_scope_id=v_target_scope_id
      and not exists(select 1 from public.enterprise_member_scope_locations actor_location
        where actor_location.membership_scope_id=v_actor_scope_id and actor_location.location_id=target_location.location_id)
  ) then raise exception 'cannot_manage_member_outside_scope' using errcode='42501'; end if;
  select r.role_key,r.permissions into v_role_key,v_target_permissions
    from public.enterprise_roles r where r.id=p_role_id and r.barbershop_id=v_shop;
  if v_role_key is null or v_role_key='owner' then raise exception 'invalid_role' using errcode='22023'; end if;
  if v_actor_role<>'owner' then
    if v_role_key='admin' or p_scope_type='global' then raise exception 'cannot_grant_privilege' using errcode='42501'; end if;
    if exists(select 1 from jsonb_each(coalesce(v_target_permissions,'{}'::jsonb)) e
      where e.value='true'::jsonb and coalesce(v_actor_permissions->e.key,'false'::jsonb)<>'true'::jsonb) then
      raise exception 'cannot_grant_unheld_permission' using errcode='42501';
    end if;
  end if;
  if p_scope_type not in ('global','locations') then raise exception 'invalid_scope' using errcode='22023'; end if;
  if p_scope_type='global' and coalesce(cardinality(p_location_ids),0)>0 then
    raise exception 'global_scope_cannot_include_location_ids' using errcode='22023';
  end if;
  if coalesce(cardinality(p_location_ids),0) <> (
    select count(distinct ids.location_id) from unnest(coalesce(p_location_ids,'{}'::uuid[])) as ids(location_id)
  ) then raise exception 'duplicate_location_ids' using errcode='22023'; end if;
  if p_scope_type='locations' and coalesce(cardinality(p_location_ids),0)=0 then raise exception 'location_scope_required' using errcode='22023'; end if;
  if exists(select 1 from unnest(coalesce(p_location_ids,'{}'::uuid[])) x where not exists(
    select 1 from public.locations l where l.id=x and l.parent_barbershop_id=v_shop and l.active=true
  )) then raise exception 'invalid_location_scope' using errcode='22023'; end if;
  if v_actor_role<>'owner' and v_actor_scope_type<>'global' and exists(
    select 1 from unnest(p_location_ids) x where not exists(
      select 1 from public.enterprise_member_scope_locations sl
       where sl.membership_scope_id=v_actor_scope_id and sl.location_id=x and sl.barbershop_id=v_shop
    )
  ) then raise exception 'cannot_assign_unmanaged_location' using errcode='42501'; end if;
  insert into public.enterprise_member_scopes(barbershop_id,user_id,role_id,scope_type,created_by)
  values(v_shop,p_user_id,p_role_id,p_scope_type,v_actor)
  on conflict(barbershop_id,user_id) do update set role_id=excluded.role_id,scope_type=excluded.scope_type,created_by=v_actor
  returning id into v_scope_id;
  if v_actor_role='owner' or v_actor_scope_type='global' then
    delete from public.enterprise_member_scope_locations where membership_scope_id=v_scope_id;
  else
    delete from public.enterprise_member_scope_locations target_location
     where target_location.membership_scope_id=v_scope_id
       and target_location.location_id in (
         select actor_location.location_id from public.enterprise_member_scope_locations actor_location
         where actor_location.membership_scope_id=v_actor_scope_id and actor_location.barbershop_id=v_shop
       );
  end if;
  if p_scope_type='locations' then
    insert into public.enterprise_member_scope_locations(membership_scope_id,barbershop_id,location_id)
    select v_scope_id,v_shop,x from unnest(p_location_ids) x;
  end if;
  insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,operation,details)
  values(v_shop,v_actor,p_user_id,'member.access.updated',jsonb_build_object('role_id',p_role_id,'scope_type',p_scope_type,'location_ids',coalesce(p_location_ids,'{}'::uuid[])));
  return v_scope_id;
end;
$$;

create or replace function public.enterprise_set_permission_override(
  p_user_id uuid,p_permission text,p_allowed boolean,p_location_id uuid default null
) returns void language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_shop uuid; v_actor_role text; v_target_role text; v_actor_scope_id uuid; v_actor_permissions jsonb; v_actor_scope_type text; v_target_scope_id uuid; v_target_scope_type text; v_target_enterprise_role text;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id,lower(coalesce(u.role::text,'')) into v_shop,v_actor_role from public.users u where u.id=v_actor;
  if v_shop is null then raise exception 'team_management_required' using errcode='42501'; end if;
  if v_actor_role<>'owner' then
    select s.id,s.scope_type,r.role_key,r.permissions into v_actor_scope_id,v_actor_scope_type,v_actor_role,v_actor_permissions from public.enterprise_member_scopes s
      join public.enterprise_roles r on r.id=s.role_id and r.barbershop_id=s.barbershop_id
     where s.barbershop_id=v_shop and s.user_id=v_actor;
  end if;
  if v_actor_role<>'owner' and coalesce(
    (select permission_override.allowed from public.enterprise_permission_overrides permission_override
      where permission_override.barbershop_id=v_shop and permission_override.user_id=v_actor
        and permission_override.location_id is null and permission_override.permission='team.manage'
      limit 1),
    (v_actor_permissions->>'team.manage')::boolean,
    false
  ) is not true then raise exception 'team_management_required' using errcode='42501'; end if;
  select lower(coalesce(u.role::text,'')) into v_target_role from public.users u where u.id=p_user_id and u.barbershop_id=v_shop;
  if v_target_role is null or v_target_role='owner' then raise exception 'invalid_target_member' using errcode='42501'; end if;
  select s.id,s.scope_type,r.role_key into v_target_scope_id,v_target_scope_type,v_target_enterprise_role
    from public.enterprise_member_scopes s join public.enterprise_roles r
      on r.id=s.role_id and r.barbershop_id=s.barbershop_id
   where s.barbershop_id=v_shop and s.user_id=p_user_id;
  if v_actor_role<>'owner' and (p_allowed or p_location_id is null or v_target_scope_type='global' or v_target_enterprise_role='admin') then
    raise exception 'cannot_grant_or_change_global_permission' using errcode='42501';
  end if;
  if p_permission !~ '^[a-z][a-z0-9_.]{1,79}$' then raise exception 'invalid_permission' using errcode='22023'; end if;
  if p_location_id is not null and not exists(select 1 from public.locations l where l.id=p_location_id and l.parent_barbershop_id=v_shop and l.active=true) then
    raise exception 'invalid_location_scope' using errcode='22023';
  end if;
  if v_actor_role<>'owner' and v_actor_scope_type<>'global' and p_location_id is not null and not exists(
    select 1 from public.enterprise_member_scope_locations sl
    where sl.membership_scope_id=v_actor_scope_id and sl.location_id=p_location_id and sl.barbershop_id=v_shop
  ) then raise exception 'cannot_manage_unassigned_location' using errcode='42501'; end if;
  if v_actor_role<>'owner' and p_location_id is not null and not exists(
    select 1 from public.enterprise_member_scope_locations target_location
    where target_location.membership_scope_id=v_target_scope_id and target_location.location_id=p_location_id and target_location.barbershop_id=v_shop
  ) then raise exception 'cannot_override_member_outside_scope' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_shop::text||':'||p_user_id::text||':'||coalesce(p_location_id::text,'global')||':'||p_permission,0));
  delete from public.enterprise_permission_overrides where barbershop_id=v_shop and user_id=p_user_id
    and location_id is not distinct from p_location_id and permission=p_permission;
  insert into public.enterprise_permission_overrides(barbershop_id,user_id,location_id,permission,allowed,created_by,updated_at)
  values(v_shop,p_user_id,p_location_id,p_permission,p_allowed,v_actor,now());
  insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,operation,details)
  values(v_shop,v_actor,p_user_id,'member.permission.overridden',jsonb_build_object('permission',p_permission,'allowed',p_allowed,'location_id',p_location_id));
end;
$$;

create or replace function private.audit_enterprise_team_membership_change()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_shop uuid; v_operation text; v_details jsonb;
begin
  if old.barbershop_id is distinct from new.barbershop_id then
    v_shop:=coalesce(new.barbershop_id,old.barbershop_id);
    v_operation:=case when new.barbershop_id is null then 'member.removed' else 'member.organization.changed' end;
    v_details:=jsonb_build_object('previous_barbershop_id',old.barbershop_id,'new_barbershop_id',new.barbershop_id,'previous_role',old.role,'new_role',new.role);
    insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,operation,details)
    values(v_shop,auth.uid(),new.id,v_operation,v_details);
  elsif old.role is distinct from new.role then
    insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,operation,details)
    values(new.barbershop_id,auth.uid(),new.id,'member.legacy_role.changed',jsonb_build_object('previous_role',old.role,'new_role',new.role));
  end if;
  return new;
end;
$$;
drop trigger if exists users_enterprise_team_audit on public.users;
create trigger users_enterprise_team_audit
after update of barbershop_id,role on public.users
for each row execute function private.audit_enterprise_team_membership_change();
revoke all on function private.audit_enterprise_team_membership_change() from public,anon,authenticated;
grant execute on function private.audit_enterprise_team_membership_change() to service_role;

notify pgrst,'reload schema';
commit;
