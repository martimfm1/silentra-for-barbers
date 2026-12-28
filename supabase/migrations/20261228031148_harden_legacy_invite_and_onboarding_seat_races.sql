BEGIN;

CREATE OR REPLACE FUNCTION public.create_barbershop_invite_v2(
  p_method text DEFAULT 'code'::text,
  p_expires_in_hours integer DEFAULT 168,
  p_role text DEFAULT 'barber'::text
)
RETURNS TABLE(invite_id uuid, invite_value text, expires_at timestamp with time zone, role text, method text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_barbershop_id uuid;
  v_value text;
  v_suffix text;
  v_hash text;
  v_invite_id uuid;
  v_expires timestamptz;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_random_byte integer;
  v_index integer;
  v_plan text := 'free';
  v_seat_count integer := 0;
  v_seat_limit integer := 1;
  v_pending_enterprise_invites integer := 0;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING errcode = '42501';
  END IF;

  IF p_method IS NULL OR p_method NOT IN ('code', 'link', 'qr') THEN
    RAISE EXCEPTION 'invalid_invite_method' USING errcode = '22023';
  END IF;

  IF p_expires_in_hours IS NULL OR p_expires_in_hours NOT IN (24, 72, 168) THEN
    RAISE EXCEPTION 'invalid_invite_expiry' USING errcode = '22023';
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('admin', 'manager', 'barber', 'receptionist') THEN
    RAISE EXCEPTION 'invalid_role' USING errcode = '22023';
  END IF;

  SELECT u.barbershop_id
    INTO v_barbershop_id
    FROM public.users AS u
   WHERE u.id = v_user
     AND u.role IN ('owner', 'admin');

  IF v_barbershop_id IS NULL THEN
    RAISE EXCEPTION 'not_allowed' USING errcode = '42501';
  END IF;

  IF p_role = 'admin' AND NOT EXISTS (
    SELECT 1
      FROM public.users AS owner_profile
     WHERE owner_profile.id = v_user
       AND owner_profile.barbershop_id = v_barbershop_id
       AND owner_profile.role = 'owner'
  ) THEN
    RAISE EXCEPTION 'not_allowed' USING errcode = '42501';
  END IF;

  SELECT coalesce(
    public.get_effective_billing_plan_for_barbershop(v_barbershop_id),
    'free'
  )
    INTO v_plan;

  IF v_plan = 'free' THEN
    RAISE EXCEPTION 'TEAM_INVITES_REQUIRE_PAID_PLAN' USING errcode = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_barbershop_id::text, 0)
  );

  v_seat_count := public.get_effective_team_seat_count(v_barbershop_id);
  v_seat_limit := public.get_effective_team_limit(v_barbershop_id);

  SELECT count(*)::integer
    INTO v_pending_enterprise_invites
    FROM public.enterprise_team_invites AS pending
   WHERE pending.barbershop_id = v_barbershop_id
     AND pending.accepted_at IS NULL
     AND pending.revoked_at IS NULL
     AND pending.expires_at > pg_catalog.now();

  IF v_seat_count + v_pending_enterprise_invites >= v_seat_limit THEN
    RAISE EXCEPTION USING errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
  END IF;

  v_expires := pg_catalog.now() + make_interval(hours => p_expires_in_hours);

  LOOP
    IF p_method = 'code' THEN
      v_suffix := '';
      FOR v_index IN 1..12 LOOP
        v_random_byte := get_byte(extensions.gen_random_bytes(1), 0);
        v_suffix := v_suffix || substr(
          v_alphabet,
          (v_random_byte % length(v_alphabet)) + 1,
          1
        );
      END LOOP;
      v_value := 'BARB-' ||
        substr(v_suffix, 1, 4) || '-' ||
        substr(v_suffix, 5, 4) || '-' ||
        substr(v_suffix, 9, 4);
    ELSE
      v_value := 'SIL-' || upper(encode(extensions.gen_random_bytes(16), 'hex'));
    END IF;

    v_hash := encode(extensions.digest(v_value, 'sha256'), 'hex');
    EXIT WHEN NOT EXISTS (
      SELECT 1
        FROM public.barbershop_invite_codes AS existing_invite
       WHERE existing_invite.code_hash = v_hash
    );
  END LOOP;

  INSERT INTO public.barbershop_invite_codes (
    barbershop_id, code_hash, role, expires_at, created_by, invite_method
  )
  VALUES (
    v_barbershop_id, v_hash, p_role, v_expires, v_user, p_method
  )
  RETURNING id INTO v_invite_id;

  RETURN QUERY SELECT v_invite_id, v_value, v_expires, p_role, p_method;
