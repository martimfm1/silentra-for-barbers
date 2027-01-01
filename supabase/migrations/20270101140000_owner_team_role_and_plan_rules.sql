begin;

-- Team rules per plan
--   * In every plan the owner is a barber: a linked, active professional profile.
--   * Only Pro and Enterprise let the owner hold another team function.
--   * `users.role` stays 'owner': access control depends on it, so the team
--     function is stored apart and never changes what the owner can access.
--   * Only active professionals use up barber seats.

create table if not exists public.barbershop_owner_roles (
  barbershop_id uuid primary key references public.barbershops(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('admin', 'manager', 'receptionist', 'staff')),
  updated_at timestamptz not null default now()
);
create index if not exists barbershop_owner_roles_user_idx
  on public.barbershop_owner_roles (user_id);
comment on table public.barbershop_owner_roles is
  'Team function of owners who are not barbers (Pro and Enterprise). No row means barber.';
alter table public.barbershop_owner_roles enable row level security;
revoke all on table public.barbershop_owner_roles from public, anon, authenticated;
grant select, insert, update, delete on table public.barbershop_owner_roles to service_role;

-- Barber seats: one definition for every path that creates or activates a barber.
create or replace function public.enforce_professional_plan_rules()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if coalesce(current_setting('app.silentra_professional_sync', true), 'false') = 'true' then
    if coalesce(lower(current_setting('app.silentra_professional_sync_role', true)), '') = 'barber' then
      new.commission_percentage := case
        when coalesce(new.commission_percentage, 50) between 0 and 100 then new.commission_percentage
        else 100
      end;
    end if;
    return new;
  end if;

  if coalesce(new.active, true)
    and (tg_op = 'INSERT' or old.active is distinct from true)
  then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.barbershop_id::text, 0)
    );
    select count(*)::integer into v_count
    from public.professionals p
    where p.barbershop_id = new.barbershop_id
      and p.active = true
      and p.id is distinct from new.id;
    if v_count >= public.get_effective_team_limit(new.barbershop_id) then
      raise exception using errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
    end if;
  end if;

  if (tg_op = 'INSERT' or new.commission_percentage is distinct from old.commission_percentage)
    and coalesce(public.get_effective_billing_plan_for_barbershop(new.barbershop_id), 'free') = 'free'
  then
    new.commission_percentage := 100;
  end if;

  return new;
end;
$$;
revoke all on function public.enforce_professional_plan_rules() from public, anon, authenticated;

drop trigger if exists trg_enforce_professional_plan_rules on public.professionals;
create trigger trg_enforce_professional_plan_rules
before insert or update of commission_percentage, active on public.professionals
for each row execute function public.enforce_professional_plan_rules();

CREATE OR REPLACE FUNCTION public.create_professional_with_plan_quota(p_actor_user_id uuid, p_barbershop_id uuid, p_name character varying, p_commission_percentage integer DEFAULT NULL::integer, p_active boolean DEFAULT true)
 RETURNS professionals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
declare
  v_user_barbershop_id uuid;
  v_role text;
  v_plan text := 'free';
  v_limit integer;
  v_count integer;
  v_professional public.professionals;
