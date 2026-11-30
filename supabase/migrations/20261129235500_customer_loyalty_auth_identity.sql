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
