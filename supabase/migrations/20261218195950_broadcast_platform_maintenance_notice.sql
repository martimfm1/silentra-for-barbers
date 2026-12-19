begin;

-- Maintenance notices are public announcements. Broadcast only an opaque
-- invalidation timestamp; clients fetch the notice through the public API.
create or replace function public.broadcast_platform_maintenance_notice_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  begin
    perform realtime.send(
      payload => pg_catalog.jsonb_build_object(
        'changedAt', pg_catalog.now()
      ),
      event => 'maintenance.changed',
      topic => 'platform:maintenance',
      private => false
    );
  exception
    when others then
      -- A transient Realtime failure must not block an admin maintenance update.
      raise warning
        'Platform maintenance Realtime broadcast failed (SQLSTATE %)',
        sqlstate;
  end;

  return null;
end;
$function$;

revoke all on function public.broadcast_platform_maintenance_notice_change()
  from public, anon, authenticated, service_role;

drop trigger if exists platform_maintenance_notice_broadcast
  on public.platform_maintenance_notice;

create trigger platform_maintenance_notice_broadcast
after insert or update
on public.platform_maintenance_notice
for each row
execute function public.broadcast_platform_maintenance_notice_change();

comment on function public.broadcast_platform_maintenance_notice_change() is
  'Best-effort public maintenance notice invalidation. Broadcasts only a timestamp; clients fetch notice details through the API.';

commit;
