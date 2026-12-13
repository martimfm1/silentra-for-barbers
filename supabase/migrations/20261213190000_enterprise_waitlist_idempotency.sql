-- Idempotency for Enterprise integration waitlist writes.
begin;

alter table public.booking_waitlist
  add column if not exists integration_id uuid references public.booking_integrations(id) on delete set null,
  add column if not exists integration_idempotency_key uuid,
  add column if not exists integration_request_hash text;

alter table public.booking_waitlist
  add constraint booking_waitlist_integration_request_hash_check
  check (integration_request_hash is null or integration_request_hash ~ '^[0-9a-f]{64}$');

create unique index if not exists booking_waitlist_integration_idempotency_uidx
  on public.booking_waitlist (integration_id, integration_idempotency_key)
  where integration_id is not null and integration_idempotency_key is not null;

comment on column public.booking_waitlist.integration_id is 'Enterprise integration that created this waitlist entry; null for direct public booking pages.';
comment on column public.booking_waitlist.integration_idempotency_key is 'Client retry key scoped to the Enterprise integration.';
comment on column public.booking_waitlist.integration_request_hash is 'HMAC-SHA256 fingerprint; no customer payload is stored.';

commit;
