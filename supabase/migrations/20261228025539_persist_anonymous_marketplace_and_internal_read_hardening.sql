BEGIN;

-- Keep the production-only anonymous SELECT revocations in migration history.
-- These tables are internal tenant data; public access must go through the
-- validated server-side APIs. Authenticated/service-role permissions are kept.
DO $anon_read_hardening$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'advanced_report_configs',
    'automation_rules',
    'automation_runs',
    'barbershop_billing_accounts',
    'customer_segments',
    'customer_tag_assignments',
    'customer_tags',
    'customers',
    'loyalty_accounts',
    'loyalty_redemptions',
    'loyalty_settings',
    'marketing_campaign_recipients',
    'marketing_campaigns',
    'marketing_delivery_events',
    'marketplace_order_events',
    'schedule_blocks',
    'staff_permissions',
    'subscription_requests',
    'subscriptions'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF pg_catalog.to_regclass(pg_catalog.format('public.%I', v_table)) IS NOT NULL THEN
      EXECUTE pg_catalog.format(
        'REVOKE SELECT ON TABLE public.%I FROM anon',
        v_table
      );

      IF pg_catalog.has_table_privilege(
        'anon',
        pg_catalog.format('public.%I', v_table),
        'SELECT'
      ) THEN
        RAISE EXCEPTION 'Anonymous SELECT remains on public.%', v_table;
      END IF;
    END IF;
  END LOOP;
END;
$anon_read_hardening$;

-- A shop is publicly discoverable only when its owner enabled the profile,
-- the listing is active, and it has a canonical slug.
DROP POLICY IF EXISTS "Public marketplace read access" ON public.shops;
CREATE POLICY "Public marketplace read access"
  ON public.shops
  FOR SELECT
  TO public
  USING (
    public_profile_enabled IS TRUE
    AND is_active IS TRUE
    AND slug IS NOT NULL
  );

COMMIT;
