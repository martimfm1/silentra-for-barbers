begin;

-- Stop creating new MoneyFlow events from manual subscription payments and receipts.
drop trigger if exists subscription_requests_enqueue_moneyflow
  on public.subscription_requests;
drop trigger if exists billing_documents_enqueue_moneyflow
  on public.billing_documents;

-- Remove the now-unused database-side integration functions.
drop function if exists public.enqueue_moneyflow_manual_subscription_request();
drop function if exists public.enqueue_moneyflow_manual_payment();
drop function if exists public.claim_moneyflow_sync_events(integer);

-- Disable the local connection and erase the stored bearer token.
-- Historical outbox rows and audit data are intentionally retained.
update public.moneyflow_sync_credentials
set status = 'disconnected',
    sync_token = '',
    updated_at = pg_catalog.now()
where integration_key = 'silentra-platform';

notify pgrst, 'reload schema';
commit;
