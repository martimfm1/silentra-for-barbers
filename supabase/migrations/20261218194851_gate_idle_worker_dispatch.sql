begin;

-- Keep the existing cadence and HMAC contract, but only wake Vercel when
-- an appointment reminder is due or a processing lease needs recovery.
do $migration$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'silentra-appointment-reminders'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'silentra-appointment-reminders',
    '*/10 * * * *',
    $job$
      with workload as materialized (
        select exists (
          select 1
          from public.appointment_reminder_outbox as o
          where (
            o.status = 'pending'
            and o.available_at <= now()
          )
          or (
            o.status = 'processing'
            and o.locked_at is not null
            and o.locked_at < now() - interval '15 minutes'
          )
        ) as ready
      ),
      signing as (
        select
          floor(extract(epoch from clock_timestamp()))::bigint::text as ts,
          (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'silentra_booking_outbox_cron_secret'
            limit 1
          ) as secret,
          (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'silentra_booking_outbox_url'
            limit 1
          ) as endpoint
      )
      select net.http_post(
        url := regexp_replace(
          signing.endpoint,
          '/api/cron/booking-automation-outbox/?$',
          '/api/cron/appointment-reminders'
        ),
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-reminder-timestamp', signing.ts,
          'x-reminder-signature', encode(
            extensions.hmac(
              signing.ts || ':appointment-reminders',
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
      cross join workload
      where signing.secret is not null
        and signing.endpoint is not null
        and workload.ready;
    $job$
  );

  -- Manual expiry is a database-only operation. Run it inside Postgres and
  -- wake the Vercel worker only when it queued a final notice or other work
  -- is already due.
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
      with manual_expiry as materialized (
        select public.expire_manual_subscriptions() as expired_count
      ),
      workload as materialized (
        select
          coalesce(manual_expiry.expired_count, 0) > 0
          or exists (
            select 1
            from public.subscription_expiry_reminder_outbox as o
            where (
              o.status = 'pending'
              and o.available_at <= now()
            )
            or (
              o.status = 'processing'
              and o.locked_at is not null
              and o.locked_at < now() - interval '15 minutes'
            )
          )
          or exists (
            select 1
            from public.subscriptions as s
            cross join (values (3::smallint), (1::smallint)) as reminder(days_before)
            where s.barbershop_id is not null
              and s.plan in ('pro', 'enterprise')
              and s.status in ('active', 'trialing')
              and s.plan_override is null
              and s.current_period_end is not null
              and (
                s.payment_method = 'MANUAL'
                or (
                  s.payment_method = 'STRIPE'
                  and s.cancel_at_period_end = true
                )
              )
              and not exists (
                select 1
                from public.barbershop_plan_assignments as a
                where a.barbershop_id = s.barbershop_id
                  and (a.expires_at is null or a.expires_at > now())
              )
              and (s.current_period_end at time zone 'Europe/Lisbon')::date =
                ((now() at time zone 'Europe/Lisbon')::date + reminder.days_before)
              and not exists (
                select 1
                from public.subscription_expiry_reminder_outbox as existing
                where existing.subscription_id = s.id
                  and existing.period_end = s.current_period_end
                  and existing.days_before = reminder.days_before
              )
          ) as ready
        from manual_expiry
      ),
      signing as (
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
      cross join workload
      where signing.secret is not null
        and signing.endpoint is not null
        and workload.ready;
    $job$
  );
end
$migration$;

commit;