begin
  if p_actor_user_id is null or p_barbershop_id is null then
    raise exception using errcode = '22023', message = 'PROFESSIONAL_CONTEXT_REQUIRED';
  end if;
  if p_name is null or length(btrim(p_name)) = 0 or length(p_name) > 120 then
    raise exception using errcode = '22023', message = 'INVALID_NAME';
  end if;
  if p_commission_percentage is not null
    and (p_commission_percentage < 0 or p_commission_percentage > 100)
  then
    raise exception using errcode = '22023', message = 'INVALID_COMMISSION';
  end if;

  select u.barbershop_id, lower(coalesce(u.role::text, ''))
    into v_user_barbershop_id, v_role
  from public.users u
  where u.id = p_actor_user_id;

  if v_user_barbershop_id is null or v_user_barbershop_id <> p_barbershop_id then
    raise exception using errcode = '42501', message = 'BARBERSHOP_ACCESS_DENIED';
  end if;
  if v_role not in ('admin', 'owner') then
    raise exception using errcode = '42501', message = 'PROFESSIONAL_MANAGEMENT_DENIED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select coalesce(
    public.get_effective_billing_plan_for_barbershop(p_barbershop_id),
    'free'::text
  )
    into v_plan;
  v_limit := public.get_effective_team_limit(p_barbershop_id);

  select count(*)::integer
    into v_count
  from public.professionals
  where barbershop_id = p_barbershop_id
    and active = true;

  if coalesce(p_active, true) and v_count >= v_limit then
    raise exception using errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
  end if;

  insert into public.professionals (
    barbershop_id,
    name,
    commission_percentage,
    active
  )
  values (
    p_barbershop_id,
    btrim(p_name),
    p_commission_percentage,
    coalesce(p_active, true)
  )
  returning * into v_professional;

  insert into public.audit_logs (action, entity_type, entity_id, metadata, created_at)
  values (
    'professional.created',
    'professional',
    v_professional.id::text,
    jsonb_build_object(
      'barbershop_id', p_barbershop_id,
      'plan', v_plan,
      'barber_limit', v_limit,
      'actor_user_id', p_actor_user_id
    ),
    now()
  );

  return v_professional;
