begin;

create schema if not exists private;

create table if not exists public.enterprise_roles (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  role_key text not null,
  name text not null check (char_length(trim(name)) between 2 and 80),
  description text,
  permissions jsonb not null default '{}'::jsonb check (jsonb_typeof(permissions) = 'object'),
  is_system boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barbershop_id, role_key),
  check (role_key ~ '^[a-z][a-z0-9_]{1,39}$')
);

create table if not exists public.enterprise_member_scopes (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role_id uuid not null references public.enterprise_roles(id) on delete restrict,
  scope_type text not null default 'locations' check (scope_type in ('global','locations')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (barbershop_id, user_id)
);

create table if not exists public.enterprise_member_scope_locations (
  membership_scope_id uuid not null references public.enterprise_member_scopes(id) on delete cascade,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (membership_scope_id, location_id)
);

create table if not exists public.enterprise_permission_overrides (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  location_id uuid references public.locations(id) on delete cascade,
  permission text not null,
  allowed boolean not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barbershop_id, user_id, location_id, permission),
  check (permission ~ '^[a-z][a-z0-9_.]{1,79}$')
);

create table if not exists public.enterprise_team_invites (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  email text not null,
  token_hash text not null unique,
  role_id uuid not null references public.enterprise_roles(id) on delete restrict,
  scope_type text not null default 'locations' check (scope_type in ('global','locations')),
  location_ids uuid[] not null default '{}',
  invited_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (email = lower(trim(email))),
  check (expires_at > created_at),
  check (scope_type <> 'global' or cardinality(location_ids) = 0)
);

create unique index if not exists enterprise_team_invites_pending_email_idx
  on public.enterprise_team_invites (barbershop_id, email)
  where accepted_at is null and revoked_at is null;

