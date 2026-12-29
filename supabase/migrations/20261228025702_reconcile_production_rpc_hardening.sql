BEGIN;

-- Reconcile the production RPC hardening with the ordered repository history.
-- Definitions are copied from the verified production schema so local resets,
-- CI and future deployments use the same authorization and quota checks.

-- complete_barbershop_onboarding(uuid)
CREATE OR REPLACE FUNCTION public.complete_barbershop_onboarding(p_barbershop_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if p_barbershop_id is null then
    raise exception 'barbershop id is required';
  end if;

  if not exists (
    select 1
    from public.barbershops b
    where b.id = p_barbershop_id
      and b.created_by = auth.uid()
  ) then
    raise exception 'barbershop ownership validation failed';
  end if;

  if exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.barbershop_id is not null
  ) then
    raise exception 'user already belongs to a barbershop';
  end if;

  perform set_config('app.silentra_onboarding_owner_link', 'true', true);

  update public.users
  set barbershop_id = p_barbershop_id,
      role = 'owner'
  where id = auth.uid();

  if not found then
    raise exception 'user profile not found';
  end if;

  perform set_config('app.silentra_onboarding_owner_link', 'false', true);
end;
$function$;

-- create_barbershop_onboarding(text,text,text,time without time zone,time without time zone,numeric,text[],numeric,numeric)
CREATE OR REPLACE FUNCTION public.create_barbershop_onboarding(p_name text, p_address text, p_city text, p_opening_time time without time zone, p_closing_time time without time zone, p_price numeric, p_tags text[] DEFAULT '{}'::text[], p_lat numeric DEFAULT NULL::numeric, p_lng numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_barbershop_id uuid;
  v_slug text;
  v_tags text[];
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  if nullif(trim(p_name), '') is null
     or nullif(trim(p_address), '') is null
     or nullif(trim(p_city), '') is null then
    raise exception 'required fields missing' using errcode = '22023';
  end if;

  if p_opening_time is null or p_closing_time is null then
    raise exception 'invalid opening hours' using errcode = '22023';
  end if;

  if p_price is null or p_price < 0 or p_price > 10000 then
    raise exception 'invalid price' using errcode = '22023';
  end if;

  if p_lat is not null and (p_lat < -90 or p_lat > 90) then
    raise exception 'invalid latitude' using errcode = '22023';
  end if;

  if p_lng is not null and (p_lng < -180 or p_lng > 180) then
    raise exception 'invalid longitude' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.users u
    where u.id = v_user_id
      and u.barbershop_id is not null
  ) then
    raise exception 'user already belongs to a barbershop' using errcode = '23505';
  end if;

  -- Limit and normalize marketplace tags server-side.
  select coalesce(array_agg(tag), '{}')
    into v_tags
  from (
    select distinct left(trim(value), 60) as tag
    from unnest(coalesce(p_tags, '{}')) as value
    where nullif(trim(value), '') is not null
    limit 12
  ) normalized_tags;

  v_slug := regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug);
  v_slug := coalesce(nullif(v_slug, ''), 'barbearia');
  v_slug := left(v_slug, 80) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

  insert into public.barbershops (
    name,
    address,
    opening_time,
    closing_time,
    allow_online_bookings,
    auto_reminders,
    created_by
  ) values (
    trim(p_name),
    trim(p_address),
    p_opening_time,
    p_closing_time,
    true,
    false,
    v_user_id
  )
  returning id into v_barbershop_id;

  insert into public.shops (
    barbershop_id,
    slug,
    city,
    price,
    tags,
    lat,
    lng,
    is_active
  ) values (
    v_barbershop_id,
    v_slug,
    trim(p_city),
    round(p_price, 2),
    v_tags,
    p_lat,
    p_lng,
    true
  );

  -- The trigger permits this exact internal onboarding context only.
  perform set_config('app.silentra_onboarding_owner_link', 'true', true);

  update public.users
  set barbershop_id = v_barbershop_id,
      role = 'owner'
  where id = v_user_id
    and barbershop_id is null;

  if not found then
    raise exception 'user profile not found or already linked' using errcode = '23505';
  end if;

  perform set_config('app.silentra_onboarding_owner_link', 'false', true);

  return v_barbershop_id;
end;
$function$;