end;
$$;
revoke all on function public.create_professional_with_plan_quota(uuid, uuid, character varying, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.create_professional_with_plan_quota(uuid, uuid, character varying, integer, boolean)
  to service_role;

-- Returns the owner's barber profile, linking or creating it when missing.
-- p_enforce_limit is false when the rule itself restores the owner: a full team
-- must never leave the owner without the barber profile every plan includes.
create or replace function private.ensure_owner_professional(
  p_barbershop_id uuid,
  p_user_id uuid,
  p_enforce_limit boolean default false
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_active boolean;
  v_name text;
  v_previous_sync text := coalesce(current_setting('app.silentra_professional_sync', true), '');
  v_previous_role text := coalesce(current_setting('app.silentra_professional_sync_role', true), '');
begin
  select coalesce(
    nullif(btrim(u.name_complete), ''), nullif(btrim(u.name), ''), 'Responsável'
  ) into v_name
  from public.users u where u.id = p_user_id;
  if v_name is null then return null; end if;

  select p.id, p.active into v_id, v_active
  from public.professionals p
  where p.barbershop_id = p_barbershop_id and p.user_id = p_user_id
  for update;
  if v_id is not null and v_active then return v_id; end if;

  if not p_enforce_limit then
    perform set_config('app.silentra_professional_sync', 'true', true);
    perform set_config('app.silentra_professional_sync_role', '', true);
  end if;

  if v_id is null then
    -- Profiles added by hand before this rule were never linked to the owner.
    select p.id into v_id
    from public.professionals p
    where p.barbershop_id = p_barbershop_id
      and p.user_id is null
      and lower(btrim(p.name)) = lower(v_name)
    order by p.active desc, p.created_at asc
    limit 1 for update;
  end if;

  if v_id is null then
    insert into public.professionals (barbershop_id, user_id, name, commission_percentage, active)
    values (p_barbershop_id, p_user_id, left(v_name, 120), 100, true)
    returning id into v_id;
  else
    update public.professionals
    set user_id = p_user_id, active = true
    where id = v_id;
  end if;

  perform set_config('app.silentra_professional_sync', v_previous_sync, true);
  perform set_config('app.silentra_professional_sync_role', v_previous_role, true);
  return v_id;
end;
$$;
revoke all on function private.ensure_owner_professional(uuid, uuid, boolean)
  from public, anon, authenticated;

-- Every path that makes someone an owner ends with a barber profile. Deferred,
-- so onboarding can still insert its own profile in the same transaction.
create or replace function private.ensure_owner_professional_after_membership()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.users u
    where u.id = new.id
      and u.barbershop_id = new.barbershop_id
      and lower(u.role) = 'owner'
  ) and not exists (
    select 1 from public.barbershop_owner_roles r
    where r.barbershop_id = new.barbershop_id and r.user_id = new.id
  ) then
    perform private.ensure_owner_professional(new.barbershop_id, new.id);
  end if;
  return null;
end;
$$;
revoke all on function private.ensure_owner_professional_after_membership()
  from public, anon, authenticated;

drop trigger if exists users_ensure_owner_professional on public.users;
create constraint trigger users_ensure_owner_professional
after insert or update of role, barbershop_id on public.users
deferrable initially deferred
for each row
when (lower(new.role) = 'owner' and new.barbershop_id is not null)
execute function private.ensure_owner_professional_after_membership();

create or replace function private.clear_owner_role_after_membership_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.barbershop_owner_roles r
  where r.user_id = new.id
    and (lower(coalesce(new.role, '')) <> 'owner'
      or r.barbershop_id is distinct from new.barbershop_id);
  return null;
end;
$$;
revoke all on function private.clear_owner_role_after_membership_change()
  from public, anon, authenticated;

drop trigger if exists users_clear_owner_role on public.users;
create trigger users_clear_owner_role
after update of role, barbershop_id on public.users
for each row
when (old.role is distinct from new.role or old.barbershop_id is distinct from new.barbershop_id)
execute function private.clear_owner_role_after_membership_change();

-- The owner's barber profile only leaves the team through the function change.
create or replace function private.protect_owner_professional()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
    and new.active is true
    and new.user_id is not distinct from old.user_id
    and new.barbershop_id = old.barbershop_id
  then
    return new;
  end if;

  if old.active is true
    and exists (select 1 from public.barbershops b where b.id = old.barbershop_id)
    and exists (
      select 1 from public.users u
      where u.id = old.user_id
        and u.barbershop_id = old.barbershop_id
        and lower(u.role) = 'owner'
    )
    and not exists (
      select 1 from public.barbershop_owner_roles r
      where r.barbershop_id = old.barbershop_id and r.user_id = old.user_id
    )
  then
    raise exception using errcode = 'P0001', message = 'OWNER_MUST_BE_BARBER';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.protect_owner_professional()
  from public, anon, authenticated;

drop trigger if exists professionals_protect_owner on public.professionals;
create trigger professionals_protect_owner
before delete or update of active, user_id, barbershop_id on public.professionals
for each row when (old.user_id is not null)
execute function private.protect_owner_professional();

create or replace function public.set_barbershop_owner_role(
  p_actor_user_id uuid,
  p_role text
) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_shop uuid;
  v_actor_role text;
  v_previous text;
  v_role text := lower(btrim(coalesce(p_role, '')));
begin
  if v_role not in ('admin', 'manager', 'barber', 'receptionist', 'staff') then
    raise exception using errcode = '22023', message = 'INVALID_OWNER_ROLE';
  end if;

  select u.barbershop_id, lower(coalesce(u.role, '')) into v_shop, v_actor_role
  from public.users u where u.id = p_actor_user_id;
  if v_shop is null or v_actor_role <> 'owner' then
    raise exception using errcode = '42501', message = 'OWNER_REQUIRED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_shop::text, 0)
  );

  if v_role <> 'barber'
    and coalesce(public.get_effective_billing_plan_for_barbershop(v_shop), 'free')
      not in ('pro', 'enterprise')
  then
    raise exception using errcode = 'P0001', message = 'OWNER_ROLE_REQUIRES_PAID_PLAN';
  end if;

  select r.role into v_previous
  from public.barbershop_owner_roles r
  where r.barbershop_id = v_shop;
  v_previous := coalesce(v_previous, 'barber');

  if v_role = 'barber' then
    delete from public.barbershop_owner_roles where barbershop_id = v_shop;
    perform private.ensure_owner_professional(v_shop, p_actor_user_id, true);
  else
    insert into public.barbershop_owner_roles (barbershop_id, user_id, role)
    values (v_shop, p_actor_user_id, v_role)
    on conflict (barbershop_id) do update
      set user_id = excluded.user_id, role = excluded.role, updated_at = now();
    update public.professionals
    set active = false
    where barbershop_id = v_shop and user_id = p_actor_user_id and active = true;
  end if;

  if v_previous <> v_role then
    insert into public.enterprise_team_audit
      (barbershop_id, actor_id, target_user_id, operation, details)
    values (
      v_shop, p_actor_user_id, p_actor_user_id, 'owner.role.updated',
      jsonb_build_object('previous_role', v_previous, 'role', v_role)
    );
  end if;
  return v_role;
