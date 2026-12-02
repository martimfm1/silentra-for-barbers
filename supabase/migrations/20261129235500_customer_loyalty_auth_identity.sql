-- Link loyalty programme members to the verified customer Auth identity.
-- Existing loyalty member IDs, points, redemptions and transactions remain intact.

ALTER TABLE public.loyalty_members
  ADD COLUMN IF NOT EXISTS auth_user_id uuid
  REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_loyalty_members_auth_user_id
  ON public.loyalty_members (barbershop_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- Only link using addresses already confirmed by Supabase Auth and stored in
-- customer_account_emails. Do not infer identity from an unverified profile
-- email or from a legacy loyalty OTP/session.
UPDATE public.loyalty_members AS member
SET auth_user_id = account_email.auth_user_id
FROM public.customer_account_emails AS account_email
WHERE lower(trim(member.email)) = lower(trim(account_email.email))
  AND member.auth_user_id IS NULL;

COMMENT ON COLUMN public.loyalty_members.auth_user_id IS
  'Verified Supabase Auth identity for the loyalty member. Used together with the Auth-backed customer portal session; loyalty member IDs and point history remain stable.';

-- Enforce one active loyalty membership per verified customer identity.
-- Production preflight on 2 Dec 2026 found no duplicate active memberships
-- for any verified identity.
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_members_one_active_auth_user_uidx
  ON public.loyalty_members (auth_user_id)
  WHERE auth_user_id IS NOT NULL AND status = 'active';

-- Pin the legacy enrollment RPC ACL explicitly. Older clients may only reach
-- this path through the OTP-verified server endpoint; never expose the
-- SECURITY DEFINER function as a direct authenticated/anonymous RPC.
REVOKE ALL ON FUNCTION public.join_loyalty_program(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_loyalty_program(uuid, text, text)
  TO service_role;

-- Auth-backed enrollment is serialized by identity, not email. This closes the
-- race where two simultaneous joins using different verified email aliases
-- could otherwise create active memberships in different barbershops.
CREATE OR REPLACE FUNCTION public.join_loyalty_program_for_auth_user(
  p_auth_user_id uuid,
  p_barbershop_id uuid,
  p_email text,
  p_name text DEFAULT NULL
)
RETURNS public.loyalty_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
  v_member public.loyalty_members;
  v_active_member public.loyalty_members;
BEGIN
  IF p_auth_user_id IS NULL OR v_email = '' OR pg_catalog.length(v_email) > 254 THEN
    RAISE EXCEPTION 'LOYALTY_EMAIL_INVALID';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.customer_account_emails AS verified_email
    WHERE verified_email.auth_user_id = p_auth_user_id
      AND pg_catalog.lower(pg_catalog.btrim(verified_email.email)) = v_email
  ) THEN
    RAISE EXCEPTION 'LOYALTY_EMAIL_NOT_VERIFIED';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_auth_user_id::text, 0)
  );

  IF NOT EXISTS (
    SELECT 1
    FROM public.loyalty_settings AS settings
    WHERE settings.barbershop_id = p_barbershop_id
      AND settings.enabled = true
  ) THEN
    RAISE EXCEPTION 'LOYALTY_PROGRAM_UNAVAILABLE';
  END IF;

  SELECT * INTO v_active_member
  FROM public.loyalty_members AS member
  WHERE member.auth_user_id = p_auth_user_id
    AND member.status = 'active'
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_active_member.barbershop_id = p_barbershop_id THEN
      RETURN v_active_member;
    END IF;
    RAISE EXCEPTION 'LOYALTY_ALREADY_ENROLLED';
  END IF;

  -- Find and reactivate a historical member using normalized email matching.
  -- This preserves the original member ID, points and transaction history.
  SELECT * INTO v_member
  FROM public.loyalty_members AS member
  WHERE member.barbershop_id = p_barbershop_id
    AND pg_catalog.lower(pg_catalog.btrim(member.email)) = v_email
  ORDER BY member.updated_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_member.auth_user_id IS NOT NULL
       AND v_member.auth_user_id <> p_auth_user_id THEN
      RAISE EXCEPTION 'LOYALTY_IDENTITY_CONFLICT';
    END IF;

    UPDATE public.loyalty_members AS member
    SET auth_user_id = p_auth_user_id,
        status = 'active',
        name = coalesce(nullif(pg_catalog.btrim(p_name), ''), member.name),
        updated_at = pg_catalog.now()
    WHERE member.id = v_member.id
      AND (member.auth_user_id IS NULL OR member.auth_user_id = p_auth_user_id)
    RETURNING member.* INTO v_member;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'LOYALTY_IDENTITY_CONFLICT';
    END IF;

    RETURN v_member;
  END IF;

  v_member := public.join_loyalty_program(p_barbershop_id, v_email, p_name);

  UPDATE public.loyalty_members AS member
  SET auth_user_id = p_auth_user_id
  WHERE member.id = v_member.id
    AND (member.auth_user_id IS NULL OR member.auth_user_id = p_auth_user_id)
  RETURNING member.* INTO v_member;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'LOYALTY_IDENTITY_CONFLICT';
  END IF;

  RETURN v_member;