-- enterprise_accept_team_invite(text)
CREATE OR REPLACE FUNCTION public.enterprise_accept_team_invite(p_token_hash text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_email text;
  v_invite public.enterprise_team_invites%rowtype;
  v_scope uuid;
  v_seat_count integer;
  v_seat_limit integer;
  v_pending_invites integer;
  v_role_key text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING errcode = '42501';
  END IF;

  SELECT lower(u.email)
    INTO v_email
    FROM auth.users u
   WHERE u.id = v_actor
     AND u.email_confirmed_at IS NOT NULL;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'verified_email_required' USING errcode = '42501';
  END IF;

  SELECT *
    INTO v_invite
    FROM public.enterprise_team_invites
   WHERE token_hash = p_token_hash
     AND email = v_email
     AND accepted_at IS NULL
     AND revoked_at IS NULL
     AND expires_at > now()
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'invite_invalid_expired_or_email_mismatch' USING errcode = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.users u
     WHERE u.id = v_actor
       AND u.barbershop_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'user_already_belongs_to_an_organization' USING errcode = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_invite.barbershop_id::text, 0)
  );

  v_seat_count := public.get_effective_team_seat_count(v_invite.barbershop_id);
  v_seat_limit := public.get_effective_team_limit(v_invite.barbershop_id);

  SELECT count(*)::integer
    INTO v_pending_invites
    FROM public.enterprise_team_invites i
   WHERE i.barbershop_id = v_invite.barbershop_id
     AND i.id <> v_invite.id
     AND i.accepted_at IS NULL
     AND i.revoked_at IS NULL
     AND i.expires_at > now();

  IF v_seat_count + v_pending_invites >= v_seat_limit THEN
    RAISE EXCEPTION 'TEAM_SEAT_LIMIT_REACHED' USING errcode = 'P0001';
  END IF;

  SELECT er.role_key
    INTO v_role_key
    FROM public.enterprise_roles er
   WHERE er.id = v_invite.role_id
     AND er.barbershop_id = v_invite.barbershop_id;

  IF v_role_key IS NULL THEN
    RAISE EXCEPTION 'invite_role_invalid' USING errcode = '22023';
  END IF;

  PERFORM pg_catalog.set_config('app.silentra_invite_join','true',true);

  UPDATE public.users
     SET barbershop_id = v_invite.barbershop_id,
         role = 'barber'
   WHERE id = v_actor
     AND barbershop_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_profile_not_found' USING errcode = 'P0002';
  END IF;

  INSERT INTO public.enterprise_member_scopes(
    barbershop_id, user_id, role_id, scope_type, created_by
  )
  VALUES (
    v_invite.barbershop_id, v_actor, v_invite.role_id,
    v_invite.scope_type, v_invite.invited_by
  )
  ON CONFLICT(barbershop_id,user_id)
  DO UPDATE SET
    role_id = EXCLUDED.role_id,
    scope_type = EXCLUDED.scope_type
  RETURNING id INTO v_scope;

  DELETE FROM public.enterprise_member_scope_locations
   WHERE membership_scope_id = v_scope;

  IF v_invite.scope_type = 'locations' THEN
    INSERT INTO public.enterprise_member_scope_locations(
      membership_scope_id, barbershop_id, location_id
    )
    SELECT v_scope, v_invite.barbershop_id, x
      FROM unnest(v_invite.location_ids) x;
  END IF;

  -- Only bookable professionals get a professionals row.
  IF v_role_key = 'professional' THEN
    PERFORM public.sync_barber_professional(
      v_actor,
      v_invite.barbershop_id,
      'barber'
    );
  END IF;

  UPDATE public.enterprise_team_invites
     SET accepted_at = now(),
         accepted_by = v_actor
   WHERE id = v_invite.id;

  INSERT INTO public.enterprise_team_audit(
    barbershop_id, actor_id, target_user_id, invite_id, operation, details
  )
  VALUES (
    v_invite.barbershop_id, v_actor, v_actor, v_invite.id,
    'invite.accepted', '{}'::jsonb
  );

  RETURN v_invite.barbershop_id;
END;
$function$;

