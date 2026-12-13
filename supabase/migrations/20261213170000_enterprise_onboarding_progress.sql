begin;

create table if not exists public.enterprise_onboarding_progress (
  barbershop_id uuid primary key references public.barbershops(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  draft jsonb not null default '{}'::jsonb,
  completed_steps text[] not null default '{}',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enterprise_onboarding_draft_object check (jsonb_typeof(draft) = 'object'),
  constraint enterprise_onboarding_draft_size check (pg_column_size(draft) <= 32768),
  constraint enterprise_onboarding_steps_valid check (
    completed_steps <@ array[
      'organization','business_profile','first_location','more_locations',
      'professionals','assignments','services_hours','team_permissions',
      'website_booking','external_integration','test_booking','final_review'
    ]::text[]
  )
);

create index if not exists enterprise_onboarding_progress_updated_idx
  on public.enterprise_onboarding_progress(updated_at desc);

alter table public.enterprise_onboarding_progress enable row level security;

revoke all on table public.enterprise_onboarding_progress from public, anon, authenticated;
grant select, insert, update on table public.enterprise_onboarding_progress to service_role;

comment on table public.enterprise_onboarding_progress is
  'Tenant-scoped Enterprise onboarding progress. Access is mediated by the authenticated Enterprise API.';


create or replace function public.create_location_from_template_atomic(
  p_parent_barbershop_id uuid,
  p_source_location_id uuid,
  p_name text,
  p_slug text
)
returns public.locations
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_source public.locations;
  v_location public.locations;
  v_payload jsonb;
begin
  if p_parent_barbershop_id is null
    or p_source_location_id is null
    or pg_catalog.length(pg_catalog.btrim(coalesce(p_name, ''))) not between 2 and 120
    or pg_catalog.length(pg_catalog.btrim(coalesce(p_slug, ''))) not between 1 and 120
    or pg_catalog.lower(pg_catalog.btrim(coalesce(p_slug, ''))) !~ '^[a-z0-9-]+$' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TEMPLATE_INPUT';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  select * into v_source
  from public.locations
  where id = p_source_location_id
    and parent_barbershop_id = p_parent_barbershop_id
    and active = true
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'LOCATION_TEMPLATE_NOT_ACCESSIBLE';
  end if;

  v_payload := pg_catalog.jsonb_build_object(
    'name', pg_catalog.btrim(p_name),
    'slug', pg_catalog.lower(pg_catalog.btrim(p_slug)),
    'phone', null,
    'address', null,
    'timezone', v_source.timezone,
    'weekly_schedule', v_source.weekly_schedule,
    'opening_time', v_source.opening_time,
    'closing_time', v_source.closing_time,
    'lunch_start', v_source.lunch_start,
    'lunch_end', v_source.lunch_end,
    'closed_days', v_source.closed_days,
    'minimum_booking_notice_minutes', v_source.minimum_booking_notice_minutes,
    'auto_confirm_bookings', v_source.auto_confirm_bookings,
    'auto_confirm_manual_bookings', v_source.auto_confirm_manual_bookings,
    'mbway_enabled', v_source.mbway_enabled,
    'mbway_phone', null,
    'public_visibility', v_source.public_visibility,
    'booking_enabled', v_source.booking_enabled,
    'is_default', false
  );

  select * into v_location
  from public.create_location_atomic(p_parent_barbershop_id, v_payload);

  delete from public.professional_locations target
  where target.barbershop_id = p_parent_barbershop_id
    and target.location_id = v_location.id
    and not exists (
      select 1 from public.professional_locations source
      where source.barbershop_id = p_parent_barbershop_id
        and source.location_id = p_source_location_id
        and source.professional_id = target.professional_id
        and source.active = true
    );

  insert into public.professional_locations (
    barbershop_id, professional_id, location_id, active, is_primary
  )
  select p_parent_barbershop_id, source.professional_id, v_location.id, true, false
  from public.professional_locations source
  where source.barbershop_id = p_parent_barbershop_id
    and source.location_id = p_source_location_id
    and source.active = true
  on conflict (barbershop_id, professional_id, location_id)
  do update set active = true, is_primary = false, updated_at = pg_catalog.now();

  delete from public.location_services target
  where target.barbershop_id = p_parent_barbershop_id
    and target.location_id = v_location.id
    and not exists (
      select 1 from public.location_services source
      where source.barbershop_id = p_parent_barbershop_id
        and source.location_id = p_source_location_id
        and source.service_id = target.service_id
        and source.active = true
    );

  insert into public.location_services (
    barbershop_id, service_id, location_id, active, display_order
  )
  select p_parent_barbershop_id, source.service_id, v_location.id, true, source.display_order
  from public.location_services source
  where source.barbershop_id = p_parent_barbershop_id
    and source.location_id = p_source_location_id
    and source.active = true
  on conflict (barbershop_id, service_id, location_id)
  do update set active = true, display_order = excluded.display_order, updated_at = pg_catalog.now();

  return v_location;
end;
$function$;

revoke all on function public.create_location_from_template_atomic(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_location_from_template_atomic(uuid, uuid, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TEMPLATE_INPUT';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  select * into v_source
  from public.locations
  where id = p_source_location_id
    and parent_barbershop_id = p_parent_barbershop_id
    and active = true
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'LOCATION_TEMPLATE_NOT_ACCESSIBLE';
  end if;

  v_payload := pg_catalog.jsonb_build_object(
    'name', pg_catalog.btrim(p_name),
    'slug', pg_catalog.lower(pg_catalog.btrim(p_slug)),
    'phone', null,
    'address', null,
    'timezone', v_source.timezone,
    'weekly_schedule', v_source.weekly_schedule,
    'opening_time', v_source.opening_time,
    'closing_time', v_source.closing_time,
    'lunch_start', v_source.lunch_start,
    'lunch_end', v_source.lunch_end,
    'closed_days', v_source.closed_days,
    'minimum_booking_notice_minutes', v_source.minimum_booking_notice_minutes,
    'auto_confirm_bookings', v_source.auto_confirm_bookings,
    'auto_confirm_manual_bookings', v_source.auto_confirm_manual_bookings,
    'mbway_enabled', v_source.mbway_enabled,
    'mbway_phone', null,
    'public_visibility', v_source.public_visibility,
    'booking_enabled', v_source.booking_enabled,
    'is_default', false
  );

  select * into v_location
  from public.create_location_atomic(p_parent_barbershop_id, v_payload);

  delete from public.professional_locations target
  where target.barbershop_id = p_parent_barbershop_id
    and target.location_id = v_location.id
    and not exists (
      select 1 from public.professional_locations source
      where source.barbershop_id = p_parent_barbershop_id
        and source.location_id = p_source_location_id
        and source.professional_id = target.professional_id
        and source.active = true
    );

  insert into public.professional_locations (
    barbershop_id, professional_id, location_id, active, is_primary
  )
  select p_parent_barbershop_id, source.professional_id, v_location.id, true, false
  from public.professional_locations source
  where source.barbershop_id = p_parent_barbershop_id
    and source.location_id = p_source_location_id
    and source.active = true
  on conflict (barbershop_id, professional_id, location_id)
  do update set active = true, is_primary = false, updated_at = pg_catalog.now();

  delete from public.location_services target
  where target.barbershop_id = p_parent_barbershop_id
    and target.location_id = v_location.id
    and not exists (
      select 1 from public.location_services source
      where source.barbershop_id = p_parent_barbershop_id
        and source.location_id = p_source_location_id
        and source.service_id = target.service_id
        and source.active = true
    );

  insert into public.location_services (
    barbershop_id, service_id, location_id, active, display_order
  )
  select p_parent_barbershop_id, source.service_id, v_location.id, true, source.display_order
  from public.location_services source
  where source.barbershop_id = p_parent_barbershop_id
    and source.location_id = p_source_location_id
    and source.active = true
  on conflict (barbershop_id, service_id, location_id)
  do update set active = true, display_order = excluded.display_order, updated_at = pg_catalog.now();

  return v_location;
end;
$function$;

revoke all on function public.create_location_from_template_atomic(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_location_from_template_atomic(uuid, uuid, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TEMPLATE_INPUT';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  select * into v_source
  from public.locations
  where id = p_source_location_id
    and parent_barbershop_id = p_parent_barbershop_id
    and active = true
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'LOCATION_TEMPLATE_NOT_ACCESSIBLE';
  end if;

  v_payload := pg_catalog.jsonb_build_object(
    'name', pg_catalog.btrim(p_name),
    'slug', pg_catalog.lower(pg_catalog.btrim(p_slug)),
    'phone', null,
    'address', null,
    'timezone', v_source.timezone,
    'weekly_schedule', v_source.weekly_schedule,
    'opening_time', v_source.opening_time,
    'closing_time', v_source.closing_time,
    'lunch_start', v_source.lunch_start,
    'lunch_end', v_source.lunch_end,
    'closed_days', v_source.closed_days,
    'minimum_booking_notice_minutes', v_source.minimum_booking_notice_minutes,
    'auto_confirm_bookings', v_source.auto_confirm_bookings,
    'auto_confirm_manual_bookings', v_source.auto_confirm_manual_bookings,
    'mbway_enabled', v_source.mbway_enabled,
    'mbway_phone', null,
    'public_visibility', v_source.public_visibility,
    'booking_enabled', v_source.booking_enabled,
    'is_default', false
  );

  select * into v_location
  from public.create_location_atomic(p_parent_barbershop_id, v_payload);

  delete from public.professional_locations target
  where target.barbershop_id = p_parent_barbershop_id
    and target.location_id = v_location.id
    and not exists (
      select 1 from public.professional_locations source
      where source.barbershop_id = p_parent_barbershop_id
        and source.location_id = p_source_location_id
        and source.professional_id = target.professional_id
        and source.active = true
    );

  insert into public.professional_locations (
    barbershop_id, professional_id, location_id, active, is_primary
  )
  select p_parent_barbershop_id, source.professional_id, v_location.id, true, false
  from public.professional_locations source
  where source.barbershop_id = p_parent_barbershop_id
    and source.location_id = p_source_location_id
    and source.active = true
  on conflict (barbershop_id, professional_id, location_id)
  do update set active = true, is_primary = false, updated_at = pg_catalog.now();

  delete from public.location_services target
  where target.barbershop_id = p_parent_barbershop_id
    and target.location_id = v_location.id
    and not exists (
      select 1 from public.location_services source
      where source.barbershop_id = p_parent_barbershop_id
        and source.location_id = p_source_location_id
        and source.service_id = target.service_id
        and source.active = true
    );

  insert into public.location_services (
    barbershop_id, service_id, location_id, active, display_order
  )
  select p_parent_barbershop_id, source.service_id, v_location.id, true, source.display_order
  from public.location_services source
  where source.barbershop_id = p_parent_barbershop_id
    and source.location_id = p_source_location_id
    and source.active = true
  on conflict (barbershop_id, service_id, location_id)
  do update set active = true, display_order = excluded.display_order, updated_at = pg_catalog.now();

  return v_location;
end;
$function$;

revoke all on function public.create_location_from_template_atomic(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_location_from_template_atomic(uuid, uuid, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
 then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_TEMPLATE_INPUT';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  select * into v_source
  from public.locations
  where id = p_source_location_id
    and parent_barbershop_id = p_parent_barbershop_id
    and active = true
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'LOCATION_TEMPLATE_NOT_ACCESSIBLE';
  end if;

  v_payload := pg_catalog.jsonb_build_object(
    'name', pg_catalog.btrim(p_name),
    'slug', pg_catalog.lower(pg_catalog.btrim(p_slug)),
    'phone', null,
    'address', null,
    'timezone', v_source.timezone,
    'weekly_schedule', v_source.weekly_schedule,
    'opening_time', v_source.opening_time,
    'closing_time', v_source.closing_time,
    'lunch_start', v_source.lunch_start,
    'lunch_end', v_source.lunch_end,
    'closed_days', v_source.closed_days,
    'minimum_booking_notice_minutes', v_source.minimum_booking_notice_minutes,
    'auto_confirm_bookings', v_source.auto_confirm_bookings,
    'auto_confirm_manual_bookings', v_source.auto_confirm_manual_bookings,
    'mbway_enabled', v_source.mbway_enabled,
    'mbway_phone', null,
    'public_visibility', v_source.public_visibility,
    'booking_enabled', v_source.booking_enabled,
    'is_default', false
  );

  select * into v_location
  from public.create_location_atomic(p_parent_barbershop_id, v_payload);

  delete from public.professional_locations target
  where target.barbershop_id = p_parent_barbershop_id
    and target.location_id = v_location.id
    and not exists (
      select 1 from public.professional_locations source
      where source.barbershop_id = p_parent_barbershop_id
        and source.location_id = p_source_location_id
        and source.professional_id = target.professional_id
        and source.active = true
    );

  insert into public.professional_locations (
    barbershop_id, professional_id, location_id, active, is_primary
  )
  select p_parent_barbershop_id, source.professional_id, v_location.id, true, false
  from public.professional_locations source
  where source.barbershop_id = p_parent_barbershop_id
    and source.location_id = p_source_location_id
    and source.active = true
  on conflict (barbershop_id, professional_id, location_id)
  do update set active = true, is_primary = false, updated_at = pg_catalog.now();

  delete from public.location_services target
  where target.barbershop_id = p_parent_barbershop_id
    and target.location_id = v_location.id
    and not exists (
      select 1 from public.location_services source
      where source.barbershop_id = p_parent_barbershop_id
        and source.location_id = p_source_location_id
        and source.service_id = target.service_id
        and source.active = true
    );

  insert into public.location_services (
    barbershop_id, service_id, location_id, active, display_order
  )
  select p_parent_barbershop_id, source.service_id, v_location.id, true, source.display_order
  from public.location_services source
  where source.barbershop_id = p_parent_barbershop_id
    and source.location_id = p_source_location_id
    and source.active = true
  on conflict (barbershop_id, service_id, location_id)
  do update set active = true, display_order = excluded.display_order, updated_at = pg_catalog.now();

  return v_location;
end;
$function$;

revoke all on function public.create_location_from_template_atomic(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_location_from_template_atomic(uuid, uuid, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
