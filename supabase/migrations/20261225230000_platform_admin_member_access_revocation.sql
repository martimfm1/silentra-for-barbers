begin;

-- Revoke only the selected tenant membership. Keep the Auth identity and
-- customer history; remove every tenant-specific permission representation.
create or replace function public.platform_admin_remove_barbershop_member(
  p_barbershop_id uuid,
  p_user_id uuid,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_member jsonb;
  v_email text;
  v_role text;
  v_actor_email text;
  v_scope_ids uuid[];
  v_after jsonb;
begin
  if p_barbershop_id is null or p_user_id is null or p_actor_user_id is null then
    raise exception using errcode = '22023', message = 'INVALID_TEAM_MEMBER';
  end if;

  select jsonb_build_object(
    'id', id,
    'name_complete', name_complete,
    'email', email,
    'role', role,
    'barbershop_id', barbershop_id
  ),
  lower(coalesce(role, '')),
  email
  into v_member, v_role, v_email
  from public.users
  where id = p_user_id
    and barbershop_id = p_barbershop_id
  for update;

  if v_member is null then
    raise exception using errcode = 'P0002', message = 'TEAM_MEMBER_NOT_FOUND';
  end if;
  if v_role = 'owner' then
    raise exception using errcode = '42501', message = 'OWNER_ACCESS_IMMUTABLE';
  end if;
  if v_role = 'client' then
    raise exception using errcode = '22023', message = 'INVALID_TEAM_MEMBER';
  end if;

  select coalesce(array_agg(id), array[]::uuid[])
    into v_scope_ids
  from public.enterprise_member_scopes
  where barbershop_id = p_barbershop_id
    and user_id = p_user_id;

  -- Stop an assigned professional from receiving new appointments, without
  -- deleting the profile or altering any historic appointment snapshots.
  update public.professionals
  set active = false
  where barbershop_id = p_barbershop_id
    and user_id = p_user_id;

  update public.users
  set barbershop_id = null,
      role = 'client'
  where id = p_user_id
    and barbershop_id = p_barbershop_id;

  delete from public.enterprise_member_scope_locations
  where barbershop_id = p_barbershop_id
    and membership_scope_id = any(v_scope_ids);

  delete from public.enterprise_member_scopes
  where barbershop_id = p_barbershop_id
    and user_id = p_user_id;

  delete from public.enterprise_permission_overrides
  where barbershop_id = p_barbershop_id
    and user_id = p_user_id;

  delete from public.barbershop_member_permissions
  where barbershop_id = p_barbershop_id
    and user_id = p_user_id;

  delete from public.staff_permissions
  where barbershop_id = p_barbershop_id
    and user_id = p_user_id;

  if v_email is not null then
    update public.enterprise_team_invites
    set revoked_at = now()
    where barbershop_id = p_barbershop_id
      and email = lower(trim(v_email))
      and accepted_at is null
      and revoked_at is null;
  end if;

  select email into v_actor_email
  from public.users
  where id = p_actor_user_id;

  v_after := jsonb_build_object(
    'id', p_user_id,
    'role', 'client',
    'barbershop_id', null,
    'access_revoked', true
  );

  insert into public.audit_logs (
    action, entity_type, entity_id, metadata, created_at,
    barbershop_id, actor_id, actor_type, actor_name
  )
  values (
    'platform.team_member.access_revoked',
    'team_member',
    p_user_id::text,
    jsonb_build_object('before', v_member, 'after', v_after),
    now(),
    p_barbershop_id,
    p_actor_user_id,
    'admin',
    v_actor_email
  );

  insert into public.enterprise_team_audit (
    barbershop_id, actor_id, target_user_id, operation, details, created_at
  )
  values (
    p_barbershop_id,
    p_actor_user_id,
    p_user_id,
    'platform_access_revoked',
    jsonb_build_object('before', v_member, 'after', v_after),
    now()
  );

  return v_after;
end;
$function$;

revoke all on function public.platform_admin_remove_barbershop_member(uuid,uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.platform_admin_remove_barbershop_member(uuid,uuid,uuid)
  to service_role;

notify pgrst, 'reload schema';

commit;