-- enterprise_create_team_invite(text,text,uuid,text,uuid[],integer)
CREATE OR REPLACE FUNCTION public.enterprise_create_team_invite(p_email text, p_token_hash text, p_role_id uuid, p_scope_type text, p_location_ids uuid[] DEFAULT '{}'::uuid[], p_expires_in_hours integer DEFAULT 168)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_shop uuid;
  v_actor_role text;
  v_actor_scope_id uuid;
  v_actor_permissions jsonb;
  v_actor_scope_type text;
  v_role_key text;
  v_target_permissions jsonb;
  v_id uuid;
  v_seat_count integer;
  v_seat_limit integer;
  v_pending_invites integer;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING errcode = '42501';
  END IF;

  SELECT u.barbershop_id, lower(coalesce(u.role::text, ''))
    INTO v_shop, v_actor_role
    FROM public.users u
   WHERE u.id = v_actor;

  IF v_shop IS NULL THEN
    RAISE EXCEPTION 'team_management_required' USING errcode = '42501';
  END IF;

  IF v_actor_role <> 'owner' THEN
    SELECT s.id, s.scope_type, r.role_key, r.permissions
      INTO v_actor_scope_id, v_actor_scope_type, v_actor_role, v_actor_permissions
      FROM public.enterprise_member_scopes s
      JOIN public.enterprise_roles r
        ON r.id = s.role_id
       AND r.barbershop_id = s.barbershop_id
     WHERE s.barbershop_id = v_shop
       AND s.user_id = v_actor;

    IF v_actor_scope_id IS NULL THEN
      RAISE EXCEPTION 'team_management_required' USING errcode = '42501';
    END IF;

    IF coalesce(
      (
        SELECT o.allowed
          FROM public.enterprise_permission_overrides o
         WHERE o.barbershop_id = v_shop
           AND o.user_id = v_actor
           AND o.location_id IS NULL
           AND o.permission = 'team.manage'
         LIMIT 1
      ),
      (v_actor_permissions->>'team.manage')::boolean,
      false
    ) IS NOT TRUE THEN
      RAISE EXCEPTION 'team_management_required' USING errcode = '42501';
    END IF;
  END IF;

  IF p_email IS NULL
     OR p_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
     OR p_token_hash !~ '^[a-f0-9]{64}$'
     OR p_expires_in_hours NOT IN (24,72,168,336) THEN
    RAISE EXCEPTION 'invalid_invite' USING errcode = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.users u
     WHERE lower(u.email) = lower(trim(p_email))
       AND u.barbershop_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'member_already_assigned_to_an_organization' USING errcode = '23505';
  END IF;

  SELECT r.role_key, r.permissions
    INTO v_role_key, v_target_permissions
    FROM public.enterprise_roles r
   WHERE r.id = p_role_id
     AND r.barbershop_id = v_shop;

  IF v_role_key IS NULL OR v_role_key = 'owner' THEN
    RAISE EXCEPTION 'invalid_invite_role' USING errcode = '22023';
  END IF;

  IF p_scope_type NOT IN ('global','locations') THEN
    RAISE EXCEPTION 'invalid_scope' USING errcode = '22023';
  END IF;

  IF p_scope_type = 'global' AND coalesce(cardinality(p_location_ids),0) > 0 THEN
    RAISE EXCEPTION 'global_scope_cannot_include_location_ids' USING errcode = '22023';
  END IF;

  IF coalesce(cardinality(p_location_ids),0) <> (
    SELECT count(DISTINCT ids.location_id)
      FROM unnest(coalesce(p_location_ids,'{}'::uuid[])) AS ids(location_id)
  ) THEN
    RAISE EXCEPTION 'duplicate_location_ids' USING errcode = '22023';
  END IF;

  IF p_scope_type = 'locations' AND coalesce(cardinality(p_location_ids),0) = 0 THEN
    RAISE EXCEPTION 'location_scope_required' USING errcode = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM unnest(coalesce(p_location_ids,'{}'::uuid[])) x
     WHERE NOT EXISTS (
       SELECT 1
         FROM public.locations l
        WHERE l.id = x
          AND l.parent_barbershop_id = v_shop
          AND l.active = true
     )
  ) THEN
    RAISE EXCEPTION 'invalid_location_scope' USING errcode = '22023';
  END IF;

  IF v_actor_role <> 'owner' THEN
    IF v_role_key = 'admin' OR p_scope_type = 'global' THEN
      RAISE EXCEPTION 'cannot_grant_global_or_admin_access' USING errcode = '42501';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM jsonb_each(coalesce(v_target_permissions,'{}'::jsonb)) e
       WHERE e.value = 'true'::jsonb
         AND coalesce(v_actor_permissions->e.key,'false'::jsonb) <> 'true'::jsonb
    ) THEN
      RAISE EXCEPTION 'cannot_grant_unheld_permission' USING errcode = '42501';
    END IF;

    IF v_actor_scope_type <> 'global' AND EXISTS (
      SELECT 1
        FROM unnest(p_location_ids) x
       WHERE NOT EXISTS (
         SELECT 1
           FROM public.enterprise_member_scope_locations sl
          WHERE sl.membership_scope_id = v_actor_scope_id
            AND sl.location_id = x
            AND sl.barbershop_id = v_shop
       )
    ) THEN
      RAISE EXCEPTION 'cannot_assign_unmanaged_location' USING errcode = '42501';
    END IF;
  END IF;

  -- Serialize all seat reservations for this barbershop.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_shop::text, 0)
  );

  v_seat_count := public.get_effective_team_seat_count(v_shop);
  v_seat_limit := public.get_effective_team_limit(v_shop);

  SELECT count(*)::integer
    INTO v_pending_invites
    FROM public.enterprise_team_invites i
   WHERE i.barbershop_id = v_shop
     AND i.accepted_at IS NULL
     AND i.revoked_at IS NULL
     AND i.expires_at > now();

  IF v_seat_count + v_pending_invites >= v_seat_limit THEN
    RAISE EXCEPTION 'TEAM_SEAT_LIMIT_REACHED' USING errcode = 'P0001';
  END IF;

  UPDATE public.enterprise_team_invites
     SET revoked_at = now()
   WHERE barbershop_id = v_shop
     AND accepted_at IS NULL
     AND revoked_at IS NULL
     AND expires_at <= now();

  INSERT INTO public.enterprise_team_invites(
    barbershop_id, email, token_hash, role_id, scope_type,
    location_ids, invited_by, expires_at
  )
  VALUES (
    v_shop, lower(trim(p_email)), p_token_hash, p_role_id, p_scope_type,
    coalesce(p_location_ids,'{}'::uuid[]), v_actor,
    now() + make_interval(hours => p_expires_in_hours)
  )
  RETURNING id INTO v_id;

  INSERT INTO public.enterprise_team_audit(
    barbershop_id, actor_id, invite_id, operation, details
  )
  VALUES (
    v_shop, v_actor, v_id, 'invite.created',
    jsonb_build_object(
      'email', lower(trim(p_email)),
      'role_id', p_role_id,
      'scope_type', p_scope_type,
      'location_ids', coalesce(p_location_ids,'{}'::uuid[])
    )
  );

  RETURN v_id;
