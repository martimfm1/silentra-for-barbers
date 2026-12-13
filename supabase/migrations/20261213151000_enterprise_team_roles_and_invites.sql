begin;

-- Seed a consistent, editable permission vocabulary for every existing tenant.
insert into public.enterprise_roles
  (barbershop_id, role_key, name, description, permissions, is_system)
select b.id, roles.role_key, roles.name, roles.description, roles.permissions, true
from public.barbershops b
cross join (values
 ('owner','Proprietário','Controlo integral da organização','{"*":true}'::jsonb),
 ('admin','Administrador global','Gestão global sem transferência de propriedade','{"organization.read":true,"locations.read":true,"locations.manage":true,"appointments.read":true,"appointments.create":true,"appointments.manage":true,"staff.read":true,"staff.manage":true,"services.manage":true,"clients.read":true,"clients.manage":true,"reports.read":true,"pos.manage":true,"inventory.manage":true,"commissions.manage":true,"team.read":true,"team.manage":true,"team.audit":true}'::jsonb),
 ('manager','Gestor de localização','Gestão operacional das localizações atribuídas','{"locations.list_assigned":true,"appointments.read":true,"appointments.create":true,"appointments.manage":true,"staff.read":true,"staff.manage":true,"services.manage":true,"clients.read":true,"clients.manage":true,"reports.read":true,"pos.manage":true,"inventory.manage":true,"commissions.read":true}'::jsonb),
 ('professional','Profissional','Acesso à própria agenda e aos dados operacionais necessários','{"appointments.read":true,"appointments.create":true,"appointments.manage_own":true,"clients.read":true}'::jsonb),
 ('reception','Receção','Gestão de agenda, marcações e clientes','{"appointments.read":true,"appointments.create":true,"appointments.manage":true,"clients.read":true,"clients.manage":true,"services.read":true,"pos.manage":true}'::jsonb)
) as roles(role_key,name,description,permissions)
on conflict (barbershop_id,role_key) do nothing;

-- Existing memberships receive a conservative role mapping. Location assignment
-- remains explicit for multi-location tenants; owners are always global.
insert into public.enterprise_member_scopes
  (barbershop_id,user_id,role_id,scope_type)
select u.barbershop_id,u.id,r.id,
  case when lower(coalesce(u.role::text,''))='owner' then 'global' else 'locations' end
from public.users u
join public.enterprise_roles r on r.barbershop_id=u.barbershop_id
 and r.role_key=case lower(coalesce(u.role::text,''))
   when 'owner' then 'owner'
   when 'admin' then 'admin'
   when 'manager' then 'manager'
   when 'receptionist' then 'reception'
   else 'professional' end
where u.barbershop_id is not null
  and lower(coalesce(u.role::text,'')) <> 'client'
on conflict (barbershop_id,user_id) do nothing;

-- Owners have global scope. Non-owner memberships are assigned only where the
-- existing active location_members relation proves membership.
insert into public.enterprise_member_scope_locations
  (membership_scope_id,barbershop_id,location_id)
select s.id,s.barbershop_id,lm.location_id
from public.enterprise_member_scopes s
join public.location_members lm on lm.user_id=s.user_id
  and lm.barbershop_id=s.barbershop_id and lm.active=true
where s.scope_type='locations'
on conflict do nothing;

-- PostgreSQL UNIQUE treats NULL values as distinct; this index makes the
-- organization-wide override unique as well as each location override.
drop index if exists enterprise_permission_overrides_unique_idx;
create unique index enterprise_permission_overrides_unique_idx
  on public.enterprise_permission_overrides
  (barbershop_id,user_id,coalesce(location_id,'00000000-0000-0000-0000-000000000000'::uuid),permission);

