begin;

-- Keep the existing 12-argument RPC intact for compatibility. This overload
-- makes an explicitly validated weekly schedule part of the same transaction
-- as the assisted customer, barbershop, owner, service and plan provisioning.
create or replace function public.platform_admin_create_barbershop_for_owner_with_catalog(
  p_owner_user_id uuid,
  p_actor_user_id uuid,
  p_name text,
  p_address text,
  p_city text,
  p_phone text,
  p_plan public.subscription_plan,
  p_weekly_schedule jsonb,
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
  if not public.is_valid_weekly_schedule(p_weekly_schedule) then
    raise exception using errcode='22023', message='INVALID_WEEKLY_SCHEDULE';
  end if;

  -- Enforce at least one working day inside the database transaction too;
  -- clients cannot bypass the UI/API validation by calling the RPC directly.
  if not exists (
    select 1
    from jsonb_each(p_weekly_schedule) as schedule_day(day_key, config)
    where (schedule_day.config ->> 'day_off')::boolean = false
      and jsonb_array_length(schedule_day.config -> 'work_intervals') > 0
  ) then
    raise exception using
      errcode='22023',
      message='WEEKLY_SCHEDULE_REQUIRES_OPEN_DAY';
  end if;

  v_result := public.platform_admin_create_barbershop_for_owner_with_catalog(
    p_owner_user_id => p_owner_user_id,
    p_actor_user_id => p_actor_user_id,
    p_name => p_name,
    p_address => p_address,
    p_city => p_city,
    p_phone => p_phone,
    p_plan => p_plan,
    p_service_name => p_service_name,
    p_service_price => p_service_price,
    p_service_duration => p_service_duration,
    p_owner_name => p_owner_name,
    p_plan_catalog_id => p_plan_catalog_id
  );
  v_barbershop_id := (v_result->>'barbershop_id')::uuid;

  update public.barbershops
  set weekly_schedule = p_weekly_schedule,
      updated_at = now()
  where id = v_barbershop_id;

  if not found then
    raise exception using errcode='P0002', message='BARBERSHOP_NOT_FOUND';
  end if;

  return v_result;
end;
$function$;

revoke all on function public.platform_admin_create_barbershop_for_owner_with_catalog(
  uuid,uuid,text,text,text,text,public.subscription_plan,jsonb,text,numeric,integer,text,uuid
) from public,anon,authenticated;
grant execute on function public.platform_admin_create_barbershop_for_owner_with_catalog(
  uuid,uuid,text,text,text,text,public.subscription_plan,jsonb,text,numeric,integer,text,uuid
) to service_role;

notify pgrst, 'reload schema';

commit;
