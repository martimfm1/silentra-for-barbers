-- Preserve legacy CRM profile IDs while linking each client profile to
-- the Supabase Auth identity that the client proves control of via OTP.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS auth_user_id uuid
  REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_client_auth_user_id
  ON public.users (auth_user_id)
  WHERE role = 'client' AND auth_user_id IS NOT NULL;

-- Only backfill the identity where the existing profile ID is already the
-- exact Auth user ID. Never infer ownership from an email match alone.
UPDATE public.users AS profile
SET auth_user_id = profile.id
FROM auth.users AS auth_user
WHERE profile.role = 'client'
  AND profile.auth_user_id IS NULL
  AND auth_user.id = profile.id;

-- New customer portal sessions must be issued from a verified Supabase Auth
-- session. Legacy rows remain NULL and will be rejected by the new session
-- reader; they expire naturally and are never silently upgraded.
ALTER TABLE public.booking_portal_sessions
  ADD COLUMN IF NOT EXISTS auth_user_id uuid
  REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.booking_portal_sessions
  ADD COLUMN IF NOT EXISTS auth_assurance_level text NOT NULL DEFAULT 'aal1'
  CHECK (auth_assurance_level IN ('aal1', 'aal2'));

CREATE INDEX IF NOT EXISTS idx_booking_portal_sessions_auth_user_id
  ON public.booking_portal_sessions (auth_user_id, expires_at)
  WHERE auth_user_id IS NOT NULL;

-- Retain all verified email addresses for one customer identity. This allows
-- customers to change email without losing manual bookings made with an older
-- email address, while profile IDs and appointment foreign keys remain stable.
CREATE TABLE IF NOT EXISTS public.customer_account_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  is_current boolean NOT NULL DEFAULT false,
  verified_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_account_emails_valid_email
    CHECK (length(trim(email)) BETWEEN 3 AND 254)
);

CREATE UNIQUE INDEX IF NOT EXISTS customer_account_emails_identity_email_uidx
  ON public.customer_account_emails (auth_user_id, lower(trim(email)));

CREATE UNIQUE INDEX IF NOT EXISTS customer_account_emails_one_current_uidx
  ON public.customer_account_emails (auth_user_id)
  WHERE is_current = true;

-- A verified address can belong to only one customer identity, including
-- previous addresses. This prevents a recycled email from inheriting another
-- customer's old manual bookings or profile history.
CREATE UNIQUE INDEX IF NOT EXISTS customer_account_emails_email_global_uidx
  ON public.customer_account_emails (lower(trim(email)));

CREATE INDEX IF NOT EXISTS customer_account_emails_lookup_email_idx
  ON public.customer_account_emails (lower(trim(email)));

ALTER TABLE public.customer_account_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_account_emails FROM anon, authenticated;
GRANT ALL ON TABLE public.customer_account_emails TO service_role;

COMMENT ON COLUMN public.users.auth_user_id IS
  'Supabase Auth identity that owns this CRM profile. Multiple per-barbershop profiles may link to one customer identity; users.id remains unchanged for historical foreign keys.';

COMMENT ON COLUMN public.booking_portal_sessions.auth_user_id IS
  'Verified Supabase Auth identity that established this legacy-compatible customer portal session. NULL identifies a legacy session that must not be trusted after Auth migration.';

COMMENT ON TABLE public.customer_account_emails IS
  'Verified current and previous email addresses for customer Auth identities, used to retain booking history after email changes.';

COMMENT ON COLUMN public.booking_portal_sessions.auth_assurance_level IS
  'Assurance level verified when the customer portal token was issued. AAL1 tokens are rejected once the account has any verified MFA factor.';