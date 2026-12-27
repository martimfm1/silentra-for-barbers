begin;

-- The legacy new_review producer is disabled. Preserve old pending rows for
-- auditability, but archive those created before the operational cutoff.
update public.notification_queue
set status = 'archived'
where type = 'new_review'
  and status = 'pending'
  and created_at < timestamptz '2026-12-01 00:00:00+00';

-- Guard the intended result without deleting queue history.
do $$
begin
  if exists (
    select 1
    from public.notification_queue
    where type = 'new_review'
      and status = 'pending'
      and created_at < timestamptz '2026-12-01 00:00:00+00'
  ) then
    raise exception 'Legacy new_review rows remain pending after archival';
  end if;
end;
$$;

commit;
