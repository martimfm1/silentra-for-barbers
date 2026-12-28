BEGIN;

-- Avoid collision between the RETURNS TABLE output variable and users.barbershop_id.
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

  UPDATE public.users AS target_user
     SET barbershop_id = v_invite.barbershop_id,
         role = v_invite.role
   WHERE target_user.id = v_user
     AND target_user.barbershop_id IS NULL;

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

COMMIT;
