begin;

create or replace function public.enterprise_create_team_invite(
  p_email text,p_token_hash text,p_role_id uuid,p_scope_type text,
  p_location_ids uuid[] default '{}',p_expires_in_hours integer default 168
) returns uuid language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=auth.uid(); v_shop uuid; v_actor_role text; v_actor_scope_id uuid;
  v_actor_permissions jsonb; v_actor_scope_type text; v_role_key text; v_target_permissions jsonb; v_id uuid;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id,lower(coalesce(u.role::text,'')) into v_shop,v_actor_role
    from public.users u where u.id=v_actor;
  if v_shop is null then raise exception 'team_management_required' using errcode='42501'; end if;
  if v_actor_role<>'owner' then
    select s.id,s.scope_type,r.role_key,r.permissions into v_actor_scope_id,v_actor_scope_type,v_actor_role,v_actor_permissions
      from public.enterprise_member_scopes s join public.enterprise_roles r
        on r.id=s.role_id and r.barbershop_id=s.barbershop_id
     where s.barbershop_id=v_shop and s.user_id=v_actor;
    if v_actor_scope_id is null then raise exception 'team_management_required' using errcode='42501'; end if;
    if coalesce(
      (select o.allowed from public.enterprise_permission_overrides o
        where o.barbershop_id=v_shop and o.user_id=v_actor and o.location_id is null
          and o.permission='team.manage' limit 1),
      (v_actor_permissions->>'team.manage')::boolean,
      false
    ) is not true then
      raise exception 'team_management_required' using errcode='42501';
    end if;
  end if;
  if p_email is null or p_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    or p_token_hash !~ '^[a-f0-9]{64}$' or p_expires_in_hours not in (24,72,168,336) then
    raise exception 'invalid_invite' using errcode='22023';
  end if;
  if exists(select 1 from public.users u where lower(u.email)=lower(trim(p_email)) and u.barbershop_id is not null) then
    raise exception 'member_already_assigned_to_an_organization' using errcode='23505';
  end if;
  select r.role_key,r.permissions into v_role_key,v_target_permissions
    from public.enterprise_roles r where r.id=p_role_id and r.barbershop_id=v_shop;
  if v_role_key is null or v_role_key='owner' then raise exception 'invalid_invite_role' using errcode='22023'; end if;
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
  if v_actor_role<>'owner' then
    if v_role_key='admin' or p_scope_type='global' then raise exception 'cannot_grant_global_or_admin_access' using errcode='42501'; end if;
    if exists(select 1 from jsonb_each(coalesce(v_target_permissions,'{}'::jsonb)) e
      where e.value='true'::jsonb and coalesce(v_actor_permissions->e.key,'false'::jsonb)<>'true'::jsonb) then
      raise exception 'cannot_grant_unheld_permission' using errcode='42501';
    end if;
    if v_actor_scope_type<>'global' and exists(select 1 from unnest(p_location_ids) x where not exists(
      select 1 from public.enterprise_member_scope_locations sl
       where sl.membership_scope_id=v_actor_scope_id and sl.location_id=x and sl.barbershop_id=v_shop
    )) then raise exception 'cannot_assign_unmanaged_location' using errcode='42501'; end if;
  end if;
  update public.enterprise_team_invites set revoked_at=now()
   where barbershop_id=v_shop and accepted_at is null and revoked_at is null and expires_at<=now();
  insert into public.enterprise_team_invites(barbershop_id,email,token_hash,role_id,scope_type,location_ids,invited_by,expires_at)
  values(v_shop,lower(trim(p_email)),p_token_hash,p_role_id,p_scope_type,coalesce(p_location_ids,'{}'::uuid[]),v_actor,now()+make_interval(hours=>p_expires_in_hours))
  returning id into v_id;
  insert into public.enterprise_team_audit(barbershop_id,actor_id,invite_id,operation,details)
  values(v_shop,v_actor,v_id,'invite.created',jsonb_build_object('email',lower(trim(p_email)),'role_id',p_role_id,'scope_type',p_scope_type,'location_ids',coalesce(p_location_ids,'{}'::uuid[])));
  return v_id;
end;
$$;

create or replace function public.enterprise_revoke_team_invite(p_invite_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=auth.uid(); v_shop uuid; v_actor_role text; v_actor_scope_id uuid;
  v_actor_permissions jsonb; v_invite public.enterprise_team_invites%rowtype; v_actor_scope_type text; v_invite_role text;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id,lower(coalesce(u.role::text,'')) into v_shop,v_actor_role
    from public.users u where u.id=v_actor;
  if v_shop is null then raise exception 'team_management_required' using errcode='42501'; end if;
  if v_actor_role<>'owner' then
    select s.id,s.scope_type,r.role_key,r.permissions into v_actor_scope_id,v_actor_scope_type,v_actor_role,v_actor_permissions
      from public.enterprise_member_scopes s join public.enterprise_roles r
        on r.id=s.role_id and r.barbershop_id=s.barbershop_id
     where s.barbershop_id=v_shop and s.user_id=v_actor;
    if v_actor_scope_id is null then raise exception 'team_management_required' using errcode='42501'; end if;
    if coalesce(
      (select o.allowed from public.enterprise_permission_overrides o
        where o.barbershop_id=v_shop and o.user_id=v_actor and o.location_id is null
          and o.permission='team.manage' limit 1),
      (v_actor_permissions->>'team.manage')::boolean,
      false
    ) is not true then
      raise exception 'team_management_required' using errcode='42501';
    end if;
  end if;
  select * into v_invite from public.enterprise_team_invites
   where id=p_invite_id and barbershop_id=v_shop and accepted_at is null and revoked_at is null
   for update;
  if not found then raise exception 'invite_not_pending' using errcode='22023'; end if;
  if v_actor_role<>'owner' then
    select role_key into v_invite_role from public.enterprise_roles
      where id=v_invite.role_id and barbershop_id=v_shop;
    if v_invite.scope_type='global' or v_invite_role='admin'
      or (v_actor_scope_type<>'global' and exists(select 1 from unnest(v_invite.location_ids) x where not exists(
        select 1 from public.enterprise_member_scope_locations sl
         where sl.membership_scope_id=v_actor_scope_id and sl.location_id=x and sl.barbershop_id=v_shop
      ))) then raise exception 'cannot_revoke_unmanaged_invite' using errcode='42501'; end if;
  end if;
  update public.enterprise_team_invites set revoked_at=now() where id=v_invite.id;
  insert into public.enterprise_team_audit(barbershop_id,actor_id,invite_id,operation,details)
  values(v_shop,v_actor,v_invite.id,'invite.revoked',jsonb_build_object('email',v_invite.email));
end;
$$;

revoke all on function public.enterprise_create_team_invite(text,text,uuid,text,uuid[],integer) from public,anon;
grant execute on function public.enterprise_create_team_invite(text,text,uuid,text,uuid[],integer) to authenticated;
revoke all on function public.enterprise_revoke_team_invite(uuid) from public,anon;
grant execute on function public.enterprise_revoke_team_invite(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
