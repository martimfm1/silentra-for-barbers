begin;

-- Platform administrators can safely rename or deactivate a professional
-- while preserving historical appointments and recording before/after state.
create or replace function public.platform_admin_update_professional(
  p_barbershop_id uuid,
  p_professional_id uuid,
  p_actor_user_id uuid,
  p_name text,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_before jsonb;
  v_after jsonb;
  v_actor_name text;
begin
  if p_barbershop_id is null
    or p_professional_id is null
    or p_actor_user_id is null
    or (p_name is null and p_active is null)
  then
    raise exception using errcode = '22023', message = 'INVALID_PROFESSIONAL_UPDATE';
  end if;

  if p_name is not null
    and (length(btrim(p_name)) < 2 or length(btrim(p_name)) > 120)
  then
    raise exception using errcode = '22023', message = 'INVALID_PROFESSIONAL_NAME';
  end if;

  select jsonb_build_object(
    'id', id,
    'name', name,
    'active', active,
    'commission_percentage', commission_percentage
  )
  into v_before
  from public.professionals
  where id = p_professional_id
    and barbershop_id = p_barbershop_id
  for update;

  if v_before is null then
    raise exception using errcode = 'P0002', message = 'PROFESSIONAL_NOT_FOUND';
  end if;

  update public.professionals
  set name = coalesce(nullif(btrim(p_name), ''), name),
      active = coalesce(p_active, active)
  where id = p_professional_id
    and barbershop_id = p_barbershop_id
  returning jsonb_build_object(
    'id', id,
    'name', name,
    'active', active,
    'commission_percentage', commission_percentage
  )
  into v_after;

  select email
  into v_actor_name
  from public.users
  where id = p_actor_user_id;

  insert into public.audit_logs (
    action,
    entity_type,
    entity_id,
    metadata,
    created_at,
    barbershop_id,
    actor_id,
    actor_type,
    actor_name
  )
  values (
    'platform.professional.updated',
    'professional',
    p_professional_id::text,
    jsonb_build_object('before', v_before, 'after', v_after),
    now(),
    p_barbershop_id,
    p_actor_user_id,
    'admin',
    v_actor_name
  );

  return v_after;
end;
$function$;

revoke all on function public.platform_admin_update_professional(uuid,uuid,uuid,text,boolean)
  from public, anon, authenticated;
grant execute on function public.platform_admin_update_professional(uuid,uuid,uuid,text,boolean)
  to service_role;

notify pgrst, 'reload schema';

commit;
