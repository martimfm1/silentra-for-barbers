CREATE OR REPLACE FUNCTION public.create_barbershop_invite_v2(
  p_method text DEFAULT 'code'::text,
  p_expires_in_hours integer DEFAULT 168,
  p_role text DEFAULT 'barber'::text
)
RETURNS TABLE(
  invite_id uuid,
  invite_value text,
  expires_at timestamp with time zone,
  role text,
  method text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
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
  v_professional_limit integer := 1;
  v_professional_count integer := 0;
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

  -- Only the shop owner may issue administrator invitations.
  -- This check is enforced inside the SECURITY DEFINER RPC, not only in the API.
  IF p_role = 'admin' AND NOT EXISTS (
    SELECT 1
    FROM public.users AS owner_profile
    WHERE owner_profile.id = v_user
      AND owner_profile.barbershop_id = v_barbershop_id
      AND owner_profile.role = 'owner'
  ) THEN
    RAISE EXCEPTION 'not_allowed' USING errcode = '42501';
  END IF;

  SELECT COALESCE(
    public.get_effective_billing_plan_for_barbershop(v_barbershop_id),
    'free'
  )
  INTO v_plan;

  v_professional_limit := CASE v_plan
    WHEN 'free' THEN 1
    WHEN 'pro' THEN 5
    WHEN 'enterprise' THEN 2147483647
    ELSE 1
  END;

  SELECT count(*)::integer
    INTO v_professional_count
  FROM public.professionals AS professional
  WHERE professional.barbershop_id = v_barbershop_id
    AND professional.active = true;

  IF v_professional_count >= v_professional_limit THEN
    RAISE EXCEPTION USING errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
  END IF;

  v_expires := now() + make_interval(hours => p_expires_in_hours);

  LOOP
    IF p_method = 'code' THEN
      v_suffix := '';
      FOR v_index IN 1..12 LOOP
        v_random_byte := get_byte(gen_random_bytes(1), 0);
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
      -- Link and QR invitations are bearer links backed by a 128-bit random token.
      v_value := 'SIL-' || upper(encode(gen_random_bytes(16), 'hex'));
    END IF;

    v_hash := encode(digest(v_value, 'sha256'), 'hex');
    EXIT WHEN NOT EXISTS (
      SELECT 1
      FROM public.barbershop_invite_codes AS existing_invite
      WHERE existing_invite.code_hash = v_hash
    );
  END LOOP;

  INSERT INTO public.barbershop_invite_codes (
    barbershop_id,
    code_hash,
    role,
    expires_at,
    created_by,
    invite_method
  )
  VALUES (
    v_barbershop_id,
    v_hash,
    p_role,
    v_expires,
    v_user,
    p_method
  )
  RETURNING id INTO v_invite_id;

  RETURN QUERY
    SELECT v_invite_id, v_value, v_expires, p_role, p_method;
END;
$function$;