create or replace function public.enterprise_create_team_invite(
  p_email text,
  p_token_hash text,
  p_role_id uuid,
  p_scope_type text,
  p_location_ids uuid[] default '{}',
  p_expires_in_hours integer default 168
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare v_actor uuid:=auth.uid(); v_shop uuid; v_actor_role text; v_role_key text; v_id uuid;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id,lower(coalesce(u.role::text,'')) into v_shop,v_actor_role from public.users u where u.id=v_actor;
  if v_shop is null or v_actor_role<>'owner' then raise exception 'owner_required' using errcode='42501'; end if;
  if p_email is null or p_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    or p_token_hash !~ '^[a-f0-9]{64}$'
    or p_expires_in_hours not in (24,72,168,336) then
    raise exception 'invalid_invite' using errcode='22023';
  end if;
  select role_key into v_role_key from public.enterprise_roles where id=p_role_id and barbershop_id=v_shop;
  if v_role_key is null or v_role_key='owner' then raise exception 'invalid_invite_role' using errcode='22023'; end if;
  if p_scope_type not in ('global','locations') then raise exception 'invalid_scope' using errcode='22023'; end if;
  if p_scope_type='locations' and coalesce(cardinality(p_location_ids),0)=0 then raise exception 'location_scope_required' using errcode='22023'; end if;
  if exists(select 1 from unnest(coalesce(p_location_ids,'{}'::uuid[])) x where not exists(
    select 1 from public.locations l where l.id=x and l.parent_barbershop_id=v_shop and l.active=true
  )) then raise exception 'invalid_location_scope' using errcode='22023'; end if;
  insert into public.enterprise_team_invites(barbershop_id,email,token_hash,role_id,scope_type,location_ids,invited_by,expires_at)
  values(v_shop,lower(trim(p_email)),p_token_hash,p_role_id,p_scope_type,coalesce(p_location_ids,'{}'::uuid[]),v_actor,now()+make_interval(hours=>p_expires_in_hours))
  returning id into v_id;
  insert into public.enterprise_team_audit(barbershop_id,actor_id,invite_id,operation,details)
  values(v_shop,v_actor,v_id,'invite.created',jsonb_build_object('email',lower(trim(p_email)),'role_id',p_role_id,'scope_type',p_scope_type,'location_ids',coalesce(p_location_ids,'{}'::uuid[])));
  return v_id;
end;
$$;

create or replace function public.enterprise_accept_team_invite(p_token_hash text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare v_actor uuid:=auth.uid(); v_email text; v_invite public.enterprise_team_invites%rowtype; v_scope uuid;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  v_email:=lower(coalesce(auth.jwt()->>'email',''));
  if v_email='' then raise exception 'verified_email_required' using errcode='42501'; end if;
  select * into v_invite from public.enterprise_team_invites
   where token_hash=p_token_hash and email=v_email and accepted_at is null
     and revoked_at is null and expires_at>now()
   for update;
  if not found then raise exception 'invite_invalid_expired_or_email_mismatch' using errcode='22023'; end if;
  if exists(select 1 from public.users u where u.id=v_actor and u.barbershop_id is not null and u.barbershop_id<>v_invite.barbershop_id) then
    raise exception 'user_already_belongs_to_another_organization' using errcode='42501';
  end if;
  update public.users set barbershop_id=v_invite.barbershop_id,
    role=case (select role_key from public.enterprise_roles where id=v_invite.role_id) when 'admin' then 'admin' when 'manager' then 'manager' when 'reception' then 'receptionist' else 'barber' end
   where id=v_actor;
  insert into public.enterprise_member_scopes(barbershop_id,user_id,role_id,scope_type,created_by)
  values(v_invite.barbershop_id,v_actor,v_invite.role_id,v_invite.scope_type,v_invite.invited_by)
  on conflict(barbershop_id,user_id) do update set role_id=excluded.role_id,scope_type=excluded.scope_type
  returning id into v_scope;
  delete from public.enterprise_member_scope_locations where membership_scope_id=v_scope;
  if v_invite.scope_type='locations' then
    insert into public.enterprise_member_scope_locations(membership_scope_id,barbershop_id,location_id)
    select v_scope,v_invite.barbershop_id,x from unnest(v_invite.location_ids) x;
  end if;
  update public.enterprise_team_invites set accepted_at=now(),accepted_by=v_actor where id=v_invite.id;
  insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,invite_id,operation,details)
  values(v_invite.barbershop_id,v_actor,v_actor,v_invite.id,'invite.accepted','{}'::jsonb);
  return v_invite.barbershop_id;
end;
$$;

create or replace function public.enterprise_revoke_team_invite(p_invite_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_shop uuid; v_role text;
begin
  select barbershop_id,lower(coalesce(role::text,'')) into v_shop,v_role from public.users where id=v_actor;
  if v_actor is null or v_role<>'owner' or v_shop is null then raise exception 'owner_required' using errcode='42501'; end if;
  update public.enterprise_team_invites set revoked_at=now()
   where id=p_invite_id and barbershop_id=v_shop and accepted_at is null and revoked_at is null;
  if not found then raise exception 'invite_not_found' using errcode='P0002'; end if;
  insert into public.enterprise_team_audit(barbershop_id,actor_id,invite_id,operation,details)
  values(v_shop,v_actor,p_invite_id,'invite.revoked','{}'::jsonb);
end;
$$;

revoke all on function public.enterprise_create_team_invite(text,text,uuid,text,uuid[],integer) from public,anon;
revoke all on function public.enterprise_accept_team_invite(text) from public,anon;
revoke all on function public.enterprise_revoke_team_invite(uuid) from public,anon;
grant execute on function public.enterprise_create_team_invite(text,text,uuid,text,uuid[],integer) to authenticated;
grant execute on function public.enterprise_accept_team_invite(text) to authenticated;
grant execute on function public.enterprise_revoke_team_invite(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
