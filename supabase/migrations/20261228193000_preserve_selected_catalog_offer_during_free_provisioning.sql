begin;

-- A paid offer selected during assisted provisioning is a commercial intent,
-- not an immediate entitlement. The tenant remains on Free until manual
-- payment confirmation, while the exact selected offer is retained on its
-- plan assignment for billing and audit.
create or replace function public.platform_admin_create_barbershop_for_owner_with_catalog(
  p_owner_user_id uuid,
  p_actor_user_id uuid,
  p_name text,
  p_address text,
  p_city text,
  p_phone text,
  p_plan public.subscription_plan,
  p_service_name text default null,
  p_service_price numeric default null,
  p_service_duration integer default 30,
  p_owner_name text default null,
  p_plan_catalog_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
  v_barbershop_id uuid;
begin
  if length(btrim(coalesce(p_owner_name,''))) < 2 or length(btrim(p_owner_name)) > 120 then
    raise exception using errcode='22023', message='OWNER_NAME_INVALID';
  end if;

  -- Validate that the selected catalogue offer is currently selectable.
  -- Do not compare its tier to p_plan: p_plan is deliberately Free during
  -- assisted provisioning until the manual payment is confirmed.
  if p_plan_catalog_id is not null and not exists (
    select 1
    from public.platform_plan_catalog
    where id=p_plan_catalog_id
      and is_active=true
      and archived_at is null
  ) then
    raise exception using errcode='22023', message='PLAN_CATALOG_OFFER_INVALID';
  end if;

  v_result := public.platform_admin_create_barbershop_for_owner(
    p_owner_user_id,
    p_actor_user_id,
    p_name,
    p_address,
    p_city,
    p_phone,
    p_plan,
    p_service_name,
    p_service_price,
    p_service_duration
  );
  v_barbershop_id := (v_result->>'barbershop_id')::uuid;

  update public.users
  set name_complete=btrim(p_owner_name),
      name=btrim(p_owner_name)
  where id=p_owner_user_id and barbershop_id=v_barbershop_id;

  update public.professionals
  set name=btrim(p_owner_name)
  where id=(v_result->>'professional_id')::uuid
    and barbershop_id=v_barbershop_id;

  update public.audit_logs
  set metadata=coalesce(metadata,'{}'::jsonb) || jsonb_build_object('owner_name',btrim(p_owner_name))
  where action='platform.client_provisioned'
    and entity_id=v_barbershop_id::text
    and barbershop_id=v_barbershop_id;

  if p_plan_catalog_id is not null then
    update public.barbershop_plan_assignments
    set plan_catalog_id=p_plan_catalog_id, updated_at=now()
    where barbershop_id=v_barbershop_id;

    update public.audit_logs
    set metadata=coalesce(metadata,'{}'::jsonb) || jsonb_build_object('plan_catalog_id',p_plan_catalog_id)
    where action='platform.client_provisioned'
      and entity_id=v_barbershop_id::text
      and barbershop_id=v_barbershop_id;
  end if;

  return v_result || jsonb_build_object('plan_catalog_id',p_plan_catalog_id);
end;
$function$;

revoke all on function public.platform_admin_create_barbershop_for_owner_with_catalog(
  uuid,uuid,text,text,text,text,public.subscription_plan,text,numeric,integer,text,uuid
) from public,anon,authenticated;
grant execute on function public.platform_admin_create_barbershop_for_owner_with_catalog(
  uuid,uuid,text,text,text,text,public.subscription_plan,text,numeric,integer,text,uuid
) to service_role;

notify pgrst, 'reload schema';

commit;
