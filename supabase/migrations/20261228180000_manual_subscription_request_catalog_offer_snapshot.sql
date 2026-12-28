-- Preserve the exact commercial offer used to calculate each manual payment request.
alter table public.subscription_requests
  add column if not exists plan_catalog_id uuid
    references public.platform_plan_catalog(id) on delete set null,
  add column if not exists catalog_offer_name text,
  add column if not exists catalog_price_eur numeric(10,2);

create index if not exists subscription_requests_plan_catalog_id_idx
  on public.subscription_requests (plan_catalog_id)
  where plan_catalog_id is not null;
