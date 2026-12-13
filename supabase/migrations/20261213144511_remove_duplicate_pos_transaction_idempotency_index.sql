-- Keep the original tenant-scoped idempotency unique index created by
-- pos_checkout_idempotency; the later POS cash-session migration created an
-- identical duplicate index. This removes only the redundant second copy.
DROP INDEX IF EXISTS public.pos_transactions_tenant_idempotency_uidx;
