begin;

-- Remove the former private-channel anonymous authorization path. Public
-- availability is now a timestamp-only hint; no anon INSERT policy is added.
drop policy if exists barbershop_public_availability_broadcast_read
  on realtime.messages;
drop function if exists private.is_public_booking_tenant(uuid);

-- Remove the former private-channel anonymous authorization path. Public
-- availability is now a timestamp-only hint; no anon INSERT policy is added.
drop policy if exists barbershop_public_availability_broadcast_read
  on realtime.messages;
drop function if exists private.is_public_booking_tenant(uuid);

-- Forward-only production fix: the original Realtime migration has already
-- shipped with private=true for availability. Public booking visitors have no
-- Supabase Auth identity, so their opaque availability invalidations must use
-- a public Broadcast channel. Staff appointment events remain private.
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
        private => false
      );
    exception
      when others then
        raise warning
          'Public availability Realtime broadcast failed (SQLSTATE %)',
          sqlstate;
    end;
  end if;

  return null;
end;
$function$;

revoke all on function public.broadcast_appointment_invalidation()
  from public, anon, authenticated, service_role;

commit;
