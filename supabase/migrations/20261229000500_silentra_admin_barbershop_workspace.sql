begin;

create or replace function public.platform_admin_update_barbershop_settings(
  p_barbershop_id uuid,
  p_actor_user_id uuid,
  p_config jsonb,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop public.barbershops;
  v_key text;
  v_allowed text[] := array[
    'name','phone','address','opening_time','closing_time','lunch_start',
    'lunch_end','closed_days','weekly_schedule','default_language',
    'allow_online_bookings','is_public_in_directory','auto_reminders',
    'auto_reminders_two_hours','auto_confirm_bookings',
    'auto_confirm_manual_bookings','auto_complete_bookings',
    'customer_reschedule_limit','time_limit_cancellation_hours',
    'minimum_booking_notice_minutes','require_birth_date',
    'periodic_reports_daily_enabled','periodic_reports_weekly_enabled',
    'periodic_reports_monthly_enabled'
  ];
  v_changed_fields text[];
begin
  if p_barbershop_id is null or p_actor_user_id is null
     or p_config is null or jsonb_typeof(p_config) <> 'object'
     or p_config = '{}'::jsonb then
    raise exception 'INVALID_BARBERSHOP_SETTINGS';
  end if;

  if length(trim(coalesce(p_reason, ''))) < 8
     or length(trim(coalesce(p_reason, ''))) > 300 then
    raise exception 'INVALID_ADMIN_REASON';
  end if;

  for v_key in select jsonb_object_keys(p_config) loop
    if not (v_key = any(v_allowed)) then
      raise exception 'UNSUPPORTED_BARBERSHOP_SETTING';
    end if;
  end loop;

  if p_config ? 'name' and
     (length(trim(coalesce(p_config->>'name', ''))) < 2
      or length(trim(coalesce(p_config->>'name', ''))) > 120) then
    raise exception 'INVALID_BARBERSHOP_NAME';
  end if;

  if p_config ? 'default_language'
     and p_config->>'default_language' not in ('pt','en') then
    raise exception 'INVALID_DEFAULT_LANGUAGE';
  end if;

  if p_config ? 'customer_reschedule_limit'
     and (p_config->>'customer_reschedule_limit') !~ '^[0-9]+$' then
    raise exception 'INVALID_CUSTOMER_RESCHEDULE_LIMIT';
  end if;
  if p_config ? 'customer_reschedule_limit'
     and (p_config->>'customer_reschedule_limit')::integer not between 0 and 10 then
    raise exception 'INVALID_CUSTOMER_RESCHEDULE_LIMIT';
  end if;

  if p_config ? 'time_limit_cancellation_hours'
     and (p_config->>'time_limit_cancellation_hours') !~ '^[0-9]+$' then
    raise exception 'INVALID_CANCELLATION_WINDOW';
  end if;
  if p_config ? 'time_limit_cancellation_hours'
     and (p_config->>'time_limit_cancellation_hours')::integer not between 0 and 720 then
    raise exception 'INVALID_CANCELLATION_WINDOW';
  end if;

  if p_config ? 'minimum_booking_notice_minutes'
     and (p_config->>'minimum_booking_notice_minutes') !~ '^[0-9]+$' then
    raise exception 'INVALID_MINIMUM_BOOKING_NOTICE';
  end if;
  if p_config ? 'minimum_booking_notice_minutes'
     and (p_config->>'minimum_booking_notice_minutes')::integer not between 0 and 43200 then
    raise exception 'INVALID_MINIMUM_BOOKING_NOTICE';
  end if;

  select * into v_shop
  from public.barbershops
  where id = p_barbershop_id
  for update;

  if not found then
    raise exception 'BARBERSHOP_NOT_FOUND';
  end if;

  if p_config ? 'auto_reminders_two_hours'
     and coalesce((p_config->>'auto_reminders_two_hours')::boolean, false)
     and not coalesce(
       (p_config->>'auto_reminders')::boolean,
       v_shop.auto_reminders,
       false
     ) then
    raise exception 'AUTO_REMINDERS_REQUIRED';
  end if;

  update public.barbershops b
  set
    name = case when p_config ? 'name' then nullif(trim(p_config->>'name'), '') else b.name end,
    phone = case when p_config ? 'phone' then nullif(trim(p_config->>'phone'), '') else b.phone end,
    address = case when p_config ? 'address' then nullif(trim(p_config->>'address'), '') else b.address end,
    opening_time = case when p_config ? 'opening_time' then nullif(p_config->>'opening_time', '')::time else b.opening_time end,
    closing_time = case when p_config ? 'closing_time' then nullif(p_config->>'closing_time', '')::time else b.closing_time end,
    lunch_start = case when p_config ? 'lunch_start' then nullif(p_config->>'lunch_start', '')::time else b.lunch_start end,
    lunch_end = case when p_config ? 'lunch_end' then nullif(p_config->>'lunch_end', '')::time else b.lunch_end end,
    closed_days = case when p_config ? 'closed_days' then nullif(trim(p_config->>'closed_days'), '') else b.closed_days end,
    weekly_schedule = case when p_config ? 'weekly_schedule' then p_config->'weekly_schedule' else b.weekly_schedule end,
    default_language = case when p_config ? 'default_language' then p_config->>'default_language' else b.default_language end,
    allow_online_bookings = case when p_config ? 'allow_online_bookings' then (p_config->>'allow_online_bookings')::boolean else b.allow_online_bookings end,
    is_public_in_directory = case when p_config ? 'is_public_in_directory' then (p_config->>'is_public_in_directory')::boolean else b.is_public_in_directory end,
    auto_reminders = case when p_config ? 'auto_reminders' then (p_config->>'auto_reminders')::boolean else b.auto_reminders end,
    auto_reminders_two_hours = case when p_config ? 'auto_reminders_two_hours' then (p_config->>'auto_reminders_two_hours')::boolean else b.auto_reminders_two_hours end,
    auto_confirm_bookings = case when p_config ? 'auto_confirm_bookings' then (p_config->>'auto_confirm_bookings')::boolean else b.auto_confirm_bookings end,
    auto_confirm_manual_bookings = case when p_config ? 'auto_confirm_manual_bookings' then (p_config->>'auto_confirm_manual_bookings')::boolean else b.auto_confirm_manual_bookings end,
    auto_complete_bookings = case when p_config ? 'auto_complete_bookings' then (p_config->>'auto_complete_bookings')::boolean else b.auto_complete_bookings end,
    customer_reschedule_limit = case when p_config ? 'customer_reschedule_limit' then (p_config->>'customer_reschedule_limit')::integer else b.customer_reschedule_limit end,
    time_limit_cancellation_hours = case when p_config ? 'time_limit_cancellation_hours' then (p_config->>'time_limit_cancellation_hours')::integer else b.time_limit_cancellation_hours end,
    minimum_booking_notice_minutes = case when p_config ? 'minimum_booking_notice_minutes' then (p_config->>'minimum_booking_notice_minutes')::integer else b.minimum_booking_notice_minutes end,
    require_birth_date = case when p_config ? 'require_birth_date' then (p_config->>'require_birth_date')::boolean else b.require_birth_date end,
    periodic_reports_daily_enabled = case when p_config ? 'periodic_reports_daily_enabled' then (p_config->>'periodic_reports_daily_enabled')::boolean else b.periodic_reports_daily_enabled end,
    periodic_reports_weekly_enabled = case when p_config ? 'periodic_reports_weekly_enabled' then (p_config->>'periodic_reports_weekly_enabled')::boolean else b.periodic_reports_weekly_enabled end,
    periodic_reports_monthly_enabled = case when p_config ? 'periodic_reports_monthly_enabled' then (p_config->>'periodic_reports_monthly_enabled')::boolean else b.periodic_reports_monthly_enabled end,
    updated_at = now()
  where b.id = p_barbershop_id
  returning * into v_shop;

  select array_agg(key order by key)
    into v_changed_fields
  from jsonb_object_keys(p_config) as keys(key);

  insert into public.audit_logs (
    action, entity_type, entity_id, metadata
  ) values (
    'platform.admin.barbershop_settings.updated',
    'barbershop',
    p_barbershop_id::text,
    jsonb_build_object(
      'actor_user_id', p_actor_user_id,
      'shop_name', v_shop.name,
      'changed_fields', to_jsonb(v_changed_fields),
      'reason', trim(p_reason)
    )
  );

  return jsonb_build_object(
    'updated', true,
    'changed_fields', to_jsonb(v_changed_fields)
  );
end;
$$;

revoke all on function public.platform_admin_update_barbershop_settings(uuid, uuid, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.platform_admin_update_barbershop_settings(uuid, uuid, jsonb, text)
  to service_role;

comment on function public.platform_admin_update_barbershop_settings(uuid, uuid, jsonb, text) is
  'Service-role-only Silentra Admin settings editor. Accepts a strict allowlist of non-sensitive barbershop configuration fields and records an audit event atomically.';

notify pgrst, 'reload schema';

commit;