create table if not exists public.enterprise_team_audit (
  id bigint generated always as identity primary key,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  invite_id uuid references public.enterprise_team_invites(id) on delete set null,
  operation text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists enterprise_member_scopes_user_idx
  on public.enterprise_member_scopes(barbershop_id, user_id);
create index if not exists enterprise_scope_locations_lookup_idx
  on public.enterprise_member_scope_locations(barbershop_id, location_id);
create index if not exists enterprise_permission_overrides_lookup_idx
  on public.enterprise_permission_overrides(barbershop_id, user_id, location_id);
create index if not exists enterprise_team_audit_timeline_idx
  on public.enterprise_team_audit(barbershop_id, created_at desc);

alter table public.enterprise_roles enable row level security;
alter table public.enterprise_member_scopes enable row level security;
alter table public.enterprise_member_scope_locations enable row level security;
alter table public.enterprise_permission_overrides enable row level security;
alter table public.enterprise_team_invites enable row level security;
alter table public.enterprise_team_audit enable row level security;

revoke all on public.enterprise_roles, public.enterprise_member_scopes,
  public.enterprise_member_scope_locations, public.enterprise_permission_overrides,
  public.enterprise_team_invites, public.enterprise_team_audit
from anon, authenticated;

grant all on public.enterprise_roles, public.enterprise_member_scopes,
  public.enterprise_member_scope_locations, public.enterprise_permission_overrides,
  public.enterprise_team_invites, public.enterprise_team_audit to service_role;

create or replace function private.enterprise_has_permission(
  p_barbershop_id uuid,
  p_permission text,
  p_location_id uuid default null
) returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_role_id uuid;
  v_scope_type text;
  v_allowed boolean;
  v_role_permissions jsonb;
begin
  if v_user is null then return false; end if;
  select lower(coalesce(u.role::text,'')) into v_role
    from public.users u where u.id = v_user and u.barbershop_id = p_barbershop_id;
  if v_role is null then return false; end if;
  if v_role = 'owner' then return true; end if;

  select s.role_id, s.scope_type, r.permissions
    into v_role_id, v_scope_type, v_role_permissions
    from public.enterprise_member_scopes s
    join public.enterprise_roles r on r.id = s.role_id
      and r.barbershop_id = s.barbershop_id
   where s.barbershop_id = p_barbershop_id and s.user_id = v_user;

  if v_role_id is not null then
    if v_scope_type = 'locations' and p_location_id is not null
      and not exists (
        select 1 from public.enterprise_member_scope_locations sl
        where sl.membership_scope_id = (
          select s2.id from public.enterprise_member_scopes s2
          where s2.barbershop_id = p_barbershop_id and s2.user_id = v_user
        ) and sl.location_id = p_location_id and sl.barbershop_id = p_barbershop_id
      ) then return false; end if;
    if v_scope_type = 'locations' and p_location_id is null
      and p_permission not in ('locations.list_assigned') then return false; end if;
    select o.allowed into v_allowed
      from public.enterprise_permission_overrides o
     where o.barbershop_id = p_barbershop_id and o.user_id = v_user
       and o.permission = p_permission
       and (o.location_id is null or o.location_id is not distinct from p_location_id)
     order by (o.location_id is not null) desc limit 1;
    if v_allowed is not null then return v_allowed; end if;
    return coalesce((v_role_permissions ->> p_permission)::boolean, false);
  end if;

  select o.allowed into v_allowed
    from public.enterprise_permission_overrides o
   where o.barbershop_id = p_barbershop_id and o.user_id = v_user
     and o.permission = p_permission
     and (o.location_id is null or o.location_id is not distinct from p_location_id)
   order by (o.location_id is not null) desc limit 1;
  if v_allowed is not null then return v_allowed; end if;

  return coalesce((select (mp.permissions ->> case p_permission
    when 'appointments.read' then 'agenda'
    when 'appointments.create' then 'agenda'
    when 'appointments.manage' then 'agenda'
    when 'clients.read' then 'clients'
    when 'team.manage' then 'team'
    when 'services.manage' then 'services'
    else p_permission end)::boolean
    from public.barbershop_member_permissions mp
    where mp.barbershop_id = p_barbershop_id and mp.user_id = v_user), false);
end;
$$;

grant usage on schema private to authenticated, service_role;
revoke all on function private.enterprise_has_permission(uuid,text,uuid) from public, anon;
grant execute on function private.enterprise_has_permission(uuid,text,uuid) to authenticated, service_role;

create or replace function public.enterprise_set_member_access(
  p_user_id uuid,
  p_role_id uuid,
  p_scope_type text,
  p_location_ids uuid[] default '{}'
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_shop uuid;
  v_actor_role text;
  v_target_role text;
  v_scope_id uuid;
  v_role_key text;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id, lower(coalesce(u.role::text,'')) into v_shop,v_actor_role
    from public.users u where u.id=v_actor;
  if v_shop is null or v_actor_role not in ('owner','admin') then
    raise exception 'team_management_required' using errcode='42501';
  end if;
  select lower(coalesce(u.role::text,'')) into v_target_role
    from public.users u where u.id=p_user_id and u.barbershop_id=v_shop for update;
  if v_target_role is null or v_target_role='owner' then
    raise exception 'invalid_target_member' using errcode='42501';
  end if;
  select r.role_key into v_role_key from public.enterprise_roles r
    where r.id=p_role_id and r.barbershop_id=v_shop;
  if v_role_key is null then raise exception 'invalid_role' using errcode='22023'; end if;
  if v_actor_role <> 'owner' and (v_role_key in ('owner','admin') or p_scope_type='global') then
    raise exception 'cannot_grant_privilege' using errcode='42501';
  end if;
  if p_scope_type not in ('global','locations') then raise exception 'invalid_scope' using errcode='22023'; end if;
  if p_scope_type='locations' and coalesce(cardinality(p_location_ids),0)=0 then
    raise exception 'location_scope_required' using errcode='22023';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_location_ids,'{}'::uuid[])) x
    where not exists (select 1 from public.locations l where l.id=x and l.parent_barbershop_id=v_shop and l.active=true)
  ) then raise exception 'invalid_location_scope' using errcode='22023'; end if;

  insert into public.enterprise_member_scopes(barbershop_id,user_id,role_id,scope_type,created_by)
  values(v_shop,p_user_id,p_role_id,p_scope_type,v_actor)
  on conflict(barbershop_id,user_id) do update
    set role_id=excluded.role_id,scope_type=excluded.scope_type,created_by=v_actor
  returning id into v_scope_id;

  delete from public.enterprise_member_scope_locations where membership_scope_id=v_scope_id;
  if p_scope_type='locations' then
    insert into public.enterprise_member_scope_locations(membership_scope_id,barbershop_id,location_id)
    select v_scope_id,v_shop,x from unnest(p_location_ids) x;
  end if;
  insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,operation,details)
  values(v_shop,v_actor,p_user_id,'member.access.updated',jsonb_build_object(
    'role_id',p_role_id,'scope_type',p_scope_type,'location_ids',coalesce(p_location_ids,'{}'::uuid[])));
  return v_scope_id;
