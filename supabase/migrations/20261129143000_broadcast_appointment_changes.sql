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
          '^barbershop:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}:appointments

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
begin
  if tg_op = 'DELETE' then
    v_appointment_id := old.id;
    v_barbershop_id := old.barbershop_id;
    v_operation := 'DELETE';
  else
    v_appointment_id := new.id;
    v_barbershop_id := new.barbershop_id;
    v_operation := tg_op;
  end if;

  begin
    perform realtime.send(
      payload => pg_catalog.jsonb_build_object(
        'appointmentId', v_appointment_id,
        'operation', v_operation,
        'occurredAt', pg_catalog.now()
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
  'Best-effort private Realtime invalidation event for the appointment tenant; never broadcasts appointment row data.';

commit;

      then public.has_barbershop_permission(
        split_part(realtime.topic(), ':', 2)::uuid,
        array['agenda', 'appointments']::text[]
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
begin
  if tg_op = 'DELETE' then
    v_appointment_id := old.id;
    v_barbershop_id := old.barbershop_id;
    v_operation := 'DELETE';
  else
    v_appointment_id := new.id;
    v_barbershop_id := new.barbershop_id;
    v_operation := tg_op;
  end if;

  begin
    perform realtime.send(
      payload => pg_catalog.jsonb_build_object(
        'appointmentId', v_appointment_id,
        'operation', v_operation,
        'occurredAt', pg_catalog.now()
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
  'Best-effort private Realtime invalidation event for the appointment tenant; never broadcasts appointment row data.';

commit;
