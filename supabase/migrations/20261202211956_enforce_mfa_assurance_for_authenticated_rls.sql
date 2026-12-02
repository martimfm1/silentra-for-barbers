-- Apply an AAL2 gate only to private tables exposed to the authenticated
-- Supabase role. Public booking, marketplace discovery, OTP sessions, webhooks,
-- cron and service-role operations are intentionally outside this list.
-- Public catalog tables services/shops are deliberately excluded because their
-- existing public-role policies also serve unauthenticated booking pages.

CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.current_session_meets_mfa_assurance()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    WHEN EXISTS (
      SELECT 1
      FROM auth.mfa_factors AS factor
      WHERE factor.user_id = auth.uid()
        AND factor.status::text = 'verified'
    )
      THEN COALESCE(auth.jwt() ->> 'aal', '') = 'aal2'
    ELSE true
  END;
$function$;

REVOKE ALL ON FUNCTION private.current_session_meets_mfa_assurance()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.current_session_meets_mfa_assurance()
  TO authenticated;

COMMENT ON FUNCTION private.current_session_meets_mfa_assurance() IS
  'Restrictive RLS guard: users without a verified MFA factor retain existing access; users with a verified factor must present an AAL2 JWT.';

DO $migration$
DECLARE
  target_table text;
  protected_tables text[] := ARRAY[
    'advanced_report_configs',
    'appointments',
    'automation_rules',
    'automation_runs',
    'barbershop_billing_accounts',
    'barbershop_dashboard_customizations',
    'barbershop_deletion_verifications',
    'barbershop_growth_recommendation_completions',
    'barbershop_invite_codes',
    'barbershop_landing_pages',
    'barbershop_member_permissions',
    'barbershop_period_reports',
    'barbershop_plan_assignments',
    'barbershops',
    'billing_documents',
    'client_notes',
    'client_plan_payments',
    'client_plans',
    'commissions',
    'custom_website_access_grants',
    'custom_website_requests',
    'customer_calendar_feeds',
    'customer_notification_subscriptions',
    'customer_segments',
    'customer_tag_assignments',
    'customer_tags',
    'customers',
    'dashboard_notifications',
    'inventory_movements',
    'inventory_products',
    'location_members',
    'locations',
    'loyalty_accounts',
    'loyalty_redemptions',
    'loyalty_rewards',
    'loyalty_settings',
    'loyalty_transactions',
    'marketing_campaign_recipients',
    'marketing_campaigns',
    'marketing_delivery_events',
    'marketplace_order_events',
    'marketplace_order_items',
    'marketplace_orders',
    'onboarding_drafts',
    'pos_transaction_items',
    'pos_transactions',
    'professionals',
    'schedule_blocks',
    'staff_permissions',
    'subscription_requests',
    'subscriptions',
    'users'
  ];
BEGIN
  FOREACH target_table IN ARRAY protected_tables LOOP
    IF to_regclass(format('public.%I', target_table)) IS NOT NULL THEN
      EXECUTE format(
        'DROP POLICY IF EXISTS mfa_assurance_required ON public.%I',
        target_table
      );
      EXECUTE format(
        'CREATE POLICY mfa_assurance_required ON public.%I
         AS RESTRICTIVE
         FOR ALL
         TO authenticated
         USING (private.current_session_meets_mfa_assurance())
         WITH CHECK (private.current_session_meets_mfa_assurance())',
        target_table
      );
    END IF;
  END LOOP;
END;
$migration$;

-- These two tables also have intentionally public SELECT policies used by
-- marketplace discovery and public booking. Restrict only authenticated writes
-- so MFA does not break public reads for clients who are signed in at AAL1.
DO $public_table_writes$
DECLARE
  target_table text;
BEGIN
  FOREACH target_table IN ARRAY ARRAY['services', 'shops'] LOOP
    IF to_regclass(format('public.%I', target_table)) IS NOT NULL THEN
      EXECUTE format(
        'DROP POLICY IF EXISTS mfa_assurance_required_insert ON public.%I',
        target_table
      );
      EXECUTE format(
        'CREATE POLICY mfa_assurance_required_insert ON public.%I
         AS RESTRICTIVE
         FOR INSERT TO authenticated
         WITH CHECK (private.current_session_meets_mfa_assurance())',
        target_table
      );

      EXECUTE format(
        'DROP POLICY IF EXISTS mfa_assurance_required_update ON public.%I',
        target_table
      );
      EXECUTE format(
        'CREATE POLICY mfa_assurance_required_update ON public.%I
         AS RESTRICTIVE
         FOR UPDATE TO authenticated
         USING (private.current_session_meets_mfa_assurance())
         WITH CHECK (private.current_session_meets_mfa_assurance())',
        target_table
      );

      EXECUTE format(
        'DROP POLICY IF EXISTS mfa_assurance_required_delete ON public.%I',
        target_table
      );
      EXECUTE format(
        'CREATE POLICY mfa_assurance_required_delete ON public.%I
         AS RESTRICTIVE
         FOR DELETE TO authenticated
         USING (private.current_session_meets_mfa_assurance())',
        target_table
      );
    END IF;
  END LOOP;
END;
$public_table_writes$;
