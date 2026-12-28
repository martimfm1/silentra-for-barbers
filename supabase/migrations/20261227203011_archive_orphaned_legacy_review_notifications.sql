begin;

-- The legacy new_review producer is disabled. Preserve old pending rows for
-- auditability, but archive those created before the operational cutoff.
-- Some clean/local databases never had this legacy queue table; production
-- does. Treat its absence as a no-op so the migration remains portable.
do $$
begin
  if to_regclass('public.notification_queue') is not null then
    update public.notification_queue
    set status = 'archived'
    where type = 'new_review'
      and status = 'pending'
      and created_at < timestamptz '2026-12-01 00:00:00+00';

    if exists (
      select 1
      from public.notification_queue
      where type = 'new_review'
        and status = 'pending'
        and created_at < timestamptz '2026-12-01 00:00:00+00'
    ) then
      raise exception 'Legacy new_review rows remain pending after archival';
    end if;
  end if;
end;
$$;

commit;
