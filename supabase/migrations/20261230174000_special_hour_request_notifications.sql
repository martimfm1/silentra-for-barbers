begin;

alter table public.dashboard_notifications
  drop constraint if exists dashboard_notifications_type_check;
alter table public.dashboard_notifications
  add constraint dashboard_notifications_type_check
  check (type in (
    'appointment.created',
    'appointment.cancelled',
    'appointment.rescheduled',
    'review.received',
    'payment.received',
    'payment.refunded',
    'payment.voided',
    'payment.updated',
    'subscription.updated',
    'billing.alert',
    'platform.announcement',
    'special_hour.requested',
    'special_hour.updated'
  ));

create or replace function private.can_read_dashboard_notification(
  p_barbershop_id uuid,
  p_type text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when (select auth.uid()) is null or p_barbershop_id is null then false
    when p_type = 'platform.announcement' then true
    when p_type = 'billing.alert' then
      private.user_has_barbershop_permission(
        (select auth.uid()), p_barbershop_id, array['billing']::text[]
      )
    when p_type like 'appointment.%' or p_type like 'special_hour.%' then
      private.user_has_barbershop_permission(
        (select auth.uid()),
        p_barbershop_id,
        array['agenda', 'appointments']::text[]
      )
    when p_type = 'review.received' then
      private.user_has_barbershop_permission(
        (select auth.uid()),
        p_barbershop_id,
        array['clients']::text[]
      )
    when p_type in ('payment.received', 'payment.refunded', 'payment.voided') then
      private.user_has_barbershop_permission(
        (select auth.uid()),
        p_barbershop_id,
        array['pos']::text[]
      )
    when p_type in ('payment.updated', 'subscription.updated') then
      private.user_has_barbershop_permission(
        (select auth.uid()),
        p_barbershop_id,
        array['billing']::text[]
      )
    else false
  end;
$function$;

revoke all on function private.can_read_dashboard_notification(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.can_read_dashboard_notification(uuid, text)
  to authenticated;

create or replace function private.create_special_hour_dashboard_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_type text;
begin
  if tg_op = 'INSERT' then
    v_type := 'special_hour.requested';
  elsif new.status is distinct from old.status then
    v_type := 'special_hour.updated';
  else
    return new;
  end if;

  insert into public.dashboard_notifications (
    barbershop_id, recipient_user_id, type, entity_id, metadata
  )
  select
    new.barbershop_id,
    profile.id,
    v_type,
    new.id,
    pg_catalog.jsonb_build_object(
      'status', new.status,
      'requestedAt', new.requested_at,
      'professionalId', new.professional_id
    )
  from public.users as profile
  where profile.barbershop_id = new.barbershop_id
    and private.user_has_barbershop_permission(
      profile.id,
      new.barbershop_id,
      array['agenda', 'appointments']::text[]
    );

  return new;
end;
$function$;

revoke all on function private.create_special_hour_dashboard_notifications()
  from public, anon, authenticated, service_role;

drop trigger if exists special_hour_requests_dashboard_notifications
  on public.special_hour_requests;
create trigger special_hour_requests_dashboard_notifications
after insert or update of status
on public.special_hour_requests
for each row
execute function private.create_special_hour_dashboard_notifications();

commit;
