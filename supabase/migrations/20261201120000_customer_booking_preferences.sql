BEGIN;

CREATE TABLE IF NOT EXISTS public.customer_booking_preferences (
  auth_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  birth_date date,
  auto_fill_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_booking_preferences_name_length CHECK (char_length(full_name) <= 80),
  CONSTRAINT customer_booking_preferences_phone_length CHECK (char_length(phone) <= 30)
);

ALTER TABLE public.customer_booking_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_booking_preferences FROM anon, authenticated;
GRANT ALL ON TABLE public.customer_booking_preferences TO service_role;

COMMENT ON TABLE public.customer_booking_preferences IS
  'Private customer defaults for public appointment forms. Access is mediated by the authenticated customer portal using service_role.';
COMMENT ON COLUMN public.customer_booking_preferences.auto_fill_enabled IS
  'Whether the customer allows their saved details to prefill public booking forms.';

COMMIT;
