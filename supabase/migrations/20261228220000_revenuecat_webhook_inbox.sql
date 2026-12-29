BEGIN;

CREATE TABLE IF NOT EXISTS public.revenuecat_webhook_events (
  event_id text PRIMARY KEY,
  event_type text NOT NULL,
  app_user_id text,
  original_app_user_id text,
  product_id text,
  store text NOT NULL,
  environment text NOT NULL,
  event_timestamp_ms bigint,
  expiration_at_ms bigint,
  entitlement_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  processing_status text NOT NULL DEFAULT 'audit_only'
    CHECK (processing_status IN ('audit_only', 'ignored_manual_mode')),
  received_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS revenuecat_webhook_events_received_idx
  ON public.revenuecat_webhook_events (received_at DESC);

ALTER TABLE public.revenuecat_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.revenuecat_webhook_events
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.revenuecat_webhook_events TO service_role;

COMMENT ON TABLE public.revenuecat_webhook_events IS
  'Minimal, idempotent RevenueCat Stripe webhook inbox. Stripe webhooks remain the billing source of truth; RevenueCat events are audit-only while payment mode is MANUAL.';

COMMIT;