end;
$$;
revoke all on function public.set_barbershop_owner_role(uuid, text)
  from public, anon, authenticated;
grant execute on function public.set_barbershop_owner_role(uuid, text) to service_role;

-- Back on Free, the owner is a barber again.
create or replace function private.restore_owner_as_barber_on_free(p_barbershop_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if p_barbershop_id is null
    or not exists (select 1 from public.barbershop_owner_roles r where r.barbershop_id = p_barbershop_id)
    or not exists (select 1 from public.barbershops b where b.id = p_barbershop_id)
    or coalesce(public.get_effective_billing_plan_for_barbershop(p_barbershop_id), 'free') <> 'free'
  then
    return;
  end if;
  delete from public.barbershop_owner_roles r
  where r.barbershop_id = p_barbershop_id
  returning r.user_id into v_user;
  perform private.ensure_owner_professional(p_barbershop_id, v_user);
end;
$$;
revoke all on function private.restore_owner_as_barber_on_free(uuid)
  from public, anon, authenticated;

create or replace function private.restore_owner_as_barber_after_plan_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    perform private.restore_owner_as_barber_on_free(old.barbershop_id);
  end if;
  if tg_op <> 'DELETE' then
    perform private.restore_owner_as_barber_on_free(new.barbershop_id);
  end if;
  return null;
end;
$$;
revoke all on function private.restore_owner_as_barber_after_plan_change()
  from public, anon, authenticated;

drop trigger if exists subscriptions_restore_owner_as_barber on public.subscriptions;
create trigger subscriptions_restore_owner_as_barber
after insert or delete or update of plan, status, plan_override, barbershop_id
on public.subscriptions
for each row execute function private.restore_owner_as_barber_after_plan_change();

drop trigger if exists barbershop_plan_assignments_restore_owner_as_barber
  on public.barbershop_plan_assignments;
create trigger barbershop_plan_assignments_restore_owner_as_barber
after insert or update or delete on public.barbershop_plan_assignments
for each row execute function private.restore_owner_as_barber_after_plan_change();

-- Assigned plans also end by date, without any row changing.
create or replace function private.restore_owners_after_plan_expiry()
returns void
language sql security definer
set search_path = ''
as $$
  select private.restore_owner_as_barber_on_free(r.barbershop_id)
  from public.barbershop_owner_roles r;
$$;
revoke all on function private.restore_owners_after_plan_expiry()
  from public, anon, authenticated;

do $cron$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'silentra-owner-role-plan-expiry',
      '17 * * * *',
      'select private.restore_owners_after_plan_expiry()'
    );
  end if;
end;
$cron$;

