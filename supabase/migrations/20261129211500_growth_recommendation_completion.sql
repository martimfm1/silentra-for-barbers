begin;

-- Keep recommendation completion durable across sessions and devices. A
-- recommendation is unique per barbershop and cannot be reopened by a client.
create table if not exists public.barbershop_growth_recommendation_completions (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null
    references public.barbershops(id) on delete cascade,
  recommendation_key text not null check (recommendation_key in (
    'online-booking',
    'reminders',
    'customer-contacts',
    'share-page',
    'service-menu',
    'auto-confirm',
    'marketplace',
    'team-capacity'
  )),
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz not null default now(),
  unique (barbershop_id, recommendation_key)
);

create index if not exists barbershop_growth_recommendations_tenant_idx
  on public.barbershop_growth_recommendation_completions (barbershop_id, completed_at desc);

alter table public.barbershop_growth_recommendation_completions
  enable row level security;

-- Reads and writes go through the authenticated tenant-guarded API route.
-- No browser role can query or mutate this table directly.
revoke all on public.barbershop_growth_recommendation_completions
  from public, anon, authenticated, service_role;
grant select, insert on public.barbershop_growth_recommendation_completions
  to service_role;

comment on table public.barbershop_growth_recommendation_completions is
  'Tenant-scoped, durable completion state for dynamic barbershop growth recommendations.';

commit;
