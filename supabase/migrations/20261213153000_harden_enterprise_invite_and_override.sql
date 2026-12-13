begin;

create or replace function public.enterprise_set_permission_override(
  p_user_id uuid,p_permission text,p_allowed boolean,p_location_id uuid default null
) returns void language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_shop uuid; v_actor_role text; v_target_role text;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id,lower(coalesce(u.role::text,'')) into v_shop,v_actor_role from public.users u where u.id=v_actor;
  if v_shop is null then raise exception 'team_management_required' using errcode='42501'; end if;
  if v_actor_role<>'owner' then
    select r.role_key into v_actor_role from public.enterprise_member_scopes s
      join public.enterprise_roles r on r.id=s.role_id and r.barbershop_id=s.barbershop_id
     where s.barbershop_id=v_shop and s.user_id=v_actor;
  end if;
  if v_actor_role not in ('owner','admin') then raise exception 'team_management_required' using errcode='42501'; end if;
  select lower(coalesce(u.role::text,'')) into v_target_role from public.users u where u.id=p_user_id and u.barbershop_id=v_shop;
  if v_target_role is null or v_target_role='owner' then raise exception 'invalid_target_member' using errcode='42501'; end if;
  if v_actor_role<>'owner' and (p_allowed or p_permission in ('team.manage','team.audit','billing.manage','organization.manage','locations.manage')) then
    raise exception 'cannot_grant_privilege' using errcode='42501';
  end if;
  if p_permission !~ '^[a-z][a-z0-9_.]{1,79}$' then raise exception 'invalid_permission' using errcode='22023'; end if;
  if p_location_id is not null and not exists(select 1 from public.locations l where l.id=p_location_id and l.parent_barbershop_id=v_shop and l.active=true) then
    raise exception 'invalid_location_scope' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_shop::text||':'||p_user_id::text||':'||coalesce(p_location_id::text,'global')||':'||p_permission,0));
  delete from public.enterprise_permission_overrides
   where barbershop_id=v_shop and user_id=p_user_id
     and location_id is not distinct from p_location_id and permission=p_permission;
  insert into public.enterprise_permission_overrides(barbershop_id,user_id,location_id,permission,allowed,created_by,updated_at)
  values(v_shop,p_user_id,p_location_id,p_permission,p_allowed,v_actor,now());
  insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,operation,details)
  values(v_shop,v_actor,p_user_id,'member.permission.overridden',jsonb_build_object('permission',p_permission,'allowed',p_allowed,'location_id',p_location_id));
end;
$$;

create or replace function public.enterprise_create_team_invite(
  p_email text,p_token_hash text,p_role_id uuid,p_scope_type text,
  p_location_ids uuid[] default '{}',p_expires_in_hours integer default 168
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_shop uuid; v_actor_role text; v_role_key text; v_id uuid;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id,lower(coalesce(u.role::text,'')) into v_shop,v_actor_role from public.users u where u.id=v_actor;
  if v_shop is null or v_actor_role<>'owner' then raise exception 'owner_required' using errcode='42501'; end if;
  if p_email is null or p_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    or p_token_hash !~ '^[a-f0-9]{64}$' or p_expires_in_hours not in (24,72,168,336) then
    raise exception 'invalid_invite' using errcode='22023';
  end if;
  if exists(select 1 from public.users u where u.barbershop_id=v_shop and lower(u.email)=lower(trim(p_email)) and u.role<>'client') then
    raise exception 'member_already_exists' using errcode='23505';
  end if;
  select role_key into v_role_key from public.enterprise_roles where id=p_role_id and barbershop_id=v_shop;
  if v_role_key is null or v_role_key='owner' then raise exception 'invalid_invite_role' using errcode='22023'; end if;
  if p_scope_type not in ('global','locations') then raise exception 'invalid_scope' using errcode='22023'; end if;
  if p_scope_type='locations' and coalesce(cardinality(p_location_ids),0)=0 then raise exception 'location_scope_required' using errcode='22023'; end if;
  if exists(select 1 from unnest(coalesce(p_location_ids,'{}'::uuid[])) x where not exists(
    select 1 from public.locations l where l.id=x and l.parent_barbershop_id=v_shop and l.active=true
  )) then raise exception 'invalid_location_scope' using errcode='22023'; end if;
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

notify pgrst,'reload schema';
commit;