END;
$function$;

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
  v_seat_count integer := 0;
  v_seat_limit integer := 1;
  v_pending_enterprise_invites integer := 0;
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

  SELECT *
    INTO v_invite
    FROM public.barbershop_invite_codes
   WHERE code_hash = v_hash
     AND used_at IS NULL
     AND revoked_at IS NULL
     AND expires_at > pg_catalog.now()
   ORDER BY created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_or_expired_code' USING errcode = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_invite.barbershop_id::text, 0)
  );

  v_seat_count := public.get_effective_team_seat_count(v_invite.barbershop_id);
  v_seat_limit := public.get_effective_team_limit(v_invite.barbershop_id);

  SELECT count(*)::integer
    INTO v_pending_enterprise_invites
    FROM public.enterprise_team_invites AS pending
   WHERE pending.barbershop_id = v_invite.barbershop_id
     AND pending.accepted_at IS NULL
     AND pending.revoked_at IS NULL
     AND pending.expires_at > pg_catalog.now();

  IF v_seat_count + v_pending_enterprise_invites >= v_seat_limit THEN
    RAISE EXCEPTION USING errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
  END IF;

  PERFORM pg_catalog.set_config('app.silentra_invite_join', 'true', true);

  UPDATE public.users
     SET barbershop_id = v_invite.barbershop_id,
         role = v_invite.role
   WHERE id = v_user
     AND barbershop_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_team_member' USING errcode = '42501';
  END IF;

  INSERT INTO public.barbershop_member_permissions(
    user_id, barbershop_id, permissions, updated_at
  )
  VALUES (v_user, v_invite.barbershop_id, v_default_permissions, pg_catalog.now())
  ON CONFLICT (user_id) DO UPDATE
    SET barbershop_id = EXCLUDED.barbershop_id,
        permissions = EXCLUDED.permissions,
        updated_at = EXCLUDED.updated_at;

  PERFORM public.sync_barber_professional(v_user, v_invite.barbershop_id, v_invite.role);

  INSERT INTO public.location_members(location_id, user_id, role, barbershop_id, active)
  SELECT location.id, v_user,
         CASE WHEN v_invite.role IN ('admin', 'manager') THEN 'manager' ELSE 'staff' END,
         v_invite.barbershop_id, true
    FROM public.locations AS location
   WHERE location.parent_barbershop_id = v_invite.barbershop_id
     AND location.active = true
     AND location.is_default = true
  ON CONFLICT (location_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        barbershop_id = EXCLUDED.barbershop_id,
        active = true;

  UPDATE public.barbershop_invite_codes
     SET used_at = pg_catalog.now(),
         used_by = v_user
   WHERE id = v_invite.id;

  RETURN QUERY SELECT v_invite.barbershop_id, v_invite.role;
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_barbershop_onboarding(p_barbershop_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required';
  END IF;

  IF p_barbershop_id IS NULL THEN
    RAISE EXCEPTION 'barbershop id is required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.barbershops AS b
     WHERE b.id = p_barbershop_id
       AND b.created_by = auth.uid()
  ) THEN
    RAISE EXCEPTION 'barbershop ownership validation failed';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.users AS u
     WHERE u.id = auth.uid()
       AND u.barbershop_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'user already belongs to a barbershop';
  END IF;

  PERFORM pg_catalog.set_config('app.silentra_onboarding_owner_link', 'true', true);

  UPDATE public.users
     SET barbershop_id = p_barbershop_id,
         role = 'owner'
   WHERE id = auth.uid()
     AND barbershop_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user profile not found or already linked' USING errcode = '23505';
  END IF;

  PERFORM pg_catalog.set_config('app.silentra_onboarding_owner_link', 'false', true);
END;
$function$;

COMMIT;
