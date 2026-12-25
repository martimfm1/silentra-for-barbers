begin;

create or replace function public.platform_admin_update_client_profile(
  p_user_id uuid,
  p_actor_user_id uuid,
  p_name_complete text,
  p_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_before jsonb;
  v_after jsonb;
  v_actor_email text;
  v_barbershop_id uuid;
begin
  if p_user_id is null
    or p_actor_user_id is null
    or p_name_complete is null
    or char_length(btrim(p_name_complete)) < 2
    or char_length(btrim(p_name_complete)) > 150
    or (p_phone is not null and char_length(btrim(p_phone)) > 25)
  then
    raise exception using errcode = '22023', message = 'INVALID_CLIENT_PROFILE';
  end if;

  select jsonb_build_object(
    'id', id,
    'name_complete', name_complete,
    'num_phone', num_phone,
    'barbershop_id', barbershop_id,
    'role', role
  ),
  barbershop_id
  into v_before, v_barbershop_id
  from public.users
  where id = p_user_id
    and lower(coalesce(role::text, '')) = 'client'
  for update;

  if v_before is null then
    raise exception using errcode = 'P0002', message = 'CLIENT_NOT_FOUND';
  end if;

  update public.users
  set name_complete = btrim(p_name_complete),
      num_phone = nullif(btrim(p_phone), '')
  where id = p_user_id
    and lower(coalesce(role::text, '')) = 'client'
  returning jsonb_build_object(
    'id', id,
    'name_complete', name_complete,
    'num_phone', num_phone,
    'barbershop_id', barbershop_id,
    'role', role
  )
  into v_after;

  select email into v_actor_email
  from public.users
  where id = p_actor_user_id;

  insert into public.audit_logs (
    action, entity_type, entity_id, metadata, created_at,
    barbershop_id, actor_id, actor_type, actor_name
  )
  values (
    'platform.client.profile.updated',
    'client',
    p_user_id::text,
    jsonb_build_object('before', v_before, 'after', v_after),
    now(),
    v_barbershop_id,
    p_actor_user_id,
    'admin',
    v_actor_email
  );

  return v_after;
end;
$function$;

revoke all on function public.platform_admin_update_client_profile(uuid,uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.platform_admin_update_client_profile(uuid,uuid,text,text)
  to service_role;

notify pgrst, 'reload schema';

commit;
