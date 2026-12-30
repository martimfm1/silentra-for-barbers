begin;

-- A barbershop may connect its own Twilio subaccount. Credentials are encrypted
-- by the application before persistence; they are never readable by browser roles.
create table if not exists public.notification_senders (
  barbershop_id uuid primary key
    references public.barbershops(id) on delete cascade,
  provider_account_sid text not null unique,
  waba_id text,
  whatsapp_from text,
  whatsapp_templates jsonb not null default '{}'::jsonb
    check (jsonb_typeof(whatsapp_templates) = 'object'),
  sms_messaging_service_sid text,
  sms_from text,
  auth_token_ciphertext text not null,
  auth_token_iv text not null,
  auth_token_tag text not null,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'disconnected', 'suspended')),
  connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_senders_account_sid_check
    check (provider_account_sid ~ '^AC[0-9a-fA-F]{32}$'),
  constraint notification_senders_whatsapp_from_check
    check (whatsapp_from is null or whatsapp_from ~ '^\+[1-9][0-9]{6,14}$'),
  constraint notification_senders_sms_from_check
    check (sms_from is null or sms_from ~ '^\+[1-9][0-9]{6,14}$'),
  constraint notification_senders_messaging_service_sid_check
    check (
      sms_messaging_service_sid is null or
      sms_messaging_service_sid ~ '^MG[0-9a-fA-F]{32}$'
    ),
  constraint notification_senders_active_whatsapp_check
    check (status <> 'active' or whatsapp_from is not null)
);

create table if not exists public.notification_messages (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null
    references public.barbershops(id) on delete cascade,
  appointment_id uuid
    references public.appointments(id) on delete set null,
  channel text not null check (channel in ('whatsapp', 'sms')),
  provider text not null default 'twilio' check (provider = 'twilio'),
  sender_mode text not null default 'central'
    check (sender_mode in ('central', 'custom')),
  sender_account_sid text,
  provider_message_sid text unique,
  idempotency_key text not null,
  template_key text,
  template_language text not null default 'pt'
    check (template_language in ('pt', 'en')),
  booking_terms_version text not null,
  template_content_sid text,
  status text not null default 'queued'
    check (status in ('queued', 'accepted', 'sent', 'delivered', 'read', 'undelivered', 'failed', 'unknown', 'cancelled')),
  segment_count integer not null default 0
    check (segment_count between 0 and 100),
  error_code text,
  accepted_at timestamptz,
  delivered_at timestamptz,
  last_status_at timestamptz,
  sms_fallback_attempted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barbershop_id, channel, idempotency_key)
);

create index if not exists notification_messages_shop_created_idx
  on public.notification_messages(barbershop_id, created_at desc);
create index if not exists notification_messages_appointment_idx
  on public.notification_messages(appointment_id, created_at desc)
  where appointment_id is not null;

create table if not exists public.notification_webhook_events (
  id uuid primary key default gen_random_uuid(),
  notification_message_id uuid not null
    references public.notification_messages(id) on delete cascade,
  event_fingerprint text not null unique,
  provider_message_sid text not null,
  provider_status text not null,
  error_code text,
  received_at timestamptz not null default now()
);

alter table public.notification_senders enable row level security;
alter table public.notification_messages enable row level security;
alter table public.notification_webhook_events enable row level security;
revoke all on public.notification_senders from public, anon, authenticated;
revoke all on public.notification_messages from public, anon, authenticated;
revoke all on public.notification_webhook_events from public, anon, authenticated;
grant select, insert, update, delete on public.notification_senders to service_role;
grant select, insert, update, delete on public.notification_messages to service_role;
grant select, insert, update, delete on public.notification_webhook_events to service_role;

-- SMS is a Pro-only add-on. The included monthly allowance is renewed on the
-- subscription/plan-assignment anniversary, not on the first day of a month.
create table if not exists public.notification_sms_wallets (
  barbershop_id uuid primary key
    references public.barbershops(id) on delete cascade,
  included_monthly_limit integer not null default 100
    check (included_monthly_limit between 0 and 100000),
  included_used integer not null default 0
    check (included_used between 0 and 1000000),
  purchased_balance integer not null default 0
    check (purchased_balance between 0 and 1000000),
  quota_period_start timestamptz not null default date_trunc('month', now()),
  quota_period_end timestamptz not null default (date_trunc('month', now()) + interval '1 month'),
  updated_at timestamptz not null default now(),
  constraint notification_sms_wallet_period_check
    check (quota_period_end > quota_period_start)
);