END;
$function$;

REVOKE ALL ON FUNCTION public.join_loyalty_program_for_auth_user(uuid, uuid, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_loyalty_program_for_auth_user(uuid, uuid, text, text)
  TO service_role;

COMMENT ON FUNCTION public.join_loyalty_program_for_auth_user(uuid, uuid, text, text) IS
  'Auth-backed loyalty enrollment. Requires an email verified for the Auth identity, serializes joins by identity, and enforces one active program across barbershops.';


-- Legacy enrollment remains temporarily available for older mobile clients.
-- Whenever a loyalty row uses an email already verified by customer Auth, link
-- it automatically so legacy OTP writes cannot create a second active program
-- under another verified email alias.
CREATE OR REPLACE FUNCTION private.attach_loyalty_member_auth_identity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_verified_owner uuid;
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(NEW.email, '')));
BEGIN
  SELECT verified_email.auth_user_id
  INTO v_verified_owner
  FROM public.customer_account_emails AS verified_email
  WHERE pg_catalog.lower(pg_catalog.btrim(verified_email.email)) = v_email;

  IF NEW.auth_user_id IS NULL THEN
    NEW.auth_user_id := v_verified_owner;
  ELSIF v_verified_owner IS NULL OR v_verified_owner <> NEW.auth_user_id THEN
    RAISE EXCEPTION 'LOYALTY_IDENTITY_CONFLICT';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.attach_loyalty_member_auth_identity()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.attach_loyalty_member_auth_identity()
  TO service_role;

DROP TRIGGER IF EXISTS loyalty_members_attach_auth_identity
  ON public.loyalty_members;
CREATE TRIGGER loyalty_members_attach_auth_identity
BEFORE INSERT OR UPDATE OF email, auth_user_id, status
ON public.loyalty_members
FOR EACH ROW
EXECUTE FUNCTION private.attach_loyalty_member_auth_identity();

COMMENT ON FUNCTION private.attach_loyalty_member_auth_identity() IS
  'Automatically binds loyalty rows to the unique customer Auth identity owning an already verified email alias, including legacy OTP enrollment writes.';


