begin;

CREATE OR REPLACE FUNCTION public.update_location_atomic(p_parent_barbershop_id uuid, p_location_id uuid, p_payload jsonb)
 RETURNS locations
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_location public.locations;
  v_name text;
  v_slug text;
  v_timezone text;
  v_weekly_schedule jsonb;
  v_active boolean;
  v_is_default boolean;
  v_promote_id uuid;
begin
  if p_parent_barbershop_id is null or p_location_id is null
    or p_payload is null
    or pg_catalog.jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_PAYLOAD';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_parent_barbershop_id::text, 0)
  );

  select * into v_location
  from public.locations as location
  where location.id = p_location_id
    and location.parent_barbershop_id = p_parent_barbershop_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'LOCATION_NOT_FOUND';
  end if;

  v_name := case
    when p_payload ? 'name' then pg_catalog.btrim(coalesce(p_payload->>'name', ''))
    else v_location.name
  end;
  v_slug := case
    when p_payload ? 'slug' then pg_catalog.lower(pg_catalog.btrim(coalesce(p_payload->>'slug', '')))
    else v_location.slug
  end;
  v_timezone := coalesce(
    nullif(pg_catalog.btrim(p_payload->>'timezone'), ''),
    v_location.timezone,
    'Europe/Lisbon'
  );
  v_weekly_schedule := case
    when p_payload ? 'weekly_schedule' then p_payload->'weekly_schedule'
    else v_location.weekly_schedule
  end;
  v_active := coalesce((p_payload->>'active')::boolean, v_location.active);

  if pg_catalog.length(v_name) not between 1 and 120
    or v_slug !~ '^[a-z0-9-]{1,120}$'
    or not exists (
      select 1 from pg_catalog.pg_timezone_names as timezone
      where timezone.name = v_timezone
    ) then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION';
  end if;

  if v_weekly_schedule is not null
    and pg_catalog.jsonb_typeof(v_weekly_schedule) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'INVALID_LOCATION_WEEKLY_SCHEDULE';
  end if;

  if p_payload ? 'minimum_booking_notice_minutes'
    and coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0)
      not between 0 and 43200 then
    raise exception using errcode = '22023', message = 'INVALID_MINIMUM_BOOKING_NOTICE';
  end if;

  if not v_active and v_location.active and (
    select count(*) from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id
      and active_location.active = true
  ) <= 1 then
    raise exception using errcode = '22023', message = 'LAST_ACTIVE_LOCATION_REQUIRED';
  end if;

  v_is_default := coalesce((p_payload->>'is_default')::boolean, v_location.is_default);

  if not v_active and v_location.is_default then
    select active_location.id
      into v_promote_id
    from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id
      and active_location.active = true
      and active_location.id <> p_location_id
    order by active_location.created_at asc, active_location.id asc
    limit 1;

    v_is_default := false;

    -- Release the partial unique default-location index before promoting the
    -- replacement. Both updates remain in the same transaction.
    update public.locations
    set is_default = false, updated_at = pg_catalog.now()
    where id = p_location_id
      and parent_barbershop_id = p_parent_barbershop_id
      and is_default = true;

    if v_promote_id is not null then
      update public.locations
      set is_default = true, updated_at = pg_catalog.now()
      where id = v_promote_id
        and parent_barbershop_id = p_parent_barbershop_id;
    end if;
  elsif v_active and v_is_default then
    update public.locations
    set is_default = false, updated_at = pg_catalog.now()
    where parent_barbershop_id = p_parent_barbershop_id
      and id <> p_location_id
      and active = true
      and is_default = true;
  elsif v_active and not exists (
    select 1 from public.locations as active_location
    where active_location.parent_barbershop_id = p_parent_barbershop_id
      and active_location.active = true
      and active_location.is_default = true
      and active_location.id <> p_location_id
  ) then
    v_is_default := true;
  end if;

  if not v_active then
    v_is_default := false;
  end if;

  update public.locations
  set
    name = v_name,
    slug = v_slug,
    phone = case when p_payload ? 'phone' then nullif(pg_catalog.btrim(p_payload->>'phone'), '') else v_location.phone end,
    address = case when p_payload ? 'address' then nullif(pg_catalog.btrim(p_payload->>'address'), '') else v_location.address end,
    timezone = v_timezone,
    weekly_schedule = v_weekly_schedule,
    opening_time = case when p_payload ? 'opening_time' then nullif(p_payload->>'opening_time', '')::time else v_location.opening_time end,
    closing_time = case when p_payload ? 'closing_time' then nullif(p_payload->>'closing_time', '')::time else v_location.closing_time end,
    lunch_start = case when p_payload ? 'lunch_start' then nullif(p_payload->>'lunch_start', '')::time else v_location.lunch_start end,
    lunch_end = case when p_payload ? 'lunch_end' then nullif(p_payload->>'lunch_end', '')::time else v_location.lunch_end end,
    closed_days = case when p_payload ? 'closed_days' then nullif(p_payload->>'closed_days', '') else v_location.closed_days end,
    minimum_booking_notice_minutes = case when p_payload ? 'minimum_booking_notice_minutes' then coalesce((p_payload->>'minimum_booking_notice_minutes')::integer, 0) else v_location.minimum_booking_notice_minutes end,
    auto_confirm_bookings = case when p_payload ? 'auto_confirm_bookings' then (p_payload->>'auto_confirm_bookings')::boolean else v_location.auto_confirm_bookings end,
    auto_confirm_manual_bookings = case when p_payload ? 'auto_confirm_manual_bookings' then (p_payload->>'auto_confirm_manual_bookings')::boolean else v_location.auto_confirm_manual_bookings end,
    mbway_enabled = case when p_payload ? 'mbway_enabled' then (p_payload->>'mbway_enabled')::boolean else v_location.mbway_enabled end,
    mbway_phone = case when p_payload ? 'mbway_phone' then nullif(pg_catalog.btrim(p_payload->>'mbway_phone'), '') else v_location.mbway_phone end,
    public_visibility = case when p_payload ? 'public_visibility' then (p_payload->>'public_visibility')::boolean else v_location.public_visibility end,
    booking_enabled = case when p_payload ? 'booking_enabled' then (p_payload->>'booking_enabled')::boolean else v_location.booking_enabled end,
    is_default = v_is_default,
    active = v_active,
    updated_at = pg_catalog.now()
  where id = p_location_id
    and parent_barbershop_id = p_parent_barbershop_id
  returning * into v_location;

  return v_location;
end;
$function$;

commit;