create table if not exists public.notification_sms_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null
    references public.barbershops(id) on delete cascade,
  entry_type text not null
    check (entry_type in ('included_consumption', 'purchased_consumption', 'pack_purchase', 'admin_adjustment', 'provider_refund')),
  credits integer not null check (credits <> 0),
  reference_key text not null,
  quota_period_start timestamptz,
  created_at timestamptz not null default now(),
  unique (barbershop_id, reference_key)
);

create index if not exists notification_sms_credit_ledger_shop_created_idx
  on public.notification_sms_credit_ledger(barbershop_id, created_at desc);

alter table public.notification_sms_wallets enable row level security;
alter table public.notification_sms_credit_ledger enable row level security;
revoke all on public.notification_sms_wallets from public, anon, authenticated;
revoke all on public.notification_sms_credit_ledger from public, anon, authenticated;
grant select, insert, update, delete on public.notification_sms_wallets to service_role;
grant select, insert, update, delete on public.notification_sms_credit_ledger to service_role;

create or replace function public.get_notification_sms_quota_window(p_barbershop_id uuid)
returns table (period_start timestamptz, period_end timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_anchor timestamptz;
  v_now timestamptz := now();
  v_months integer;
  v_start timestamptz;
begin
  -- Administrative Pro grants start their own allowance cycle.
  select a.assigned_at
    into v_anchor
  from public.barbershop_plan_assignments a
  where a.barbershop_id = p_barbershop_id
    and a.plan = 'pro'
    and (a.expires_at is null or a.expires_at > v_now)
  order by a.assigned_at desc
  limit 1;

  if v_anchor is null then
    -- Manual billing writes the precise current period start to the latest
    -- paid subscription request on each new/renewed period.
    select sr.started_at
      into v_anchor
    from public.subscriptions s
    join public.subscription_requests sr
      on sr.subscription_id = s.id
    where s.barbershop_id = p_barbershop_id
      and s.payment_method = 'MANUAL'
      and s.plan = 'pro'
      and s.status in ('active', 'trialing')
      and sr.status = 'PAID'
      and sr.plan = 'pro'
      and sr.started_at is not null
    order by sr.started_at desc, sr.paid_at desc nulls last
    limit 1;
  end if;

  if v_anchor is null then
    -- Stripe plan cycles use the stable subscription creation anchor. It
    -- renews monthly even when the commercial subscription is annual.
    select s.created_at
      into v_anchor
    from public.subscriptions s
    where s.barbershop_id = p_barbershop_id
      and s.plan = 'pro'
      and s.status in ('active', 'trialing')
    order by s.updated_at desc, s.created_at desc
    limit 1;
  end if;

  v_anchor := coalesce(
    v_anchor,
    (select b.created_at from public.barbershops b where b.id = p_barbershop_id),
    date_trunc('month', v_now)
  );

  v_months :=
    ((extract(year from v_now)::integer - extract(year from v_anchor)::integer) * 12)
    + extract(month from v_now)::integer
    - extract(month from v_anchor)::integer;

  v_start := v_anchor + make_interval(months => v_months);
  if v_start > v_now then
    v_months := v_months - 1;
    v_start := v_anchor + make_interval(months => v_months);
  end if;

  return query
  select v_start, v_anchor + make_interval(months => v_months + 1);
end;
$$;

create or replace function public.get_notification_sms_wallet(p_barbershop_id uuid)
returns table (
  included_monthly_limit integer,
  included_used integer,
  included_remaining integer,
  purchased_balance integer,
  quota_period_start timestamptz,
  quota_period_end timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_start timestamptz;
  v_end timestamptz;
  v_wallet public.notification_sms_wallets;
begin
  select public.get_effective_billing_plan_for_barbershop(p_barbershop_id)
    into v_plan;

  if coalesce(v_plan, 'free') <> 'pro' then
    return query select 0, 0, 0, 0, null::timestamptz, null::timestamptz;
    return;
  end if;

  select w.period_start, w.period_end
    into v_start, v_end
  from public.get_notification_sms_quota_window(p_barbershop_id) w;

  insert into public.notification_sms_wallets (
    barbershop_id, quota_period_start, quota_period_end
  )
  values (p_barbershop_id, v_start, v_end)
  on conflict (barbershop_id) do nothing;

  update public.notification_sms_wallets
  set included_used = 0,
      quota_period_start = v_start,
      quota_period_end = v_end,
      updated_at = now()
  where barbershop_id = p_barbershop_id
    and quota_period_start is distinct from v_start;

  select * into v_wallet
  from public.notification_sms_wallets
  where barbershop_id = p_barbershop_id;

  return query
  select
    v_wallet.included_monthly_limit,
    v_wallet.included_used,
    greatest(0, v_wallet.included_monthly_limit - v_wallet.included_used),
    v_wallet.purchased_balance,
    v_wallet.quota_period_start,
    v_wallet.quota_period_end;
end;
$$;

create or replace function public.consume_notification_sms_credits(
  p_barbershop_id uuid,
  p_segments integer,
  p_idempotency_key text
)
returns table (
  consumed boolean,
  included_remaining integer,
  purchased_balance integer,
  error_code text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_start timestamptz;
  v_end timestamptz;
  v_wallet public.notification_sms_wallets;
  v_included_available integer;
  v_included_to_use integer;
  v_purchased_to_use integer;
begin
  if p_segments is null or p_segments < 1 or p_segments > 100 then
    return query select false, 0, 0, 'SMS_SEGMENT_COUNT_INVALID'::text;
    return;
  end if;

  if p_idempotency_key is null
     or char_length(trim(p_idempotency_key)) < 8
     or char_length(trim(p_idempotency_key)) > 160 then
    return query select false, 0, 0, 'SMS_IDEMPOTENCY_KEY_INVALID'::text;
    return;
  end if;

  select public.get_effective_billing_plan_for_barbershop(p_barbershop_id)
    into v_plan;

  if coalesce(v_plan, 'free') <> 'pro' then
    return query select false, 0, 0, 'SMS_PRO_REQUIRED'::text;
    return;
  end if;

  select w.period_start, w.period_end
    into v_start, v_end
  from public.get_notification_sms_quota_window(p_barbershop_id) w;

  insert into public.notification_sms_wallets (
    barbershop_id, quota_period_start, quota_period_end
  )
  values (p_barbershop_id, v_start, v_end)
  on conflict (barbershop_id) do nothing;

  select * into v_wallet
  from public.notification_sms_wallets
  where barbershop_id = p_barbershop_id
  for update;

  if v_wallet.quota_period_start is distinct from v_start then
    update public.notification_sms_wallets
    set included_used = 0,
        quota_period_start = v_start,
        quota_period_end = v_end,
        updated_at = now()
    where barbershop_id = p_barbershop_id
    returning * into v_wallet;
  end if;

  if exists (
    select 1
    from public.notification_sms_credit_ledger l
    where l.barbershop_id = p_barbershop_id
      and l.reference_key in (
        trim(p_idempotency_key) || ':included',
        trim(p_idempotency_key) || ':purchased'
      )
  ) then
    return query
    select true,
      greatest(0, v_wallet.included_monthly_limit - v_wallet.included_used),
      v_wallet.purchased_balance,
      null::text;
    return;
  end if;

  v_included_available := greatest(
    0,
    v_wallet.included_monthly_limit - v_wallet.included_used
  );
  v_included_to_use := least(v_included_available, p_segments);
  v_purchased_to_use := p_segments - v_included_to_use;

  if v_wallet.purchased_balance < v_purchased_to_use then
    return query
    select false,
      v_included_available,
      v_wallet.purchased_balance,
      'SMS_CREDITS_EXHAUSTED'::text;
    return;
  end if;

  update public.notification_sms_wallets
  set included_used = included_used + v_included_to_use,
      purchased_balance = purchased_balance - v_purchased_to_use,
      updated_at = now()
  where barbershop_id = p_barbershop_id
  returning * into v_wallet;

  if v_included_to_use > 0 then
    insert into public.notification_sms_credit_ledger (
      barbershop_id, entry_type, credits, reference_key, quota_period_start
    ) values (
      p_barbershop_id,
      'included_consumption',
      -v_included_to_use,
      trim(p_idempotency_key) || ':included',
      v_start
    );
  end if;

  if v_purchased_to_use > 0 then
    insert into public.notification_sms_credit_ledger (
      barbershop_id, entry_type, credits, reference_key, quota_period_start
    ) values (
      p_barbershop_id,
      'purchased_consumption',
      -v_purchased_to_use,
      trim(p_idempotency_key) || ':purchased',
      v_start
    );
  end if;

  return query
  select true,
    greatest(0, v_wallet.included_monthly_limit - v_wallet.included_used),
    v_wallet.purchased_balance,
    null::text;
end;
$$;

create or replace function public.refund_notification_sms_credits(
  p_barbershop_id uuid,
  p_idempotency_key text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_included integer := 0;
  v_purchased integer := 0;
  v_period_start timestamptz;
  v_wallet public.notification_sms_wallets;
begin
  if p_idempotency_key is null
     or char_length(trim(p_idempotency_key)) < 8
     or char_length(trim(p_idempotency_key)) > 160 then
    return false;
  end if;

  select
    coalesce(sum(case when l.entry_type = 'included_consumption' then -l.credits else 0 end), 0)::integer,
    coalesce(sum(case when l.entry_type = 'purchased_consumption' then -l.credits else 0 end), 0)::integer,
    max(l.quota_period_start)
  into v_included, v_purchased, v_period_start
  from public.notification_sms_credit_ledger l
  where l.barbershop_id = p_barbershop_id
    and l.reference_key in (
      trim(p_idempotency_key) || ':included',
      trim(p_idempotency_key) || ':purchased'
    );

  if v_included + v_purchased < 1 then
    return false;
  end if;

  insert into public.notification_sms_credit_ledger (
    barbershop_id, entry_type, credits, reference_key, quota_period_start
  ) values (
    p_barbershop_id,
    'provider_refund',
    v_included + v_purchased,
    trim(p_idempotency_key) || ':refund',
    v_period_start
  )
  on conflict (barbershop_id, reference_key) do nothing;

  if not found then
    return true;
  end if;

  select * into v_wallet
  from public.notification_sms_wallets
  where barbershop_id = p_barbershop_id
  for update;

  update public.notification_sms_wallets
  set purchased_balance = purchased_balance + v_purchased,
      included_used = case
        when quota_period_start = v_period_start
          then greatest(0, included_used - v_included)
        else included_used
      end,
      updated_at = now()
  where barbershop_id = p_barbershop_id;

  return true;
end;
$$;

create or replace function public.grant_notification_sms_credits(
  p_barbershop_id uuid,
  p_credits integer,
  p_reference_key text,
  p_entry_type text default 'pack_purchase'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
begin
  if p_credits is null or p_credits < 1 or p_credits > 10000 then
    raise exception using errcode = '22023', message = 'SMS_CREDIT_AMOUNT_INVALID';
  end if;
  if p_entry_type not in ('pack_purchase', 'admin_adjustment') then
    raise exception using errcode = '22023', message = 'SMS_CREDIT_ENTRY_TYPE_INVALID';
  end if;
  if p_reference_key is null
     or char_length(trim(p_reference_key)) < 8
     or char_length(trim(p_reference_key)) > 160 then
    raise exception using errcode = '22023', message = 'SMS_CREDIT_REFERENCE_INVALID';
  end if;

  if coalesce(public.get_effective_billing_plan_for_barbershop(p_barbershop_id), 'free')
       <> 'pro' then
    raise exception using errcode = '42501', message = 'SMS_PRO_REQUIRED';
  end if;

  insert into public.notification_sms_wallets (barbershop_id)
  values (p_barbershop_id)
  on conflict (barbershop_id) do nothing;

  insert into public.notification_sms_credit_ledger (
    barbershop_id, entry_type, credits, reference_key
  ) values (
    p_barbershop_id,
    p_entry_type,
    p_credits,
    trim(p_reference_key)
  )
  on conflict (barbershop_id, reference_key) do nothing;

  if found then
    update public.notification_sms_wallets
    set purchased_balance = purchased_balance + p_credits,
        updated_at = now()
    where barbershop_id = p_barbershop_id;
  end if;

  select purchased_balance into v_balance
  from public.notification_sms_wallets
  where barbershop_id = p_barbershop_id;

  return coalesce(v_balance, 0);
end;
$$;

revoke all on function public.get_notification_sms_quota_window(uuid) from public, anon, authenticated;
revoke all on function public.get_notification_sms_wallet(uuid) from public, anon, authenticated;
revoke all on function public.consume_notification_sms_credits(uuid, integer, text) from public, anon, authenticated;
revoke all on function public.refund_notification_sms_credits(uuid, text) from public, anon, authenticated;
revoke all on function public.grant_notification_sms_credits(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.get_notification_sms_quota_window(uuid) to service_role;
grant execute on function public.get_notification_sms_wallet(uuid) to service_role;
grant execute on function public.consume_notification_sms_credits(uuid, integer, text) to service_role;
grant execute on function public.refund_notification_sms_credits(uuid, text) to service_role;
grant execute on function public.grant_notification_sms_credits(uuid, integer, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
