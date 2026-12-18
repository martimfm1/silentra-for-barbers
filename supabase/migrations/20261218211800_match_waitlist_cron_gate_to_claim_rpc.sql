-- Keep the waitlist cron gate aligned with the actual claim RPC.
-- Expired slots and disabled/ineligible locations must not wake Vercel.
begin;

select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'silentra-booking-waitlist-offers'),
  command := $waitlist_job$
    with workload as (
      select exists (
        select 1
        from public.booking_waitlist_vacancies v
        where (
          v.status = 'pending'
          and v.available_at <= now()
          and v.attempts < 5
          and v.slot_starts_at > now()
          and (
            (
              v.location_id is not null
              and exists (
                select 1
                from public.locations l
                where l.id = v.location_id
                  and l.parent_barbershop_id = v.barbershop_id
                  and l.active = true
                  and l.booking_enabled = true
                  and (
                    (select count(*) from public.locations enabled_scope
                     where enabled_scope.parent_barbershop_id = v.barbershop_id
                       and enabled_scope.active = true) <= 1
                    or l.waitlist_enabled = true
                  )
              )
            )
            or (
              v.location_id is null
              and not exists (
                select 1
                from public.locations l
                where l.parent_barbershop_id = v.barbershop_id
                  and l.active = true
              )
            )
          )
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
  $waitlist_job$
);

commit;
