begin;

create table if not exists public.special_hour_requests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  location_id uuid null references public.locations(id) on delete set null,
  service_id uuid not null references public.services(id) on delete restrict,
  professional_id uuid not null references public.professionals(id) on delete restrict,
  requested_at timestamptz not null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  customer_note text null,
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','expired')),
  expires_at timestamptz not null default (now() + interval '2 hours'),
  responded_by uuid null references public.users(id) on delete set null,
  responded_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint special_hour_requests_expiry_check
    check (expires_at = created_at + interval '2 hours'),
  constraint special_hour_requests_response_check
    check (
      (status = 'pending' and responded_at is null)
      or (status <> 'pending')
    )
);

create index if not exists special_hour_requests_tenant_status_created_idx
  on public.special_hour_requests (barbershop_id, status, created_at desc);
create index if not exists special_hour_requests_pending_expiry_idx
  on public.special_hour_requests (expires_at)
  where status = 'pending';
create index if not exists special_hour_requests_professional_date_idx
  on public.special_hour_requests (professional_id, requested_at);

alter table public.special_hour_requests enable row level security;
revoke all on public.special_hour_requests from anon, authenticated;
grant select, insert, update, delete on public.special_hour_requests to service_role;

comment on table public.special_hour_requests is
  'Customer requests for appointments outside normal opening hours. Requests expire exactly two hours after creation; all access is mediated by server routes.';

commit;