-- Enterprise functions were only created for barbershops that existed on
-- 13 December 2026. New ones had none, so they could not invite anyone.
create or replace function private.seed_enterprise_system_roles(p_barbershop_id uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.enterprise_roles
    (barbershop_id, role_key, name, description, permissions, is_system)
  select p_barbershop_id, roles.role_key, roles.name, roles.description,
    -- Same short permission names that 20261213155000 added to existing roles.
    roles.permissions || jsonb_build_object(
      'appointments', roles.permissions ? 'appointments.read',
      'clients', roles.permissions ? 'clients.read',
      'services', roles.permissions ? 'services.manage',
      'analytics', roles.permissions ? 'reports.read',
      'inventory', roles.permissions ? 'inventory.manage',
      'pos', roles.permissions ? 'pos.manage',
      'commissions', roles.permissions ? 'commissions.manage',
      'team', roles.permissions ? 'team.manage'
    ), true
  from (values
 ('owner','Proprietário','Controlo integral da organização','{"*":true}'::jsonb),
 ('admin','Administrador global','Gestão global sem transferência de propriedade','{"organization.read":true,"locations.read":true,"locations.manage":true,"appointments.read":true,"appointments.create":true,"appointments.manage":true,"staff.read":true,"staff.manage":true,"services.manage":true,"clients.read":true,"clients.manage":true,"reports.read":true,"pos.manage":true,"inventory.manage":true,"commissions.manage":true,"team.read":true,"team.manage":true,"team.audit":true}'::jsonb),
 ('manager','Gestor de localização','Gestão operacional das localizações atribuídas','{"locations.list_assigned":true,"appointments.read":true,"appointments.create":true,"appointments.manage":true,"staff.read":true,"staff.manage":true,"services.manage":true,"clients.read":true,"clients.manage":true,"reports.read":true,"pos.manage":true,"inventory.manage":true,"commissions.read":true}'::jsonb),
 ('professional','Profissional','Acesso à própria agenda e aos dados operacionais necessários','{"appointments.read":true,"appointments.create":true,"appointments.manage_own":true,"clients.read":true}'::jsonb),
 ('reception','Receção','Gestão de agenda, marcações e clientes','{"appointments.read":true,"appointments.create":true,"appointments.manage":true,"clients.read":true,"clients.manage":true,"services.read":true,"pos.manage":true}'::jsonb)
  ) as roles(role_key, name, description, permissions)
  on conflict (barbershop_id, role_key) do nothing;
$$;
revoke all on function private.seed_enterprise_system_roles(uuid)
  from public, anon, authenticated;

create or replace function private.seed_enterprise_system_roles_on_create()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.seed_enterprise_system_roles(new.id);
  return null;
end;
$$;
revoke all on function private.seed_enterprise_system_roles_on_create()
  from public, anon, authenticated;

drop trigger if exists barbershops_seed_enterprise_roles on public.barbershops;
create trigger barbershops_seed_enterprise_roles
after insert on public.barbershops
for each row execute function private.seed_enterprise_system_roles_on_create();

-- Enterprise: giving or taking the "Profissional" function also opens or closes
-- the barber profile, as already happens with the Pro team functions.
create or replace function private.sync_professional_with_enterprise_role()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_new_key text;
  v_old_key text;
  v_new_is_system boolean;
begin
  if tg_op = 'UPDATE' and new.role_id = old.role_id then return null; end if;
  if not exists (
    select 1 from public.users u
    where u.id = new.user_id
      and u.barbershop_id = new.barbershop_id
      and lower(coalesce(u.role, 'client')) not in ('owner', 'client')
  ) then
    return null;
  end if;

  select r.role_key, r.is_system into v_new_key, v_new_is_system
  from public.enterprise_roles r where r.id = new.role_id;
  if tg_op = 'UPDATE' then
    select r.role_key into v_old_key
    from public.enterprise_roles r where r.id = old.role_id;
  end if;

  if v_new_key = 'professional' then
    perform public.sync_barber_professional(new.user_id, new.barbershop_id, 'barber');
  elsif v_old_key = 'professional' and v_new_is_system then
    perform public.sync_barber_professional(new.user_id, new.barbershop_id, v_new_key);
  end if;
  return null;
end;
$$;
revoke all on function private.sync_professional_with_enterprise_role()
  from public, anon, authenticated;

drop trigger if exists enterprise_member_scopes_sync_professional on public.enterprise_member_scopes;
create trigger enterprise_member_scopes_sync_professional
after insert or update of role_id on public.enterprise_member_scopes
for each row execute function private.sync_professional_with_enterprise_role();

-- Existing barbershops.
select private.seed_enterprise_system_roles(b.id) from public.barbershops b;
select private.ensure_owner_professional(u.barbershop_id, u.id)
from public.users u
join public.barbershops b on b.id = u.barbershop_id
where lower(u.role) = 'owner';

notify pgrst, 'reload schema';
commit;
