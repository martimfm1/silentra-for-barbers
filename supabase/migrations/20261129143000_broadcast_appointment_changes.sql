begin;

-- Only staff with agenda access in the tenant may receive appointment
-- invalidation events. The topic is a routing key, not an authorization claim.
drop policy if exists barbershop_appointments_broadcast_read
  on realtime.messages;

create policy barbershop_appointments_broadcast_read
  on realtime.messages
  for select
  to authenticated
  using (
    case
      when extension = 'broadcast'
        and realtime.topic() ~
          '^barbershop:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}:appointments$'
      then private.has_barbershop_permission(
        split_part(realtime.topic(), ':', 2)::uuid,
        array['agenda', 'appointments']::text[]
      )
      else false
    end
  );

-- Anonymous booking clients may only receive availability invalidations for
-- active shops. The topic is private and there is deliberately no INSERT
-- policy for anon/authenticated, so browsers cannot forge availability events.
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

comment on function private.is_public_booking_tenant(uuid) is
  'Read-only Realtime authorization helper: returns whether a barbershop has an active public booking shop.';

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

-- Broadcast only an opaque invalidation hint. Never send appointment rows:
-- they contain customer contact details and other private booking information.
create or replace function public.broadcast_appointment_invalidation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_appointment_id uuid;
  v_barbershop_id uuid;
  v_operation text;
  v_changed_at timestamptz := pg_catalog.now();
  v_availability_changed boolean := false;
begin
  if tg_op = 'DELETE' then
    v_appointment_id := old.id;
    v_barbershop_id := old.barbershop_id;
    v_operation := 'DELETE';
    v_availability_changed := true;
  elsif tg_op = 'INSERT' then
    v_appointment_id := new.id;
    v_barbershop_id := new.barbershop_id;
    v_operation := 'INSERT';
    v_availability_changed := true;
  else
    v_appointment_id := new.id;
    v_barbershop_id := new.barbershop_id;
    v_operation := 'UPDATE';
    v_availability_changed :=
      old.date_hour is distinct from new.date_hour
      or old.status is distinct from new.status
      or old.professional_id is distinct from new.professional_id
      or old.service_id is distinct from new.service_id
      or old.duration_minutes is distinct from new.duration_minutes
      or old.buffer_minutes is distinct from new.buffer_minutes
      or old.payment_status is distinct from new.payment_status
      or old.payment_expires_at is distinct from new.payment_expires_at;
  end if;

  begin
    perform realtime.send(
      payload => pg_catalog.jsonb_build_object(
        'appointmentId', v_appointment_id,
        'operation', v_operation,
        'occurredAt', v_changed_at
      ),
      event => 'appointment.changed',
      topic => 'barbershop:' || v_barbershop_id::text || ':appointments',
      private => true
    );
  exception
    when others then
      -- Realtime is best-effort. A transient Realtime failure must never
      -- roll back a successfully persisted booking mutation.
      raise warning
        'Appointment Realtime broadcast failed (SQLSTATE %)',
        sqlstate;
  end;

  if v_availability_changed then
    begin
      perform realtime.send(
        payload => pg_catalog.jsonb_build_object(
          'changedAt', v_changed_at
        ),
        event => 'availability.changed',
        topic => 'barbershop:' || v_barbershop_id::text || ':availability',
        private => true
      );
    exception
      when others then
        -- Public availability is also best-effort and contains no booking data.
        raise warning
          'Public availability Realtime broadcast failed (SQLSTATE %)',
          sqlstate;
    end;
  end if;

  return null;
end;
$function$;

-- This function is intended to run only as a table trigger. Do not expose it
-- as a callable RPC to browser roles.
revoke all on function public.broadcast_appointment_invalidation()
  from public, anon, authenticated, service_role;

drop trigger if exists appointments_broadcast_invalidation
  on public.appointments;

create trigger appointments_broadcast_invalidation
after insert or update or delete
on public.appointments
for each row
execute function public.broadcast_appointment_invalidation();

comment on function public.broadcast_appointment_invalidation() is
  'Best-effort private appointment and read-only public availability invalidations; never broadcasts appointment row data.';

commit;
