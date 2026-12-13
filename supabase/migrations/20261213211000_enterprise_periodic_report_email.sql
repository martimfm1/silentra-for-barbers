begin;

create table if not exists public.enterprise_report_email_settings (
  barbershop_id uuid primary key references public.barbershops(id) on delete cascade,
  enabled boolean not null default false,
  frequency text not null default 'weekly'
    check (frequency in ('daily', 'weekly', 'monthly')),
  recipient_emails text[] not null default '{}',
  location_ids uuid[] not null default '{}',
  timezone text not null default 'Europe/Lisbon',
  updated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enterprise_report_email_recipients_count
    check (cardinality(recipient_emails) <= 10),
  constraint enterprise_report_email_enabled_has_recipients
    check (not enabled or cardinality(recipient_emails) between 1 and 10)
);

create index if not exists enterprise_report_email_settings_enabled_idx
  on public.enterprise_report_email_settings (enabled, updated_at)
  where enabled = true;

alter table public.enterprise_report_email_settings enable row level security;
revoke all on public.enterprise_report_email_settings from public, anon, authenticated;
grant all on public.enterprise_report_email_settings to service_role;

create table if not exists public.enterprise_report_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly')),
  period_start date not null,
  period_end date not null,
  status text not null default 'processing'
    check (status in ('processing', 'sent', 'failed', 'skipped')),
  attempts integer not null default 1 check (attempts between 1 and 20),
  recipient_count integer not null default 0 check (recipient_count between 0 and 10),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enterprise_report_email_delivery_period
    check (period_end >= period_start),
  constraint enterprise_report_email_delivery_unique
    unique (barbershop_id, frequency, period_start)
);

create index if not exists enterprise_report_email_deliveries_tenant_created_idx
  on public.enterprise_report_email_deliveries (barbershop_id, created_at desc);

alter table public.enterprise_report_email_deliveries enable row level security;
revoke all on public.enterprise_report_email_deliveries from public, anon, authenticated;
grant all on public.enterprise_report_email_deliveries to service_role;

create or replace function public.claim_enterprise_report_email_delivery(
  p_barbershop_id uuid,
  p_frequency text,
  p_period_start date,
  p_period_end date
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_barbershop_id is null
     or p_frequency not in ('daily', 'weekly', 'monthly')
     or p_period_start is null
     or p_period_end is null
     or p_period_end < p_period_start then
    raise exception 'ENTERPRISE_REPORT_DELIVERY_INVALID';
  end if;

  insert into public.enterprise_report_email_deliveries (
    barbershop_id, frequency, period_start, period_end, status, attempts
  )
  values (
    p_barbershop_id, p_frequency, p_period_start, p_period_end, 'processing', 1
  )
  on conflict (barbershop_id, frequency, period_start)
  do update set
    status = 'processing',
    period_end = excluded.period_end,
    attempts = public.enterprise_report_email_deliveries.attempts + 1,
    last_error = null,
    updated_at = now()
  where (
      public.enterprise_report_email_deliveries.status = 'failed'
      or (
        public.enterprise_report_email_deliveries.status = 'processing'
        and public.enterprise_report_email_deliveries.updated_at < now() - interval '20 minutes'
      )
    )
    and public.enterprise_report_email_deliveries.attempts < 20
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.claim_enterprise_report_email_delivery(uuid, text, date, date)
  from public, anon, authenticated;
grant execute on function public.claim_enterprise_report_email_delivery(uuid, text, date, date)
  to service_role;

create table if not exists public.enterprise_report_email_recipient_deliveries (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.enterprise_report_email_deliveries(id) on delete cascade,
  recipient_hash text not null check (recipient_hash ~ '^[0-9a-f]{64}
  'Owner-managed Enterprise report email recipients and allowed location scope. Service-role access only.';
comment on table public.enterprise_report_email_deliveries is
  'Idempotent delivery ledger for periodic Enterprise reports. Contains no report contents or recipient PII.';

notify pgrst, 'reload schema';
commit;
),
  status text not null default 'processing'
    check (status in ('processing', 'sent', 'failed')),
  attempts integer not null default 1 check (attempts between 1 and 20),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enterprise_report_email_recipient_unique
    unique (delivery_id, recipient_hash)
);

create index if not exists enterprise_report_email_recipient_delivery_idx
  on public.enterprise_report_email_recipient_deliveries (delivery_id, status);

alter table public.enterprise_report_email_recipient_deliveries enable row level security;
revoke all on public.enterprise_report_email_recipient_deliveries from public, anon, authenticated;
grant all on public.enterprise_report_email_recipient_deliveries to service_role;

create or replace function public.claim_enterprise_report_email_recipient(
  p_delivery_id uuid,
  p_recipient_hash text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $
declare
  v_id uuid;
begin
  if p_delivery_id is null or p_recipient_hash is null
     or p_recipient_hash !~ '^[0-9a-f]{64}
  'Owner-managed Enterprise report email recipients and allowed location scope. Service-role access only.';
comment on table public.enterprise_report_email_deliveries is
  'Idempotent delivery ledger for periodic Enterprise reports. Contains no report contents or recipient PII.';

notify pgrst, 'reload schema';
commit;
 then
    raise exception 'ENTERPRISE_REPORT_RECIPIENT_INVALID';
  end if;

  insert into public.enterprise_report_email_recipient_deliveries (
    delivery_id, recipient_hash, status, attempts
  )
  values (p_delivery_id, p_recipient_hash, 'processing', 1)
  on conflict (delivery_id, recipient_hash)
  do update set
    status = 'processing',
    attempts = public.enterprise_report_email_recipient_deliveries.attempts + 1,
    last_error = null,
    updated_at = now()
  where (
      public.enterprise_report_email_recipient_deliveries.status = 'failed'
      or (
        public.enterprise_report_email_recipient_deliveries.status = 'processing'
        and public.enterprise_report_email_recipient_deliveries.updated_at < now() - interval '20 minutes'
      )
    )
    and public.enterprise_report_email_recipient_deliveries.attempts < 20
  returning id into v_id;

  return v_id;
end;
$;

revoke all on function public.claim_enterprise_report_email_recipient(uuid, text)
  from public, anon, authenticated;
grant execute on function public.claim_enterprise_report_email_recipient(uuid, text)
  to service_role;

comment on table public.enterprise_report_email_settings is
  'Owner-managed Enterprise report email recipients and allowed location scope. Service-role access only.';
comment on table public.enterprise_report_email_deliveries is
  'Idempotent delivery ledger for periodic Enterprise reports. Contains no report contents or recipient PII.';

notify pgrst, 'reload schema';
commit;