end;
$$;

revoke all on function public.enterprise_set_member_access(uuid,uuid,text,uuid[]) from public, anon;
grant execute on function public.enterprise_set_member_access(uuid,uuid,text,uuid[]) to authenticated;

create or replace function public.enterprise_set_permission_override(
  p_user_id uuid, p_permission text, p_allowed boolean, p_location_id uuid default null
) returns void
language plpgsql security definer
set search_path = ''
as $$
declare v_actor uuid:=auth.uid(); v_shop uuid; v_actor_role text; v_target_role text;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select u.barbershop_id,lower(coalesce(u.role::text,'')) into v_shop,v_actor_role from public.users u where u.id=v_actor;
  if v_shop is null or v_actor_role not in ('owner','admin') then raise exception 'team_management_required' using errcode='42501'; end if;
  select lower(coalesce(u.role::text,'')) into v_target_role from public.users u where u.id=p_user_id and u.barbershop_id=v_shop;
  if v_target_role is null or v_target_role='owner' then raise exception 'invalid_target_member' using errcode='42501'; end if;
  if v_actor_role<>'owner' and (p_permission in ('team.manage','billing.manage','organization.manage','locations.manage') or p_allowed=true) then
    raise exception 'cannot_grant_privilege' using errcode='42501';
  end if;
  if p_location_id is not null and not exists(select 1 from public.locations l where l.id=p_location_id and l.parent_barbershop_id=v_shop) then
    raise exception 'invalid_location_scope' using errcode='22023';
  end if;
  insert into public.enterprise_permission_overrides(barbershop_id,user_id,location_id,permission,allowed,created_by,updated_at)
  values(v_shop,p_user_id,p_location_id,p_permission,p_allowed,v_actor,now())
  on conflict(barbershop_id,user_id,location_id,permission) do update set allowed=excluded.allowed,created_by=v_actor,updated_at=now();
  insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,operation,details)
  values(v_shop,v_actor,p_user_id,'member.permission.overridden',jsonb_build_object('permission',p_permission,'allowed',p_allowed,'location_id',p_location_id));
end;
$$;
revoke all on function public.enterprise_set_permission_override(uuid,text,boolean,uuid) from public,anon;
grant execute on function public.enterprise_set_permission_override(uuid,text,boolean,uuid) to authenticated;

create policy enterprise_roles_member_read on public.enterprise_roles
for select to authenticated using (
  barbershop_id in (select u.barbershop_id from public.users u where u.id=(select auth.uid()))
  and private.enterprise_has_permission(barbershop_id,'team.read',null)
);
create policy enterprise_audit_owner_read on public.enterprise_team_audit
for select to authenticated using (
  barbershop_id in (select u.barbershop_id from public.users u where u.id=(select auth.uid()))
  and private.enterprise_has_permission(barbershop_id,'team.audit',null)
);

notify pgrst, 'reload schema';
commit;
