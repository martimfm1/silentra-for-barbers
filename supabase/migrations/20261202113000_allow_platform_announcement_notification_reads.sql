begin;

-- Platform announcements are intentionally addressed to every non-client
-- staff account by the Silentra Admin communications endpoint. They must
-- therefore not be hidden behind a tenant feature permission.
-- Billing alerts remain restricted to users with billing access.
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
        (select auth.uid()),
        p_barbershop_id,
        array['billing']::text[]
      )
    when p_type like 'appointment.%' then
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

commit;
