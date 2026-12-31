begin;

-- The HTTP worker already calls expire_manual_mbway_prepayments() before
-- scanning expired bookings and sending notification emails. Calling the RPC
-- directly from pg_cron as well duplicates the same expiry query every 5 min.
-- Keep one scheduled dispatch: the authenticated worker owns the full flow.
do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'silentra-mbway-prepayment-expiry'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'silentra-mbway-prepayment-expiry',
    '*/5 * * * *',
    $command$
      do $do$
      declare
        v_worker_url text;
        v_worker_secret text;
      begin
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
end;
$$;

commit;