-- Link every historical member whose normalized email matches any verified
-- alias for this Auth identity. The update is atomic: a conflicting identity
-- or duplicate active memberships aborts the whole operation.
CREATE OR REPLACE FUNCTION public.link_loyalty_members_to_auth_identity(
  p_auth_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_auth_user_id IS NULL OR NOT EXISTS (
    SELECT 1
    FROM auth.users AS auth_user
    JOIN public.customer_account_emails AS verified_email
      ON verified_email.auth_user_id = auth_user.id
    WHERE auth_user.id = p_auth_user_id
  ) THEN
    RAISE EXCEPTION 'LOYALTY_EMAIL_NOT_VERIFIED';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.loyalty_members AS member
    JOIN public.customer_account_emails AS verified_email
      ON pg_catalog.lower(pg_catalog.btrim(verified_email.email)) =
         pg_catalog.lower(pg_catalog.btrim(member.email))
    WHERE verified_email.auth_user_id = p_auth_user_id
      AND member.auth_user_id IS NOT NULL
      AND member.auth_user_id <> p_auth_user_id
  ) THEN
    RAISE EXCEPTION 'LOYALTY_IDENTITY_CONFLICT';
  END IF;

  BEGIN
    UPDATE public.loyalty_members AS member
    SET auth_user_id = p_auth_user_id
    WHERE member.auth_user_id IS NULL
      AND EXISTS (
        SELECT 1
        FROM public.customer_account_emails AS verified_email
        WHERE verified_email.auth_user_id = p_auth_user_id
          AND pg_catalog.lower(pg_catalog.btrim(verified_email.email)) =
              pg_catalog.lower(pg_catalog.btrim(member.email))
      );
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'LOYALTY_IDENTITY_CONFLICT';
  END;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.link_loyalty_members_to_auth_identity(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.link_loyalty_members_to_auth_identity(uuid)
  TO service_role;

COMMENT ON FUNCTION public.link_loyalty_members_to_auth_identity(uuid) IS
  'Atomically links loyalty members to a verified customer Auth identity using normalized current and previous email aliases.';


-- Temporary backwards-compatible authorization for clients that have never
-- created a Supabase Auth identity. Any email present in auth.users or in the
-- verified alias table must use Auth instead; this prevents old OTP cookies
-- from bypassing MFA for migrated accounts.
CREATE OR REPLACE FUNCTION public.is_legacy_loyalty_identity_available(
  p_email text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    pg_catalog.length(pg_catalog.btrim(coalesce(p_email, ''))) BETWEEN 3 AND 254
    AND NOT EXISTS (
      SELECT 1
      FROM auth.users AS auth_user
      WHERE pg_catalog.lower(pg_catalog.btrim(auth_user.email)) =
            pg_catalog.lower(pg_catalog.btrim(p_email))
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.customer_account_emails AS verified_email
      WHERE pg_catalog.lower(pg_catalog.btrim(verified_email.email)) =
            pg_catalog.lower(pg_catalog.btrim(p_email))
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.users AS linked_profile
      WHERE linked_profile.auth_user_id IS NOT NULL
        AND pg_catalog.lower(pg_catalog.btrim(linked_profile.email)) =
            pg_catalog.lower(pg_catalog.btrim(p_email))
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.loyalty_members AS linked_member
      WHERE linked_member.auth_user_id IS NOT NULL
        AND pg_catalog.lower(pg_catalog.btrim(linked_member.email)) =
            pg_catalog.lower(pg_catalog.btrim(p_email))
    );
$function$;

REVOKE ALL ON FUNCTION public.is_legacy_loyalty_identity_available(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_legacy_loyalty_identity_available(text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_legacy_loyalty_member(
  p_barbershop_id uuid,
  p_email text
)
RETURNS public.loyalty_members
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_member public.loyalty_members;
BEGIN
  IF NOT public.is_legacy_loyalty_identity_available(p_email) THEN
    RETURN NULL;
  END IF;

  SELECT *
  INTO v_member
  FROM public.loyalty_members AS member
  WHERE member.barbershop_id = p_barbershop_id
    AND member.status = 'active'
    AND member.auth_user_id IS NULL
    AND pg_catalog.lower(pg_catalog.btrim(member.email)) =
        pg_catalog.lower(pg_catalog.btrim(p_email))
  LIMIT 1;

  RETURN v_member;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_legacy_loyalty_member(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_legacy_loyalty_member(uuid, text)
  TO service_role;

COMMENT ON FUNCTION public.is_legacy_loyalty_identity_available(text) IS
  'True only for email addresses that have no Auth identity at all. Temporary bridge for legacy loyalty OTP clients; migrated accounts must use Supabase Auth and MFA.';
