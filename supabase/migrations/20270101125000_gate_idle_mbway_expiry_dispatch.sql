begin;

-- The MB WAY expiry worker ran on Vercel every 5 minutes even with nothing to
-- do. Keep the same schedule and worker, but call it only when a payment window
-- has ended or a recent expiry email is still unsent. The conditions mirror
-- expire_manual_mbway_prepayments() and the retry rules of the worker
-- (7 days, 5 attempts).
select cron.schedule(
  'silentra-mbway-prepayment-expiry',
  '*/5 * * * *',
  $command$
    do $do$
    declare
      v_worker_url text;
      v_worker_secret text;
    begin
      if not exists (
        select 1
        from public.appointments as a
        where a.status = 'pending'
          and a.payment_method = 'mbway'
          and a.payment_status = 'awaiting_review'
          and a.payment_reported_at is null
          and a.payment_expires_at <= now()
      ) and not exists (
        select 1
        from public.appointments as a
        where a.status = 'cancelled'
          and a.payment_method = 'mbway'
          and a.payment_status = 'expired'
          and a.payment_reported_at is null
          and a.payment_expires_at >= now() - interval '7 days'
          and not exists (
            select 1
            from public.audit_logs as l
            where l.entity_type = 'appointment'
              and l.action = 'appointment.notification_delivery'
              and l.entity_id = a.id::text
              and l.metadata ->> 'notificationType' = 'mbway_payment_expired'
              and (
                l.metadata ->> 'notificationStatus' in ('accepted', 'no_recipient')
                or case
                  when jsonb_typeof(l.metadata -> 'notificationAttemptedCount') = 'number'
                    then (l.metadata ->> 'notificationAttemptedCount')::numeric >= 5
                  else false
                end
              )
          )
      ) then
        return;
      end if;

      select decrypted_secret
        into v_worker_url
      from vault.decrypted_secrets
      where name = 'silentra_mbway_payment_expiry_url';

      select decrypted_secret
        into v_worker_secret
      from vault.decrypted_secrets
      where name = 'silentra_booking_outbox_cron_secret';

      if nullif(v_worker_url, '') is null
        or nullif(v_worker_secret, '') is null
      then
        raise exception 'MB WAY expiry worker Vault configuration is missing';
      end if;

      perform net.http_post(
        url := v_worker_url,
        body := jsonb_build_object('source', 'supabase-pg-cron'),
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || v_worker_secret,
          'Content-Type', 'application/json'
        ),
        timeout_milliseconds := 55000
      );
    end;
    $do$;
  $command$
);

commit;