END;
$function$;

-- get_my_barbershop_id()
-- Preserve the return type already established by the preceding migration
-- history. Production has text; clean local histories may still have uuid.
DO $get_my_barbershop_id$
DECLARE
  v_return_type oid;
BEGIN
  SELECT p.prorettype
    INTO v_return_type
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'get_my_barbershop_id'
    AND p.pronargs = 0;

  IF v_return_type = 'uuid'::regtype THEN
    EXECUTE $function$
      CREATE OR REPLACE FUNCTION public.get_my_barbershop_id()
      RETURNS uuid
      LANGUAGE sql
            STABLE
SECURITY DEFINER
      SET search_path TO ''
      AS $body$
        SELECT barbershop_id FROM public.users WHERE id = auth.uid();
      $body$
    $function$;
  ELSIF v_return_type = 'text'::regtype THEN
    EXECUTE $function$
      CREATE OR REPLACE FUNCTION public.get_my_barbershop_id()
      RETURNS text
      LANGUAGE sql
      SECURITY DEFINER
      SET search_path TO ''
      AS $body$
        SELECT barbershop_id::text FROM public.users WHERE id = auth.uid();
      $body$
    $function$;
  ELSE
    RAISE EXCEPTION 'Unexpected get_my_barbershop_id return type: %', v_return_type::regtype;
  END IF;
END;
$get_my_barbershop_id$;
-- is_admin()
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  RETURN EXISTS (
    SELECT 1 
    FROM public.users 
    WHERE id = auth.uid() AND role = 'admin' -- Ajusta 'role = admin' para a tua coluna real (ex: is_admin = true)
  );
END;
$function$;

