begin;

-- Keep the existing worker cadence and HMAC authentication, but avoid waking
-- Vercel when the corresponding queue has no work to process.
create extension if not exists pg_net;

do $migration$
begin
  if exists (
    select 1 from cron.job
    where jobname = 'silentra-booking-waitlist-offers'
  ) then
    perform cron.unschedule('silentra-booking-waitlist-offers');
  end if;

  perform cron.schedule(
    'silentra-booking-waitlist-offers',
    '*/2 * * * *',
    $job$
      with workload as (
        select exists (
          select 1
          from public.booking_waitlist_vacancies v
          where (
            v.status = 'pending'
            and v.available_at <= now()
            and v.slot_date <= (now() at time zone 'Europe/Lisbon')::date + 13
            and v.attempts < 5
          )
          or (
            v.status = 'offered'
            and v.offer_expires_at <= now()
          )
          or (
            v.status = 'dispatching'
            and v.locked_at < now() - interval '10 minutes'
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
          '/api/cron/booking-waitlist-offers'
        ),
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-waitlist-timestamp', signing.ts,
          'x-waitlist-signature', encode(
            extensions.hmac(
              signing.ts || ':booking-waitlist-offers',
              signing.secret,
              'sha256'
            ),
            'hex'
          )
        ),
        body := jsonb_build_object('source', 'supabase-cron'),
        timeout_milliseconds := 20000
      )
      from signing
      cross join workload
      where signing.secret is not null
        and signing.endpoint is not null
        and workload.ready;
    $job$
  );
  
  if exists (
    select 1 from cron.job
    where jobname = 'silentra-marketing'
  ) then
    perform cron.unschedule('silentra-marketing');
  end if;

  perform cron.schedule(
    'silentra-marketing',
    '*/5 * * * *',
    $job$
      with workload as (
        select
          exists (
            select 1
            from public.marketing_campaign_recipients r
            where r.status = 'queued'
              and (r.next_attempt_at is null or r.next_attempt_at <= now())
          )
          or exists (
            select 1
            from public.marketing_campaigns c
            where c.active = true
              and c.trigger_type = 'interval'
              and c.status = 'scheduled'
              and c.next_run_at is not null
              and c.next_run_at <= now()
          )
          or exists (
            select 1
            from public.marketing_campaigns c
            where c.active = true
              and c.trigger_type = 'birthday'
              and c.channel = 'email'
              and c.status in ('draft', 'scheduled', 'completed')
              and c.birthday_last_run_date is distinct from
                (now() at time zone 'Europe/Lisbon')::date
              and (
                c.birthday_processing_started_at is null
                or c.birthday_processing_started_at < now() - interval '2 hours'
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
          '/api/cron/marketing'
        ),
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-marketing-timestamp', signing.ts,
          'x-marketing-signature', encode(
            extensions.hmac(
              signing.ts || ':marketing',
              signing.secret,
              'sha256'
            ),
            'hex'
          )
        ),
        body := jsonb_build_object('source', 'supabase-cron'),
        timeout_milliseconds := 60000
      )
      from signing
      cross join workload
      where signing.secret is not null
        and signing.endpoint is not null
        and signing.endpoint ~ '/api/cron/booking-automation-outbox/?$'
        and workload.ready;
    $job$
  );

  if exists (
    select 1 from cron.job
    where jobname = 'silentra-booking-automation-outbox'
  ) then
    perform cron.unschedule('silentra-booking-automation-outbox');
  end if;

  perform cron.schedule(
    'silentra-booking-automation-outbox',
    '*/10 * * * *',
    $job$
      with workload as (
        select exists (
          select 1
          from public.booking_automation_outbox o
          where (
            o.status in ('pending', 'failed')
            and o.available_at <= now()
            and o.attempts < 10
          )
          or (
            o.status = 'processing'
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
        url := signing.endpoint,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-booking-timestamp', signing.ts,
          'x-booking-signature', encode(
            extensions.hmac(
              signing.ts || ':booking-outbox',
              signing.secret,
              'sha256'
            ),
            'hex'
          )
        ),
        body := jsonb_build_object('source', 'supabase-cron'),
        timeout_milliseconds := 5000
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
