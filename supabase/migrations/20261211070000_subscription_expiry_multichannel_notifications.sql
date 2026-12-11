begin;

-- Keep the seven-day rows as history, but stop creating them. The active
-- lifecycle is now three days before, one day before, and at expiration.
alter table public.subscription_expiry_reminder_outbox
  add column if not exists plan_snapshot text;

alter table public.subscription_expiry_reminder_outbox
  drop constraint if exists subscription_expiry_reminder_outbox_days_before_check;

alter table public.subscription_expiry_reminder_outbox
  add constraint subscription_expiry_reminder_outbox_days_before_check
  check (days_before in (7, 3, 1, 0));

update public.subscription_expiry_reminder_outbox
set status = 'skipped',
    locked_at = null,
    last_error = 'seven_day_reminder_retired',
    updated_at = pg_catalog.now()
where days_before = 7
  and status in ('pending', 'processing');

drop function if exists public.claim_subscription_expiry_reminder_events(integer);

create function public.claim_subscription_expiry_reminder_events(
  p_batch_size integer default 100
)
returns table (
  id uuid,
  subscription_id uuid,
  period_end timestamptz,
  days_before smallint,
  attempts integer,
  plan_snapshot text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_batch_size integer := greatest(1, least(coalesce(p_batch_size, 100), 250));
begin
  insert into public.subscription_expiry_reminder_outbox (
    subscription_id,
    period_end,
    days_before,
    plan_snapshot
  )
  select
    s.id,
    s.current_period_end,
    reminder.days_before,
    s.plan
  from public.subscriptions as s
  cross join (values (3::smallint), (1::smallint)) as reminder(days_before)
  where s.barbershop_id is not null
    and s.plan in ('pro', 'enterprise')
    and s.status in ('active', 'trialing')
    and s.plan_override is null
    and s.current_period_end is not null
    and (
      s.payment_method = 'MANUAL'
      or (s.payment_method = 'STRIPE' and s.cancel_at_period_end = true)
    )
    and not exists (
      select 1
      from public.barbershop_plan_assignments as a
      where a.barbershop_id = s.barbershop_id
        and (a.expires_at is null or a.expires_at > pg_catalog.now())
    )
    and (s.current_period_end at time zone 'Europe/Lisbon')::date =
      ((pg_catalog.now() at time zone 'Europe/Lisbon')::date + reminder.days_before)
  on conflict on constraint subscription_expiry_reminder_outbox_once do nothing;

  update public.subscription_expiry_reminder_outbox as o
  set status = 'pending',
      locked_at = null,
      available_at = least(o.available_at, pg_catalog.now()),
      updated_at = pg_catalog.now()
  where o.status = 'processing'
    and o.locked_at is not null
    and o.locked_at < pg_catalog.now() - interval '15 minutes';

  return query
  with candidates as (
    select o.id
    from public.subscription_expiry_reminder_outbox as o
    where o.status = 'pending'
      and o.available_at <= pg_catalog.now()
    order by o.available_at asc, o.created_at asc
    for update skip locked
    limit v_batch_size
  )
  update public.subscription_expiry_reminder_outbox as o
  set status = 'processing',
      locked_at = pg_catalog.now(),
      attempts = o.attempts + 1,
      updated_at = pg_catalog.now()
  from candidates as c
  where o.id = c.id
  returning o.id, o.subscription_id, o.period_end, o.days_before, o.attempts, o.plan_snapshot;
end;
$function$;

revoke all on function public.claim_subscription_expiry_reminder_events(integer)
  from public, anon, authenticated;
grant execute on function public.claim_subscription_expiry_reminder_events(integer)
  to service_role;

-- Queue the final notice atomically with manual subscription expiry.
create or replace function public.expire_manual_subscriptions()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_count integer := 0;
begin
  with expiring as (
    select
      s.id,
      s.barbershop_id,
      s.current_period_end,
      s.plan as plan_snapshot
    from public.subscriptions as s
    where s.payment_method = 'MANUAL'
      and s.status in ('active', 'trialing')
      and s.plan in ('pro', 'enterprise')
      and s.plan_override is null
      and s.current_period_end is not null
      and s.current_period_end <= pg_catalog.now()
    for update skip locked
  ),
  expired as (
    update public.subscriptions as s
    set plan = 'free',
        status = 'canceled',
        cancel_at_period_end = false,
        updated_at = pg_catalog.now()
    from expiring as e
    where s.id = e.id
    returning s.id, s.barbershop_id, s.current_period_end
  ),
  queued_expiry as (
    insert into public.subscription_expiry_reminder_outbox (
      subscription_id,
      period_end,
      days_before,
      plan_snapshot
    )
    select
      e.id,
      e.current_period_end,
      0,
      source.plan_snapshot
    from expired as e
    join expiring as source on source.id = e.id
    on conflict on constraint subscription_expiry_reminder_outbox_once do nothing
    returning id
  ),
  marked_requests as (
    update public.subscription_requests as r
    set status = 'EXPIRED',
        processed_at = pg_catalog.now(),
        updated_at = pg_catalog.now()
    where r.subscription_id in (select id from expired)
      and r.status = 'PAID'
      and r.expires_at is not null
      and r.expires_at <= pg_catalog.now()
    returning r.id
  ),
  audit_entries as (
    insert into public.audit_logs (
      action,
      entity_type,
      entity_id,
      metadata,
      created_at
    )
    select
      'SUBSCRIPTION_EXPIRED',
      'subscription',
      e.id::text,
      pg_catalog.jsonb_build_object(
        'barbershop_id', e.barbershop_id,
        'expires_at', e.current_period_end
      ),
      pg_catalog.now()
    from expired as e
    returning entity_id
  )
  select count(*)::integer into v_count from expired;

  return v_count;
end;
$function$;

revoke all on function public.expire_manual_subscriptions()
  from public, anon, authenticated;
grant execute on function public.expire_manual_subscriptions()
  to service_role;

-- Supabase Cron dispatches the expiry worker every five minutes. Vercel Hobby
-- cron remains a daily fallback; pg_cron provides the near-real-time path.
create extension if not exists pg_net;

do $schedule$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'silentra-subscription-expiry-notifications'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'silentra-subscription-expiry-notifications',
    '*/5 * * * *',
    $job$
      with signing as (
        select
          floor(extract(epoch from clock_timestamp()))::bigint::text as ts,
          (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'silentra_subscription_expiry_cron_secret'
            limit 1
          ) as secret,
          (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'silentra_subscription_expiry_url'
            limit 1
          ) as endpoint
      )
      select net.http_post(
        url := signing.endpoint,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-subscription-expiry-timestamp', signing.ts,
          'x-subscription-expiry-signature', encode(
            extensions.hmac(
              signing.ts || ':subscription-expiry',
              signing.secret,
              'sha256'
            ),
            'hex'
          )
        ),
        body := jsonb_build_object('source', 'supabase-cron'),
        timeout_milliseconds := 15000
      )
      from signing
      where signing.secret is not null
        and signing.endpoint is not null;
    $job$
  );
end;
$schedule$;

notify pgrst, 'reload schema';

commit;