-- join_barbershop_with_invite(text)
CREATE OR REPLACE FUNCTION public.join_barbershop_with_invite(p_code text)
 RETURNS TABLE(barbershop_id uuid, role text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_input text;
  v_hash text;
  v_invite public.barbershop_invite_codes%rowtype;
  v_default_permissions jsonb := jsonb_build_object(
    'dashboard', true, 'agenda', true, 'clients', true, 'services', true,
    'team', false, 'messages', false, 'marketing', false, 'loyalty', false,
    'automations', false, 'analytics', false, 'qr', false, 'settings', false, 'billing', false
  );
  v_plan text := 'free';
  v_limit integer := 1;
  v_active_count integer := 0;
  v_existing_professional boolean := false;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING errcode = '42501';
  END IF;

  v_input := upper(regexp_replace(trim(coalesce(p_code, '')), '[[:space:]]+', '', 'g'));

  IF v_input ~ '^BARB-[0-9A-HJ-NP-Z]{4}-[0-9A-HJ-NP-Z]{4}$'
    OR v_input ~ '^BARB-[0-9A-HJ-NP-Z]{4}-[0-9A-HJ-NP-Z]{4}-[0-9A-HJ-NP-Z]{4}$' THEN
    NULL;
  ELSIF v_input ~ '^SIL-[0-9A-F]{32}$' THEN
    NULL;
  ELSIF v_input ~ '^[0-9A-F]{10}$' THEN
    NULL;
  ELSE
    RAISE EXCEPTION 'invalid_code' USING errcode = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.users AS u
    WHERE u.id = v_user AND u.role = 'owner' AND u.barbershop_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'owner_already_has_barbershop' USING errcode = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.users AS u
    WHERE u.id = v_user AND u.barbershop_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'already_team_member' USING errcode = '22023';
  END IF;

  v_hash := encode(extensions.digest(v_input, 'sha256'), 'hex');

  SELECT * INTO v_invite
  FROM public.barbershop_invite_codes
  WHERE code_hash = v_hash
    AND used_at IS NULL
    AND revoked_at IS NULL
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_or_expired_code' USING errcode = '22023';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.professionals AS professional
    WHERE professional.barbershop_id = v_invite.barbershop_id
      AND professional.user_id = v_user
  ) INTO v_existing_professional;

  IF NOT v_existing_professional THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_invite.barbershop_id::text, 0));

    SELECT coalesce(public.get_effective_billing_plan_for_barbershop(v_invite.barbershop_id), 'free')
    INTO v_plan;

    v_limit := CASE v_plan
      WHEN 'free' THEN 1
      WHEN 'pro' THEN 5
      WHEN 'enterprise' THEN 2147483647
      ELSE 1
    END;

    SELECT count(*)::integer INTO v_active_count
    FROM public.professionals AS professional
    WHERE professional.barbershop_id = v_invite.barbershop_id
      AND professional.active = true;

    IF v_active_count >= v_limit THEN
      RAISE EXCEPTION USING errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
    END IF;
  END IF;

  PERFORM set_config('app.silentra_invite_join', 'true', true);

  UPDATE public.users
  SET barbershop_id = v_invite.barbershop_id, role = v_invite.role
  WHERE id = v_user;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_profile_not_found' USING errcode = 'P0002';
  END IF;

  INSERT INTO public.barbershop_member_permissions(user_id, barbershop_id, permissions, updated_at)
  VALUES (v_user, v_invite.barbershop_id, v_default_permissions, now())
  ON CONFLICT (user_id) DO UPDATE
    SET barbershop_id = excluded.barbershop_id,
        permissions = excluded.permissions,
        updated_at = excluded.updated_at;

  PERFORM public.sync_barber_professional(v_user, v_invite.barbershop_id, v_invite.role);

  INSERT INTO public.location_members (location_id, user_id, role, barbershop_id, active)
  SELECT location.id, v_user,
    CASE WHEN v_invite.role IN ('admin', 'manager') THEN 'manager' ELSE 'staff' END,
    v_invite.barbershop_id, true
  FROM public.locations AS location
  WHERE location.parent_barbershop_id = v_invite.barbershop_id
    AND location.active = true
    AND location.is_default = true
  ON CONFLICT (location_id, user_id) DO UPDATE
    SET role = excluded.role, barbershop_id = excluded.barbershop_id, active = true;

  UPDATE public.barbershop_invite_codes
  SET used_at = now(), used_by = v_user
  WHERE id = v_invite.id;

  RETURN QUERY SELECT v_invite.barbershop_id, v_invite.role;
END;
$function$;

-- list_barbershop_members()
CREATE OR REPLACE FUNCTION public.list_barbershop_members()
 RETURNS TABLE(user_id uuid, name_complete text, email text, num_phone text, role text, joined_via_code boolean, joined_at timestamp with time zone, permissions jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
begin
  select u.barbershop_id into v_shop from public.users u where u.id = v_user;
  if v_user is null or v_shop is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.users u where u.id = v_user and u.role = 'owner') then
    raise exception 'only_owner_can_manage_members' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    u.name_complete::text,
    u.email::text,
    u.num_phone::text,
    u.role::text,
    exists (
      select 1 from public.barbershop_invite_codes ic
      where ic.used_by = u.id and ic.barbershop_id = v_shop
    ),
    (
      select min(ic.used_at) from public.barbershop_invite_codes ic
      where ic.used_by = u.id and ic.barbershop_id = v_shop
    ),
    coalesce(mp.permissions, jsonb_build_object(
      'dashboard', true, 'agenda', true, 'clients', true, 'services', false,
      'team', false, 'messages', false, 'settings', false, 'billing', false
    ))
  from public.users u
  left join public.barbershop_member_permissions mp on mp.user_id = u.id
  where u.barbershop_id = v_shop
  order by case when u.role = 'owner' then 0 else 1 end, lower(coalesce(u.name_complete::text, u.email::text));
end;
$function$;

