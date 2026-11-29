begin;

-- Keep the Realtime authorization helper out of the exposed public API schema.
-- Anonymous callers need only schema usage plus EXECUTE on this one function.
create or replace function private.is_public_booking_tenant(
  p_barbershop_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.shops as shop
    where shop.barbershop_id = p_barbershop_id
      and shop.is_active = true
  );
$function$;

grant usage on schema private to anon, authenticated;
revoke all on function private.is_public_booking_tenant(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.is_public_booking_tenant(uuid)
  to anon, authenticated;

drop policy if exists barbershop_public_availability_broadcast_read
  on realtime.messages;
create policy barbershop_public_availability_broadcast_read
  on realtime.messages
  for select
  to anon, authenticated
  using (
    case
      when extension = 'broadcast'
        and realtime.topic() ~
          '^barbershop:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}:availability$'
      then private.is_public_booking_tenant(
        split_part(realtime.topic(), ':', 2)::uuid
      )
      else false
    end
  );

drop function if exists public.is_public_booking_tenant(uuid);

-- Support tenant FK cascades and future per-barbershop administration/cleanup.
create index if not exists dashboard_notifications_barbershop_idx
  on public.dashboard_notifications (barbershop_id);

commit;
