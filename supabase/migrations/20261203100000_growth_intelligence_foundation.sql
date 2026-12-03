begin;

-- Growth Intelligence foundation.
-- These tables are intentionally service-role only: all writes and reads must
-- pass through authenticated server routes that enforce platform-admin access.
create table if not exists public.growth_attributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  barbershop_id uuid references public.barbershops(id) on delete set null,
  anonymous_id text,
  first_touch jsonb not null default '{}'::jsonb,
  last_touch jsonb not null default '{}'::jsonb,
  first_landed_at timestamptz,
  last_touched_at timestamptz,
  converted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint growth_attributions_identity_check
    check (user_id is not null or barbershop_id is not null or anonymous_id is not null),
  constraint growth_attributions_first_touch_object
    check (jsonb_typeof(first_touch) = 'object'),
  constraint growth_attributions_last_touch_object
    check (jsonb_typeof(last_touch) = 'object')
);

create unique index if not exists growth_attributions_user_uidx
  on public.growth_attributions (user_id) where user_id is not null;
create unique index if not exists growth_attributions_barbershop_uidx
  on public.growth_attributions (barbershop_id) where barbershop_id is not null;
create unique index if not exists growth_attributions_anonymous_uidx
  on public.growth_attributions (anonymous_id) where anonymous_id is not null;
create index if not exists growth_attributions_converted_at_idx
  on public.growth_attributions (converted_at desc) where converted_at is not null;

create table if not exists public.growth_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  event_type text not null check (event_type in (
    'lead_created',
    'lead_contacted',
    'demo_booked',
    'trial_started',
    'subscription_started',
    'subscription_changed',
    'subscription_cancelled',
    'subscription_reactivated',
    'payment_succeeded',
    'payment_failed',
    'refund_issued'
  )),
  user_id uuid references auth.users(id) on delete set null,
  barbershop_id uuid references public.barbershops(id) on delete set null,
  subscription_id uuid,
  occurred_at timestamptz not null,
  source text not null default 'platform',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint growth_events_payload_object check (jsonb_typeof(payload) = 'object')
);

create index if not exists growth_events_type_occurred_idx
  on public.growth_events (event_type, occurred_at desc);
create index if not exists growth_events_shop_occurred_idx
  on public.growth_events (barbershop_id, occurred_at desc)
  where barbershop_id is not null;
create index if not exists growth_events_subscription_idx
  on public.growth_events (subscription_id, occurred_at desc)
  where subscription_id is not null;

create table if not exists public.growth_marketing_costs (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  campaign text,
  cost_category text not null check (cost_category in (
    'paid_ads',
    'agency',
    'software',
    'influencer',
    'partnership',
    'sales_time',
    'outreach',
    'event',
    'other'
  )),
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null default 'EUR',
  occurred_on date not null,
  allocation_method text not null default 'direct' check (allocation_method in (
    'direct',
    'shared',
    'estimated'
  )),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists growth_marketing_costs_date_channel_idx
  on public.growth_marketing_costs (occurred_on desc, channel);
create index if not exists growth_marketing_costs_campaign_idx
  on public.growth_marketing_costs (campaign, occurred_on desc)
  where campaign is not null;

alter table public.growth_attributions enable row level security;
alter table public.growth_events enable row level security;
alter table public.growth_marketing_costs enable row level security;

revoke all on public.growth_attributions from public, anon, authenticated, service_role;
revoke all on public.growth_events from public, anon, authenticated, service_role;
revoke all on public.growth_marketing_costs from public, anon, authenticated, service_role;

grant select, insert, update on public.growth_attributions to service_role;
grant select, insert on public.growth_events to service_role;
grant select, insert, update, delete on public.growth_marketing_costs to service_role;

comment on table public.growth_attributions is
  'First-touch and last-touch acquisition attribution for Silentra B2B barbershop customers. Service-role access only.';
comment on table public.growth_events is
  'Idempotent commercial lifecycle events for Growth Intelligence. Never use end-customer booking events as B2B customer acquisitions.';
comment on table public.growth_marketing_costs is
  'Acquisition cost ledger, including paid media, software and sales effort. amount_minor stores cents for EUR.';

commit;