-- revoke_barbershop_invite(uuid)
CREATE OR REPLACE FUNCTION public.revoke_barbershop_invite(p_invite_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_barbershop_id uuid;
  v_role text;
  v_rows integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select u.barbershop_id, u.role
    into v_barbershop_id, v_role
  from public.users as u
  where u.id = v_user
    and u.role in ('owner', 'admin');

  if v_barbershop_id is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  update public.barbershop_invite_codes as invite
  set revoked_at = now()
  where invite.id = p_invite_id
    and invite.barbershop_id = v_barbershop_id
    and invite.used_at is null
    and invite.revoked_at is null
    and invite.expires_at > now();

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'invite_not_revocable' using errcode = 'P0002';
  end if;

  return true;
end;
$function$;

-- set_barbershop_avatar_url(uuid,text)
CREATE OR REPLACE FUNCTION public.set_barbershop_avatar_url(p_barbershop_id uuid, p_avatar_url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if p_barbershop_id is null or p_avatar_url is null or btrim(p_avatar_url) = '' then
    raise exception 'invalid avatar update';
  end if;

  if not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.barbershop_id = p_barbershop_id
      and u.role in ('owner', 'admin')
  ) then
    raise exception 'avatar update not permitted';
  end if;

  if position(
    '/storage/v1/object/public/avatar/' || p_barbershop_id::text || '/avatar.webp'
    in p_avatar_url
  ) = 0 then
    raise exception 'invalid avatar url';
  end if;

  update public.barbershops
  set avatar_url = p_avatar_url,
      updated_at = now()
  where id = p_barbershop_id;

  if not found then
    raise exception 'barbershop not found';
  end if;
end;
$function$;

-- sync_barber_professional(uuid,uuid,text)
CREATE OR REPLACE FUNCTION public.sync_barber_professional(p_user_id uuid, p_barbershop_id uuid, p_role text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_professional_id uuid;
  v_name text;
begin
  select coalesce(nullif(trim(u.name_complete), ''), nullif(trim(u.email), ''), 'Barbeiro') into v_name
  from public.users u
  where u.id = p_user_id and u.barbershop_id = p_barbershop_id;

  if v_name is null then
    raise exception 'member_not_found' using errcode = '22023';
  end if;

  perform set_config('app.silentra_professional_sync', 'true', true);
  perform set_config('app.silentra_professional_sync_role', lower(coalesce(p_role, '')), true);

  if lower(coalesce(p_role, '')) = 'barber' then
    select p.id into v_professional_id
    from public.professionals p
    where p.barbershop_id = p_barbershop_id and p.user_id = p_user_id
    order by p.active desc, p.created_at asc
    limit 1 for update;

    if v_professional_id is null then
      select p.id into v_professional_id
      from public.professionals p
      where p.barbershop_id = p_barbershop_id
        and p.user_id is null
        and lower(trim(p.name)) = lower(trim(v_name))
      order by p.active desc, p.created_at asc
      limit 1 for update;

      if v_professional_id is not null then
        update public.professionals set user_id = p_user_id, name = v_name, active = true where id = v_professional_id;
      else
        insert into public.professionals (barbershop_id, user_id, name, commission_percentage, active)
        values (p_barbershop_id, p_user_id, v_name, 50, true)
        returning id into v_professional_id;
      end if;
    else
      update public.professionals set name = v_name, active = true where id = v_professional_id;
    end if;
  else
    update public.professionals set active = false
    where barbershop_id = p_barbershop_id and user_id = p_user_id;
  end if;

  return v_professional_id;
end;
$function$;

-- update_barbershop_config(uuid,jsonb)
CREATE OR REPLACE FUNCTION public.update_barbershop_config(p_barbershop_id uuid, p_config jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_plan text;
  v_cancellation_hours integer;
  v_cancellation_raw text;
  v_default_language text;
  v_booking_notice_minutes integer;
  v_booking_notice_raw text;
  v_customer_reschedule_limit integer;
  v_customer_reschedule_limit_raw text;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if p_barbershop_id is null
     or p_config is null
     or jsonb_typeof(p_config) <> 'object' then
    raise exception 'invalid barbershop config';
  end if;

  if not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.barbershop_id = p_barbershop_id
      and u.role in ('owner', 'admin')
  ) then
    raise exception 'barbershop update not permitted';
  end if;

  v_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);

  if p_config ? 'default_language' then
    v_default_language := lower(btrim(p_config->>'default_language'));
    if v_default_language not in ('pt', 'en') then
      raise exception 'invalid default language';
    end if;
  end if;

  if p_config ? 'time_limit_cancellation_hours' then
    v_cancellation_raw := nullif(btrim(p_config->>'time_limit_cancellation_hours'), '');

    if v_cancellation_raw is null or v_cancellation_raw !~ '^[0-9]+$' then
      raise exception 'invalid cancellation window';
    end if;

    begin
      v_cancellation_hours := v_cancellation_raw::integer;
    exception
      when numeric_value_out_of_range or invalid_text_representation then
        raise exception 'invalid cancellation window';
    end;

    if v_cancellation_hours < 0 or v_cancellation_hours > 720 then
      raise exception 'invalid cancellation window';
    end if;
  end if;

  if p_config ? 'minimum_booking_notice_minutes' then
    v_booking_notice_raw := nullif(btrim(p_config->>'minimum_booking_notice_minutes'), '');
    if v_booking_notice_raw is null or v_booking_notice_raw !~ '^[0-9]+$' then raise exception 'invalid minimum booking notice'; end if;
    begin v_booking_notice_minutes := v_booking_notice_raw::integer;
    exception when numeric_value_out_of_range or invalid_text_representation then raise exception 'invalid minimum booking notice'; end;
    if v_booking_notice_minutes < 0 or v_booking_notice_minutes > 43200 then raise exception 'invalid minimum booking notice'; end if;
  end if;

  if p_config ? 'customer_reschedule_limit' then
    v_customer_reschedule_limit_raw := nullif(btrim(p_config->>'customer_reschedule_limit'), '');
    if v_customer_reschedule_limit_raw is null or v_customer_reschedule_limit_raw !~ '^[0-9]+$' then
      raise exception 'invalid customer reschedule limit';
    end if;
    begin
      v_customer_reschedule_limit := v_customer_reschedule_limit_raw::integer;
    exception
      when numeric_value_out_of_range or invalid_text_representation then
        raise exception 'invalid customer reschedule limit';
    end;
    if v_customer_reschedule_limit < 0 or v_customer_reschedule_limit > 10 then
      raise exception 'invalid customer reschedule limit';
    end if;
  end if;

  if coalesce(v_plan, 'free') not in ('pro', 'enterprise')
     and (
       (
         p_config ? 'auto_confirm_bookings'
         and coalesce((p_config->>'auto_confirm_bookings')::boolean, false)
       )
       or (
         p_config ? 'auto_complete_bookings'
         and coalesce((p_config->>'auto_complete_bookings')::boolean, false)
       )
     ) then
    raise exception using
      errcode = '42501',
      message = 'AUTOMATIC_BOOKING_SETTINGS_PRO_REQUIRED';
  end if;

  update public.barbershops b
  set
    name = case
      when p_config ? 'name' then nullif(btrim(p_config->>'name'), '')
      else b.name
    end,
    phone = case
      when p_config ? 'phone' then nullif(btrim(p_config->>'phone'), '')
      else b.phone
    end,
    address = case
      when p_config ? 'address' then nullif(btrim(p_config->>'address'), '')
      else b.address
    end,
    opening_time = case
      when p_config ? 'opening_time' then nullif(p_config->>'opening_time', '')::time
      else b.opening_time
    end,
    closing_time = case
      when p_config ? 'closing_time' then nullif(p_config->>'closing_time', '')::time
      else b.closing_time
    end,
    lunch_start = case
      when p_config ? 'lunch_start' then nullif(p_config->>'lunch_start', '')::time
      else b.lunch_start
    end,
    lunch_end = case
      when p_config ? 'lunch_end' then nullif(p_config->>'lunch_end', '')::time
      else b.lunch_end
    end,
    closed_days = case
      when p_config ? 'closed_days' then nullif(btrim(p_config->>'closed_days'), '')
      else b.closed_days
    end,
    allow_online_bookings = case
      when p_config ? 'allow_online_bookings' then coalesce((p_config->>'allow_online_bookings')::boolean, false)
      else b.allow_online_bookings
    end,
    auto_reminders = case
      when p_config ? 'auto_reminders' then coalesce((p_config->>'auto_reminders')::boolean, false)
      else b.auto_reminders
    end,
    auto_reminders_two_hours = case
      when p_config ? 'auto_reminders'
       and coalesce((p_config->>'auto_reminders')::boolean, false) is false
      then false
      when p_config ? 'auto_reminders_two_hours'
      then coalesce((p_config->>'auto_reminders_two_hours')::boolean, false)
      else b.auto_reminders_two_hours
    end,
    customer_reschedule_limit = case
      when p_config ? 'customer_reschedule_limit' then v_customer_reschedule_limit
      else b.customer_reschedule_limit
    end,
    auto_confirm_bookings = case
      when p_config ? 'auto_confirm_bookings' then coalesce((p_config->>'auto_confirm_bookings')::boolean, false)
      else b.auto_confirm_bookings
    end,
    auto_complete_bookings = case
      when p_config ? 'auto_complete_bookings' then coalesce((p_config->>'auto_complete_bookings')::boolean, false)
      else b.auto_complete_bookings
    end,
    time_limit_cancellation_hours = case
      when p_config ? 'time_limit_cancellation_hours' then v_cancellation_hours
      else b.time_limit_cancellation_hours
    end,
    minimum_booking_notice_minutes = case
      when p_config ? 'minimum_booking_notice_minutes' then v_booking_notice_minutes
      else b.minimum_booking_notice_minutes
    end,
    require_birth_date = case
      when p_config ? 'require_birth_date' then coalesce((p_config->>'require_birth_date')::boolean, false)
      else b.require_birth_date
    end,
    periodic_reports_daily_enabled = case
      when p_config ? 'periodic_reports_daily_enabled' then coalesce((p_config->>'periodic_reports_daily_enabled')::boolean, false)
      else b.periodic_reports_daily_enabled
    end,
    periodic_reports_weekly_enabled = case
      when p_config ? 'periodic_reports_weekly_enabled' then coalesce((p_config->>'periodic_reports_weekly_enabled')::boolean, false)
      else b.periodic_reports_weekly_enabled
    end,
    periodic_reports_monthly_enabled = case
      when p_config ? 'periodic_reports_monthly_enabled' then coalesce((p_config->>'periodic_reports_monthly_enabled')::boolean, false)
      else b.periodic_reports_monthly_enabled
    end,
    periodic_reports_daily_enabled_at = case
      when p_config ? 'periodic_reports_daily_enabled'
       and coalesce((p_config->>'periodic_reports_daily_enabled')::boolean, false)
       and not b.periodic_reports_daily_enabled
      then now()
      else b.periodic_reports_daily_enabled_at
    end,
    periodic_reports_weekly_enabled_at = case
      when p_config ? 'periodic_reports_weekly_enabled'
       and coalesce((p_config->>'periodic_reports_weekly_enabled')::boolean, false)
       and not b.periodic_reports_weekly_enabled
      then now()
      else b.periodic_reports_weekly_enabled_at
    end,
    periodic_reports_monthly_enabled_at = case
      when p_config ? 'periodic_reports_monthly_enabled'
       and coalesce((p_config->>'periodic_reports_monthly_enabled')::boolean, false)
       and not b.periodic_reports_monthly_enabled
      then now()
      else b.periodic_reports_monthly_enabled_at
    end,
    default_language = case
      when p_config ? 'default_language' then v_default_language
      else b.default_language
    end,
    updated_at = now()
  where b.id = p_barbershop_id;

  if not found then
    raise exception 'barbershop not found';
  end if;
end;
$function$;

-- update_barbershop_mbway_settings(uuid,boolean,text)
CREATE OR REPLACE FUNCTION public.update_barbershop_mbway_settings(p_barbershop_id uuid, p_enabled boolean, p_phone text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_plan text;
  v_whatsapp_phone text;
  v_current_mbway_enabled boolean;
  v_current_mbway_phone text;
  v_target_mbway_enabled boolean;
  v_target_mbway_phone text;
  v_mbway_digits text;
  v_whatsapp_digits text;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if p_barbershop_id is null then
    raise exception 'invalid barbershop';
  end if;

  if not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.barbershop_id = p_barbershop_id
      and u.role in ('owner', 'admin')
  ) then
    raise exception 'barbershop update not permitted';
  end if;

  select
    coalesce(b.mbway_enabled, false),
    b.mbway_phone,
    b.phone
  into
    v_current_mbway_enabled,
    v_current_mbway_phone,
    v_whatsapp_phone
  from public.barbershops b
  where b.id = p_barbershop_id;

  if not found then
    raise exception 'barbershop not found';
  end if;

  v_target_mbway_enabled := coalesce(p_enabled, v_current_mbway_enabled);
  v_target_mbway_phone := case
    when p_phone is not null then nullif(btrim(p_phone), '')
    else v_current_mbway_phone
  end;

  v_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);
  if v_target_mbway_enabled
     and coalesce(v_plan, 'free') not in ('pro', 'enterprise') then
    raise exception using errcode = '42501', message = 'MBWAY_PREPAYMENT_PRO_REQUIRED';
  end if;

  v_mbway_digits := regexp_replace(coalesce(v_target_mbway_phone, ''), '[^0-9]', '', 'g');
  if v_target_mbway_enabled and length(v_mbway_digits) not between 9 and 15 then
    raise exception using errcode = '22023', message = 'MBWAY_PHONE_INVALID';
  end if;

  v_whatsapp_digits := regexp_replace(coalesce(v_whatsapp_phone, ''), '[^0-9]', '', 'g');
  if v_target_mbway_enabled and length(v_whatsapp_digits) not between 9 and 15 then
    raise exception using errcode = '22023', message = 'MBWAY_WHATSAPP_PHONE_REQUIRED';
  end if;

  update public.barbershops
  set
    mbway_enabled = v_target_mbway_enabled,
    mbway_phone = v_target_mbway_phone,
    updated_at = now()
  where id = p_barbershop_id;
end;
$function$;

COMMIT;
