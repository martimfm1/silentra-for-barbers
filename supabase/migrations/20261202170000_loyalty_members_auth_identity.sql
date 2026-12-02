-- Bind loyalty members to verified Supabase Auth identities without
-- changing member IDs, balances, redemptions or transaction history.
ALTER TABLE public.loyalty_members
  ADD COLUMN IF NOT EXISTS auth_user_id uuid
  REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_loyalty_members_barbershop_auth_user
  ON public.loyalty_members (barbershop_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- Only verified addresses registered by the customer Auth flow may establish
-- an identity link. Never infer ownership from loyalty_members.email alone.
UPDATE public.loyalty_members AS member
SET auth_user_id = account_email.auth_user_id
FROM public.customer_account_emails AS account_email
WHERE lower(trim(member.email)) = lower(trim(account_email.email))
  AND member.auth_user_id IS NULL;

COMMENT ON COLUMN public.loyalty_members.auth_user_id IS
  'Verified Supabase Auth identity for this loyalty member; populated only from customer_account_emails.';
